// Every dial shows two places: the first in the outer ring, the second in the centre.
const SLOTS = [
  { slot: 'outer', where: 'Outer ring', color: '#235d92', tint: '#9ccbee' },
  { slot: 'inner', where: 'Centre', color: '#d0452b', tint: '#ffb894' },
];
const DEFAULTS = [
  { id: 2961461, name: 'Skerries', detail: 'Leinster, Ireland', lat: 53.581, lon: -6.107, tz: 'Europe/Dublin' },
  { id: 5368361, name: 'Los Angeles', detail: 'California, United States', lat: 34.05223, lon: -118.24368, tz: 'America/Los_Angeles' },
];
let PLACES = DEFAULTS.map((city, i) => ({ ...city, ...SLOTS[i] }));
