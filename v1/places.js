// The two places on every dial. The first has the longer hands and the outer ring, so both show when hands line up.
const PLACES = [
  { code: 'skerries', short: 'S', name: 'Skerries', color: '#235d92', tint: '#9ccbee', lat: 53.581, lon: -6.107, tz: 'Europe/Dublin' },
  {
    code: 'la', short: 'LA', name: 'Los Angeles', color: '#d0452b', tint: '#ffb894', lat: 34.05223, lon: -118.24368, tz: 'America/Los_Angeles',
    coast: { name: 'Santa Monica', lat: 34.01949, lon: -118.49138, km: 23 },   // the city itself has no tide data
  },
];
