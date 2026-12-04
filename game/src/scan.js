// scan.js — survey, mining, salvage, trade and the expedition log.
// One job: turn what the pilot does near a world into credits, cargo and log.

import { SCAN, CARGO_MAX, TRADE, scoreGame, rankForScore } from './config.js';
import { nearestTarget } from './world.js';

export function createSurvey() {
  return {
    credits: 60,
    cargo: [], // {name, count, price}
    chartedCount: 0,
    log: [],
    banner: null, // {text, until} — the "CHARTED" moment, drawn centre-frame
    timeLeft: 900,
    outcome: null, // 'win' | 'lose-hull' | 'lose-stranded' | 'lose-time'
    finalScore: null,
    finalRank: null,
  };
}

export function logLine(survey, elapsed, text) {
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(elapsed % 60)).padStart(2, '0');
  survey.log.push({ t: `T+${mm}:${ss}`, text });
  if (survey.log.length > 40) survey.log.shift();
}

export function cargoCount(survey) {
  return survey.cargo.reduce((n, c) => n + c.count, 0);
}

export function cargoValue(survey) {
  return survey.cargo.reduce((n, c) => n + c.count * c.price, 0);
}

function addCargo(survey, name, price) {
  const slot = survey.cargo.find((c) => c.name === name);
  if (slot) slot.count += 1;
  else survey.cargo.push({ name, count: 1, price });
}

// Hold E near a world/anomaly to scan it; hold F near a charted, mineable one
// to fill the hold. Called every frame while playing.
export function updateSurvey(survey, world, ship, input, dt, elapsed) {
  const { target, edgeDist } = nearestTarget(world, ship.x, ship.y);
  if (!target) return;

  const inScanRange = edgeDist < SCAN.rangeExtra;
  if (input.scan && inScanRange && !target.charted) {
    target.scan = Math.min(100, target.scan + SCAN.ratePerSec * dt);
    if (target.scan >= 100) {
      target.charted = true;
      survey.chartedCount += 1;
      survey.credits += target.survey;
      survey.banner = { text: `CHARTED — ${target.name} · +${target.survey}¢`, until: elapsed + 1.6 };
      logLine(survey, elapsed, `Charted ${target.name} — ${target.blurb} (+${target.survey}¢)`);
    }
  } else if (!input.scan) {
    // Scan progress holds while the beam is off; it never decays.
  }

  const mineable = target.charted && target.mineable !== false && target.resource;
  if (input.mine && mineable && inScanRange && cargoCount(survey) < CARGO_MAX) {
    target.mineTimer += dt;
    if (target.mineTimer >= 1 / SCAN.minePerSec) {
      target.mineTimer = 0;
      addCargo(survey, target.resource, target.price);
      logLine(survey, elapsed, `Mined 1 ${target.resource} at ${target.name}.`);
    }
  } else {
    target.mineTimer = 0;
  }
}

// Trade only works while docked at Hearthgate. Returns a log line or null.
export function tradeRefuel(survey, ship) {
  const need = Math.floor(100 - ship.fuel);
  if (need <= 0) return 'Tanks already full.';
  const cost = need * TRADE.fuelPricePerUnit;
  if (survey.credits < cost) return 'Not enough credits to refuel.';
  survey.credits -= cost;
  ship.fuel = 100;
  return `Refuelled ${need} units — ${cost}¢.`;
}

export function tradeRepair(survey, ship) {
  const need = Math.floor(100 - ship.hull);
  if (need <= 0) return 'Hull already at full strength.';
  const cost = Math.ceil(need / 2) * TRADE.repairPricePerTwoHull;
  if (survey.credits < cost) return 'Not enough credits for repairs.';
  survey.credits -= cost;
  ship.hull = 100;
  return `Hull repaired ${need} points — ${cost}¢.`;
}

export function tradeSell(survey) {
  const count = cargoCount(survey);
  if (count === 0) return 'Cargo hold is empty.';
  const value = cargoValue(survey);
  survey.credits += value;
  const parts = survey.cargo.map((c) => `${c.count} ${c.name}`).join(', ');
  survey.cargo = [];
  return `Sold ${count} units of cargo (${parts}) for ${value}¢.`;
}

// Win/lose, checked every frame while playing.
export function checkOutcome(survey, ship, elapsed) {
  if (survey.outcome) return survey.outcome;
  const state = {
    credits: survey.credits,
    chartedCount: survey.chartedCount,
    cargo: survey.cargo,
    timeLeft: survey.timeLeft,
  };
  if (survey.chartedCount >= 10) {
    survey.outcome = 'win';
  } else if (ship.hull <= 0) {
    survey.outcome = 'lose-hull';
  } else if (ship.fuel <= 0 && survey.credits < 120) {
    survey.outcome = 'lose-stranded';
  } else if (survey.timeLeft <= 0) {
    survey.outcome = 'lose-time';
  }
  if (survey.outcome) {
    survey.finalScore = scoreGame(state);
    survey.finalRank = rankForScore(survey.finalScore);
    logLine(survey, elapsed, survey.outcome === 'win'
      ? `SECTOR CHARTED — all 10 targets surveyed. Score ${survey.finalScore}¢ (${survey.finalRank}).`
      : 'Mission failed.');
  }
  return survey.outcome;
}

export function outcomeText(outcome) {
  switch (outcome) {
    case 'win': return 'SECTOR CHARTED';
    case 'lose-hull': return 'KESTREL DESTROYED';
    case 'lose-stranded': return 'STRANDED IN THE REACH';
    case 'lose-time': return 'RECALL — TIME EXPIRED';
    default: return '';
  }
}

export function outcomeBlurb(outcome) {
  switch (outcome) {
    case 'win': return 'Every world and anomaly in the Virelia Reach is on the charts. The mothership sails on your maps.';
    case 'lose-hull': return 'The Kestrel broke apart against the dark. The Reach keeps its secrets.';
    case 'lose-stranded': return 'Tanks dry, purse empty. No rescue burn is possible — the Reach keeps another ship.';
    case 'lose-time': return 'The mothership burned for home without you. The survey is unfinished.';
    default: return '';
  }
}
