const $ = id => document.getElementById(id);

// Each card, and the key, gets a part for each place, with ids like tideText-la.
for (const list of document.querySelectorAll('[data-lines]')) {
  list.innerHTML = each(p => `<div class="row"><h3><i style="background:${p.color}">${p.short}</i>${p.name}</h3>${
    list.dataset.lines.split(' ').map(id => `<p id="${id}-${p.code}"></p>`).join('')}</div>`);
}
const HALF_TIDE = 6.2103 * 3600;                 // average seconds from high to low water

const load = key => { try { return JSON.parse(localStorage.getItem('skerriesLa.' + key)); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem('skerriesLa.' + key, JSON.stringify(value)); } catch {} };

// draw() sets this to each place in turn. Code that waits for a download must be handed its place instead.
let place = PLACES[0];
const mine = id => $(`${id}-${place.code}`);     // the current place's copy of a hand or line of text
const readings = {};                             // by place: { data, failed }
for (const p of PLACES) readings[p.code] = { data: load(`data.${p.code}`), failed: false };

/* ---------- Moon (main terms of Meeus, good to a fraction of a degree) ---------- */
function moonElongation(date) {
  const T = (date / 86400000 + 2440587.5 + 70 / 86400 - 2451545) / 36525;
  const s = d => Math.sin(d * Math.PI / 180);
  const D = 297.8502 + 445267.1115 * T, M = 357.5291 + 35999.0503 * T;
  const m = 134.9634 + 477198.8676 * T, F = 93.2721 + 483202.0175 * T;
  const moon = 218.3165 + 481267.8813 * T + 6.2888 * s(m) + 1.2740 * s(2 * D - m) + .6583 * s(2 * D)
    + .2136 * s(2 * m) - .1851 * s(M) - .1143 * s(2 * F) + .0588 * s(2 * D - 2 * m)
    + .0571 * s(2 * D - M - m) + .0533 * s(2 * D + m) + .0458 * s(2 * D - M) - .0409 * s(M - m)
    - .0347 * s(D) - .0304 * s(M + m);
  const sun = 280.4665 + 36000.7698 * T + 1.9146 * s(M) + .02 * s(2 * M);
  return ((moon - sun) % 360 + 360) % 360;
}
function moonName(e) {
  const near = a => Math.abs((e - a + 540) % 360 - 180) < 6;
  if (near(0)) return 'New moon';
  if (near(90)) return 'First quarter';
  if (near(180)) return 'Full moon';
  if (near(270)) return 'Last quarter';
  return e < 90 ? 'Waxing crescent' : e < 180 ? 'Waxing gibbous' : e < 270 ? 'Waning gibbous' : 'Waning crescent';
}

/* ---------- Sun ---------- */
function sunPosition(seconds) {
  const s = d => Math.sin(d * Math.PI / 180), c = d => Math.cos(d * Math.PI / 180);
  const n = seconds / 86400 + 2440587.5 - 2451545;
  const g = 357.528 + .9856003 * n, L = 280.46 + .9856474 * n + 1.915 * s(g) + .02 * s(2 * g);
  const tilt = 23.439, declination = Math.asin(s(tilt) * s(L));
  const ascension = Math.atan2(c(tilt) * s(L), c(L)) * 180 / Math.PI;
  const hourAngle = (18.697374558 + 24.06570982441908 * n) * 15 + place.lon - ascension;
  return {
    altitude: Math.asin(s(place.lat) * Math.sin(declination) + c(place.lat) * Math.cos(declination) * c(hourAngle)) * 180 / Math.PI,
    hourAngle: ((hourAngle + 180) % 360 + 360) % 360 - 180,  // degrees past its highest point
  };
}
const sunAltitude = seconds => sunPosition(seconds).altitude;
// When the sun is highest, in seconds after midnight. Clock noon is only a first guess.
function sunApex(midnight) {
  let t = 43200;
  for (let i = 0; i < 3; i++) t -= sunPosition(midnight + t).hourAngle * 240;
  return t;
}
function secondsToday(now) {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', timeZone: place.tz }).formatToParts(now * 1000);
  const get = type => +parts.find(p => p.type === type).value;
  return get('hour') * 3600 + get('minute') * 60 + get('second');
}
// When the sun climbs above and drops below an altitude, in seconds after midnight.
function crossings(midnight, altitude) {
  const STEP = 600, found = { up: null, down: null, startsAbove: sunAltitude(midnight) > altitude };
  let before = sunAltitude(midnight) - altitude;
  for (let t = STEP; t <= 86400; t += STEP) {
    const after = sunAltitude(midnight + t) - altitude;
    if ((before > 0) !== (after > 0)) found[after > 0 ? 'up' : 'down'] = t - STEP * after / (after - before);
    before = after;
  }
  return found;
}
const HORIZON = -.833;                           // allows for refraction and the sun's own width
const SKY = { duskOuter: -12, duskInner: -6, daylight: HORIZON };

