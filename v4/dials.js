// Draws the dials, with a hand for each place in places.js. Every angle is in degrees clockwise from 12 o'clock.
const rad = d => d * Math.PI / 180;
const pt = (a, r) => [r * Math.sin(rad(a)), -r * Math.cos(rad(a))].map(n => +n.toFixed(2));
const range = (from, to, step = 1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

// Arc from angle a to b. Clockwise unless b < a.
const arc = (a, b, r) =>
  `M${pt(a, r)} A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${pt(b, r)}`;

// Something for each place: f(place, whether it's the first).
const each = f => PLACES.map((p, i) => f(p, i === 0)).join('');
const PALE = '#fbf3e2';
// A lettered disc on a hand, r from the hub. script.js keeps the letters upright.
const badge = (p, r, size = 13) => `<g transform="translate(0 ${-r})"><g class="upright">
  <circle r="${size}" fill="${p.color}" stroke="${PALE}" stroke-width="2.5"/>
  <text y="${size * .36}" text-anchor="middle" font-size="${size}" font-weight="700" fill="#fff" data-short="${p.slot}"></text></g></g>`;
// Every dial but the moon is laid out alike: the scale round the rim, then a ring for the first place
// and the centre for the second, each with its own marker that never leaves its area.
const wells = (outer, inner) => `<circle r="${outer}" fill-opacity=".07"/><circle r="${inner}" fill-opacity=".08" stroke="${PALE}" stroke-width="3.5"/>`;
const needle = (p, from, to, at, size = 13) => `<path d="M-5.5 ${-from} V${16 - to} L0 ${-to} L5.5 ${16 - to} V${-from}Z"
  fill="${p.color}" stroke="${PALE}" stroke-width="2.5" stroke-linejoin="round"/>${badge(p, at, size)}`;
// The markers for a dial: name-outer in the ring, and name-inner from the hub to the inner edge.
const markers = (name, outer, inner, unknown = ' unknown') => each((p, first) => `<g class="hand${unknown}" id="${name}-${p.slot}">${
  first ? needle(p, inner + 5, outer - 1, (outer + inner) / 2 - 3) : needle(p, -14, inner - 7, inner * .6, 12)}</g>`);
const spot = (p, name, r) => `<g class="hand unknown" id="${name}-${p.slot}"><circle cy="${-r}" r="5" fill="${p.color}" stroke="${PALE}" stroke-width="1.5"/></g>`;
const innerTicks = (angles, r, color) => angles.map(a => `<path transform="rotate(${a})" d="M0 ${-r} v8" stroke="${color}" stroke-width="1.8"/>`).join('');
const hub = `<circle r="10" fill="#8d6530"/><circle r="6.5" fill="#efdcbc"/>`;

let pathId = 0;
function curvedText(html, a, b, r, attrs) {
  const id = `curve${pathId++}`;
  return `<path id="${id}" d="${arc(a, b, r)}" fill="none"/>
    <text text-anchor="middle" ${attrs}><textPath href="#${id}" startOffset="50%">${html}</textPath></text>`;
}
function arrowHead(a, r, size, dir = 1) {
  const [x, y] = pt(a, r);
  return `<path transform="translate(${x} ${y}) rotate(${dir > 0 ? a : a + 180})"
    d="M${size} 0 L${-size * .7} ${-size * .7} V${size * .7}Z" stroke="none"/>`;
}
const waves = (a, r, rows) => {
  const [x, y] = pt(a, r);
  return `<g transform="translate(${x} ${y})" fill="none" stroke="#cfd8d2" stroke-width="1.1" opacity=".75">${
    range(0, rows - 1).map(i => `<path d="M-10 ${i * 4.5 - rows * 2} q2.5 -3 5 0 t5 0 t5 0 t5 0"/>`).join('')}</g>`;
};

// Moon icon for an elongation of 0 (new) to 360 degrees.
function moonIcon(elong, R) {
  if (elong % 360 === 0) return `<circle r="${R}" fill="none" stroke="#f2f3ee" stroke-width="1.8"/>`;
  const waning = elong > 180, e = waning ? 360 - elong : elong;
  const rx = Math.abs(Math.cos(rad(e))) * R;
  return `<path ${waning ? 'transform="scale(-1 1)"' : ''} fill="#f2f3ee"
    d="M0 ${-R} A${R} ${R} 0 0 1 0 ${R} A${rx.toFixed(2)} ${R} 0 0 ${e < 90 ? 0 : 1} 0 ${-R}Z"/>`;
}

// Wooden case, dial face, then glass over everything passed as `inner`.
function clock({ id, R, r, face, inner, base = '' }) {
  const grain = range(0, 8).map(i => {
    const g = r + 9 + (R - r - 10) * i / 8;
    return `<circle r="${g}" fill="none" stroke="${i % 3 ? '#8f5d2c' : '#f6d3a0'}" stroke-width="${i % 2 ? .8 : 1.4}" opacity="${i % 3 ? .22 : .35}"/>`;
  }).join('');
  return `<g id="${id}" class="clock" role="button" tabindex="0" aria-haspopup="dialog" aria-expanded="false" aria-label="${id[0].toUpperCase() + id.slice(1)} clock">
    <circle class="halo" r="${R + 7}"/>
    <circle pointer-events="none" r="${R}" cx="16" cy="22" fill="#4b4038" opacity=".42" filter="url(#soft)"/>
    <circle class="case" r="${R}" fill="url(#oak)"/>${grain}
    ${base}
    <circle r="${R - .8}" fill="none" stroke="#7d5128" stroke-opacity=".45" stroke-width="1.6"/>
    <circle r="${r + 8}" fill="url(#wallInside)"/>
    <circle r="${r}" fill="url(#${face})"/>
    ${inner}
    <circle r="${r}" fill="url(#edge)"/>
    <circle r="${r}" fill="url(#glass)"/>
  </g>`;
}

const defs = `<defs>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="17"/></filter>
  <filter id="handShadow" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="4" dy="6" stdDeviation="3" flood-color="#000" flood-opacity=".35"/></filter>
  <linearGradient id="oak" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e2b172"/><stop offset=".35" stop-color="#d09a5b"/><stop offset=".7" stop-color="#c58d50"/><stop offset="1" stop-color="#dcae72"/></linearGradient>
  <linearGradient id="wallInside" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8f8a82"/><stop offset=".5" stop-color="#c9c2b6"/><stop offset="1" stop-color="#f1e9dc"/></linearGradient>
  <radialGradient id="green" cx=".4" cy=".3" r=".85"><stop stop-color="#24403b"/><stop offset="1" stop-color="#172b28"/></radialGradient>
  <radialGradient id="navy" cx=".55" cy=".2" r=".95"><stop stop-color="#3d557e"/><stop offset=".5" stop-color="#2a3e62"/><stop offset="1" stop-color="#1c2943"/></radialGradient>
  <radialGradient id="white" cx=".5" cy=".4" r=".75"><stop stop-color="#faf6f4"/><stop offset="1" stop-color="#eee5e0"/></radialGradient>
  <radialGradient id="oat" cx=".45" cy=".3" r=".85"><stop stop-color="#efe3cb"/><stop offset="1" stop-color="#dcc9a4"/></radialGradient>
  <radialGradient id="ochre" cx=".45" cy=".3" r=".85"><stop stop-color="#dba544"/><stop offset="1" stop-color="#bd8428"/></radialGradient>
  <radialGradient id="sky" cx=".45" cy=".3" r=".85"><stop stop-color="#c6dade"/><stop offset="1" stop-color="#9dbac3"/></radialGradient>
  <radialGradient id="rust" cx=".45" cy=".3" r=".85"><stop stop-color="#b5644a"/><stop offset="1" stop-color="#87402f"/></radialGradient>
  <linearGradient id="sea" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="380"><stop stop-color="#2f7d92"/><stop offset="1" stop-color="#153f5f"/></linearGradient>
  <clipPath id="tideFace-outer"><circle r="302"/></clipPath><clipPath id="tideFace-inner"><circle r="118"/></clipPath>
  <radialGradient id="edge"><stop offset=".9" stop-opacity="0"/><stop offset="1" stop-opacity=".2"/></radialGradient>
  <linearGradient id="glass" x1=".1" y1="0" x2=".8" y2="1"><stop stop-color="#fff" stop-opacity=".13"/><stop offset=".38" stop-color="#fff" stop-opacity=".05"/><stop offset=".385" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>`;

/* Moon: full at the top, waning down the right, new at the bottom, waxing up the left.
   Icons are nudged 12 degrees towards the quarters so crescents and gibbous moons read clearly. */
const moonDial = `
  <g fill="#f2f3ee" text-anchor="middle" font-size="21" letter-spacing=".6">
    <text y="-188" font-weight="700">FULL</text><text y="-163" font-weight="400">MOON</text>
  </g>
  ${range(0, 330, 30).filter(e => e !== 180).map(e =>
    `<g transform="translate(${pt(180 + e, 196)})">${moonIcon(e + 12 * Math.sign(Math.sin(rad(2 * e)).toFixed(6)), 15)}</g>`).join('')}
  ${waves(19, 158, 3)}${waves(82, 166, 1)}${waves(199, 158, 3)}${waves(262, 166, 1)}
  <g fill="none" stroke="#dfe5df" stroke-width="1.3">
    <path d="${arc(35, 63, 98)}"/><path d="${arc(117, 148, 98)}"/>
    <path d="${arc(213, 243, 98)}"/><path d="${arc(297, 328, 98)}"/>
  </g>
  <g fill="#dfe5df">${arrowHead(149, 98, 5)}${arrowHead(329, 98, 5)}
    ${curvedText('WANING MOON', 50, 130, 95, 'font-size="9" font-weight="600" letter-spacing=".5"')}
    ${curvedText('WAXING MOON', 230, 310, 95, 'font-size="9" font-weight="600" letter-spacing=".5"')}
  </g>
  <g filter="url(#handShadow)"><g class="hand" id="moonHand">
    <rect x="-17" y="-34" width="34" height="62" rx="17" fill="#1b322e"/>
    <rect x="-6" y="-174" width="12" height="146" rx="6" fill="#f4f3ee"/>
    <g transform="translate(0 13) rotate(-90)">${moonIcon(50, 8)}</g>
  </g></g>`;

/* Tide: each hour is 1/6.21 of a half turn, counted back from the next high or low. */
const HOUR = 180 / 6.2103;
const tideNumbers = range(1, 5).flatMap(h => [360 - h * HOUR, 180 - h * HOUR].map(a => {
  const [dx, dy] = pt(a, 252), [tx, ty] = pt(a, 226);
  return `<circle cx="${dx}" cy="${dy}" r="2.8"/><text x="${tx}" y="${ty + 7}" text-anchor="middle">${h}</text>`;
})).join('');
const kayak = `
  <g transform="translate(160 62) rotate(24) scale(.62)">
    <path d="M0 -54 C13 -50 17 -28 16 0 C16 26 13 44 8 50 Q0 55 -8 50 C-13 44 -16 26 -16 0 C-17 -28 -13 -50 0 -54Z" fill="#eda78c"/>
    <path d="M0 -47 C8 -44 11 -28 10 -14 Q0 -4 -10 -14 C-11 -28 -8 -44 0 -47Z" fill="#f8d9c8"/>
    <path d="M-7 4 V43 M0 6 V46 M7 4 V43" stroke="#c97661" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M-29 -34 L29 -12" stroke="#f8d9c8" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="-31" cy="-35" rx="8" ry="3.4" transform="rotate(21 -31 -35)" fill="#eda78c"/>
    <ellipse cx="31" cy="-11" rx="8" ry="3.4" transform="rotate(21 31 -11)" fill="#eda78c"/>
    <path d="M-9 -16 Q-11 -26 0 -27 Q11 -26 9 -14 Q0 -8 -9 -16Z" fill="#22324f"/><circle cy="-22" r="5.6" fill="#7a4436"/>
  </g>`;
// The first place's water fills the ring and the second's a porthole in the middle, each between its own lowest and highest marks for today.
const TIDE_MARKS = { outer: 165, inner: 62 };
const tideWater = p => `<g clip-path="url(#tideFace-${p.slot})"><g class="water" id="water-${p.slot}">
    <path d="M-400 0 ${'q20 -9 40 0 t40 0 '.repeat(10)}V700 H-400Z" fill="url(#sea)"/>
    <path d="M-400 0 ${'q20 -9 40 0 t40 0 '.repeat(10)}" fill="none" stroke="#d9eef0" stroke-opacity=".7" stroke-width="1.8"/>
  </g></g>`;
const tideRange = (p, half, x, below) => { const m = TIDE_MARKS[p.slot]; return `<g class="tideRange" id="tideRange-${p.slot}" fill="#e8e4df" font-size="13" font-weight="500" text-anchor="middle">
    <path d="M${-half} ${-m} H${half} M${-half} ${m} H${half}" stroke="#e8e4df" stroke-opacity=".55" stroke-width="1.2" stroke-dasharray="2 6" stroke-linecap="round"/>
    <text id="tideMax-${p.slot}" x="${x}" y="${-m - 7}"></text><text id="tideMin-${p.slot}" x="${x}" y="${m + below}"></text>
  </g>`; };
const [RING, CENTRE] = PLACES;
const tideDial = `
  ${tideWater(RING)}${tideRange(RING, 250, -187, 19)}
  ${kayak}
  <circle r="118" fill="url(#navy)"/>${tideWater(CENTRE)}${tideRange(CENTRE, 98, 0, 17)}
  <circle r="118" fill="none" stroke="${PALE}" stroke-width="3.5"/>
  ${range(1, 5).flatMap(h => [360 - h * HOUR, 180 - h * HOUR]).map(a => { const [x, y] = pt(a, 107); return `<circle cx="${x}" cy="${y}" r="2" fill="#e8e4df"/>`; }).join('')}
  <g text-anchor="middle" fill="#fff" font-weight="600"><text id="coastName-outer" y="-136"></text><text id="coastName-inner" y="38"></text></g>
  <g fill="#e8e4df">
    ${curvedText('<tspan font-weight="700">HIGH</tspan> TIDE', -40, 40, 256, 'font-size="25" letter-spacing="2.4"')}
    ${curvedText('<tspan font-weight="700">LOW</tspan> TIDE', 220, 140, 268, 'font-size="25" letter-spacing="2.4"')}
    <g font-size="20">${tideNumbers}</g>
    ${curvedText('HOURS UNTIL HIGH WATER', 230, 310, 274, 'font-size="12.5" font-weight="500" letter-spacing="1.5"')}
    ${curvedText('HOURS UNTIL LOW WATER', 50, 130, 274, 'font-size="12.5" font-weight="500" letter-spacing="1.5"')}
    ${arrowHead(306, 278, 5)}${arrowHead(126, 278, 5)}
  </g>
  <g fill="none" stroke="#e8e4df" stroke-width="1.3"><path d="${arc(298, 305, 278)}"/><path d="${arc(118, 125, 278)}"/></g>
  <g filter="url(#handShadow)">${markers('tideHand', 208, 118)}${hub}</g>`;

/* Barometer: 1012 hPa is straight up, and 10 hPa is 26.4 degrees. The small dots are this time yesterday. */
const pressureAngle = hPa => (Math.min(1056, Math.max(964, hPa)) - 1012) * 2.64;
const INK = '#3b3433';
const cloud = 'M-17 11 H15 A8 8 0 0 0 17 -4 A10 10 0 0 0 3 -11 A12 12 0 0 0 -13 -4 A7.6 7.6 0 0 0 -17 11Z';
const pressureDial = `
  ${wells(138, 80)}${innerTicks(range(970, 1050, 10).map(pressureAngle), 77, INK)}
  <g fill="${INK}" font-size="12.5" text-anchor="middle">
    ${range(970, 1050, 10).map(p => `<g transform="rotate(${pressureAngle(p)})"><text y="-146">${p}</text></g>`).join('')}
    ${range(965, 1055, 5).map(p => { const [x, y] = pt(pressureAngle(p), 165); return `<circle cx="${x}" cy="${y}" r="${p % 10 ? .8 : 1.4}"/>`; }).join('')}
    <text y="168" font-size="14">hPa</text>
    ${curvedText('IMPROVEMENT', 35, 98, 182, 'font-size="14.5" letter-spacing="1.3"')}
    ${curvedText('DETERIORATION', 262, 325, 182, 'font-size="14.5" letter-spacing="1.3"')}
    ${arrowHead(105, 187, 5)}${arrowHead(255, 187, 5, -1)}
  </g>
  <g fill="none" stroke="${INK}" stroke-width="1.3">
    <path d="${arc(10, 39, 187)}"/><path d="${arc(321, 350, 187)}"/><path d="${arc(94, 104, 187)}"/><path d="${arc(256, 266, 187)}"/>
    <g stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
      <path d="${cloud}" transform="translate(0 -187)"/>
      <g transform="translate(${pt(243, 187)})"><path d="${cloud}" transform="translate(0 -5)"/>
        <path d="M-9 10 l-5 8 h6 l-4 9 M2 11 h13 M0 16 h9 M4 21 h10"/></g>
      <g transform="translate(${pt(117, 187)})"><circle r="11"/>${range(0, 345, 15).map(a =>
        `<path d="M${pt(a, 16)} L${pt(a, a % 30 ? 19 : 22)}"/>`).join('')}</g>
    </g>
  </g>
  <g filter="url(#handShadow)">
    ${spot(RING, 'earlierHand', 130)}${spot(CENTRE, 'earlierHand', 64)}
    ${markers('pressureHand', 138, 80)}${hub}
  </g>`;

const navyBase = `<path d="${arc(122, 238, (271 + 253) / 2)}" fill="none" stroke="#20253a" stroke-width="18"/>`;

/* Sun: a 24-hour dial with midday at the top and a ring of daylight for each place, in its own local time.
   script.js shades the rings, puts each sun symbol at the sun's highest point and draws the UV bands. */
const dayAngle = seconds => seconds / 240 + 180;
const SUN_INK = '#3d2a12';
const RINGS = { outer: { r: 172, mid: 135, uv: 160.5 }, inner: { r: 118, mid: 79, uv: 105.5 } };
const sunDial = `
  ${each(({ slot }) => { const { r, mid } = RINGS[slot]; return `
  <circle r="${r}" fill="#2c2944"/>
  <path id="duskOuter-${slot}" fill="#5a4560"/><path id="duskInner-${slot}" fill="#a8604f"/><path id="daylight-${slot}" fill="#efbd55"/>
  <circle r="${r}" fill="none" stroke="${slot === 'inner' ? PALE : SUN_INK}" stroke-opacity="${slot === 'inner' ? .9 : .5}" stroke-width="${slot === 'inner' ? 3 : 1.2}"/>
  <g class="mark" id="dayMark-${slot}" transform="translate(0 ${-mid})" fill="none" stroke="${SUN_INK}" stroke-width="1.7" stroke-linecap="round">
    <circle r="7.5"/>${range(0, 330, 30).map(a => `<path d="M${pt(a, 11.5)} L${pt(a, 15)}"/>`).join('')}</g>
  <g class="uv" id="uv-${slot}" fill="none"></g>`; })}
  <g transform="translate(0 145)"><circle r="12" fill="#f2f3ee" fill-opacity=".07" stroke="#f2f3ee" stroke-opacity=".4"/><g id="nightMoon"></g></g>
  <g fill="${SUN_INK}">
    ${range(0, 23).map(h => { const [x, y] = pt(dayAngle(h * 3600), 183); return `<circle cx="${x}" cy="${y}" r="${h % 2 ? 1.3 : 2.4}"/>`; }).join('')}
    ${range(2, 22, 2).filter(h => h !== 12).map(h => { const [x, y] = pt(dayAngle(h * 3600), 209); return `<text x="${x}" y="${y + 6.5}" text-anchor="middle" font-size="18">${h}</text>`; }).join('')}
    ${curvedText('<tspan font-weight="700">MID</tspan>DAY', -40, 40, 203, 'font-size="21" letter-spacing="2"')}
    ${curvedText('<tspan font-weight="700">MID</tspan>NIGHT', 220, 140, 217, 'font-size="21" letter-spacing="2"')}
  </g>
  <g filter="url(#handShadow)">${markers('sunHand', 172, 118, '')}${hub}</g>`;

/* Wind: the arrows point to where the wind comes from, with its Beaufort force opposite. */
const WIND_INK = '#22344a';
const windMarker = (p, tip, at, size) => `<g class="hand unknown" id="windHand-${p.slot}">
  ${p === CENTRE ? `<path d="M0 ${-at} V${at}" stroke="${PALE}" stroke-width="10"/><path d="M0 ${-at} V${at}" stroke="${p.color}" stroke-width="5"/>` : ''}
  <path d="M0 ${-tip} L17 ${34 - tip} L6 ${29 - tip} V${14 - at} H-6 V${29 - tip} L-17 ${34 - tip}Z" fill="${p.color}" stroke="${PALE}" stroke-width="2.5" stroke-linejoin="round"/>
  ${badge(p, at, size)}
  <g transform="translate(0 ${at})"><g class="upright"><circle r="${size + 3}" fill="${PALE}" stroke="${p.color}" stroke-width="2.5"/>
    <text id="force-${p.slot}" y="${size * .4}" text-anchor="middle" font-size="${size + 1}" font-weight="700" fill="${p.color}"></text></g></g></g>`;
const windDial = `
  ${wells(166, 98)}${innerTicks(range(0, 315, 45), 95, WIND_INK)}
  <g fill="${WIND_INK}" text-anchor="middle">
    ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((name, i) => {
      const [x, y] = pt(i * 45, 201), size = i % 2 ? 17 : 27;
      return `<text x="${x}" y="${y + size * .36}" font-size="${size}" font-weight="${i % 2 ? 400 : 700}">${name}</text>`;
    }).join('')}
    ${range(0, 350, 10).map(a => { const [x, y] = pt(a, 227); return `<circle cx="${x}" cy="${y}" r="${a % 30 ? 1.2 : 2.4}"/>`; }).join('')}
    ${curvedText('WIND FROM', -30, 30, 172, 'font-size="10.5" font-weight="600" letter-spacing="1.6"')}
  </g>
  <g filter="url(#handShadow)">
    ${windMarker(RING, 164, 118, 13)}${windMarker(CENTRE, 90, 45, 12)}
  </g>`;

/* Temperature: 10 °C is straight up and each degree is 4.5 degrees round. The dots are this time yesterday,
   and the shaded areas are the usual low to high for the time of year. */
const tempAngle = celsius => (Math.min(42, Math.max(-22, celsius)) - 10) * 4.5;
const CREAM = '#f8eadc';
const tempDial = `
  ${wells(164, 98)}
  ${[[RING, 131, 66], [CENTRE, 49, 98]].map(([p, r, width]) => `<circle class="typical" id="typical-${p.slot}" r="${r}" fill="none" stroke="${p.tint}" stroke-width="${width}" pathLength="360"/>`).join('')}
  <circle r="98" fill="none" stroke="${PALE}" stroke-width="3.5"/>${innerTicks(range(-20, 40, 10).map(tempAngle), 95, CREAM)}
  <g fill="${CREAM}">
    ${range(-20, 40, 2).map(t => { const [x, y] = pt(tempAngle(t), 217); return `<circle cx="${x}" cy="${y}" r="${t % 10 ? 1.3 : 2.8}"/>`; }).join('')}
    ${range(-20, 40, 10).map(t => { const [x, y] = pt(tempAngle(t), 188); return `<text x="${x}" y="${y + 8}" text-anchor="middle" font-size="22">${t < 0 ? '−' + -t : t}</text>`; }).join('')}
    <text y="207" text-anchor="middle" font-size="25" letter-spacing="1"><tspan font-weight="700">°C</tspan></text>
  </g>
  <g fill="none" stroke="${CREAM}" stroke-width="1.3" stroke-linecap="round">
    <g transform="translate(${pt(202, 194)})" stroke-width="1.8">${range(0, 300, 60).map(a =>
      `<path transform="rotate(${a})" d="M0 0 V-17 M-4.5 -15 L0 -10.5 L4.5 -15"/>`).join('')}</g>
    <g transform="translate(${pt(158, 194)})" stroke-width="1.8"><circle r="8.5"/>${range(0, 330, 30).map(a =>
      `<path d="M${pt(a, 13)} L${pt(a, 17)}"/>`).join('')}</g>
  </g>
  <g filter="url(#handShadow)">
    ${spot(RING, 'tempEarlierHand', 155)}${spot(CENTRE, 'tempEarlierHand', 80)}
    ${markers('tempHand', 164, 98)}${hub}
  </g>`;

/* Time: an ordinary 12-hour face. The places share the minute and second hands,
   unless they aren't whole hours apart: then the centre gets a minute hand of its own and both take their place's colour. */
// The first place colours the whole face and the second the centre, by whether it's day, dusk, evening or night there.
// The colours are the sun dial's. Each also has a window with its date and AM or PM.
const TIME_AREAS = { outer: { r: 243, window: 128 }, inner: { r: 98, window: 54 } };
const timeArea = p => { const { r } = TIME_AREAS[p.slot]; return `<g id="timeArea-${p.slot}">
    <circle class="shade" r="${r}"/>
    ${p === CENTRE ? `<circle r="${r}" fill="none" stroke="${PALE}" stroke-width="3.5"/><circle r="${r + 2}" fill="none" stroke="${INK}" stroke-opacity=".3"/>${innerTicks(range(0, 330, 30), 95, 'currentColor')}` : ''}
    <g class="dateWindow" id="dateWindow-${p.slot}"><rect x="-43" y="-12.5" width="86" height="25" rx="4"/><text id="dateShort-${p.slot}" y="4.8" text-anchor="middle" font-size="13.5" font-weight="600"></text></g>
  </g>`; };
const timeDial = `
  ${timeArea(RING)}${timeArea(CENTRE)}
  <g fill="currentColor">
    ${range(0, 59).map(m => m % 5
      ? `<path transform="rotate(${m * 6})" d="M0 -229 V-221" stroke="currentColor" stroke-width="1.4"/>`
      : `<path transform="rotate(${m * 6})" d="M0 -229 V-213" stroke="currentColor" stroke-width="4.5"/>`).join('')}
    ${range(1, 12).map(h => { const [x, y] = pt(h * 30, 183); return `<text x="${x}" y="${y + 12}" text-anchor="middle" font-size="34" font-weight="500">${h}</text>`; }).join('')}
  </g>
  <g filter="url(#handShadow)">
    <g class="hand" id="minuteHand"><rect x="-4.5" y="-206" width="9" height="236" rx="4.5"/></g>
    <g class="hand" id="minuteHandInner"><rect x="-4" y="-182" width="8" height="206" rx="4" fill="${CENTRE.color}" stroke="${PALE}" stroke-width="1.5"/></g>
    ${markers('hourHand', 158, 98, '')}
  </g>
  <path id="secondHand" d="M-1.3 42 L-.8 -216 H.8 L1.3 42Z"/>${hub}`;

// In reading order, which is also the order for the Tab key.
document.getElementById('wall').innerHTML = defs +
  clock({ id: 'time', R: 270, r: 243, face: 'oat', inner: timeDial }) +
  clock({ id: 'sun', R: 275, r: 243, face: 'ochre', inner: sunDial }) +
  clock({ id: 'temperature', R: 262, r: 236, face: 'rust', inner: tempDial }) +
  clock({ id: 'tide', R: 332, r: 302, face: 'navy', inner: tideDial }) +
  clock({ id: 'wind', R: 262, r: 236, face: 'sky', inner: windDial }) +
  clock({ id: 'pressure', R: 271, r: 245, face: 'white', inner: pressureDial, base: navyBase }) +
  clock({ id: 'moon', R: 285, r: 250, face: 'green', inner: moonDial });

/* Where each clock hangs. Keep the wide and tall viewBox sizes in step with .stage in styles.css. */
const walls = {
  wide: { view: '0 15 2465 1290', time: [324, 320], sun: [895, 330], temperature: [1458, 315], tide: [2078, 370], wind: [610, 905], pressure: [1180, 960], moon: [1770, 970] },
  tall: { view: '255 135 1453 2320', time: [575, 437], sun: [1330, 552], temperature: [595, 994], tide: [1340, 1229], wind: [575, 1543], pressure: [1330, 1902], moon: [590, 2115] },
};
const tallScreen = matchMedia('(max-aspect-ratio: 1/1)');
function hang() {
  const { view, ...spots } = walls[tallScreen.matches ? 'tall' : 'wide'];
  document.getElementById('wall').setAttribute('viewBox', view);
  for (const [id, [x, y]] of Object.entries(spots)) document.getElementById(id).setAttribute('transform', `translate(${x} ${y})`);
}
tallScreen.addEventListener('change', hang);
hang();
