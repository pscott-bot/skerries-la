const $ = id => document.getElementById(id);

// Each card gets a part for each place, with ids like tideText-inner. nameThings() fills in the names and letters.
for (const list of document.querySelectorAll('[data-lines]')) {
  list.innerHTML = each(p => `<div class="row"><h3><i style="background:${p.color}" data-short="${p.slot}"></i><span data-name="${p.slot}"></span></h3>${
    list.dataset.lines.split(' ').map(id => `<p id="${id}-${p.slot}"></p>`).join('')}</div>`);
}
$('pickers').innerHTML = each(p => `<button type="button" id="pick-${p.slot}" aria-haspopup="dialog" aria-expanded="false" aria-controls="cityPanel">
  <i style="background:${p.color}" data-short="${p.slot}"></i><span class="name" data-name="${p.slot}"></span><span id="timeNow-${p.slot}"></span></button>`);

const load = key => { try { return JSON.parse(localStorage.getItem('skerriesLa.' + key)); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem('skerriesLa.' + key, JSON.stringify(value)); } catch {} };

// draw() sets this to each place in turn. Code that waits for a download must be handed its place instead.
let place = PLACES[0];
const mine = id => $(`${id}-${place.slot}`);     // the current place's copy of a hand or line of text
const same = (a, b) => a.lat === b.lat && a.lon === b.lon;
const readings = new Map();                      // place -> { data, failed }

function setPlaces(cities) {
  const before = [...readings];
  PLACES = cities.map((city, i) => same(city, PLACES[i]) ? PLACES[i] : { ...city, ...SLOTS[i] });
  readings.clear();
  for (const p of PLACES) {
    const known = before.find(([old]) => same(old, p)), last = load(`data.${p.slot}`);
    readings.set(p, known?.[1] || { data: last && same(last, p) ? last : null, failed: false });
  }
  nameThings();
}
// One or two letters for each place, always different.
function letters(names) {
  const plain = names.map(n => n.replace(/[^\p{L}\p{N}\s-]/gu, ''));
  const [a, b] = plain.map(n => n.split(/[\s-]+/).filter(Boolean).slice(0, 2).map(word => word[0].toUpperCase()).join('') || '•');
  if (a !== b) return [a, b];
  const [x, y] = plain.map(n => n.replace(/[\s-]/g, '').toLowerCase());
  let i = 1;
  while (i < Math.min(x.length, y.length) - 1 && x[i] === y[i]) i++;
  return x[i] === y[i] ? ['1', '2'] : [a[0] + (x[i] || ''), a[0] + (y[i] || '')];
}
function nameThings() {
  const short = letters(PLACES.map(p => p.name));
  PLACES.forEach((p, i) => {
    for (const el of document.querySelectorAll(`[data-short=${p.slot}]`)) el.textContent = short[i];
    for (const el of document.querySelectorAll(`[data-name=${p.slot}]`)) el.textContent = p.name;
  });
  document.title = `${PLACES.map(p => p.name).join(' and ')}: time, sun, moon, tide and weather clocks`;
  $('moonNote').textContent = PLACES.some(p => p.lat < 0) ? 'The same phase everywhere, though south of the equator it looks the other way up.' : 'The same in both places.';
}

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