// A band of sky as the angle of its middle and half its width, which stays right when it runs past midnight.
function band({ up, down, startsAbove }, apex) {
  if (up == null && down == null) return { mid: apex, half: startsAbove ? 180 : 0 };
  const from = up ?? 0;
  let to = down ?? 86400;
  if (to < from) to += 86400;
  return { mid: dayAngle((from + to) / 2), half: (to - from) / 480 };
}
function bandPath({ mid, half }, r) {
  if (half < .05) return '';
  if (half > 179.9) return `M0 ${-r} A${r} ${r} 0 1 1 0 ${r} A${r} ${r} 0 1 1 0 ${-r}Z`;
  return `${arc(mid - half, mid + half, r)} L0 0Z`;
}
function drawSun(now) {
  const today = secondsToday(now), midnight = now - today;
  const day = crossings(midnight, HORIZON);
  const apex = sunApex(midnight), height = Math.round(sunAltitude(midnight + apex));
  const target = { apex: dayAngle(apex) };
  for (const id in SKY) target[id] = band(crossings(midnight, SKY[id]), target.apex);
  for (const id in SKY) mine(id).setAttribute('d', bandPath(target[id], RINGS[place.code].r));
  mine('dayMark').setAttribute('transform', `translate(${pt(target.apex, RINGS[place.code].mid)})`);
  mine('heightText').textContent = `Highest at ${clockTime(midnight + apex)}, ${
    height ? `${Math.abs(height)}° ${height > 0 ? 'above' : 'below'}` : 'level with'} the horizon`;
  mine('dayMark').style.opacity = target.daylight.half ? 1 : 0;
  point('sunHand', dayAngle(today));

  const next = [0, 1].flatMap(d => {
    const { up, down } = crossings(midnight + d * 86400, HORIZON);
    return [['Sunrise', up], ['Sunset', down]].filter(([, t]) => t != null).map(([name, t]) => ({ name, t: midnight + d * 86400 + t }));
  }).filter(event => event.t > now).sort((a, b) => a.t - b.t)[0];
  mine('sunText').textContent = next ? `${next.name} at ${clockTime(next.t)}, in ${duration(next.t - now)}`
    : day.startsAbove ? 'The sun stays up all day' : 'The sun stays down all day';
}

/* ---------- Wind ---------- */
const beaufort = kmh => (kmh / 3.6 / .836) ** (2 / 3);
const WINDS = ['Northerly', 'North-easterly', 'Easterly', 'South-easterly', 'Southerly', 'South-westerly', 'Westerly', 'North-westerly'];
function windWords({ speed, from, gust }) {
  const force = Math.min(12, Math.round(beaufort(speed)));
  return force ? `${WINDS[Math.round(from / 45) % 8]}, force ${force}, gusts ${Math.round(gust)} km/h` : 'Calm';
}

/* ---------- Temperature ---------- */
const whole = t => { const r = Math.round(t); return r < 0 ? '−' + -r : String(Math.abs(r)); };

