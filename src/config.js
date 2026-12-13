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
  [S.PARK]: { key: 'park', name: 'Park', size: 1, cost: 150, upkeep: 4, power: 0, smog: 0 },
  [S.SCHOOL]: { key: 'school', name: 'School', size: 2, cost: 1800, upkeep: 45, power: 0, smog: 0 },
  [S.CAPITOL]: { key: 'capitol', name: 'Capitol', size: 3, cost: 6000, upkeep: 80, power: 0, smog: 0 },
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
  { id: 'inspect', name: 'Inspect', key: '1', hint: 'Click a tile to see what is going on. Drag to move the camera.' },
  { id: 'road', name: 'Road', key: '2', cost: COST.road, hint: 'Drag to lay a road. Roads carry power and let zones grow. Bridges cost $45 a tile.' },
  { id: 'res', name: 'Homes', key: '3', cost: COST.zone, zone: Z.R, hint: 'Drag a rectangle of residential zone within 3 tiles of a road.' },
  { id: 'com', name: 'Shops', key: '4', cost: COST.zone, zone: Z.C, hint: 'Commercial zones need shoppers: they grow once people live nearby.' },
  { id: 'ind', name: 'Industry', key: '5', cost: COST.zone, zone: Z.I, hint: 'Industry gives jobs but pollutes. Keep it away from homes.' },
  { id: 'coal', name: 'Coal plant', key: '6', svc: S.COAL, cost: SERVICES[S.COAL].cost, hint: 'Cheap, strong power (900 MW) but heavy pollution. Connect it with a road.' },
  { id: 'wind', name: 'Wind', key: '7', svc: S.WIND, cost: SERVICES[S.WIND].cost, hint: 'Clean power, 90 MW each. Connect it with a road.' },
  { id: 'park', name: 'Park', key: '8', svc: S.PARK, cost: SERVICES[S.PARK].cost, hint: 'Parks raise land value around them so homes and shops grow taller.' },
  { id: 'school', name: 'School', key: '9', svc: S.SCHOOL, cost: SERVICES[S.SCHOOL].cost, hint: 'Schools raise land value for homes in a wide radius.' },
  { id: 'capitol', name: 'Capitol', key: 'c', svc: S.CAPITOL, cost: SERVICES[S.CAPITOL].cost, locked: 'president', hint: 'The seat of your presidency. Raises land value across a huge area and lifts approval.' },
  { id: 'bulldoze', name: 'Bulldoze', key: '0', cost: COST.bulldoze, hint: 'Drag to clear anything. Trees cost $2, everything else $5 a tile.' },
];