// A band of sky as the angle of its middle and half its width, so any two can be blended.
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
// The bands glide to their new shape when a place changes.
const skies = {}, skyFrames = {};
function paintSky(slot, next) {
  skies[slot] = next;
  const { r, mid } = RINGS[slot];
  for (const id in SKY) $(`${id}-${slot}`).setAttribute('d', bandPath(next[id], r));
  $(`dayMark-${slot}`).setAttribute('transform', `translate(${pt(next.apex, mid)})`);
}
const turnBetween = (a, b, k) => a + (((b - a) % 360 + 540) % 360 - 180) * k;
function glideSky(slot, to) {
  cancelAnimationFrame(skyFrames[slot]);
  const from = skies[slot];
  const still = !from || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches
    || Object.keys(SKY).every(id => Math.abs(to[id].half - from[id].half) < .5 && Math.abs(turnBetween(0, to[id].mid - from[id].mid, 1)) < .5);
  if (still) return paintSky(slot, to);
  let start;
  const step = time => {
    start ??= time;
    const t = Math.min(1, (time - start) / 1600), k = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    const now = { apex: turnBetween(from.apex, to.apex, k) };
    for (const id in SKY) now[id] = { mid: turnBetween(from[id].mid, to[id].mid, k), half: from[id].half + (to[id].half - from[id].half) * k };
    paintSky(slot, t < 1 ? now : to);
    if (t < 1) skyFrames[slot] = requestAnimationFrame(step);
  };
  skyFrames[slot] = requestAnimationFrame(step);
}
/* UV: a band over the hours when the index is 3 or more, the level at which sun protection is advised. */
const UV_LEVELS = [[11, 'extreme', '#a04fd6'], [8, 'very high', '#e02f2f'], [6, 'high', '#f7861c'], [3, 'moderate', '#ffee3d'], [0, 'low', null]];
const uvLevel = v => UV_LEVELS.find(([from]) => Math.round(v) >= from);     // the index is given in whole numbers
function uvAt(uv, t) {
  const x = (t - uv.start) / 3600, i = Math.floor(x), a = uv.values[i], b = uv.values[i + 1] ?? (x === i ? a : null);
  return a == null || b == null ? null : a + (b - a) * (x - i);
}
function drawUV(now, uv, missing) {
  const midnight = now - secondsToday(now), STEP = 600;
  const day = uv ? range(0, 86400 - STEP, STEP).map(t => uvAt(uv, midnight + t + STEP / 2)) : [null];
  const known = !day.includes(null);
  mine('uv').style.opacity = known ? 1 : 0;
  if (!known) return mine('uvText').textContent = missing;
  const runs = [];                               // stretches of the day at one level
  day.forEach((v, i) => {
    const level = uvLevel(v), last = runs.at(-1);
    if (last?.level === level) last.to += STEP; else runs.push({ level, from: i * STEP, to: (i + 1) * STEP });
  });
  const advised = runs.filter(run => run.level[0] >= 3);
  // Join neighbouring levels, so the words give whole stretches when protection is advised.
  const spans = [];
  for (const { from, to } of advised) if (spans.at(-1)?.to === from) spans.at(-1).to = to; else spans.push({ from, to });

  // On the dial: a band with the number at each hour and a UV label at its start, or just the day's peak when it's low.
  const r = RINGS[place.slot].uv, degrees = length => length / r * 180 / Math.PI, peak = Math.max(...day);
  const strip = (from, to, color, width) => `<path d="${arc(from, to, r)}" stroke="${color}" stroke-width="${width}"/>`;
  const text = (angle, words, color) => { const [x, y] = pt(angle, r); return `<text x="${x}" y="${y + 5.4}" fill="${color}">${words}</text>`; };
  let html;
  if (spans.length) {
    const start = dayAngle(spans[0].from), label = degrees(26);
    html = strip(start - label, start, SUN_INK, 22)
      + spans.map(s => strip(dayAngle(s.from) - degrees(1.5), dayAngle(s.to) + degrees(1.5), SUN_INK, 22)).join('')
      + advised.map(run => strip(dayAngle(run.from), dayAngle(run.to), run.level[2], 18)).join('')
      + text(start - label / 2, 'UV', PALE);
    const room = degrees(9) * 240;               // seconds a number needs on either side
    let hours = range(0, 82800, 3600).filter(h => spans.some(s => h - room >= s.from && h + room <= s.to));
    if (!hours.length) hours = [spans.map(s => (s.from + s.to) / 2)[0]];
    html += hours.map(h => { const v = uvAt(uv, midnight + h); return text(dayAngle(h), Math.round(v), Math.round(v) >= 8 ? '#fff' : SUN_INK); }).join('');
  } else {
    const middle = dayAngle(sunApex(midnight)), half = degrees(23);
    html = strip(middle - half, middle + half, SUN_INK, 22) + text(middle, `UV ${Math.round(peak)}`, PALE);
  }
  if (mine('uv').dataset.drawn !== html) { mine('uv').dataset.drawn = html; mine('uv').innerHTML = html; }

  const t = now - midnight, at = seconds => clockTime(midnight + seconds);
  const today = spans.find(s => t >= s.from && t < s.to), later = spans.find(s => s.from > t);
  const index = uvAt(uv, now) ?? 0;
  mine('uvText').textContent = !spans.length ? `UV stays low today${Math.round(peak) ? `, ${Math.round(peak)} at most` : ''}`
    : today ? `UV ${Math.max(3, Math.round(index))} now, ${uvLevel(Math.max(3, index))[1]}. Protection advised until ${at(today.to)}${later ? ` and from ${at(later.from)}` : ''}`
    : later ? `UV low now. Protection advised from ${at(later.from)} to ${at(spans.at(-1).to)}, today’s peak is ${Math.round(peak)}`
    : 'UV low for the rest of today';
}
function drawSun(now) {
  const today = secondsToday(now), midnight = now - today;
  const day = crossings(midnight, HORIZON);
  const apex = sunApex(midnight), height = Math.round(sunAltitude(midnight + apex));
  const target = { apex: dayAngle(apex) };
  for (const id in SKY) target[id] = band(crossings(midnight, SKY[id]), target.apex);
  glideSky(place.slot, target);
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
  mine('water').style.transform = `translateY(${(TIDE_MARKS[place.slot] * (1 - 2 * share)).toFixed(1)}px)`;
  mine('tideMax').textContent = `MAX ${metres(tide.max)} m`;
  mine('tideMin').textContent = `MIN ${metres(tide.min)} m`;
}
function kmBetween(a, b) {
  const s = d => Math.sin(d * Math.PI / 360) ** 2, c = d => Math.cos(d * Math.PI / 180);
  return 12742 * Math.asin(Math.sqrt(s(b.lat - a.lat) + c(a.lat) * c(b.lat) * s(b.lon - a.lon)));
}
const nearestCoast = here => COAST.map(([name, lat, lon]) => ({ name, lat, lon, km: kmBetween(here, { lat, lon }) }))
  .reduce((best, town) => town.km < best.km ? town : best);