// The usual daily low and high: the past ten years, a week either side of today's date.
const typicalKey = p => `${p.lat},${p.lon},${new Date().toISOString().slice(5, 10)}`;
const typicalFor = p => (load('typical') || []).find(t => t.key === typicalKey(p));
async function loadTypical(here) {
  if (typicalFor(here)) return;
  const key = typicalKey(here), today = new Date(), day = ms => new Date(ms).toISOString().slice(0, 10);
  const middles = range(1, 10).map(back => Date.UTC(today.getUTCFullYear() - back, today.getUTCMonth(), today.getUTCDate()));
  const each = value => middles.map(value).join(',');            // one request, asking for each year in turn
  let found;
  try {
    found = (await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${each(() => here.lat)}&longitude=${each(() => here.lon)}`
      + `&start_date=${each(ms => day(ms - 7 * 86400000))}&end_date=${each(ms => day(ms + 7 * 86400000))}`
      + '&timezone=auto&daily=temperature_2m_min,temperature_2m_max')).map(year => year.daily);
  } catch { return; }                              // the dial works without it; the next refresh tries again
  const mean = name => {
    const all = found.flatMap(d => d[name]).filter(t => t != null);
    return all.reduce((sum, t) => sum + t, 0) / all.length;
  };
  const low = mean('temperature_2m_min'), high = mean('temperature_2m_max');
  if (Number.isNaN(low) || Number.isNaN(high)) return;
  save('typical', [{ key, low, high }, ...(load('typical') || []).filter(t => t.key !== key)].slice(0, 8));
  draw();
}
function drawTypical(typical) {
  const band = mine('typical');
  band.classList.toggle('on', !!typical);
  if (!typical) return;
  const from = tempAngle(typical.low), to = tempAngle(typical.high);
  band.style.transform = `rotate(${from - 90}deg)`;
  band.style.strokeDasharray = `${to - from} 360`;
}
function tempWords({ now, earlier }) {
  const words = `${whole(now)}°C`;
  if (earlier == null) return words;
  const change = Math.round(now) - Math.round(earlier);
  return change ? `${words}, ${Math.abs(change)}° ${change > 0 ? 'warmer' : 'colder'} than yesterday` : `${words}, same as yesterday`;
}

/* ---------- Tide ---------- */
// High and low waters from hourly sea levels, fitting a parabola through each peak.
function findTurns(times, levels) {
  const turns = [];
  for (let i = 1; i < levels.length - 1; i++) {
    const [a, b, c] = [levels[i - 1], levels[i], levels[i + 1]];
    if (a == null || b == null || c == null) continue;
    const high = b > a && b >= c, low = b < a && b <= c;
    if (!high && !low) continue;
    const turn = { t: times[i] + 3600 * (a - c) / (2 * (a - 2 * b + c)), high, level: b };
    const last = turns.at(-1);
    if (last?.high === high) {
      if (high ? b > last.level : b < last.level) turns[turns.length - 1] = turn;
    } else turns.push(turn);
  }
  return turns;
}
function nextTurn(turns, now) {
  if (!turns?.length) return null;
  const known = turns.find(turn => turn.t > now);
  if (known) return { ...known, estimated: false };
  const last = turns.at(-1), steps = Math.floor((now - last.t) / HALF_TIDE) + 1;
  return { t: last.t + steps * HALF_TIDE, high: steps % 2 ? !last.high : last.high, estimated: true };
}
// Sea level at any moment, as a smooth curve through the hourly values.
function seaLevel(sea, t) {
  const x = (t - sea.start) / 3600, i = Math.floor(x), f = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map(n => sea.levels[i + n]);
  if (a == null || b == null || c == null || d == null) return null;
  return b + f / 2 * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}
function tideLevel(sea, now) {
  const level = sea && seaLevel(sea, now);
  if (level == null) return null;
  const midnight = now - secondsToday(now);
  const day = range(0, 86400, 600).map(t => seaLevel(sea, midnight + t)).filter(l => l != null);
  return { level, max: Math.max(level, ...day), min: Math.min(level, ...day) };
}
function metres(m) {
  const text = Math.abs(m).toFixed(1);
  return (text === '0.0' ? '' : m < 0 ? '−' : '+') + text;
}
function drawWater(tide) {
  for (const id of ['water', 'tideRange']) mine(id).classList.toggle('on', !!tide);
  mine('levelText').textContent = tide ? `Sea at ${metres(tide.level)}\u00a0m, today ${metres(tide.min)} to ${metres(tide.max)}\u00a0m` : '';
  if (!tide) return;
  const share = (tide.level - tide.min) / (tide.max - tide.min || 1);
  mine('water').style.transform = `translateY(${(TIDE_MARKS[place.code] * (1 - 2 * share)).toFixed(1)}px)`;
  mine('tideMax').textContent = `MAX ${metres(tide.max)} m`;
  mine('tideMin').textContent = `MIN ${metres(tide.min)} m`;
}
async function loadSea(here) {
  const { lat, lon } = here.coast || here;
  return (await getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}`
    + '&timeformat=unixtime&hourly=sea_level_height_msl&past_days=1&forecast_days=7')).hourly;
}
function tideAngle(turn, now) {
  const back = Math.min(180, (turn.t - now) / 3600 * HOUR);
  return (turn.high ? 360 : 180) - back;
}

