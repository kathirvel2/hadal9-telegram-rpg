import { ITEMS, MONSTERS } from '../data/catalog.js';
                                                                                                       

                                 

function clamp(n        , min        , max        )         {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function getAvailableTactics(monster            , state             )                 {
  return monster.tactics.filter((t) => {
    if (t.requiresItem && !state.items.includes(t.requiresItem)) return false;
    if (t.requiresFlag && !state.flags.includes(t.requiresFlag)) return false;
    return true;
  });
}

/**
 * Automatic choice-driven combat resolver.
 * The player selects ONE narrative tactic; this simulates 3 tense rounds using
 * tactic affinity, collected relics, companion flags, and current vitals.
 */
export function resolveAutoCombat(
  monsterId        ,
  tacticId        ,
  state             ,
  rng        = Math.random,
)                                                {
  const monster = MONSTERS[monsterId];
  if (!monster) {
    throw new Error(`Unknown monster: ${monsterId}`);
  }

  const available = getAvailableTactics(monster, state);
  const tactic = available.find((t) => t.id === tacticId) ?? available[0];

  const relicProcs           = [];
  let bonusPower = 0;
  let mitigation = 0;

  if (tactic.bonusItemId && state.items.includes(tactic.bonusItemId)) {
    const item = ITEMS[tactic.bonusItemId];
    bonusPower += 26;
    relicProcs.push(`${item ? item.name : tactic.bonusItemId} synced (+26 PWR)`);
  }

  if (tactic.bonusFlag && state.flags.includes(tactic.bonusFlag)) {
    bonusPower += 20;
    relicProcs.push('Dr. Orlova acoustic override (+20 PWR)');
  }

  if (state.items.includes('pressure_seal')) {
    mitigation += 6;
    relicProcs.push('Titanium Patch absorbs pressure (-6 DMG)');
  }

  if (state.items.includes('biolum_core') && monster.id === 'abyss_wyrm') {
    bonusPower += 18;
    mitigation += 5;
    relicProcs.push('Living Pearl resonates with the monolith (+18 PWR)');
  }

  if (state.clarity < 35) {
    bonusPower += 6;
    relicProcs.push('Choir whispers sharpen desperation (+6 PWR)');
  }

  const affinityMult = tactic.affinity === 'weak' ? 1.35 : tactic.affinity === 'resist' ? 0.72 : 1.0;
  const incomingMult = tactic.affinity === 'weak' ? 0.65 : tactic.affinity === 'resist' ? 1.35 : 1.0;

  let enemyHp = monster.hp;
  let totalHullLoss = tactic.riskHull ?? 0;
  let totalOxygenLoss = tactic.riskOxygen ?? 0;
  let totalClarityLoss = tactic.riskClarity ?? 0;

  const rounds           = [];

  for (let round = 1; round <= 3; round++) {
    const variance = 0.88 + rng() * 0.24; // 0.88 .. 1.12
    const strike = Math.max(8, Math.round((tactic.basePower + bonusPower * 0.6) * affinityMult * variance));
    enemyHp = Math.max(0, enemyHp - strike);

    if (enemyHp <= 0) {
      if (tactic.calmsBoss) {
        rounds.push(
          `R${round}: Your broadcast strikes the harmonic chord (${strike} resonance) — ${monster.name} slows and yields!`,
        );
      } else {
        rounds.push(`R${round}: ${tactic.label} hits clean (${strike} DMG) — ${monster.name} breaks away!`);
      }
      break;
    }

    const enemyHit = Math.max(
      2,
      Math.round((monster.attack * 0.36 * incomingMult * (0.85 + rng() * 0.3)) - mitigation * 0.5),
    );
    totalHullLoss += enemyHit;
    totalOxygenLoss += Math.round(2 + monster.threat * 1.2);
    rounds.push(
      `R${round}: ${tactic.label} deals ${strike} DMG (${enemyHp} left). Counter slams Hull for -${enemyHit}!`,
    );
  }

  // Clamp reasonable per-fight damage
  totalHullLoss = clamp(totalHullLoss, 0, 52);
  totalOxygenLoss = clamp(totalOxygenLoss, 0, 28);
  totalClarityLoss = clamp(totalClarityLoss, 0, 26);

  const survived = state.hull - totalHullLoss > 0 && state.oxygen - totalOxygenLoss > 0;

  let outcome                         ;
  let lootItemId                    ;
  let calmedBoss = false;

  if (!survived) {
    outcome = 'DEFEAT';
  } else if (enemyHp <= 0 || tactic.affinity === 'weak') {
    outcome = 'VICTORY';
    lootItemId = monster.lootItemId;
    calmedBoss = Boolean(tactic.calmsBoss);
  } else {
    outcome = 'NARROW_ESCAPE';
    // Player still escapes alive with partial wear; drop loot only if enemy nearly felled
    if (enemyHp <= Math.round(monster.hp * 0.25)) {
      lootItemId = monster.lootItemId;
    }
    totalOxygenLoss = clamp(totalOxygenLoss + 4, 0, 30);
  }

  const delta            = {
    hull: -totalHullLoss,
    oxygen: -totalOxygenLoss,
    clarity: totalClarityLoss > 0 ? -totalClarityLoss : outcome === 'VICTORY' ? 4 : 0,
  };

  return {
    record: {
      monsterId: monster.id,
      monsterName: monster.name,
      tacticLabel: tactic.label,
      outcome,
      rounds,
      relicProcs,
      delta,
      lootItemId,
    },
    calmedBoss,
  };
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/engine/combat.ts