// config.js — tuning and sector tables for Kestrel Drift.
// One job: every number the game balances on lives here, nowhere else.

export const MISSION_SECONDS = 900; // 15:00 on the mission clock
export const FUEL_MAX = 100;
export const HULL_MAX = 100;
export const CARGO_MAX = 12;
export const START_CREDITS = 60;
export const RESCUE_PRICE = 120; // stranded when fuel hits 0 and credits < this

export const SHIP = {
  radius: 14, // physical radius; the drawn ship is scaled up, physics untouched
  visualScale: 2.2, // drawn silhouette size only
  thrustAccel: 210, // units / s^2
  turnRate: 3.4, // rad / s
  brakeAccel: 260,
  drag: 0.02, // per second; drift survives, speed never runs away
  maxSpeed: 480,
  thrustFuelPerSec: 1.0,
  scanFuelPerSec: 0.0,
};

export const SCAN = {
  rangeExtra: 240, // scan works within planet radius + this
  ratePerSec: 12, // percent per second held on E
  minePerSec: 0.4, // one cargo unit per 2.5 s held on F
  skimFuelPerSec: 4, // Helium-3 skim while crossing Mirell's ring band
};

export const TRADE = {
  fuelPricePerUnit: 1, // 1 credit per fuel unit
  repairPricePerTwoHull: 1, // 1 credit per 2 hull
};

export const ASTEROID = {
  damage: 6,
  count: 110,
  radiusMin: 6,
  radiusMax: 22,
};

// The Virelia Reach. Positions are fixed by design; the seed only scatters
// asteroids, stars and nebulae. Names, resources and payouts are original.
export const WORLDS = [
  {
    id: 'aureline', name: 'Aureline', kind: 'desert', x: 950, y: -520, radius: 150,
    resource: 'Ferrite', price: 14, survey: 160,
    blurb: 'Dune seas of rust-red sand. Ferrite veins glint in the canyons.',
    palette: { base: '#c96a2e', dark: '#7a3c14', light: '#f0a35e', atmosphere: '#ff9a4d' },
  },
  {
    id: 'thessa', name: 'Thessa', kind: 'ocean', x: 2150, y: -950, radius: 175,
    resource: 'Abyssal Ice', price: 11, survey: 140,
    blurb: 'A world ocean under thin cloud. Abyssal Ice drifts in the deep trenches.',
    palette: { base: '#1d6fb8', dark: '#0d3d6e', light: '#7cc4f0', atmosphere: '#8fd0ff' },
  },
  {
    id: 'kargath', name: 'Kargath', kind: 'volcanic', x: 3250, y: 420, radius: 140,
    resource: 'Obsidian Glass', price: 22, survey: 180,
    blurb: 'Basalt plains split by rivers of lava. Obsidian Glass cools at the flows.',
    palette: { base: '#3a3a40', dark: '#17171a', light: '#ff5a1e', atmosphere: '#ff7a3c' },
  },
  {
    id: 'mirell', name: 'Mirell', kind: 'gas-giant', x: 2450, y: 1450, radius: 215,
    resource: 'Helium-3', price: 18, survey: 200,
    blurb: 'Ringed gas giant. Skim the ring band to scoop Helium-3 straight into the tanks.',
    palette: { base: '#d8a95c', dark: '#8a6a30', light: '#f2d491', atmosphere: '#ffd97a' },
  },
  {
    id: 'veyl', name: 'Veyl', kind: 'ice', x: -1450, y: 1650, radius: 160,
    resource: 'Xenocrystal', price: 30, survey: 220,
    blurb: 'Glacier world. Xenocrystal facets catch the starlight through the ice.',
    palette: { base: '#cfe8f2', dark: '#7fa8bd', light: '#ffffff', atmosphere: '#d8f0ff' },
  },
  {
    id: 'caldwen', name: 'Caldwen', kind: 'jungle', x: -2250, y: -1250, radius: 170,
    resource: 'Xenospore', price: 16, survey: 170,
    blurb: 'Canopy world, green to the horizon. Xenospores drift above the treeline.',
    palette: { base: '#2e7d32', dark: '#123f1e', light: '#7ed07a', atmosphere: '#9be89b' },
  },
  {
    id: 'pale', name: 'The Pale', kind: 'dead', x: -850, y: -2450, radius: 130,
    resource: 'Relic Alloy', price: 26, survey: 190,
    blurb: 'A dead world. Something buried under the grey dust still glints.',
    palette: { base: '#8a8a86', dark: '#4c4c48', light: '#c9c9c2', atmosphere: '#b9b9ae' },
  },
];

export const ANOMALIES = [
  {
    id: 'meridian', name: 'SS Meridian', kind: 'derelict', x: 1550, y: 2250, radius: 90,
    resource: 'Relic Alloy', price: 26, survey: 120, mineable: true,
    blurb: 'A derelict survey ship, cold for decades. Salvage crews never came back.',
  },
  {
    id: 'choir', name: 'The Choir', kind: 'signal', x: -2650, y: 650, radius: 110,
    resource: null, price: 0, survey: 150, mineable: false,
    blurb: 'A signal that sings in harmony with itself. No source. No echo.',
  },
  {
    id: 'shatterfield', name: 'Shatterfield', kind: 'belt', x: 650, y: -2650, radius: 420,
    resource: 'Nickel-Iron', price: 9, survey: 130, mineable: true,
    blurb: 'A shattered moon, still falling apart. Ore tumbles free in the drift.',
  },
];

export const STATION = {
  id: 'hearthgate', name: 'Hearthgate Station', x: 0, y: 0, radius: 120,
  dockRadius: 230, dockMaxSpeed: 70,
  blurb: 'The mothership’s little sister. Fuel, repairs and a buyer for anything you haul in.',
};

export const SECTOR = { width: 6800, height: 5200, cx: 0, cy: 0 };

export const RANKS = [
  { min: 0, title: 'Rookie Surveyor' },
  { min: 1500, title: 'Seasoned Cartographer' },
  { min: 3000, title: 'Master of the Reach' },
  { min: 4500, title: 'Legend of Virelia' },
];

export function scoreGame(state) {
  const cargoValue = state.cargo.reduce((sum, item) => sum + item.count * item.price, 0);
  const timeBonus = Math.max(0, Math.floor(state.timeLeft));
  return state.credits + state.chartedCount * 400 + cargoValue + timeBonus;
}

export function rankForScore(score) {
  let title = RANKS[0].title;
  for (const rank of RANKS) if (score >= rank.min) title = rank.title;
  return title;
}