/* ---------- Hands ---------- */
let openClock = null;                            // the clock whose card is showing
const shown = {};
function point(id, angle) {
  turnHand(mine(id), angle);
}
function turnHand(hand, angle) {
  const from = shown[hand.id] ?? angle, to = from + ((angle - from) % 360 + 540) % 360 - 180;   // always go the short way round
  shown[hand.id] = to;
  hand.style.transform = `rotate(${to}deg)`;
  for (const letters of hand.querySelectorAll('.upright')) letters.style.transform = `rotate(${-to}deg)`;
  hand.classList.remove('unknown');
}
const park = id => mine(id).classList.add('unknown');

const clockTime = seconds => new Intl.DateTimeFormat('en-IE',
  { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: place.tz }).format(seconds * 1000);
function duration(seconds) {
  const min = Math.max(0, Math.round(seconds / 60)), h = Math.floor(min / 60);
  return (h ? `${h} h ${min % 60} min` : `${min} min`).replaceAll(' ', '\u00a0');   // keep numbers with their units
}

// A place's clock reading and date as seconds, for comparing two places.
function wallClock(now, { tz }) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', timeZone: tz })
    .formatToParts(now * 1000).map(({ type, value }) => [type, +value]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) / 1000;
}
const seconds = $('secondHand').animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 60000, iterations: Infinity });