// Places with no tide of their own borrow the nearest coast's.
async function loadSea(here, known) {
  const levels = async p => (await getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${p.lat}&longitude=${p.lon}`
    + '&timeformat=unixtime&hourly=sea_level_height_msl&past_days=1&forecast_days=7')).hourly;
  if (!known) {
    const hourly = await levels(here);
    if (hourly.sea_level_height_msl.some(l => l != null)) return { hourly, coast: null };
  }
  const coast = known || nearestCoast(here);
  return { hourly: await levels(coast), coast };
}
function drawCoast(coast) {
  const name = mine('coastName'), km = coast && (coast.km < 100 ? Math.round(coast.km) : Math.round(coast.km / 10) * 10);
  mine('coastText').textContent = coast ? `Tide at ${coast.name}, the nearest coast, about ${km}\u00a0km away` : '';
  if (name.textContent === (coast?.name || '')) return;
  name.textContent = coast?.name || '';
  name.setAttribute('font-size', 13);
  const width = name.getComputedTextLength(), room = place.slot === 'inner' ? 180 : 260;
  if (width > room) name.setAttribute('font-size', (13 * room / width).toFixed(1));   // keep long names inside the porthole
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
// Hands wait where they are while a new place loads, then sweep across.
const park = id => { const { data, failed } = readings.get(place); if (data || failed) mine(id).classList.add('unknown'); };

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
function hoursAndMinutes(minutes) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h && `${h} ${h === 1 ? 'hour' : 'hours'}`, m && `${m} minutes`].filter(Boolean).join(' ');
}
const seconds = $('secondHand').animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 60000, iterations: Infinity });

function draw() {
  const now = Date.now() / 1000;
  const e = moonElongation(now * 1000);
  $('moonHand').style.transform = `rotate(${e + 180}deg)`;
  $('nightMoon').innerHTML = moonIcon(e, 12);     // the small moon on the sun dial
  $('moonText').textContent = `${moonName(e)}, ${Math.round((1 - Math.cos(e * Math.PI / 180)) * 50)}% lit`;
  for (place of PLACES) drawPlace(now);
  const [first, second] = PLACES.map(p => wallClock(now, p)), gap = (second - first) / 60, split = gap % 60 !== 0;
  turnHand($('minuteHand'), first / 60 % 60 * 6);
  turnHand($('minuteHandInner'), second / 60 % 60 * 6);
  $('time').classList.toggle('split', split);
  const [a, b] = [first, second].map(t => Math.floor(t / 86400));
  $('dateWindow-outer').classList.toggle('later', a > b);      // already tomorrow there
  $('dateWindow-inner').classList.toggle('later', b > a);
  if (seconds) seconds.currentTime = now % 60 * 1000;           // back in step after the computer sleeps
  $('gapText').textContent = (gap ? `${PLACES[1].name} is ${hoursAndMinutes(Math.abs(gap))} ${gap < 0 ? 'behind' : 'ahead'}.` : 'Both places have the same time.')
    + (split ? ' Each place has its own minute hand.' : ' Both hour hands share one minute hand.');
  placeCard();                                   // new words can change a card's size
}
function drawPlace(now) {
  const { data, failed } = readings.get(place);
  mine('timeNow').textContent = clockTime(now);
  mine('dateText').textContent = new Intl.DateTimeFormat('en-IE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: place.tz }).format(now * 1000);
  const hand = Math.floor(secondsToday(now) / 60) / 2, { window } = TIME_AREAS[place.slot];
  point('hourHand', hand);
  const { altitude, hourAngle } = sunPosition(now), morning = hourAngle < 0;
  const phase = altitude > SKY.daylight ? 'day' : altitude > SKY.duskInner ? 'dusk' : altitude > SKY.duskOuter ? 'evening' : 'night';
  mine('timeArea').dataset.phase = phase;
  if (place.slot === 'outer') $('time').classList.toggle('dark', phase !== 'day');
  mine('timeText').textContent = `${clockTime(now)}, ${morning ? { dusk: 'dawn', evening: 'first light' }[phase] || phase : phase}`;
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: place.tz }).format(now * 1000);
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: place.tz }).format(now * 1000);
  mine('dateShort').textContent = `${day.toUpperCase()} ${date} ${hand < 360 ? 'AM' : 'PM'}`;
  const below = hand % 360 <= 90 || hand % 360 >= 270;   // the window sits opposite the hour hand
  mine('dateWindow').setAttribute('transform', `translate(0 ${below ? window : -window})`);
  drawSun(now);
  if (data || failed) {
    drawWater(tideLevel(data?.sea, now));
    drawCoast(data?.coast);
  }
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

  drawUV(now, data?.uv, missing('UV forecast'));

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
  if (!PLACES.includes(here)) return;
  const { data } = readings.get(here);
  loadTypical(here);
  const where = `latitude=${here.lat}&longitude=${here.lon}&timeformat=unixtime`;
  const [sea, air] = await Promise.allSettled([
    loadSea(here, data?.coast),
    getJSON(`https://api.open-meteo.com/v1/forecast?${where}&current=pressure_msl,temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=pressure_msl,temperature_2m,uv_index&past_days=2&forecast_days=2`),
  ]);
  if (!PLACES.includes(here)) return;            // swapped for another place while this was loading
  const next = { ...data, lat: here.lat, lon: here.lon };
  if (sea.status === 'fulfilled') {
    const { time, sea_level_height_msl: levels } = sea.value.hourly;
    next.turns = findTurns(time, levels);
    next.sea = { start: time[0], levels };
    next.coast = sea.value.coast;
  }
  if (air.status === 'fulfilled') {
    const { current, hourly } = air.value;
    next.pressure = current.pressure_msl;
    next.pressureTime = current.time;
    next.wind = { speed: current.wind_speed_10m, from: current.wind_direction_10m, gust: current.wind_gusts_10m };
    const i = hourly.time.findIndex(t => t >= current.time - 86400);
    next.earlier = i < 0 ? null : hourly.pressure_msl[i];
    // Each UV value is the average for the hour before it, so it belongs half an hour earlier.
    next.uv = { start: hourly.time[0] - 1800, values: hourly.uv_index };
    next.temp = { now: current.temperature_2m, earlier: i < 0 ? null : hourly.temperature_2m[i] };
  }
  const failed = sea.status === 'rejected' || air.status === 'rejected';
  readings.set(here, { data: next.turns || next.pressureTime ? next : null, failed });
  if (!failed) save(`data.${here.slot}`, next);
  draw();
  setTimeout(refresh, failed ? 60000 : 15 * 60000, here);
}

