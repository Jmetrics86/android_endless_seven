import { describe, it, expect } from 'vitest';
import { LIGHT_POOL, DARK_POOL } from '../constants.js';
import { Alignment, effectivePower } from '../types.js';
import { HeadlessGameEngine } from '../HeadlessGameEngine.js';

describe('Dec 2026 Printed Core Set Ruleset Verification (Simulator)', () => {
  const findCard = (name: string) => {
    const c = [...LIGHT_POOL, ...DARK_POOL].find(x => x.name === name);
    if (!c) throw new Error(`Card not found: ${name}`);
    return c;
  };

  it('verifies updated canonical stats and flags across all updated cards', () => {
    expect(findCard('Bella Winterfang').isChampion).toBe(true);
    expect(findCard('Noble the Great').isChampion).toBe(false);
    expect(findCard('Luna').battleStepBonusPower).toBe(3);
    expect(findCard('Varg Greyback').flipStepBonusPower).toBe(4);
    expect(findCard('Varg Greyback').markerPower).toBe(3);
    expect(findCard('Valtarious').dynamicFactionPowerBonus?.excludeSelf).toBe(false);
    expect(findCard('Skarados').hasSealTargetAbility).toBe(true);
    expect(findCard('Skarados').sealEffect).toBe('DARK');
    expect(findCard('Skarados').hasGlobalAbility).toBeUndefined();
    expect(findCard('Elowen Thornver').battleStepBonusPower).toBe(3);
    expect(findCard('Kaelarion').targetType).toBe('creature');
    expect(findCard('Duke Aren Drakos').battleStepBonusPower).toBe(2);
    expect(findCard('Lord Alaric').targetType).toBe('creature');
  });

  it('Skarados Flip corrupts only ONE undefended Purified Seal', () => {
    const engine = new HeadlessGameEngine([], []);
    engine.seals[0].alignment = Alignment.LIGHT;
    engine.seals[1].alignment = Alignment.LIGHT;
    const skarados = (engine as any).createCard(findCard('Skarados'), true);
    engine.enemyBattlefield[0] = skarados;

    (engine as any).triggerFlipAbility(skarados, 0);

    const darkSeals = [engine.seals[0], engine.seals[1]].filter(s => s.alignment === Alignment.DARK);
    expect(darkSeals.length).toBe(1);
  });

  it('Varg Greyback Flip places +1 Power Marker on up to 3 distinct allied creatures', () => {
    const engine = new HeadlessGameEngine([], []);
    const varg = (engine as any).createCard(findCard('Varg Greyback'), false);
    const luna = (engine as any).createCard(findCard('Luna'), false);
    const fenris = (engine as any).createCard(findCard('Fenris Lightfoot'), false);
    varg.faceUp = true;
    luna.faceUp = true;
    fenris.faceUp = true;
    engine.playerBattlefield[0] = varg;
    engine.playerBattlefield[1] = luna;
    engine.playerBattlefield[2] = fenris;

    (engine as any).triggerFlipAbility(varg, 0);

    expect(varg.powerMarkers).toBe(1);
    expect(luna.powerMarkers).toBe(1);
    expect(fenris.powerMarkers).toBe(1);
  });

  it('Valtarious gains +2 Power for each Lycan in play including self', () => {
    const engine = new HeadlessGameEngine([], []);
    const val = (engine as any).createCard(findCard('Valtarious'), false);
    const luna = (engine as any).createCard(findCard('Luna'), false);
    val.faceUp = true;
    luna.faceUp = true;
    engine.playerBattlefield[0] = val;
    engine.playerBattlefield[1] = luna;

    (engine as any).syncBoardPresencePowerMarkers();
    expect(val.boardPresencePowerMarkers).toBe(4);
    expect(effectivePower(val, 'base')).toBe(9);
  });

  it('Kaelarion Flip destroys any high-power enemy creature and gains +2 Power Marker at end of round', () => {
    const engine = new HeadlessGameEngine([], []);
    const kaelarion = (engine as any).createCard(findCard('Kaelarion'), true);
    const metatron = (engine as any).createCard(findCard('Metatron'), false);
    kaelarion.faceUp = true;
    metatron.faceUp = true;
    engine.enemyBattlefield[0] = kaelarion;
    engine.playerBattlefield[1] = metatron;

    (engine as any).triggerFlipAbility(kaelarion, 0);
    expect(engine.playerBattlefield[1]).toBeNull();
    expect(kaelarion.pendingKaelarionEndOfRoundBuff).toBe(true);

    (engine as any).endRoundCleanup();
    expect(kaelarion.powerMarkers).toBe(2);
    expect(kaelarion.pendingKaelarionEndOfRoundBuff).toBe(false);
  });

  it('Lord Alaric Flip returns a non-Champion enemy creature to top of owner deck', () => {
    const engine = new HeadlessGameEngine([], []);
    const alaric = (engine as any).createCard(findCard('Lord Alaric'), true);
    const luna = (engine as any).createCard(findCard('Luna'), false);
    alaric.faceUp = true;
    luna.faceUp = true;
    engine.enemyBattlefield[0] = alaric;
    engine.playerBattlefield[1] = luna;

    (engine as any).triggerFlipAbility(alaric, 0);
    expect(engine.playerBattlefield[1]).toBeNull();
    expect(engine.playerDeck.some(c => c.name === 'Luna')).toBe(true);
  });

  it('Umbarax post-combat grants +2 per OTHER Graveborn in play (0 when alone, 4 with 2 others)', () => {
    const engine = new HeadlessGameEngine([], []);
    const umbarax = (engine as any).createCard(findCard('Umbarax'), true);
    umbarax.faceUp = true;
    engine.enemyBattlefield[0] = umbarax;

    (engine as any).handlePostCombatWin(umbarax);
    expect(umbarax.powerMarkers).toBe(0);

    const nix = (engine as any).createCard(findCard('Nix'), true);
    const pazoo = (engine as any).createCard(findCard('Pazoo'), true);
    nix.faceUp = true;
    pazoo.faceUp = true;
    engine.enemyBattlefield[1] = nix;
    engine.enemyBattlefield[2] = pazoo;

    (engine as any).handlePostCombatWin(umbarax);
    expect(umbarax.powerMarkers).toBe(4);
  });
});
