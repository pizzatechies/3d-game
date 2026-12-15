// Core constants and balance numbers for the city simulation.

export const N = 64; // map is N x N tiles

export const TER = { GRASS: 0, WATER: 1, SAND: 2 };
export const T = { EMPTY: 0, ROAD: 1, ZONE: 2, SVC: 3 };
export const Z = { NONE: 0, R: 1, C: 2, I: 3 };
export const S = { NONE: 0, COAL: 1, WIND: 2, PARK: 3, SCHOOL: 4, CAPITOL: 5 };

export const ZONE_NAME = { 1: 'Residential', 2: 'Commercial', 3: 'Industrial' };

// Per building level (index 0 = empty lot).
export const ZONE_STATS = {
  [Z.R]: { pop: [0, 6, 22, 64], jobs: [0, 0, 0, 0], power: [0, 1, 3, 7], smog: [0, 0, 0, 0] },
  [Z.C]: { pop: [0, 0, 0, 0], jobs: [0, 4, 14, 40], power: [0, 2, 5, 11], smog: [0, 0, 1, 2] },
  [Z.I]: { pop: [0, 0, 0, 0], jobs: [0, 8, 18, 32], power: [0, 4, 8, 13], smog: [0, 14, 22, 30] },
};

export const SERVICES = {
  [S.COAL]: { key: 'coal', name: 'Coal power plant', size: 2, cost: 3000, upkeep: 90, power: 900, smog: 70 },
  [S.WIND]: { key: 'wind', name: 'Wind turbine', size: 1, cost: 600, upkeep: 12, power: 90, smog: 0 },
  [S.PARK]: { key: 'park', name: 'Park', size: 1, cost: 150, upkeep: 4, power: 0, smog: 0, radius: 5, bonus: 24 },
  [S.SCHOOL]: { key: 'school', name: 'School', size: 2, cost: 1800, upkeep: 45, power: 0, smog: 0, radius: 9, bonus: 16 },
  [S.CAPITOL]: { key: 'capitol', name: 'Capitol', size: 3, cost: 6000, upkeep: 80, power: 0, smog: 0, radius: 12, bonus: 30 },
};

export const COST = {
  road: 10,
  bridge: 45,
  zone: 10,
  bulldoze: 5,
  tree: 2,
  roadUpkeep: 0.25, // per road tile per month
  bridgeUpkeep: 1,
};

// ---------- upgrades ----------
// Bought with the Upgrade tool, or from the panel that opens when you tap
// something with Inspect. Tier 0 is a thing as it was first built.
// A road's reach is how far from it zones count as having road access; its
// value is the land value it adds next to it; fumes scales its traffic smog.
export const ROAD_TIERS = [
  { name: 'Street', cost: 0, bridgeCost: 0, upkeep: 0.25, bridgeUpkeep: 1, reach: 3, value: 0, fumes: 1, speed: 1 },
  { name: 'Avenue', cost: 40, bridgeCost: 110, upkeep: 0.6, bridgeUpkeep: 1.6, reach: 4, value: 5, fumes: 0.7, speed: 1.25,
    blurb: 'Street trees and a lamp on every block.' },
  { name: 'Boulevard', cost: 90, bridgeCost: 240, upkeep: 1.1, bridgeUpkeep: 2.4, reach: 5, value: 10, fumes: 0.45, speed: 1.5,
    blurb: 'A planted median, double rows of trees and lamps.' },
];