/* ---------- Choosing the two places ---------- */
let picking = 0;                                 // which of the two the panel is for
let options = [], active = -1, typing, searchId = 0, optionsFor = null;
const label = p => p.country ? `${p.country} (opens ${p.name})` : [p.name, p.detail].filter(Boolean).join(', ');

const toPlace = f => ({
  id: f.id, name: f.name, detail: [f.admin1, f.country].filter(Boolean).join(', '),
  lat: f.latitude, lon: f.longitude, tz: f.timezone || 'UTC',
});
const getCity = id => getJSON(`https://geocoding-api.open-meteo.com/v1/get?id=${id}`);
const capitalOf = f => f.feature_code?.startsWith('PCL') && CAPITALS[f.country_code];
async function lookUp(id) {
  const f = await getCity(id), capital = capitalOf(f);
  return toPlace(capital ? await getCity(capital[1]) : f);
}
// Countries are offered by name but stand for their capital.
const capitalOption = (country, [name, id]) => ({ country, name, id });
function nicknames(q) {                            // countries the search doesn't know by these names
  const typed = q.toLowerCase();
  return NICKNAMES.filter(([name]) => name.length < 4 ? name.toLowerCase() === typed : typed.length > 2 && name.toLowerCase().startsWith(typed))
    .map(([name, capital]) => capitalOption(name, capital));
}
// Before anything is typed: this place, the other one (to swap), the two we start with, then recent picks.
const suggestions = () => [PLACES[picking], PLACES[1 - picking], ...DEFAULTS, ...(load('recent') || [])]
  .filter((p, i, all) => all.findIndex(other => same(other, p)) === i).slice(0, 6);

