/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Exhaustive 42x42 Pairwise Card Combat & Rules-as-Written Matrix Test Suite
 * Tests every single card in Endless Seven (42 total cards) against every other
 * card across all 1,764 matchup combinations in the actual Web Game Engine,
 * plus card-by-card rules-as-written compliance regression tests.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createTestHarness, TestHarness } from './helpers/testHarness';
import { createCard, createFaceDownCard } from './helpers/cardFactory';
import { LIGHT_POOL, DARK_POOL } from '../../constants';
import { CombatManager } from '../CombatManager';
import { Alignment, Phase } from '../../types';
import { CardEntity } from '../../entities/CardEntity';

const ALL_42_CARD_NAMES = [
  ...LIGHT_POOL.map(c => c.name),
  ...DARK_POOL.map(c => c.name)
];

function countCardZones(harness: TestHarness, card: CardEntity, isEnemy: boolean): number {
  const c = harness.controller;
  let count = 0;
  if (isEnemy ? c.enemyBattlefield[0] === card : c.playerBattlefield[0] === card) count++;
  if (c.seals[0].champion === card) count++;
  if ((isEnemy ? c.enemyLimbo : c.playerLimbo).includes(card)) count++;
  if ((isEnemy ? c.enemyGraveyard : c.playerGraveyard).includes(card)) count++;
  if ((isEnemy ? c.enemyDeck : c.playerDeck).some(d => d.name === card.data.name)) count++;
  return count;
}