function draw() {
  const now = Date.now() / 1000;
  const e = moonElongation(now * 1000);
  $('moonHand').style.transform = `rotate(${e + 180}deg)`;
  $('nightMoon').innerHTML = moonIcon(e, 12);     // the small moon on the sun dial
  $('moonText').textContent = `${moonName(e)}, ${Math.round((1 - Math.cos(e * Math.PI / 180)) * 50)}% lit`;
  for (place of PLACES) drawPlace(now);
  turnHand($('minuteHand'), new Date(now * 1000).getUTCMinutes() * 6);
  if (seconds) seconds.currentTime = now % 60 * 1000;           // back in step after the computer sleeps
  const [first, second] = PLACES.map(p => wallClock(now, p)), hours = (second - first) / 3600;
  $('gapText').textContent = hours ? `${PLACES[1].name} is ${Math.abs(hours)} ${Math.abs(hours) === 1 ? 'hour' : 'hours'} ${hours < 0 ? 'behind' : 'ahead'}.` : 'Both places have the same time.';
  placeCard();                                   // new words can change a card's size
}
function drawPlace(now) {
  const { data, failed } = readings[place.code];
  mine('timeNow').textContent = mine('timeText').textContent = clockTime(now);
  mine('dateText').textContent = new Intl.DateTimeFormat('en-IE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: place.tz }).format(now * 1000);
  point('hourHand', Math.floor(secondsToday(now) / 60) / 2);
  drawSun(now);
  drawWater(tideLevel(data?.sea, now));
  const turn = nextTurn(data?.turns, now);
  if (turn) {
    point('tideHand', tideAngle(turn, now));
    mine('tideText').textContent = `${turn.high ? 'High' : 'Low'} tide at ${turn.estimated ? 'about ' : ''}${clockTime(turn.t)}, in ${duration(turn.t - now)}`;
  } else {
    park('tideHand');
    mine('tideText').textContent = data?.turns ? 'No tide data'   // an answer, but an empty one
      : failed ? 'Couldn’t load the tide. Trying again shortly.' : 'Loading tide…';
  }

  // Once a reading is over three hours old, say when it's from instead of comparing it.
  const old = data?.pressureTime && now - data.pressureTime > 3 * 3600 && `, last updated ${
    new Intl.DateTimeFormat('en-IE', { day: 'numeric', month: 'short', timeZone: place.tz }).format(data.pressureTime * 1000)} ${clockTime(data.pressureTime)}`;
  const missing = what => failed || data ? `Couldn’t load the ${what}. Trying again shortly.` : `Loading ${what}…`;

  if (data?.pressure != null) {
    point('pressureHand', pressureAngle(data.pressure));
    let words = `${Math.round(data.pressure)} hPa`;
    if (data.earlier != null) {
      point('earlierHand', pressureAngle(data.earlier));
      const change = Math.round(data.pressure) - Math.round(data.earlier);
      if (!old) words += change ? `, ${change > 0 ? 'up' : 'down'} ${Math.abs(change)} since yesterday` : ', same as yesterday';
    } else park('earlierHand');
    mine('pressureText').textContent = words + (old || '');
  } else {
    park('pressureHand'); park('earlierHand');
    mine('pressureText').textContent = missing('pressure');
  }

  const typical = typicalFor(place);
  drawTypical(typical);
  mine('typicalText').textContent = typical ? `Usually ${whole(typical.low)} to ${whole(typical.high)}°C at this time of year` : '';
  if (data?.temp) {
    point('tempHand', tempAngle(data.temp.now));
    if (data.temp.earlier != null) point('tempEarlierHand', tempAngle(data.temp.earlier)); else park('tempEarlierHand');
    mine('tempText').textContent = old ? `${whole(data.temp.now)}°C${old}` : tempWords(data.temp);
  } else {
    park('tempHand'); park('tempEarlierHand');
    mine('tempText').textContent = missing('temperature');
  }

  if (data?.wind) {
    point('windHand', data.wind.from);
    mine('force').textContent = `F${Math.min(12, Math.round(beaufort(data.wind.speed)))}`;
    mine('windText').textContent = windWords(data.wind) + (old || '');
  } else {
    park('windHand');
    mine('windText').textContent = missing('wind');
  }
}

/* ---------- Data ---------- */
async function getJSON(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return res.json();
}
async function refresh(here) {
  const { data } = readings[here.code];
  loadTypical(here);
  const where = `latitude=${here.lat}&longitude=${here.lon}&timeformat=unixtime`;
  const [sea, air] = await Promise.allSettled([
    loadSea(here),
    getJSON(`https://api.open-meteo.com/v1/forecast?${where}&current=pressure_msl,temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=pressure_msl,temperature_2m&past_days=2&forecast_days=1`),
  ]);
  const next = { ...data };
  if (sea.status === 'fulfilled') {
    const { time, sea_level_height_msl: levels } = sea.value;
    next.turns = findTurns(time, levels);
    next.sea = { start: time[0], levels };
  }
  if (air.status === 'fulfilled') {
    const { current, hourly } = air.value;
    next.pressure = current.pressure_msl;
    next.pressureTime = current.time;
    next.wind = { speed: current.wind_speed_10m, from: current.wind_direction_10m, gust: current.wind_gusts_10m };
    const i = hourly.time.findIndex(t => t >= current.time - 86400);
    next.earlier = i < 0 ? null : hourly.pressure_msl[i];
    next.temp = { now: current.temperature_2m, earlier: i < 0 ? null : hourly.temperature_2m[i] };
  }
  const failed = sea.status === 'rejected' || air.status === 'rejected';
  readings[here.code] = { data: Object.keys(next).length ? next : null, failed };
  if (!failed) save(`data.${here.code}`, next);
  draw();
  setTimeout(refresh, failed ? 60000 : 15 * 60000, here);
}

/* ---------- Cards ---------- */
function placeCard() {
  if (!openClock) return;
  const card = $(openClock + 'Card'), dial = $(openClock).querySelector('.case').getBoundingClientRect();
  const w = card.offsetWidth, h = card.offsetHeight, W = document.documentElement.clientWidth, H = innerHeight, gap = 14, edge = 12;
  const x = Math.max(edge, Math.min(W - w - edge, dial.left + (dial.width - w) / 2));
  const y = Math.max(edge, Math.min(H - h - edge, dial.top + (dial.height - h) / 2));
  // Beside the clock if there's room, otherwise below or above, so its own dial stays in view.
  // Failing that, against the top or bottom of the screen, whichever hides less of the dial.
  const roomier = H - dial.bottom > dial.top ? Math.max(edge, H - h - edge) : edge;
  const [left, top] = [[dial.right + gap, y], [dial.left - gap - w, y], [x, dial.bottom + gap], [x, dial.top - gap - h]]
    .find(([l, t]) => l >= edge && l + w <= W - edge && t >= edge && t + h <= H - edge) || [x, roomier];
  card.style.left = `${left + scrollX}px`;
  card.style.top = `${top + scrollY}px`;
}
function closeCard(returnFocus = false) {
  if (!openClock) return;
  const clock = $(openClock);
  $(openClock + 'Card').hidden = true;
  clock.setAttribute('aria-expanded', false);
  openClock = null;
  if (returnFocus) clock.focus({ preventScroll: true });
}
function toggleCard(id) {
  const again = openClock === id;
  closeCard(again);
  if (again) return;
  openClock = id;
  learnt();
  $(id + 'Card').hidden = false;
  $(id).setAttribute('aria-expanded', true);
  placeCard();
  $(id + 'Card').focus({ preventScroll: true });
}
for (const clock of document.querySelectorAll('.clock')) {
  clock.addEventListener('click', () => toggleCard(clock.id));
  clock.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleCard(clock.id); }
  });
}
document.addEventListener('pointerdown', event => { if (!event.target.closest('.clock, .card')) closeCard(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeCard(true); });
addEventListener('resize', placeCard);
tallScreen.addEventListener('change', placeCard);          // after hang() has moved the clocks

function showHint(text) {
  $('hint').textContent = text;
  $('hint').hidden = false;
  setTimeout(() => $('hint').classList.add('gone'), 15000);  // don't linger on a wall display
}
// Until someone has opened a card, each visit starts with a short hint that they can.
function learnt() {
  save('hintDone', true);
  $('hint').classList.add('gone');
}

/* ---------- Full screen, keeping the display awake ---------- */
let wake;
async function keepAwake() {
  if (document.fullscreenElement && document.visibilityState === 'visible') {
    try { wake = await navigator.wakeLock?.request('screen'); } catch {}
  } else { wake?.release(); wake = null; }
}
$('fullscreen').hidden = !document.fullscreenEnabled;
$('fullscreen').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  keepAwake();
});
document.addEventListener('visibilitychange', () => { keepAwake(); if (!document.hidden) draw(); });

