// Random names for towns, politicians and region codes.
const FIRST = ['Alex', 'Sam', 'Jordan', 'Riley', 'Morgan', 'Casey', 'Avery', 'Quinn', 'Rowan', 'Harper', 'Dana', 'Jesse', 'Kai', 'Noor', 'Amara', 'Mateo', 'Priya', 'Tomas', 'Ines', 'Kofi', 'Lena', 'Yuki', 'Omar', 'Sofia', 'Malik', 'Elena', 'Ravi', 'Zara', 'Hugo', 'Mina'];
const LAST = ['Rivera', 'Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Haddad', 'Novak', 'Castillo', 'Mensah', 'Kowalski', 'Bennett', 'Duarte', 'Reyes', 'Fischer', 'Nakamura', 'Osei', 'Petrov', 'Ahmed', 'Silva', 'Brennan', 'Ward', 'Iyer', 'Sato', 'Kim', 'Adeyemi', 'Larsen'];
const TOWN_A = ['Brook', 'Ash', 'Elm', 'Stone', 'Maple', 'River', 'Clear', 'Fair', 'Oak', 'Silver', 'Green', 'Pine', 'Willow', 'Red', 'North', 'Glen', 'Lake', 'Copper', 'Haven', 'Bright'];
const TOWN_B = ['mere', 'ford', 'field', 'ton', 'wood', 'vale', 'port', 'bury', 'stead', 'water', 'haven', 'ridge', 'crest', 'dale', 'bridge', 'hollow', 'gate', 'view'];
const CODE_A = ['MAPLE', 'RIVER', 'CEDAR', 'HARBOR', 'SUMMIT', 'MEADOW', 'COBALT', 'AMBER', 'ORCHID', 'GRANITE', 'SPRUCE', 'COPPER', 'LANTERN', 'FALCON', 'TIDE'];

const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length) % arr.length];

export const personName = (r) => `${pick(FIRST, r)} ${pick(LAST, r)}`;
export const townName = (r) => pick(TOWN_A, r) + pick(TOWN_B, r);
export const regionCode = () => {
  const a = pick(CODE_A);
  let b = pick(CODE_A);
  while (b === a) b = pick(CODE_A);
  return `${a}-${b}-${100 + Math.floor(Math.random() * 900)}`;
};
export const randomId = () => {
  const a = new Uint8Array(9);
  (globalThis.crypto || { getRandomValues: (x) => x.map(() => Math.random() * 256) }).getRandomValues(a);
  return Array.from(a, (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
};
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