function highlight(i) {
  active = i;
  [...$('results').children].forEach((li, n) => li.setAttribute('aria-selected', n === i));
  if (i < 0) $('query').removeAttribute('aria-activedescendant');
  else $('query').setAttribute('aria-activedescendant', `option${i}`);
}
function showOptions(found, q, note = '') {
  options = found;
  optionsFor = q;
  $('results').replaceChildren(...found.map((p, i) => {
    const li = document.createElement('li');
    li.id = `option${i}`;
    li.setAttribute('role', 'option');
    li.classList.toggle('current', same(p, PLACES[picking]));
    li.textContent = label(p) + (same(p, PLACES[1 - picking]) ? ' (swap)' : '');
    li.onpointermove = () => { if (active !== i) highlight(i); };
    li.onpointerdown = event => event.preventDefault();      // keep the cursor in the box
    li.onclick = () => choose(i);
    return li;
  }));
  $('results').hidden = !found.length;
  $('query').setAttribute('aria-expanded', found.length > 0);
  $('searchNote').textContent = note;
  highlight(found.length ? 0 : -1);
}
async function suggest() {
  clearTimeout(typing);
  const q = $('query').value.trim(), id = ++searchId;        // a newer search makes older answers stale
  if (!q) return showOptions(suggestions(), q);
  if (q.length < 2) return showOptions([], q);
  try {
    const { results = [] } = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=10&name=${encodeURIComponent(q)}`);
    if (id !== searchId) return;
    const found = [...nicknames(q), ...results.flatMap(f => {
      const capital = capitalOf(f);
      if (!capital) return toPlace(f);
      return results.some(other => other.id === capital[1]) ? [] : capitalOption(f.name, capital);   // Singapore is already there
    })];
    const unique = found.filter((p, i) => found.findIndex(other => label(other) === label(p)) === i).slice(0, 6);
    showOptions(unique, q, unique.length ? '' : `Nothing found for “${q}”. Check the spelling or try a bigger town nearby.`);
  } catch {
    if (id === searchId) showOptions([], q, 'Search didn’t work. Check your connection and try again.');
  }
}
function openCity(i) {
  closeCity(false);
  picking = i;
  $('cityPanel').hidden = false;
  $('cityTitle').textContent = SLOTS[i].where;
  $(`pick-${SLOTS[i].slot}`).setAttribute('aria-expanded', true);
  $('query').value = '';
  suggest();
  $('query').focus();
}
function closeCity(returnFocus = true) {
  if ($('cityPanel').hidden) return;
  clearTimeout(typing);
  searchId++;
  const button = $(`pick-${SLOTS[picking].slot}`);
  if (returnFocus) button.focus();
  $('cityPanel').hidden = true;
  button.setAttribute('aria-expanded', false);
}
async function choose(i) {
  let p = options[i];
  if (p.country) {
    const id = ++searchId;
    $('searchNote').textContent = `Opening ${p.name}…`;
    try { p = await lookUp(p.id); } catch {
      if (id === searchId) $('searchNote').textContent = `Couldn’t open ${p.name}. Check your connection and try again.`;
      return;
    }
    if (id !== searchId) return;                   // they typed something else or closed the list
  }
  const slot = picking, cities = [...PLACES];
  closeCity();
  if (same(p, cities[slot])) return;
  if (same(p, cities[1 - slot])) cities.reverse(); else cities[slot] = p;
  save('recent', [p, PLACES[slot], ...(load('recent') || [])].map(plainCity).filter((r, n, all) => all.findIndex(o => same(o, r)) === n).slice(0, 6));
  save('places', cities.map(plainCity));
  changePlaces(cities);
  showInAddress();
}
const plainCity = ({ id, name, detail, lat, lon, tz }) => ({ id, name, detail, lat, lon, tz });
function changePlaces(cities) {
  const before = PLACES;
  setPlaces(cities);
  draw();
  for (const p of PLACES) if (!before.includes(p)) refresh(p);
}
SLOTS.forEach(({ slot }, i) => {
  $(`pick-${slot}`).onclick = () => $('cityPanel').hidden || picking !== i ? openCity(i) : closeCity();
});
$('query').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(suggest, 200); });
$('query').addEventListener('keydown', event => {
  if (!options.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  highlight((active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
});
$('search').addEventListener('submit', event => {
  event.preventDefault();
  if (options.length && optionsFor === $('query').value.trim()) choose(active);
  else suggest();
});
$('key').addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('cityPanel').hidden) { event.preventDefault(); closeCity(); }
});
$('key').addEventListener('focusout', event => {
  if (event.relatedTarget && !$('key').contains(event.relatedTarget)) closeCity(false);
});
document.addEventListener('pointerdown', event => { if (!$('key').contains(event.target)) closeCity(false); });

/* ---------- Places in the address, as ?outer=galway-2964180&inner=madrid-3117735 ---------- */
// The numbers are the cities' ids at Open-Meteo; the names are only there for people to read.
const cityCode = p => [p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), p.id].filter(Boolean).join('-');
function showInAddress() {
  if (saver !== null) return;
  const query = PLACES.every((p, i) => same(p, DEFAULTS[i])) ? '' : `?${PLACES.map(p => `${p.slot}=${cityCode(p)}`).join('&')}`;
  try { history.replaceState(null, '', location.pathname + query); } catch {}   // refused when opened as a file
}
// The places in a link, with the saved ones standing in for any it leaves out.
async function startingPlaces() {
  const saved = load('places') || DEFAULTS, params = new URLSearchParams(location.search);
  return Promise.all(SLOTS.map(({ slot }, i) => {
    const code = params.get(slot);
    if (!code) return saved[i];
    const id = +code.match(/\d+$/)?.[0];
    if (!id) throw new Error('No place in that link');
    return [...saved, ...DEFAULTS, ...(load('recent') || [])].find(p => p.id === id) || lookUp(id);
  }));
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

async function start() {
  let cities, badLink = false;
  try { cities = await startingPlaces(); } catch { badLink = true; }
  if (!cities || same(...cities)) cities = load('places') || DEFAULTS;   // a link shows without replacing the saved places
  setPlaces(cities);
  showInAddress();
  if (badLink) showHint('Couldn’t open the places in that link, so here are your own.');
  else if (saver === null && !load('hintDone')) showHint(`${matchMedia('(hover: none)').matches ? 'Tap' : 'Click'} a clock for its readings`);
  draw();
  for (const p of PLACES) refresh(p);
  (function everyMinute() {                      // on the minute, so the hands and the key change together
    setTimeout(() => { draw(); everyMinute(); }, 60050 - Date.now() % 60000);
  })();
}
start();