let idle;
function stir() {
  document.body.classList.remove('idle');
  clearTimeout(idle);
  idle = setTimeout(() => document.body.classList.add('idle'), 4000);
}
['pointermove', 'pointerdown', 'keydown'].forEach(type => addEventListener(type, stir));
stir();

/* ---------- Screensaver mode, at ?screensaver (or ?screensaver=night to preview the evening look) ---------- */
const saver = new URLSearchParams(location.search).get('screensaver');
if (saver !== null) {
  document.body.classList.add('saver');
  // Everything wanders a little, slowly, so no edge stays on the same pixels for long.
  const wander = () => {
    const minutes = Date.now() / 60000, hour = new Date().getHours();
    document.body.style.setProperty('--dx', (Math.sin(minutes / 11) * .9).toFixed(3));
    document.body.style.setProperty('--dy', (Math.sin(minutes / 17) * .9).toFixed(3));
    document.body.classList.toggle('night', saver === 'night' || hour >= 20 || hour < 7);
  };
  wander();
  setInterval(wander, 60000);
}

if (saver === null && !load('hintDone')) showHint(`${matchMedia('(hover: none)').matches ? 'Tap' : 'Click'} a clock for its readings`);
draw();
for (const p of PLACES) refresh(p);
(function everyMinute() {                        // on the minute, so the hands and the key change together
  setTimeout(() => { draw(); everyMinute(); }, 60050 - Date.now() % 60000);
})();