// Each service has two upgrades; their numbers replace the service's own.
export const SVC_UPGRADES = {
  [S.COAL]: [
    { title: 'Twin boilers', cost: 2400, upkeep: 120, power: 1300, smog: 66, blurb: 'A second boiler and chimney.' },
    { title: 'Clean-coal scrubbers', cost: 4200, upkeep: 150, power: 1700, smog: 40, blurb: 'Scrubbers take most of the soot out of the smoke.' },
  ],
  [S.WIND]: [
    { title: 'Taller tower', cost: 450, upkeep: 15, power: 130, blurb: 'Higher up, where the wind is stronger.' },
    { title: 'Giant rotor', cost: 800, upkeep: 19, power: 180, blurb: 'Longer blades catch more wind.' },
  ],
  [S.PARK]: [
    { title: 'Playground', cost: 200, upkeep: 6, radius: 6, bonus: 30, blurb: 'Swings, a slide and a sandpit.' },
    { title: 'Fountain garden', cost: 450, upkeep: 9, radius: 7, bonus: 36, blurb: 'A grand fountain, a bandstand and more trees.' },
  ],
  [S.SCHOOL]: [
    { title: 'New storey', cost: 1500, upkeep: 60, radius: 11, bonus: 21, blurb: 'More classrooms on a second floor.' },
    { title: 'High school campus', cost: 2800, upkeep: 80, radius: 13, bonus: 26, blurb: 'A running track and solar roof.' },
  ],
  [S.CAPITOL]: [
    { title: 'Grand plaza', cost: 4000, upkeep: 100, radius: 14, bonus: 36, approval: 7, blurb: 'Flags, fountains and a ceremonial square.' },
    { title: 'Golden dome', cost: 7000, upkeep: 125, radius: 16, bonus: 42, approval: 9, blurb: 'A gilded dome seen from across the country.' },
  ],
};
SERVICES[S.CAPITOL].approval = 5;
// SVC_TIERS[service][tier]: the service's numbers at that tier
export const SVC_TIERS = Object.fromEntries(Object.entries(SERVICES).map(([s, def]) =>
  [s, [def, ...SVC_UPGRADES[s].map((u) => ({ ...def, ...u }))]]));
export const MAX_TIER = 2;

// Paying to build a zone up one level, by the level it goes to. A level
// bought this way is kept when demand or land value dip (not without power
// or a road).
export const ZONE_UP_COST = {
  [Z.R]: [0, 120, 650, 2200],
  [Z.C]: [0, 150, 850, 2800],
  [Z.I]: [0, 150, 750, 2400],
};

export const TICKS_PER_MONTH = 12;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const RANKS = [
  [0, 'Empty land'],
  [1, 'Settlement'],
  [100, 'Hamlet'],
  [500, 'Village'],
  [1500, 'Town'],
  [5000, 'City'],
  [15000, 'Capital'],
  [40000, 'Metropolis'],
];

export const TOOLS = [
  { id: 'inspect', name: 'Inspect', key: '1', hint: 'Tap anything to see how it is doing, and to upgrade it. Drag to move the camera.' },
  { id: 'road', name: 'Road', key: '2', cost: COST.road, hint: 'Drag to lay a road. Roads carry power and let zones grow. Bridges cost $45 a tile.' },
  { id: 'res', name: 'Homes', key: '3', cost: COST.zone, zone: Z.R, hint: 'Drag a rectangle of residential zone within 3 tiles of a road.' },
  { id: 'com', name: 'Shops', key: '4', cost: COST.zone, zone: Z.C, hint: 'Commercial zones need shoppers: they grow once people live nearby.' },
  { id: 'ind', name: 'Industry', key: '5', cost: COST.zone, zone: Z.I, hint: 'Industry gives jobs but pollutes. Keep it away from homes.' },
  { id: 'coal', name: 'Coal plant', key: '6', svc: S.COAL, cost: SERVICES[S.COAL].cost, hint: 'Cheap, strong power (900 MW) but heavy pollution. Connect it with a road.' },
  { id: 'wind', name: 'Wind', key: '7', svc: S.WIND, cost: SERVICES[S.WIND].cost, hint: 'Clean power, 90 MW each. Connect it with a road.' },
  { id: 'park', name: 'Park', key: '8', svc: S.PARK, cost: SERVICES[S.PARK].cost, hint: 'Parks raise land value around them so homes and shops grow taller.' },
  { id: 'school', name: 'School', key: '9', svc: S.SCHOOL, cost: SERVICES[S.SCHOOL].cost, hint: 'Schools raise land value for homes in a wide radius.' },
  { id: 'capitol', name: 'Capitol', key: 'c', svc: S.CAPITOL, cost: SERVICES[S.CAPITOL].cost, locked: 'president', hint: 'The seat of your presidency. Raises land value across a huge area and lifts approval.' },
  { id: 'upgrade', name: 'Upgrade', key: 'u', hint: 'Tap a road or building to upgrade it. Drag along a street to upgrade all of it.' },
  { id: 'bulldoze', name: 'Bulldoze', key: '0', cost: COST.bulldoze, hint: 'Drag to clear anything. Trees cost $2, everything else $5 a tile.' },
];