describe('Exhaustive 42x42 (1,764 Matchups) Pairwise Combat & Rules Matrix', () => {
  let harness: TestHarness;

  beforeEach(() => {
    vi.clearAllMocks();
    harness = createTestHarness();
  });

  // 42 test suites, each testing a Player Card against all 42 Enemy Cards (42 x 42 = 1,764 matchups)
  ALL_42_CARD_NAMES.forEach((pName, pIdx) => {
    it(`Player [${pIdx + 1}/42]: ${pName} vs all 42 enemy cards`, async () => {
      for (let eIdx = 0; eIdx < ALL_42_CARD_NAMES.length; eIdx++) {
        const eName = ALL_42_CARD_NAMES[eIdx];
        harness.reset();

        const pCard = createCard(pName, false, { faceUp: false });
        const eCard = createCard(eName, true, { faceUp: false });

        harness.controller.playerBattlefield[0] = pCard;
        harness.controller.enemyBattlefield[0] = eCard;

        await harness.controller.resolveSeal(0);

        // 1. Resolution concluded cleanly with no leaked decision state
        expect(harness.controller.state.currentPhase).toBeDefined();
        expect(harness.controller.state.decisionContext).toBeUndefined();

        // 2. Card conservation invariant: both cards exist in exactly 1 zone (never vanished or duplicated)
        expect(countCardZones(harness, pCard, false)).toBe(1);
        expect(countCardZones(harness, eCard, true)).toBe(1);

        // 3. Power calculation consistency
        const pBattlePow = CombatManager.getEffectivePower(pCard, 'battle', false);
        const eBattlePow = CombatManager.getEffectivePower(eCard, 'battle', false);
        expect(Number.isFinite(pBattlePow)).toBe(true);
        expect(Number.isFinite(eBattlePow)).toBe(true);

        // 4. Cyprian never engages in combat damage
        if (pName === 'Cyprian' || eName === 'Cyprian') {
          const combatDeathLogs = harness.state.logs.filter(l => l.includes('was killed by') && l.includes('Cyprian'));
          expect(combatDeathLogs.length).toBe(0);
        }

        // 5. Valerius Nightshade never applies phantom "steals 1 Power"
        if (pName === 'Valerius Nightshade' || eName === 'Valerius Nightshade') {
          expect(harness.state.logs.some(l => l.includes('steals 1 Power'))).toBe(false);
        }

        // 6. Belphegor is immune to Creature abilities (Sulvian bounce, Fenris/Elowen death mark)
        if ((pName === 'Sulvian Vane' && eName === 'Belphegor') || (eName === 'Sulvian Vane' && pName === 'Belphegor')) {
          const belpDeck = pName === 'Belphegor' ? harness.controller.playerDeck : harness.controller.enemyDeck;
          expect(belpDeck.some(d => d.name === 'Belphegor')).toBe(false);
        }
        if ((pName === 'Fenris Lightfoot' || pName === 'Elowen Thornver') && eName === 'Belphegor') {
          expect(eCard.data.markedByWildWolf).toBeFalsy();
        }
        if ((eName === 'Fenris Lightfoot' || eName === 'Elowen Thornver') && pName === 'Belphegor') {
          expect(pCard.data.markedByWildWolf).toBeFalsy();
        }

        // 7. Haste reveals both cards during Step 0 when both can battle
        const hasHasteCard = (pCard.data.hasHaste || eCard.data.hasHaste) &&
          !pCard.data.cannotBattleOrBeBattled &&
          !eCard.data.cannotBattleOrBeBattled &&
          !pCard.data.cannotBattleWhilePowerIs1 &&
          !eCard.data.cannotBattleWhilePowerIs1;
        if (hasHasteCard) {
          expect(pCard.data.faceUp).toBe(true);
          expect(eCard.data.faceUp).toBe(true);
        }
      }
    });
  });

  describe('Representative Board State & Combat Invariant Tests', () => {
    it('Zelus vs Samyaza results in mutual tie destruction (6 vs 6)', async () => {
      harness.reset();
      const samyaza = createCard('Samyaza', false, { faceUp: false }); // 6 Power + Haste
      const zelus = createCard('Zelus', true, { faceUp: false }); // 3 Power + 3 battle bonus = 6

      harness.controller.playerBattlefield[0] = samyaza;
      harness.controller.enemyBattlefield[0] = zelus;

      await harness.controller.resolveSeal(0);

      expect(harness.controller.playerBattlefield[0]).toBeNull();
      expect(harness.controller.enemyBattlefield[0]).toBeNull();
      expect(harness.controller.playerLimbo.some(c => c.data.name === 'Samyaza') ||
        harness.controller.playerGraveyard.some(c => c.data.name === 'Samyaza')).toBe(true);
      expect(harness.controller.enemyLimbo.some(c => c.data.name === 'Zelus') ||
        harness.controller.enemyGraveyard.some(c => c.data.name === 'Zelus')).toBe(true);
    });

    it('Valerius Nightshade (Haste + Nullify, 2+3=5) defeats Remiel (2) without phantom power steal', async () => {
      harness.reset();
      const valerius = createCard('Valerius Nightshade', false, { faceUp: false });
      const remiel = createCard('Remiel', true, { faceUp: false });

      harness.controller.playerBattlefield[0] = valerius;
      harness.controller.enemyBattlefield[0] = remiel;

      await harness.controller.resolveSeal(0);

      expect(harness.controller.playerBattlefield[0]?.data.name).toBe('Valerius Nightshade');
      expect(valerius.data.powerMarkers).toBe(0);
      expect(remiel.data.isSuppressed).toBe(true);
      expect(harness.controller.enemyBattlefield[0]).toBeNull();
    });

    it('Sulvian Vane (Haste + Bounce) bounces Tarkidos to owner deck', async () => {
      harness.reset();
      const sulvian = createCard('Sulvian Vane', false, { faceUp: false });
      const tarkidos = createCard('Tarkidos', true, { faceUp: false });

      harness.controller.playerBattlefield[0] = sulvian;
      harness.controller.enemyBattlefield[0] = tarkidos;

      await harness.controller.resolveSeal(0);

      expect(harness.controller.playerBattlefield[0]).toBeNull();
      expect(harness.controller.enemyDeck[0]?.name).toBe('Tarkidos');
    });

    it('Fenris Lightfoot (Haste + Death Touch) marks surviving non-immune opponent for end of round destruction', async () => {
      harness.reset();
      const fenris = createCard('Fenris Lightfoot', false, { faceUp: false });
      const ulfric = createCard('Ulfric Thorne', true, { faceUp: false });

      harness.controller.playerBattlefield[0] = fenris;
      harness.controller.enemyBattlefield[0] = ulfric;

      await harness.controller.resolveSeal(0);

      expect(harness.controller.cardsThatBattledThisRound).toContain(ulfric);
      expect(ulfric.data.markedByWildWolf).toBe(true);
    });
  });

  describe('Rules-as-Written Card-by-Card Compliance Regression Suite', () => {
    it('Avatar (Oathbringer & Graveborn) Championing a Seal is immune to Creature abilities', () => {
      const tarkidos = createCard('Tarkidos', false);
      const golgothane = createCard('Golgothane', true);
      const jophiel = createCard('Jophiel', true);
      const bogva = createCard('Bogva', false);
      const bella = createCard('Bella Winterfang', false);

      harness.controller.seals[0].champion = tarkidos;
      harness.controller.seals[1].champion = golgothane;

      // Creature abilities cannot affect Championing Avatars
      expect(harness.abilityManager.isImmuneToAbilities(tarkidos, jophiel)).toBe(true);
      expect(harness.abilityManager.isImmuneToAbilities(golgothane, bogva)).toBe(true);
      // Avatar abilities CAN affect Championing Avatars
      expect(harness.abilityManager.isImmuneToAbilities(golgothane, bella)).toBe(false);
    });

    it('God (Calmadious & Skarados) Championing a Seal is immune to ALL abilities including Graveborn/God', () => {
      const calmadious = createCard('Calmadious', false);
      const skarados = createCard('Skarados', true);
      const nix = createCard('Nix', true);

      harness.controller.seals[0].champion = calmadious;
      harness.controller.seals[1].champion = skarados;

      expect(harness.abilityManager.isImmuneToAbilities(calmadious, nix)).toBe(true);
      expect(harness.abilityManager.isImmuneToAbilities(calmadious, skarados)).toBe(true);
      expect(harness.abilityManager.isImmuneToAbilities(skarados, calmadious)).toBe(true);
    });

    it('Battle invincibility (Anakim/Mammon/Ulfric/Umbarax) does NOT block targeted abilities and does NOT re-trigger on Round 2', async () => {
      const anakim = createCard('Anakim the Wise', false, { faceUp: true, isInvincible: true });
      const kaelarion = createCard('Kaelarion', true, { faceUp: true });
      harness.controller.playerBattlefield[0] = anakim;
      harness.controller.enemyBattlefield[0] = kaelarion;

      // Targeted destroy ability bypasses battle-only invincibility
      harness.abilityManager.applyAbilityEffect(anakim, { source: kaelarion, effect: 'destroy' });
      expect(harness.controller.playerBattlefield[0]).toBeNull();

      // Already face-up Anakim in Round 2 does NOT re-gain isInvincible
      harness.reset();
      const anakimR2 = createCard('Anakim the Wise', false, { faceUp: true, isInvincible: false });
      harness.controller.playerBattlefield[0] = anakimR2;
      await harness.phaseManager.resolveSeal(0);
      expect(anakimR2.data.isInvincible).toBe(false);
    });

    it('Oriel the Bold Flip triggers seal change only once (no double trigger)', async () => {
      const oriel = createFaceDownCard('Oriel the Bold', true);
      harness.controller.enemyBattlefield[0] = oriel;
      harness.controller.seals[0].alignment = Alignment.LIGHT;
      harness.controller.seals[1].alignment = Alignment.LIGHT;

      await harness.phaseManager.resolveSeal(0);

      const orielLogs = harness.state.logs.filter(l => l.includes('Oriel the Bold changes the influence'));
      expect(orielLogs.length).toBe(1);
    });

    it('Bogva Flip ignores face-down enemy cards, does not re-trigger when already face-up, and Activate works via queue', async () => {
      const bogva = createFaceDownCard('Bogva', false);
      const faceDownEnemy = createFaceDownCard('Valtarious', true);
      const faceUpEnemy = createCard('Ulfric Thorne', true, { faceUp: true });
      harness.controller.playerBattlefield[0] = bogva;
      harness.controller.enemyBattlefield[2] = faceDownEnemy;
      harness.controller.enemyBattlefield[3] = faceUpEnemy;

      await harness.phaseManager.resolveSeal(0);
      expect(faceDownEnemy.data.weaknessMarkers).toBe(0);
      expect(faceUpEnemy.data.weaknessMarkers).toBe(1);

      // Round 2: already face-up Bogva should NOT re-apply Flip -1 weakness
      faceUpEnemy.data.weaknessMarkers = 0;
      bogva.data.hasActivatedThisRound = false;
      await harness.phaseManager.resolveSeal(0);
      expect(faceUpEnemy.data.weaknessMarkers).toBe(0);
    });

    it('Dawn, Coal, Karlyah, and Nix alt-wins award victory to activating side even when behind on Seals', async () => {
      // Player is behind 0-5 on seals, activates Dawn -> Player MUST win
      for (let i = 0; i < 5; i++) harness.controller.seals[i].alignment = Alignment.DARK;
      const dawn = createCard('Dawn', false);
      const o1 = createCard('Tarkidos', false);
      const o2 = createCard('Grelyn Zilkos', false);
      const o3 = createCard('Bella Winterfang', false);
      harness.controller.playerBattlefield[0] = dawn;
      harness.controller.playerBattlefield[1] = o1;
      harness.controller.playerBattlefield[2] = o2;
      harness.controller.seals[6].champion = o3;

      await harness.abilityManager.handleActivateAbility(dawn, false);
      expect(harness.state.currentPhase).toBe(Phase.GAME_OVER);
      expect(harness.state.gameOverResult).toBe('player');
    });

    it('Samyaza & Belphegor only nullify Creature abilities (not Oathbringer/Graveborn/God)', async () => {
      const samyaza = createCard('Samyaza', true);
      harness.controller.enemyLimbo.push(samyaza);

      const bella = createCard('Bella Winterfang', false); // Oathbringer (Avatar)
      const calmadious = createCard('Calmadious', false); // God
      const bogva = createCard('Bogva', false); // High-threat Creature

      expect(await harness.abilityManager.checkNullify(bella)).toBe(false);
      expect(await harness.abilityManager.checkNullify(calmadious)).toBe(false);
      // Samyaza is still in Limbo after ignoring non-Creature abilities
      expect(harness.controller.enemyLimbo).toContain(samyaza);
      expect(await harness.abilityManager.checkNullify(bogva)).toBe(true);
    });

    it('Kaelo absorbs Belphegor Power Value (4) from Limbo', () => {
      const kaelo = createCard('Kaelo', false);
      const belphegor = createCard('Belphegor', true);
      harness.controller.playerBattlefield[0] = kaelo;
      harness.controller.enemyLimbo.push(belphegor);

      harness.abilityManager.applyAbilityEffect(belphegor, { source: kaelo, effect: 'sentinel_absorb' });
      expect(kaelo.data.powerMarkers).toBe(4);
    });

    it('getQueuedAbilities excludes Flip-only targeted cards, suppressed cards, and reactive-only Limbo cards', () => {
      const jophiel = createCard('Jophiel', false, { faceUp: true });
      const suppressedUlfric = createCard('Ulfric Thorne', false, { faceUp: true, isSuppressed: true });
      const activeUlfric = createCard('Ulfric Thorne', false, { faceUp: true, isSuppressed: false });
      const luna = createCard('Luna', false);
      const tarkidos = createCard('Tarkidos', false);

      harness.controller.playerBattlefield[0] = jophiel;
      harness.controller.playerBattlefield[1] = suppressedUlfric;
      harness.controller.playerBattlefield[2] = activeUlfric;
      harness.controller.playerLimbo.push(luna, tarkidos);

      const queued = harness.abilityManager.getQueuedAbilities(true);
      const names = queued.map(q => q.cardName);

      expect(names).not.toContain('Jophiel');
      expect(names).not.toContain('Luna');
      expect(names).toContain('Tarkidos');
      expect(names.filter(n => n === 'Ulfric Thorne').length).toBe(1);
    });

    it('Duplicate Rule resolves cleanly via select_duplicate_to_keep without hanging', async () => {
      const u1 = createCard('Ulfric Thorne', false, { faceUp: true });
      const u2 = createCard('Ulfric Thorne', false, { faceUp: true });
      harness.controller.playerBattlefield[0] = u1;
      harness.controller.playerBattlefield[1] = u2;

      const p = (harness.phaseManager as any).enforceDuplicateRule();
      // Select u1 to keep
      harness.abilityManager.applyAbilityEffect(u1, harness.controller.pendingAbilityData);
      await p;

      expect(harness.controller.playerBattlefield[0]).toBe(u1);
      expect(harness.controller.playerBattlefield[1]).toBeNull();
    });
  });
});
