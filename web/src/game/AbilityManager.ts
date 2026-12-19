/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CardEntity } from '../entities/CardEntity';
import { SealEntity } from '../entities/SealEntity';
import { IGameController } from './interfaces';
import { Alignment, Phase, QueuedAbility } from '../types';
import { GAME_CONSTANTS } from '../constants';
import { CARD_ART_PATHS } from '../cardArtPaths';
import {
  pickChampionForLordAlaric,
  pickLimboForKaelo,
  pickBogvaDestroyTarget,
  pickNobleTheGreatFollowUp,
  pickBellaTarget,
  pickSealForEnemySealAbility,
  pickAnakimSealIndex,
  pickPazooLimboCard,
  pickNixCreatureType,
  preferEnemyFirstWhenFlipPowerTied,
  vacantSlotPriorityForReinforce,
  shouldEnemyUseSamyazaAgainst,
  shouldEnemyUseLuna,
  pickVargBuffTarget,
  pickTarkidosNeutralSeal,
  pickOrielSeal,
  limboCardStrengthForBaronSwap,
  pickBestLimboCardForEnemyBaronSwap,
  baronSwapImprovesLane,
  pickAvatarFinalActTarget,
  pickBestAllyPowerTarget,
  pickBestEnemyWeaknessTarget,
  pickBestHarmTarget,
  harmTargetScore,
  enemyWeaknessScore,
  allyPowerBuffScore
} from './EnemyEasyAI';
import gsap from 'gsap';

export class AbilityManager {
  private metatronResolve: ((target: CardEntity | null) => void) | null = null;
  public playerAbilityQueue: QueuedAbility[] = [];
  public enemyAbilityQueue: QueuedAbility[] = [];

  public queueAbility(sourceCard: CardEntity, abilityType: 'activate' | 'limbo', description?: string) {
    if (!sourceCard || !sourceCard.data) return;
    const isPlayer = !sourceCard.data.isEnemy;
    const requiredLocation = abilityType === 'limbo' ? 'limbo' : 'board';
    const queue = isPlayer ? this.playerAbilityQueue : this.enemyAbilityQueue;

    const existing = queue.find(q => q.sourceCard === sourceCard && q.abilityType === abilityType);
    if (!existing) {
      const desc = description || this.getAbilityDescription(sourceCard, abilityType);
      queue.push({
        id: `${sourceCard.data.name}_${abilityType}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        cardName: sourceCard.data.name,
        description: desc,
        abilityType,
        requiredLocation,
        sourceCard,
        isPlayer,
        valid: true,
        faceArtPath: sourceCard.data.faceArtPath || CARD_ART_PATHS[sourceCard.data.name]
      });
      this.controller.addLog(`${sourceCard.data.name} ability stored in Ability Storage.`);
    }
  }

  public getAbilityDescription(card: CardEntity, type: 'activate' | 'limbo'): string {
    const name = card.data.name;
    if (type === 'limbo') {
      if (name === "Karlyah") return "Karlyah (Limbo): Select a card that battled this turn to destroy. Karlyah moves to Graveyard.";
      if (name === "Golgothane") return "Golgothane (Limbo): Shuffle all enemy creatures from Limbo back into their deck.";
      if (name === "Kaelarion") return "Kaelarion (Limbo): Select a Champion in play to place on top of its owner's deck.";
      if (name === "Alistar Elren") return "Alistar Elren (Limbo): Select a creature in play to place a -3 Weakness Marker on.";
      if (name === "Tarkidos") return "Tarkidos (Limbo): Select a Seal without a Champion to Purify.";
      if (name === "Luna") return "Luna (Limbo): Nullify an opponent's seal influence change.";
      if (name === "Samyaza") return "Samyaza (Limbo): Move to Graveyard to Nullify the activation of any Creature ability.";
      return `${name} (Limbo): ${card.data.ability || 'Trigger Final Act ability from Limbo.'}`;
    } else {
      if (name === "Bella" || name === "Bella Winterfang") return "Bella Winterfang (Activate): Destroy 1 Marker type on any Creature.";
      if (name === "Bogva") return "Bogva (Activate): Destroy any Creature in play with a Weakness Marker on it.";
      if (name === "Calmadious") return "Calmadious (Activate): Destroy all Power or Weakness Markers in play.";
      if (name === "Skarados") return "Skarados (Activate): Destroy all Power or Weakness Markers in play.";
      if (name === "Metatron") return "Metatron (Activate): Select a Creature to destroy 1 Marker type.";
      if (name === "Lord Alaric") return "Lord Alaric (Flip): Return any Creature to the top of its owner's deck.";
      if (name === "Dawn") return "Dawn (Activate): Win if 4 Oathbringers in play and a Champion on a Seal.";
      if (name === "Coal") return "Coal (Activate): Win if controlling 5+ Seals with Champions.";
      return `${name} (Activate): ${card.data.ability || 'Trigger active ability on board.'}`;
    }
  }

  public isAbilityValid(item: QueuedAbility): boolean {
    const card = item.sourceCard as CardEntity;
    if (!card || !card.data) return false;

    if (item.requiredLocation === 'board') {
      const inPlay = (this.controller?.playerBattlefield?.includes(card) ?? false) ||
                     (this.controller?.enemyBattlefield?.includes(card) ?? false) ||
                     (this.controller?.seals?.some(s => s.champion === card) ?? false);
      return inPlay && card.data.faceUp && !card.data.hasActivatedThisRound && !card.data.isSuppressed;
    } else if (item.requiredLocation === 'limbo') {
      const inLimbo = (this.controller?.playerLimbo?.includes(card) ?? false) ||
                      (this.controller?.enemyLimbo?.includes(card) ?? false);
      return inLimbo;
    }
    return false;
  }

  private static readonly MANUAL_LIMBO_ABILITY_CARDS = new Set([
    'Tarkidos', 'Karlyah', 'Golgothane', 'Kaelarion', 'Alistar Elren', 'Valtarious'
  ]);

  public getQueuedAbilities(isPlayer: boolean = true): QueuedAbility[] {
    const list: QueuedAbility[] = [];
    const limboCards = isPlayer ? this.controller.playerLimbo : this.controller.enemyLimbo;
    const boardCards = [
      ...(isPlayer ? this.controller.playerBattlefield : this.controller.enemyBattlefield),
      ...this.controller.seals.map(s => s.champion).filter(c => c !== null && c.data.isEnemy !== isPlayer)
    ].filter(c => c !== null && c.data.faceUp) as CardEntity[];

    // 1. Check explicit queue items
    const explicitQueue = isPlayer ? this.playerAbilityQueue : this.enemyAbilityQueue;
    for (const item of explicitQueue) {
      if (this.isAbilityValid(item)) {
        if (!list.some(q => q.sourceCard === item.sourceCard && q.abilityType === item.abilityType)) {
          list.push(item);
        }
      }
    }

    // 2. Discover active Limbo cards with manual Final Act triggers
    for (const card of limboCards) {
      if (card && AbilityManager.MANUAL_LIMBO_ABILITY_CARDS.has(card.data.name)) {
        if (!list.some(q => q.sourceCard === card && q.abilityType === 'limbo')) {
          list.push({
            id: `limbo_${card.data.name}_${card.mesh?.id || Math.random()}`,
            cardName: card.data.name,
            description: this.getAbilityDescription(card, 'limbo'),
            abilityType: 'limbo',
            requiredLocation: 'limbo',
            sourceCard: card,
            isPlayer,
            valid: true,
            faceArtPath: card.data.faceArtPath
          });
        }
      }
    }

    // 3. Discover active Board cards with Activate abilities (not Flip-only targeted abilities)
    for (const card of boardCards) {
      if (card && card.data && (card.data.hasActivate || card.data.name === 'Bogva') && !card.data.hasActivatedThisRound && !card.data.isSuppressed) {
        if (!list.some(q => q.sourceCard === card && q.abilityType === 'activate')) {
          list.push({
            id: `activate_${card.data.name}_${card.mesh?.id || Math.random()}`,
            cardName: card.data.name,
            description: this.getAbilityDescription(card, 'activate'),
            abilityType: 'activate',
            requiredLocation: 'board',
            sourceCard: card,
            isPlayer,
            valid: true,
            faceArtPath: card.data.faceArtPath
          });
        }
      }
    }

    return list;
  }

  public async executeQueuedAbility(abilityId: string): Promise<boolean> {
    const list = [...this.getQueuedAbilities(true), ...this.getQueuedAbilities(false)];
    const item = list.find(q => q.id === abilityId);
    if (!item || !this.isAbilityValid(item)) {
      this.controller.addLog("Selected ability is no longer valid.");
      return false;
    }

    // Remove from explicit queues if present
    this.playerAbilityQueue = this.playerAbilityQueue.filter(q => q.id !== abilityId);
    this.enemyAbilityQueue = this.enemyAbilityQueue.filter(q => q.id !== abilityId);

    const card = item.sourceCard as CardEntity;
    const isAI = card.data.isEnemy;

    if (item.abilityType === 'limbo') {
      await this.handleLimboAbility(card);
    } else {
      if (card.data.name === 'Bogva') {
        await this.handleBogvaDestroyAction(card, isAI);
      } else if (card.data.hasActivate) {
        await this.handleActivateAbility(card, isAI);
      } else if (card.data.hasTargetedAbility) {
        await this.handleTargetedAbility(card, isAI);
      }
    }
    return true;
  }

  constructor(private controller: IGameController) {}

  public cancelPendingPromises() {
    if (this.metatronResolve) {
      this.metatronResolve(null);
      this.metatronResolve = null;
    }
  }

  public isImmuneToAbilities(target: CardEntity, source?: CardEntity): boolean {
    if (!target || !target.data) return false;
    if (!source || !source.data) return false;
    const isChampioning = this.controller?.seals?.some(s => s.champion === target) ?? false;
    if (isChampioning) {
      if (target.data.type === 'God') return true;
      const isAvatar = target.data.type === 'Avatar' || target.data.type === 'Oathbringer' || target.data.type === 'Graveborn';
      if (isAvatar && source.data.type === 'Creature') return true;
    }
    if (source.data.type === 'Creature' && target.data.abilityImmune) return true; // Belphegor
    if (source.data.type !== 'Creature') return false;
    if (target.data.faction !== 'Celestial') return false;
    
    const metatronOnSeal = this.controller.seals.find(s => 
      s.champion && 
      s.champion.data.name === "Metatron" && 
      s.champion.data.isEnemy === target.data.isEnemy
    );
    
    if (metatronOnSeal && metatronOnSeal.champion !== target) return true;
    return false;
  }

  public isProtected(card: CardEntity): boolean {
    return false;
  }

  public handleFinalAct(dying: CardEntity, killer: CardEntity) {
    // Limbo abilities (Final Acts) are manual triggers from Limbo.
  }

  public async handlePostCombat(winner: CardEntity): Promise<void> {
    if (winner.data.name === "Umbarax" || winner.data.name === "Lucian Blackwood") {
      let gain = 2;
      let detail = '';
      if (winner.data.name === "Umbarax") {
        const all = [
          ...this.controller.playerBattlefield,
          ...this.controller.enemyBattlefield,
          ...this.controller.seals.map(s => s.champion)
        ].filter((c): c is CardEntity => c !== null && c.data.faceUp);
        const otherGravebornCount = all.filter(c => c.data.type === 'Graveborn' && c !== winner).length;
        gain = 2 * otherGravebornCount;
        detail = ` (+2 per other Graveborn, ${otherGravebornCount} in play)`;
      }
      if (gain > 0) {
        winner.data.powerMarkers += gain;
        winner.updateVisualMarkers();
      }
      this.controller.addLog(`${winner.data.name} gains ${gain} Power Marker(s)${detail}.`);
      return;
    }
    if (winner.data.name === "Noble the Great" || winner.data.name === "Noble The Great") {
      const allBoard = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && c !== winner && (c as CardEntity).data.faceUp && !this.isImmuneToAbilities(c as CardEntity, winner)) as CardEntity[];
      if (allBoard.length === 0) return;
      const isAI = winner.data.isEnemy;
      if (isAI) {
        const target = pickNobleTheGreatFollowUp(winner, allBoard, this.controller.seals);
        if (target) {
          this.applyAbilityEffect(target, { source: winner, effect: 'destroy_or_marker', targetType: 'any' });
        }
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.ABILITY_TARGETING,
        instructionText: `${winner.data.name}: Select a creature or marker type to destroy.`
      });
      this.controller.zoomOut();
      await new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = { source: winner, effect: 'destroy_or_marker', targetType: 'any' };
      });
    }
  }

  public async executeGlobalAbility(source: CardEntity) {
    const effect = source.data.effect;
    if (effect === 'siphon_all') {
      const allCards = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)].filter(c => c !== null && c !== source && (c as CardEntity).data.faceUp) as CardEntity[];
      let totalP = 0, totalW = 0;
      allCards.forEach(c => {
        totalP += c.data.powerMarkers;
        totalW += c.data.weaknessMarkers;
        c.data.powerMarkers = 0;
        c.data.weaknessMarkers = 0;
        c.updateVisualMarkers();
      });
      source.data.powerMarkers += totalP;
      source.data.weaknessMarkers += totalW;
      source.updateVisualMarkers();
      this.resetBoardPresencePowerTracking();
      this.syncBoardPresencePowerMarkers();
    } else if (effect === 'corrupt_undefended') {
      for (const s of this.controller.seals.filter(s => !s.champion && s.alignment === Alignment.LIGHT)) {
        await this.controller.claimSeal(s.index, Alignment.DARK, {
          type: 'ability',
          cardName: source.data.name
        });
      }
    } else if (effect === 'siphon_power_only') {
      const allCards = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && c !== source && (c as CardEntity).data.faceUp && !this.isImmuneToAbilities(c as CardEntity, source)) as CardEntity[];
      let totalP = 0;
      allCards.forEach(c => {
        totalP += c.data.powerMarkers;
        c.data.powerMarkers = 0;
        c.updateVisualMarkers();
      });
      source.data.powerMarkers += totalP;
      source.updateVisualMarkers();
      this.resetBoardPresencePowerTracking();
      this.syncBoardPresencePowerMarkers();
      this.controller.addLog(`${source.data.name} transfers all Power Markers in play to itself.`);
    }
  }

  /** Count Graveborn in play (owner's side only). Only face-up cards count. */
  public countGravebornInPlay(isEnemy: boolean): number {
    const all = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)].filter(c => c !== null && (c as CardEntity).data.faceUp) as CardEntity[];
    return all.filter(c => c.data.type === 'Graveborn' && c.data.isEnemy === isEnemy).length;
  }

  public countVampyresInPlay(isEnemy: boolean): number {
    const all = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
      .filter(c => c !== null && (c as CardEntity).data.faceUp) as CardEntity[];
    const hasDuke = all.some(c => c.data.name === "Duke Aren Drakos" && c.data.isEnemy === isEnemy);
    return all.filter(c => c.data.isEnemy === isEnemy && (hasDuke || c.data.faction === "Vampyre")).length;
  }

  /** Lycandor Flip: "for each Graveborn you have in play" */
  public countGravebornForLycandorFlip(ownerIsEnemy: boolean, flippingSource: CardEntity): number {
    let n = this.countGravebornInPlay(ownerIsEnemy);
    if (
      flippingSource.data.type === 'Graveborn' &&
      flippingSource.data.isEnemy === ownerIsEnemy &&
      !flippingSource.data.faceUp
    ) {
      n += 1;
    }
    return n;
  }

  // Test suite compatibility aliases
  public countHorsemenInPlay(isEnemy: boolean): number {
    return this.countGravebornInPlay(isEnemy);
  }
  public countHorsemenForPestilenceFlip(ownerIsEnemy: boolean, flippingSource: CardEntity): number {
    return this.countGravebornForLycandorFlip(ownerIsEnemy, flippingSource);
  }

  private static readonly BOARD_PRESENCE_NAMES = new Set(['Dawn', 'Garmr', 'Pazoo', 'Grelyn Zilkos', 'Oriel the Bold', 'Oriel The bold', 'Valtarious']);

  private isCardInPlayZone(card: CardEntity): boolean {
    const bf = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield];
    if (bf.some(c => c === card)) return true;
    return this.controller.seals.some(s => s.champion === card);
  }

  /** Expected Power Marker contribution from board-presence and dynamic faction rules. */
  public computeExpectedBoardPresencePower(card: CardEntity): number {
    if (!card.data.faceUp || !this.isCardInPlayZone(card)) return 0;

    const all = [
      ...this.controller.playerBattlefield,
      ...this.controller.enemyBattlefield,
      ...this.controller.seals.map(s => s.champion)
    ].filter((c): c is CardEntity => c !== null && c.data.faceUp);

    if (card.data.dynamicFactionPowerBonus) {
      const { faction, bonusPerCard, excludeSelf } = card.data.dynamicFactionPowerBonus;
      const count = all.filter(c => c.data.faction === faction && (excludeSelf ? c !== card : true)).length;
      return bonusPerCard * count;
    }

    if (card.data.name === 'Grelyn Zilkos') {
      const count = all.filter(c => c.data.faction === 'Avatars of light' && c !== card).length;
      return 2 * count;
    }
    if (card.data.name === 'Oriel the Bold' || card.data.name === 'Oriel The bold') {
      const count = all.filter(c => c.data.faction === 'Celestial').length;
      return 2 * count;
    }
    if (card.data.name === 'Valtarious') {
      const count = all.filter(c => c.data.faction === 'Lycan').length;
      return 2 * count;
    }
    if (card.data.name === 'Lord Alaric' && !card.data.hasActivate) {
      const count = all.filter(c => (c.data.faction === 'Vampyre' || c.data.name === 'Duke Aren Drakos') && c !== card).length;
      return 2 * count;
    }
    if (card.data.name === 'Dawn') {
      const count = all.filter(c => c.data.faction === 'Avatars of light').length;
      return card.data.type === 'Oathbringer' ? 2 * count : count;
    }
    if (card.data.name === 'Garmr') {
      const inPlay = all.filter(c => c.data.faction === 'Lycan').length;
      const inLimbo = [...this.controller.playerLimbo, ...this.controller.enemyLimbo]
        .filter(c => c.data.faction === 'Lycan').length;
      return inPlay + inLimbo;
    }
    if (card.data.name === 'Pazoo') {
      return 2 * this.countGravebornInPlay(card.data.isEnemy);
    }
    return 0;
  }

  public resetBoardPresencePowerTracking(): void {
    const zones: (CardEntity | null | undefined)[][] = [
      this.controller.playerBattlefield,
      this.controller.enemyBattlefield,
      this.controller.seals.map(s => s.champion),
      this.controller.playerLimbo,
      this.controller.enemyLimbo,
      this.controller.playerGraveyard,
      this.controller.enemyGraveyard
    ];
    for (const z of zones) {
      for (const c of z) {
        if (c?.data) c.data.boardPresencePowerMarkers = 0;
      }
    }
  }

  public afterBulkPowerMarkersCleared(): void {
    this.resetBoardPresencePowerTracking();
    this.syncBoardPresencePowerMarkers();
  }

  public stripBoardPresencePowerFromCard(card: CardEntity): void {
    const t = card.data.boardPresencePowerMarkers ?? 0;
    if (t) {
      card.data.powerMarkers -= t;
      card.data.boardPresencePowerMarkers = 0;
      card.updateVisualMarkers();
    }
  }

  public syncBoardPresencePowerMarkers(): void {
    const all = [
      ...this.controller.playerBattlefield,
      ...this.controller.enemyBattlefield,
      ...this.controller.seals.map(s => s.champion)
    ].filter(c => c !== null) as CardEntity[];

    all.forEach(c => {
      if (c.data.dynamicFactionPowerBonus || AbilityManager.BOARD_PRESENCE_NAMES.has(c.data.name)) {
        const expected = this.computeExpectedBoardPresencePower(c);
        const currentTracking = c.data.boardPresencePowerMarkers ?? 0;
        const delta = expected - currentTracking;
        if (delta !== 0) {
          c.data.powerMarkers += delta;
          c.data.boardPresencePowerMarkers = expected;
          c.updateVisualMarkers();
        }
      }
    });
  }

  public enforceZeroPowerDestruction() {
    const all = [
      ...this.controller.playerBattlefield,
      ...this.controller.enemyBattlefield,
      ...this.controller.seals.map(s => s.champion)
    ].filter(c => c !== null) as CardEntity[];

    for (const c of all) {
      if (c.data.type !== 'Creature') continue;
      const p = c.data.power + c.data.powerMarkers - c.data.weaknessMarkers;
      if (p <= 0) {
        this.controller.addLog(`${c.data.name}'s effective Power is ${p} (<= 0) and is destroyed.`);
        const idxP = this.controller.playerBattlefield.indexOf(c);
        const idxE = this.controller.enemyBattlefield.indexOf(c);
        const seal = this.controller.seals.find(s => s.champion === c);
        const killer = { cardName: 'Markers', cause: 'ability' as const };
        if (seal) {
          this.controller.destroyCard(c, c.data.isEnemy, seal.index, true, killer);
          seal.champion = null;
        } else if (idxP !== -1) {
          this.controller.destroyCard(c, false, idxP, false, killer);
        } else if (idxE !== -1) {
          this.controller.destroyCard(c, true, idxE, false, killer);
        }
      }
    }
  }

  public async handleActivateAbility(source: CardEntity, isAI: boolean): Promise<void> {
    // 1. Dawn (formerly The Spinner): Activate = Win if 4 Oathbringers (Light) in play and at least one Champion on a Seal.
    if (source.data.name === "Dawn") {
      const isEnemy = source.data.isEnemy;
      const lightCardsInPlay = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && (c as CardEntity).data.faceUp && c.data.faction === "Avatars of light" && c.data.isEnemy === isEnemy) as CardEntity[];
      const count = lightCardsInPlay.length;
      const hasChampionOnSeal = this.controller.seals.some(s => s.champion && s.champion.data.isEnemy === isEnemy);
      if (count >= 4 && hasChampionOnSeal) {
        if (source && source.data) source.data.hasActivatedThisRound = true;
        this.controller.addLog(`Dawn: 4+ Oathbringers in play and a Champion on a Seal — you win!`);
        (this.controller as any).phaseManager.finalizeGame("Dawn (4 Oathbringers + Champion on Seal)", isEnemy ? 'enemy' : 'player');
        return;
      }
      this.controller.addLog(`Dawn activates (${count} Oathbringers in play, Champion on Seal: ${hasChampionOnSeal}).`);
      return;
    }

    // 2. Bella Winterfang: Activate = Destroy 1 Marker type on any Creature.
    if (source.data.name === "Bella" || source.data.name === "Bella Winterfang") {
      const allBoard = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && (c as CardEntity).data.faceUp && ((c as CardEntity).data.powerMarkers > 0 || (c as CardEntity).data.weaknessMarkers > 0)) as CardEntity[];
      if (allBoard.length === 0) {
        this.controller.addLog(`${source.data.name}: No creatures with markers to target.`);
        return;
      }
      if (isAI) {
        const target = pickBellaTarget(source, allBoard, this.controller.seals);
        if (target) {
          this.applyAbilityEffect(target, { source, effect: 'destroy_marker' });
        }
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.ABILITY_TARGETING,
        instructionText: `${source.data.name}: Select a creature to destroy 1 marker type from.`
      });
      this.controller.zoomOut();
      return new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = { source, effect: 'destroy_marker', targetType: 'creature', validTargets: allBoard, canHold: true };
      });
    }

    // 3. Calmadious (formerly The Almighty) / Skarados (formerly The Destroyer) / Metatron (formerly Seraphim): Destroy all/one marker type(s)
    if (source.data.name === "Calmadious" || source.data.name === "Skarados" || source.data.name === "Metatron") {
      const allBoard = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && (c as CardEntity).data.faceUp && !this.isImmuneToAbilities(c as CardEntity, source)) as CardEntity[];
      const isAlmightyOrDestroyer = source.data.name === "Calmadious" || source.data.name === "Skarados";
      
      const key = (choice: 'power' | 'weakness') => choice === 'power' ? 'powerMarkers' : 'weaknessMarkers';
      const typeName = (choice: 'power' | 'weakness') => choice === 'power' ? 'Power' : 'Weakness';
      
      if (isAlmightyOrDestroyer) {
        const totalP = allBoard.reduce((s, c) => s + c.data.powerMarkers, 0);
        const totalW = allBoard.reduce((s, c) => s + c.data.weaknessMarkers, 0);

        if (isAI) {
          const choice: 'power' | 'weakness' = totalP >= totalW && totalP > 0 ? 'power' : totalW > 0 ? 'weakness' : 'power';
          let count = 0;
          allBoard.forEach(c => {
            count += c.data[key(choice)];
            c.data[key(choice)] = 0;
            c.updateVisualMarkers();
          });
          if (source && source.data) source.data.hasActivatedThisRound = true;
          this.controller.addLog(`${source.data.name} destroys all ${typeName(choice)} Markers in play (${count} removed).`);
          if (choice === 'power') this.afterBulkPowerMarkersCleared();
          return;
        }

        if (totalP === 0 && totalW === 0) {
          this.controller.addLog(`${source.data.name}: No markers in play to destroy. Ability skipped.`);
          return;
        }
        
        this.controller.updateState({
          decisionContext: 'DESTROYER_MARKER_TYPE',
          instructionText: `${source.data.name}: Choose which marker type to eliminate across all cards.`,
          decisionMessage: "Destroy all Power Markers in play, or all Weakness Markers in play (both sides). Choose one type."
        });
        this.controller.zoomOut();
        const choice = await new Promise<'power' | 'weakness'>((resolve) => {
          (this.controller as any).markerTypeCallback = resolve;
        });
        this.controller.updateState({ decisionContext: undefined, decisionMessage: undefined });
        if (choice) {
          if (source && source.data) source.data.hasActivatedThisRound = true;
          let count = 0;
          allBoard.forEach(c => {
            count += c.data[key(choice)];
            c.data[key(choice)] = 0;
            c.updateVisualMarkers();
          });
          this.controller.addLog(`${source.data.name} destroys all ${typeName(choice)} Markers in play (${count} removed).`);
          if (choice === 'power') this.afterBulkPowerMarkersCleared();
        }
        return;
      } else {
        const validTargets = allBoard.filter(c => c.data.powerMarkers > 0 || c.data.weaknessMarkers > 0);
        if (validTargets.length === 0) {
          this.controller.addLog("Metatron: No creatures with markers to target.");
          return;
        }
        if (isAI) {
          const enemyWithPower = validTargets.find(c => c.data.isEnemy !== source.data.isEnemy && c.data.powerMarkers > 0);
          const allyWithWeakness = validTargets.find(c => c.data.isEnemy === source.data.isEnemy && c.data.weaknessMarkers > 0);
          const target = enemyWithPower || allyWithWeakness || validTargets[0];
          const choice: 'power' | 'weakness' =
            target.data.isEnemy !== source.data.isEnemy
              ? (target.data.powerMarkers > 0 ? 'power' : 'weakness')
              : (target.data.weaknessMarkers > 0 ? 'weakness' : 'power');
          const count = target.data[key(choice)];
          target.data[key(choice)] = 0;
          target.updateVisualMarkers();
          if (source && source.data) source.data.hasActivatedThisRound = true;
          this.controller.addLog(`Enemy Metatron destroys all ${typeName(choice)} Markers on ${target.data.name} (${count} removed).`);
          if (choice === 'power') this.afterBulkPowerMarkersCleared();
          return;
        }
        this.controller.updateState({
          currentPhase: Phase.ABILITY_TARGETING,
          instructionText: "Metatron: Select a creature to destroy one marker type on."
        });
        this.controller.zoomOut();
        const target = await new Promise<CardEntity | null>((resolve) => {
          this.metatronResolve = resolve;
          (this.controller as any).pendingAbilityData = { source, effect: 'metatron_select_type', targetType: 'creature', validTargets, canHold: true };
        });

        if (target) {
          if (this.isImmuneToAbilities(target, source)) {
            this.controller.addLog(`${target.data.name} is immune to ${source.data.name}'s ability.`);
          } else {
            this.controller.updateState({
              decisionContext: 'DESTROYER_MARKER_TYPE',
              instructionText: "Metatron: Choose which marker type to eliminate on the chosen creature.",
              decisionMessage: `Destroy all Power Markers or all Weakness Markers on ${target.data.name}.`
            });
            const choice = await new Promise<'power' | 'weakness' | null>((resolve) => {
              (this.controller as any).markerTypeCallback = resolve;
            });
            this.controller.updateState({ decisionContext: undefined, decisionMessage: undefined });
            if (choice) {
              const count = target.data[key(choice)];
              target.data[key(choice)] = 0;
              target.updateVisualMarkers();
              if (source && source.data) source.data.hasActivatedThisRound = true;
              this.controller.addLog(`${source.data.name} destroys all ${typeName(choice)} Markers on ${target.data.name} (${count} removed).`);
              if (choice === 'power') this.afterBulkPowerMarkersCleared();
            }
          }
        }

        const nextPhase = this.controller.currentResolvingSealIndex !== -1 ? Phase.RESOLUTION : Phase.PREP;
        this.controller.updateState({ currentPhase: nextPhase, instructionText: '', isSelectingLimboTarget: false });
        if (this.controller.currentResolvingSealIndex !== -1) this.controller.zoomIn(this.controller.currentResolvingSealIndex);
        this.controller.pendingAbilityData = null;
        if ((this.controller as any).resolutionCallback) {
          (this.controller as any).resolutionCallback();
          (this.controller as any).resolutionCallback = null;
        }
        return;
      }
    }

    // 4. Coal (formerly Saint Michael): Activate = win if control 5+ Seals with Champions
    if (source.data.name === "Coal") {
      const isEnemy = source.data.isEnemy;
      const sealsWithChampion = this.controller.seals.filter(s => s.champion && s.champion.data.isEnemy === isEnemy).length;
      if (sealsWithChampion >= 5) {
        if (source && source.data) source.data.hasActivatedThisRound = true;
        this.controller.addLog(`${source.data.name}: You control ${sealsWithChampion} Seals with Champions — you win!`);
        (this.controller as any).phaseManager.finalizeGame("Five Seals with Champions", isEnemy ? 'enemy' : 'player');
        return;
      }
      this.controller.addLog(`${source.data.name} activates (${sealsWithChampion}/5 Seals with Champions).`);
      return;
    }

    // 5. Karlyah (formerly Lilith): Activate = win if control 5+ Seals with Champions
    if (source.data.name === "Karlyah") {
      const isEnemy = source.data.isEnemy;
      const sealsWithChampion = this.controller.seals.filter(s => s.champion && s.champion.data.isEnemy === isEnemy).length;
      if (sealsWithChampion >= 5) {
        if (source && source.data) source.data.hasActivatedThisRound = true;
        this.controller.addLog(`${source.data.name}: You control ${sealsWithChampion} Seals with Champions — you win!`);
        (this.controller as any).phaseManager.finalizeGame("Five Seals with Champions", isEnemy ? 'enemy' : 'player');
        return;
      }
      this.controller.addLog(`${source.data.name} activates (${sealsWithChampion}/5 Seals with Champions).`);
      return;
    }

    // 6. Nix (formerly Death): Activate = Win if 4 Graveborn in play and a Champion on a Seal.
    if (source.data.name === "Nix") {
      const isEnemy = source.data.isEnemy;
      const gravebornCount = this.countGravebornInPlay(isEnemy);
      const hasChampionOnSeal = this.controller.seals.some(s => s.champion && s.champion.data.isEnemy === isEnemy);
      if (gravebornCount >= 4 && hasChampionOnSeal) {
        if (source && source.data) source.data.hasActivatedThisRound = true;
        this.controller.addLog(`${source.data.name}: 4+ Graveborn in play and a Champion on a Seal — you win!`);
        (this.controller as any).phaseManager.finalizeGame("Graveborn (4 Graveborn + Champion on Seal)", isEnemy ? 'enemy' : 'player');
        return;
      }
      this.controller.addLog(`${source.data.name} activates (${gravebornCount} Graveborn, Champion on Seal: ${hasChampionOnSeal}).`);
      return;
    }

    // 7. Lord Alaric (formerly Lord): Activate = Place +1 Power Marker on Alaric for each Vampyre in play
    if (source.data.name === "Lord Alaric") {
      const isEnemy = source.data.isEnemy;
      const count = this.countVampyresInPlay(isEnemy);
      source.data.powerMarkers += count;
      source.updateVisualMarkers();
      if (source && source.data) source.data.hasActivatedThisRound = true;
      this.controller.addLog(`${source.data.name} gains ${count} Power Markers (one per Vampyre in play).`);
      return;
    }

    // 8. Anakim the Wise: Activate = Place a Ward Marker on any Vacant seal.
    if (source.data.name === "Anakim The Wise" || source.data.name === "Anakim the Wise") {
      const vacantSeals = this.controller.seals.filter(s => !s.champion && !s.hasWard);
      if (vacantSeals.length === 0) {
        this.controller.addLog(`${source.data.name}: No vacant seals available for Ward Marker.`);
        return;
      }
      if (isAI) {
        const eAlign = this.controller.state.playerAlignment === Alignment.LIGHT ? Alignment.DARK : Alignment.LIGHT;
        const targetSeal = vacantSeals.find(s => s.alignment !== eAlign) || vacantSeals[0];
        if (targetSeal) {
          targetSeal.setWard(true);
          if (source && source.data) source.data.hasActivatedThisRound = true;
          this.controller.addLog(`Enemy ${source.data.name} places a Ward Marker on Seal ${targetSeal.index + 1}.`);
        }
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.SEAL_TARGETING,
        instructionText: `${source.data.name}: Choose a Vacant Seal to place a Ward Marker on.`
      });
      this.controller.zoomOut();
      const targetIdx = await new Promise<number>((resolve) => {
        (this.controller as any).sealSelectionCallback = resolve;
      });
      if (targetIdx >= 0 && targetIdx < this.controller.seals.length) {
        const seal = this.controller.seals[targetIdx];
        if (!seal.champion) {
          seal.setWard(true);
          if (source && source.data) source.data.hasActivatedThisRound = true;
          this.controller.addLog(`${source.data.name} places a Ward Marker on Seal ${targetIdx + 1}.`);
        }
      }
      return;
    }

    // 9. Ulfric Thorne (formerly Beta): Activate = Place a +2 Power Marker on any creature.
    if (source.data.name === "Ulfric Thorne") {
      const allBoard = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && (c as CardEntity).data.faceUp && !this.isImmuneToAbilities(c as CardEntity, source)) as CardEntity[];
      if (allBoard.length === 0) return;
      if (isAI) {
        const allies = allBoard.filter(c => c.data.isEnemy === source.data.isEnemy);
        const target = allies.length > 0 ? pickBestAllyPowerTarget(allies, this.controller.seals) : allBoard[0];
        if (target) {
          target.data.powerMarkers += 2;
          target.updateVisualMarkers();
          if (source && source.data) source.data.hasActivatedThisRound = true;
          this.controller.addLog(`Enemy Ulfric Thorne places +2 Power Marker on ${target.data.name}.`);
        }
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.ABILITY_TARGETING,
        instructionText: "Ulfric Thorne: Choose a creature to place +2 Power Marker on."
      });
      this.controller.zoomOut();
      return new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = { source, effect: 'place_power', markerPower: 2, targetType: 'creature', validTargets: allBoard, canHold: true };
      });
    }

    // 10. Mammon (formerly Greed): Activate = Transfer all Power Markers in play to this creature.
    if (source.data.name === "Mammon") {
      const allBoard = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && c !== source && (c as CardEntity).data.faceUp && !this.isImmuneToAbilities(c as CardEntity, source)) as CardEntity[];
      let transferred = 0;
      allBoard.forEach(c => {
        transferred += c.data.powerMarkers;
        c.data.powerMarkers = 0;
        c.updateVisualMarkers();
      });
      source.data.powerMarkers += transferred;
      source.updateVisualMarkers();
      if (source && source.data) source.data.hasActivatedThisRound = true;
      this.controller.addLog(`${source.data.name} transfers all ${transferred} Power Markers in play to itself.`);
      this.afterBulkPowerMarkersCleared();
      return;
    }

    // 11. Bogva: Activate = Destroy any Creature in play with a Weakness Marker on it.
    if (source.data.name === "Bogva") {
      await this.handleBogvaDestroyAction(source, isAI);
      return;
    }
  }

  public async allocateCounters(card: CardEntity, isAI: boolean): Promise<void> {
    const data = card.data;
    let powerPool = data.markerPower || 0;
    let weaknessPool = data.markerWeakness || 0;
    const maxPerTarget = data.name === 'Varg Greyback' ? 1 : Infinity;

    if (isAI) {
      const seals = this.controller.seals;
      const sourceIsEnemy = card.data.isEnemy;
      const myBf = sourceIsEnemy ? this.controller.enemyBattlefield : this.controller.playerBattlefield;
      const theirBf = sourceIsEnemy ? this.controller.playerBattlefield : this.controller.enemyBattlefield;
      const myUnits = myBf.filter(c => c !== null && (c as CardEntity).data.faceUp) as CardEntity[];
      const enemyUnits = theirBf.filter(c => c !== null && (c as CardEntity).data.faceUp) as CardEntity[];
      const chosenPowerTargets = new Set<CardEntity>();

      for (let i = 0; i < powerPool; i++) {
        const candidates = myUnits.filter(
          (c) => !this.isImmuneToAbilities(c, card) && (maxPerTarget > 1 || !chosenPowerTargets.has(c))
        );
        if (candidates.length === 0) break;
        const t = pickBestAllyPowerTarget(candidates, seals);
        if (t) {
          t.data.powerMarkers++;
          t.updateVisualMarkers();
          chosenPowerTargets.add(t);
        }
      }
      for (let i = 0; i < weaknessPool; i++) {
        const candidates = enemyUnits.filter((c) => !this.isImmuneToAbilities(c, card));
        const t = pickBestEnemyWeaknessTarget(candidates, seals);
        if (t) {
          t.data.weaknessMarkers++;
          t.updateVisualMarkers();
        }
      }
      return Promise.resolve();
    } else {
      this.controller.abilitySourceCard = card;
      (this.controller as any).pendingAbilityData = {
        source: card,
        allocatedTargets: new Set<CardEntity>(),
        maxPerTarget
      };
      this.controller.updateState({ 
        currentPhase: Phase.COUNTER_ALLOCATION, 
        powerPool, 
        weaknessPool,
        abilitySourceCardName: card.data.name
      });
      this.controller.zoomOut();
      return new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
      });
    }
  }

  public applyAbilityEffect(target: CardEntity, pendingAbilityData: any) {
    if (!pendingAbilityData) return;
    const { effect, source } = pendingAbilityData;

    if (source && source.data && (source.data.hasActivate || source.data.hasTargetedAbility || source.data.name === 'Bogva')) {
      source.data.hasActivatedThisRound = true;
    }

    if (effect === 'metatron_select_type' || effect === 'select_duplicate_to_keep') {
      if (this.metatronResolve) {
        this.metatronResolve(target);
        this.metatronResolve = null;
      }
      return;
    }

    if (effect === 'sacrifice_own') {
      const idxP = this.controller.playerBattlefield.indexOf(target);
      const idxE = this.controller.enemyBattlefield.indexOf(target);
      const seal = this.controller.seals.find(s => s.champion === target);
      const killer = { cardName: source?.data?.name ?? 'Desire', cause: 'ability' as const };
      if (seal) {
        this.controller.destroyCard(target, target.data.isEnemy, seal.index, true, killer);
        seal.champion = null;
      } else if (idxP !== -1) {
        this.controller.destroyCard(target, false, idxP, false, killer);
      } else if (idxE !== -1) {
        this.controller.destroyCard(target, true, idxE, false, killer);
      }
      this.controller.addLog(`${source?.data?.name ?? 'Desire'}: ${target.data.name} is sacrificed.`);
      this.syncBoardPresencePowerMarkers();
      return;
    }
    
    if (effect === 'sentinel_absorb') {
      const powerValue = target.data.power;
      source.data.powerMarkers += powerValue;
      source.updateVisualMarkers();
      this.controller.addLog(`${source.data.name} gains ${powerValue} Power Markers from ${target.data.name}'s Power Value in Limbo.`);
      this.syncBoardPresencePowerMarkers();
      return;
    }

    if (this.isImmuneToAbilities(target, source)) {
      this.controller.addLog(`${target.data.name} is immune to ${source.data.name}'s ability`);
      return;
    }

    if (effect === 'saint_michael_destroy') {
      const idxP = this.controller.playerBattlefield.indexOf(target);
      const idxE = this.controller.enemyBattlefield.indexOf(target);
      const seal = this.controller.seals.find(s => s.champion === target);
      const killedBy = { cardName: source.data.name, cause: 'ability' as const };
      if (seal) {
        this.controller.destroyCard(target, target.data.isEnemy, seal.index, true, killedBy);
        seal.champion = null;
      } else if (idxP !== -1) this.controller.destroyCard(target, false, idxP, false, killedBy);
      else if (idxE !== -1) this.controller.destroyCard(target, true, idxE, false, killedBy);
      this.controller.addLog(`${source.data.name} is moved to the Graveyard.`);
      this.moveToGraveyard(source);
      return;
    }

    if (effect === 'destroy_or_marker') {
      if (target.data.powerMarkers > 0 || target.data.weaknessMarkers > 0) {
        if (target.data.powerMarkers > 0) {
          target.data.powerMarkers--;
          this.controller.addLog(`${source.data.name} destroys a Power Marker on ${target.data.name}.`);
        } else {
          target.data.weaknessMarkers--;
          this.controller.addLog(`${source.data.name} destroys a Weakness Marker on ${target.data.name}.`);
        }
        target.updateVisualMarkers();
      } else {
        const idxP = this.controller.playerBattlefield.indexOf(target);
        const idxE = this.controller.enemyBattlefield.indexOf(target);
        const seal = this.controller.seals.find(s => s.champion === target);
        const killedBy = { cardName: source.data.name, cause: 'ability' as const };
        if (seal) {
          this.controller.destroyCard(target, target.data.isEnemy, seal.index, true, killedBy);
          seal.champion = null;
        } else if (idxP !== -1) this.controller.destroyCard(target, false, idxP, false, killedBy);
        else if (idxE !== -1) this.controller.destroyCard(target, true, idxE, false, killedBy);
      }
      return;
    }

    if (effect === 'destroy_creature_on_seal' || effect === 'destroy_champion_on_seal') {
      const seal = this.controller.seals.find(s => s.champion === target);
      const idxP = this.controller.playerBattlefield.indexOf(target);
      const idxE = this.controller.enemyBattlefield.indexOf(target);
      const killedBy = { cardName: source.data.name, cause: 'ability' as const };
      if (seal) {
        this.controller.destroyCard(target, target.data.isEnemy, seal.index, true, killedBy);
        seal.champion = null;
      } else if (idxP !== -1) {
        this.controller.destroyCard(target, false, idxP, false, killedBy);
      } else if (idxE !== -1) {
        this.controller.destroyCard(target, true, idxE, false, killedBy);
      }
      return;
    }

    if (effect === 'return_champion_to_deck') {
      const idxP = this.controller.playerBattlefield.indexOf(target);
      const idxE = this.controller.enemyBattlefield.indexOf(target);
      const seal = this.controller.seals.find(s => s.champion === target);
      
      if (seal) seal.champion = null;
      else if (idxP !== -1) this.controller.playerBattlefield[idxP] = null;
      else if (idxE !== -1) this.controller.enemyBattlefield[idxE] = null;

      this.controller.addLog(`${source.data.name} places Champion ${target.data.name} on top of its owner's deck.`);
      const deck = target.data.isEnemy ? this.controller.enemyDeck : this.controller.playerDeck;
      const { powerMarkers, weaknessMarkers, faceUp, isInvincible, isSuppressed, boardPresencePowerMarkers, ...baseData } = target.data;
      deck.push({ ...baseData });
      this.stripBoardPresencePowerFromCard(target);
      this.syncBoardPresencePowerMarkers();
      this.moveToGraveyard(source);
      gsap.to(target.mesh.position, { y: 10, duration: 0.5, onComplete: () => {
        this.controller.disposeCard(target);
      }});
      return;
    }

    if (effect === 'destroy_marker') {
      if (source.data.name === "Bella" || source.data.name === "Bella Winterfang") {
        const isAlly = target.data.isEnemy === source.data.isEnemy;
        if (isAlly) {
          if (target.data.weaknessMarkers > 0) {
            const count = target.data.weaknessMarkers;
            target.data.weaknessMarkers = 0;
            this.controller.addLog(`${source.data.name} destroys all (${count}) Weakness Markers on ally ${target.data.name}`);
          } else if (target.data.powerMarkers > 0) {
            const count = target.data.powerMarkers;
            target.data.powerMarkers = 0;
            this.controller.addLog(`${source.data.name} destroys all (${count}) Power Markers on ally ${target.data.name}`);
          } else {
            this.controller.addLog(`No markers to destroy on ${target.data.name}`);
          }
        } else {
          if (target.data.powerMarkers > 0) {
            const count = target.data.powerMarkers;
            target.data.powerMarkers = 0;
            this.controller.addLog(`${source.data.name} destroys all (${count}) Power Markers on opponent ${target.data.name}`);
          } else if (target.data.weaknessMarkers > 0) {
            const count = target.data.weaknessMarkers;
            target.data.weaknessMarkers = 0;
            this.controller.addLog(`${source.data.name} destroys all (${count}) Weakness Markers on opponent ${target.data.name}`);
          } else {
            this.controller.addLog(`No markers to destroy on ${target.data.name}`);
          }
        }
      } else {
        const markerType = pendingAbilityData.markerType as 'power' | 'weakness' | undefined;
        if (markerType === 'power') {
          if (target.data.powerMarkers > 0) {
            target.data.powerMarkers--;
            this.controller.addLog(`${source.data.name} destroys a Power Marker on ${target.data.name}`);
          } else {
            this.controller.addLog(`No Power markers to destroy on ${target.data.name}`);
          }
        } else if (markerType === 'weakness') {
          if (target.data.weaknessMarkers > 0) {
            target.data.weaknessMarkers--;
            this.controller.addLog(`${source.data.name} destroys a Weakness Marker on ${target.data.name}`);
          } else {
            this.controller.addLog(`No Weakness markers to destroy on ${target.data.name}`);
          }
        } else {
          if (target.data.powerMarkers > 0) {
            target.data.powerMarkers--;
            this.controller.addLog(`${source.data.name} destroys a Power Marker on ${target.data.name}`);
          } else if (target.data.weaknessMarkers > 0) {
            target.data.weaknessMarkers--;
            this.controller.addLog(`${source.data.name} destroys a Weakness Marker on ${target.data.name}`);
          } else {
            this.controller.addLog(`No markers to destroy on ${target.data.name}`);
          }
        }
      }
      target.updateVisualMarkers();
    } else if (effect === 'destroy') {
      const idxP = this.controller.playerBattlefield.indexOf(target);
      const idxE = this.controller.enemyBattlefield.indexOf(target);
      const seal = this.controller.seals.find(s => s.champion === target);
      const killedBy = { cardName: source.data.name, cause: 'ability' as const };
      if (seal) {
        this.controller.destroyCard(target, target.data.isEnemy, seal.index, true, killedBy);
        seal.champion = null;
      } else if (idxP !== -1) this.controller.destroyCard(target, false, idxP, false, killedBy);
      else if (idxE !== -1) this.controller.destroyCard(target, true, idxE, false, killedBy);
    } else if (effect === 'return') {
      const idxP = this.controller.playerBattlefield.indexOf(target);
      const idxE = this.controller.enemyBattlefield.indexOf(target);
      const seal = this.controller.seals.find(s => s.champion === target);
      
      if (seal) seal.champion = null;
      else if (idxP !== -1) this.controller.playerBattlefield[idxP] = null;
      else if (idxE !== -1) this.controller.enemyBattlefield[idxE] = null;

      this.controller.addLog(`${source.data.name} places ${target.data.name} on top of its owner's deck`);
      const deck = target.data.isEnemy ? this.controller.enemyDeck : this.controller.playerDeck;
      const { powerMarkers, weaknessMarkers, faceUp, isInvincible, isSuppressed, boardPresencePowerMarkers, ...baseData } = target.data;
      deck.push({ ...baseData });
      this.stripBoardPresencePowerFromCard(target);
      this.syncBoardPresencePowerMarkers();
      gsap.to(target.mesh.position, { y: 10, duration: 0.5, onComplete: () => {
        this.controller.disposeCard(target);
      }});
    } else if (effect === 'place_power') {
      const amount = pendingAbilityData.markerPower ?? source.data.markerPower ?? 3;
      target.data.powerMarkers += amount;
      target.updateVisualMarkers();
      this.controller.addLog(`${source.data.name} places +${amount} Power Marker(s) on ${target.data.name}`);
    } else if (effect === 'place_weakness') {
      const amount = pendingAbilityData.markerWeakness ?? source.data.markerWeakness ?? 3;
      target.data.weaknessMarkers += amount;
      target.updateVisualMarkers();
      this.controller.addLog(`${source.data.name} places -${amount} Weakness Marker(s) on ${target.data.name}`);
    } else if (effect === 'destroy_creature_with_weakness') {
      const idxP = this.controller.playerBattlefield.indexOf(target);
      const idxE = this.controller.enemyBattlefield.indexOf(target);
      const seal = this.controller.seals.find(s => s.champion === target);
      const killedBy = { cardName: source.data.name, cause: 'ability' as const };
      if (seal) {
        this.controller.destroyCard(target, target.data.isEnemy, seal.index, true, killedBy);
        seal.champion = null;
      } else if (idxP !== -1) this.controller.destroyCard(target, false, idxP, false, killedBy);
      else if (idxE !== -1) this.controller.destroyCard(target, true, idxE, false, killedBy);
    }
    if (source && source.data.isActivatingAbility) {
      source.data.isActivatingAbility = false;
    }
    if (source && source.data.hasLimboAbility && (this.controller.playerLimbo.includes(source) || this.controller.enemyLimbo.includes(source))) {
      this.moveToGraveyard(source);
    }
  }

  public returnCreatureToOwnerDeck(target: CardEntity) {
    const idxP = this.controller.playerBattlefield.indexOf(target);
    const idxE = this.controller.enemyBattlefield.indexOf(target);
    const seal = this.controller.seals.find(s => s.champion === target);
    if (seal) seal.champion = null;
    else if (idxP !== -1) this.controller.playerBattlefield[idxP] = null;
    else if (idxE !== -1) this.controller.enemyBattlefield[idxE] = null;
    const deck = target.data.isEnemy ? this.controller.enemyDeck : this.controller.playerDeck;
    const { powerMarkers, weaknessMarkers, faceUp, isInvincible, isSuppressed, boardPresencePowerMarkers, ...baseData } = target.data;
    deck.push({ ...baseData });
    this.stripBoardPresencePowerFromCard(target);
    this.syncBoardPresencePowerMarkers();
    this.controller.addLog(`${target.data.name} is placed on top of its owner's deck.`);
    gsap.to(target.mesh.position, { y: 10, duration: 0.5, onComplete: () => {
      this.controller.disposeCard(target);
    }});
  }

  public getValidAbilityTargets(source: CardEntity, effect: string, targetType?: string): CardEntity[] {
    const allBoard = [
      ...this.controller.playerBattlefield,
      ...this.controller.enemyBattlefield,
      ...this.controller.seals.map(s => s.champion)
    ].filter((c): c is CardEntity => c !== null && c.data.faceUp && !this.isImmuneToAbilities(c, source));

    if (targetType === 'champion') {
      return allBoard.filter(c => c.data.isChampion && c !== source);
    }
    if (targetType === 'champion_on_seal') {
      return this.controller.seals
        .map(s => s.champion)
        .filter((c): c is CardEntity => c !== null && c.data.faceUp && !this.isImmuneToAbilities(c, source));
    }
    if (targetType === 'creature_on_seal') {
      return allBoard.filter(c => 
        c !== source && (
          this.controller.seals.some(s => s.champion === c) ||
          this.controller.seals.some(s => this.controller.playerBattlefield[s.index] === c || this.controller.enemyBattlefield[s.index] === c)
        )
      );
    }
    if (targetType === 'creature_pv_lte_3') {
      return allBoard.filter(c => c.data.power <= 3);
    }
    if (targetType === 'creature_power_gte') {
      const sourcePower = source.data.power + source.data.powerMarkers - source.data.weaknessMarkers;
      return allBoard.filter(c => {
        const p = c.data.power + c.data.powerMarkers - c.data.weaknessMarkers;
        return p >= sourcePower && c !== source;
      });
    }
    if (targetType === 'limbo_creature') {
      return [...this.controller.playerLimbo, ...this.controller.enemyLimbo];
    }
    if (effect === 'destroy_creature_with_weakness') {
      return allBoard.filter(c => c.data.weaknessMarkers > 0);
    }
    if (effect === 'destroy_marker') {
      return allBoard.filter(c => c.data.powerMarkers > 0 || c.data.weaknessMarkers > 0);
    }
    return allBoard.filter(c => c !== source);
  }

  public async handleTargetedAbility(source: CardEntity, isAI: boolean): Promise<void> {
    const data = source.data;
    const effect = data.effect || '';
    const targetType = data.targetType;

    const validTargets = this.getValidAbilityTargets(source, effect, targetType);

    if (validTargets.length === 0) {
      this.controller.addLog(`${source.data.name}: No valid targets found in play. Ability auto-resolves.`);
      if (source && source.data) source.data.isActivatingAbility = false;
      return Promise.resolve();
    }

    if (isAI) {
      let target: CardEntity | null = null;
      if (targetType === 'champion') {
        const foes = validTargets.filter(t => t.data.isEnemy !== source.data.isEnemy);
        target = foes.length > 0 ? pickChampionForLordAlaric(source, foes, this.controller.seals) : null;
      } else if (targetType === 'champion_on_seal' || targetType === 'creature_on_seal') {
        const foes = validTargets.filter(t => t.data.isEnemy !== source.data.isEnemy);
        target = foes.length > 0 ? pickBestHarmTarget(source, foes, this.controller.seals) : null;
      } else if (targetType === 'creature_pv_lte_3') {
        const foes = validTargets.filter(t => t.data.isEnemy !== source.data.isEnemy);
        target = foes.length > 0 ? pickBestHarmTarget(source, foes, this.controller.seals) : null;
      } else if (targetType === 'limbo_creature') {
        const ownerLimbo = source.data.isEnemy ? this.controller.enemyLimbo : this.controller.playerLimbo;
        const ownerPool = validTargets.filter(c => ownerLimbo.includes(c));
        target = ownerPool.length > 0 ? pickLimboForKaelo(ownerPool) : (validTargets.length > 0 ? pickLimboForKaelo(validTargets) : null);
      } else if (targetType === 'creature_power_gte') {
        const foes = validTargets.filter(t => t.data.isEnemy !== source.data.isEnemy);
        if (foes.length > 0) {
          target = foes[0];
          let best = enemyWeaknessScore(target, this.controller.seals);
          for (let i = 1; i < foes.length; i++) {
            const sc = enemyWeaknessScore(foes[i], this.controller.seals);
            if (sc > best) {
              best = sc;
              target = foes[i];
            }
          }
        } else {
          this.controller.addLog(`${source.data.name} finds no enemy creature with Power Value ≥ its own to affect.`);
          target = null;
        }
      } else if (effect === 'place_power') {
        const allies = validTargets.filter(t => t.data.isEnemy === source.data.isEnemy);
        target = allies.length > 0 ? pickBestAllyPowerTarget(allies, this.controller.seals) : validTargets[0];
      } else if (effect === 'place_weakness' || effect === 'destroy' || effect === 'return' || effect === 'destroy_creature_on_seal') {
        const foes = validTargets.filter(t => t.data.isEnemy !== source.data.isEnemy);
        target = foes.length > 0 ? pickBestHarmTarget(source, foes, this.controller.seals) : null;
      } else if (effect === 'destroy_marker') {
        const alliesWithWm = validTargets.filter(t => t.data.isEnemy === source.data.isEnemy && t.data.weaknessMarkers > 0);
        const foesWithPm = validTargets.filter(t => t.data.isEnemy !== source.data.isEnemy && t.data.powerMarkers > 0);
        if (alliesWithWm.length > 0) {
          target = alliesWithWm.reduce((a, b) => (allyPowerBuffScore(a, this.controller.seals) >= allyPowerBuffScore(b, this.controller.seals) ? a : b));
        } else if (foesWithPm.length > 0) {
          target = foesWithPm.reduce((a, b) => (harmTargetScore(source, a, this.controller.seals) >= harmTargetScore(source, b, this.controller.seals) ? a : b));
        } else {
          target = null;
        }
      } else {
        target = validTargets[0];
      }

      if (target) {
        this.applyAbilityEffect(target, {
          source,
          effect: data.effect,
          targetType: data.targetType,
          markerWeakness: data.markerWeakness,
          markerPower: data.markerPower
        });
      }
      return Promise.resolve();
    }

    // Human player targeting
    source.data.isActivatingAbility = true;
    let instructionText = `${source.data.name}: Select a target.`;
    if (targetType === 'champion') {
      instructionText = "Lord Alaric: Choose a Champion to place on top of its owner's deck.";
    } else if (targetType === 'creature_on_seal' || targetType === 'champion_on_seal') {
      instructionText = `${source.data.name}: Choose a creature on a Seal to destroy.`;
    } else if (targetType === 'creature_pv_lte_3') {
      instructionText = `${source.data.name}: Choose a creature with Power Value ≤ 3 to destroy.`;
    } else if (targetType === 'creature_power_gte') {
      instructionText = `Zelus: Choose a creature with Power Value ≥ Zelus's to place -2 Weakness on.`;
    } else if (targetType === 'limbo_creature') {
      instructionText = `${source.data.name}: Choose a creature in Limbo (power value added to ${source.data.name}).`;
    } else if (effect === 'place_power') {
      instructionText = `${source.data.name}: Choose a creature to place +${data.markerPower ?? 3} Power Marker(s) on.`;
    } else if (effect === 'place_weakness') {
      instructionText = `${source.data.name}: Choose a creature to place -${data.markerWeakness ?? 3} Weakness on.`;
    } else if (effect === 'return') {
      instructionText = `${source.data.name}: Choose a creature to place on top of its owner's deck.`;
    }

    this.controller.updateState({
      currentPhase: Phase.ABILITY_TARGETING,
      instructionText,
      isSelectingLimboTarget: targetType === 'limbo_creature'
    });
    this.controller.zoomOut();

    return new Promise<void>((resolve) => {
      let resolved = false;
      const cleanupAndResolve = () => {
        if (resolved) return;
        resolved = true;
        if ((this.controller as any).resolutionCallback === cleanupAndResolve) {
          (this.controller as any).resolutionCallback = null;
          (this.controller as any).pendingAbilityData = null;
        }
        resolve();
      };

      const timer = setTimeout(() => {
        this.controller.addLog(`${source.data.name}: Targeting timed out, auto-resolving.`);
        cleanupAndResolve();
      }, 15000);

      (this.controller as any).resolutionCallback = () => {
        clearTimeout(timer);
        cleanupAndResolve();
      };

      (this.controller as any).pendingAbilityData = {
        source,
        effect: data.effect,
        targetType: data.targetType,
        validTargets,
        markerWeakness: data.markerWeakness,
        markerPower: data.markerPower
      };
    });
  }

  public async handleBogvaDestroyAction(source: CardEntity, isAI: boolean) {
    const validTargets = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
      .filter(c => c !== null && (c as CardEntity).data.faceUp && (c as CardEntity).data.weaknessMarkers > 0) as CardEntity[];
    if (validTargets.length === 0) {
      this.controller.addLog(`${source.data.name} finds no creature with Weakness Markers to destroy.`);
      return;
    }
    if (isAI) {
      const target = pickBogvaDestroyTarget(source, validTargets, this.controller.seals);
      if (target) {
        this.applyAbilityEffect(target, { source, effect: 'destroy_creature_with_weakness' });
      }
      return;
    }
    this.controller.updateState({
      currentPhase: Phase.ABILITY_TARGETING,
      instructionText: "Bogva: Choose a creature with Weakness Markers to destroy."
    });
    this.controller.zoomOut();
    await new Promise<void>((resolve) => {
      (this.controller as any).resolutionCallback = resolve;
      (this.controller as any).pendingAbilityData = { source, effect: 'destroy_creature_with_weakness', validTargets, canHold: true };
    });
  }

  public async handleLimboAbility(card: CardEntity) {
    if (card.data.name === "Tarkidos") {
      const validSeals = this.controller.seals.filter(s => !s.champion);
      if (validSeals.length === 0) {
        this.controller.addLog("Tarkidos: No Seals without a Champion to Purify.");
        this.controller.updateState({ currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP });
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.SEAL_TARGETING,
        instructionText: "Tarkidos: Select a Seal without a Champion to Purify."
      });
      this.controller.zoomOut();
      const targetIdx = await new Promise<number>((resolve) => {
        (this.controller as any).sealSelectionCallback = (idx: number) => {
          const seal = idx >= 0 && idx < this.controller.seals.length ? this.controller.seals[idx] : null;
          if (seal && !seal.champion) {
            resolve(idx);
          } else {
            this.controller.addLog("Invalid target for Tarkidos.");
            resolve(-1);
          }
        };
      });

      if (targetIdx >= 0 && targetIdx < this.controller.seals.length) {
        await this.controller.claimSeal(targetIdx, Alignment.LIGHT, {
          type: 'ability',
          cardName: card.data.name
        });
        this.moveToGraveyard(card);
      }
      this.controller.updateState({
        currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP,
        instructionText: ''
      });
      return;
    }

    if (card.data.name === "Karlyah") {
      const inPlay = (c: CardEntity) =>
        this.controller.playerBattlefield.includes(c) ||
        this.controller.enemyBattlefield.includes(c) ||
        this.controller.seals.some(s => s.champion === c);
      const validTargets = [...new Set(this.controller.cardsThatBattledThisRound)].filter(inPlay);
      if (validTargets.length === 0) {
        this.controller.addLog("Karlyah: No cards that battled this turn are still in play.");
        this.controller.updateState({ currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP });
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.ABILITY_TARGETING,
        instructionText: "Karlyah (Limbo): Select a card that battled this turn to destroy. Karlyah moves to Graveyard."
      });
      this.controller.zoomOut();
      await new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = { source: card, effect: 'saint_michael_destroy', targetType: 'battled', validTargets, canHold: true };
      });
      return;
    }

    if (card.data.name === "Golgothane") {
      const enemyLimbo = card.data.isEnemy ? this.controller.playerLimbo : this.controller.enemyLimbo;
      const enemyDeck = card.data.isEnemy ? this.controller.playerDeck : this.controller.enemyDeck;
      if (enemyLimbo.length === 0) {
        this.controller.addLog("Golgothane: Enemy has no creatures in Limbo to shuffle.");
        this.controller.updateState({ currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP });
        return;
      }
      this.controller.addLog(`Golgothane: Shuffling all ${enemyLimbo.length} enemy creatures from Limbo back into their deck.`);
      while (enemyLimbo.length > 0) {
        const c = enemyLimbo.pop()!;
        const { powerMarkers, weaknessMarkers, faceUp, isInvincible, isSuppressed, boardPresencePowerMarkers, ...baseData } = c.data;
        enemyDeck.push({ ...baseData });
        this.controller.disposeCard(c);
      }
      enemyDeck.sort(() => Math.random() - 0.5);
      this.moveToGraveyard(card);
      this.controller.updateState({ currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP });
      this.syncBoardPresencePowerMarkers();
      return;
    }

    if (card.data.name === "Kaelarion") {
      const champions = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && (c as CardEntity).data.faceUp && (c as CardEntity).data.isChampion) as CardEntity[];
      if (champions.length === 0) {
        this.controller.addLog("Kaelarion: No Champions in play to target.");
        this.controller.updateState({ currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP });
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.ABILITY_TARGETING,
        instructionText: "Kaelarion (Limbo): Select a Champion in play to place on top of its owner's deck."
      });
      this.controller.zoomOut();
      await new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = { source: card, effect: 'return_champion_to_deck', targetType: 'champion', validTargets: champions, canHold: true };
      });
      return;
    }

    if (card.data.name === "Alistar Elren") {
      const targets = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)].filter(c => c !== null && (c as CardEntity).data.faceUp) as CardEntity[];
      if (targets.length === 0) {
        this.controller.addLog("Alistar Elren: No creatures in play to target.");
        this.controller.updateState({ currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP });
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.ABILITY_TARGETING,
        instructionText: "Alistar Elren (Limbo): Select a creature in play to place a -3 Weakness Marker on. Alistar Elren moves to Graveyard."
      });
      this.controller.zoomOut();
      await new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = { source: card, effect: 'place_weakness', targetType: 'creature', validTargets: targets, markerWeakness: 3, canHold: true };
      });
      return;
    }

    if (card.data.name === "Valtarious") {
      const lycans = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
        .filter(c => c !== null && (c as CardEntity).data.faceUp && (c as CardEntity).data.faction === 'Lycan') as CardEntity[];
      if (lycans.length === 0) {
        this.controller.addLog("Valtarious: No Lycan creatures in play to target.");
        this.controller.updateState({ currentPhase: ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP });
        return;
      }
      if (card.data.isEnemy) {
        const allies = lycans.filter(c => c.data.isEnemy === card.data.isEnemy);
        const target = allies.length > 0 ? pickBestAllyPowerTarget(allies, this.controller.seals) : lycans[0];
        if (target) {
          target.data.powerMarkers += 3;
          target.updateVisualMarkers();
          this.moveToGraveyard(card);
          this.controller.addLog(`Valtarious (Limbo) places +3 Power Marker on ${target.data.name}.`);
          this.syncBoardPresencePowerMarkers();
        }
        return;
      }
      this.controller.updateState({
        currentPhase: Phase.ABILITY_TARGETING,
        instructionText: "Valtarious (Limbo): Select a Lycan in play to receive +3 Power Marker."
      });
      this.controller.zoomOut();
      await new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = { source: card, effect: 'place_power', markerPower: 3, targetType: 'creature', validTargets: lycans, canHold: true };
      });
      return;
    }
  }

  public async runEnemyPrepAutomation(): Promise<void> {
    await new Promise((r) => setTimeout(r, 120));
    const snapshot = [...this.controller.enemyLimbo];
    for (const card of snapshot) {
      if (!card.data.isEnemy) continue;
      if (!this.controller.enemyLimbo.includes(card)) continue;
      if (card.data.name === 'Tarkidos') await this.executeEnemyMartyrLimbo(card);
      else if (card.data.name === 'Karlyah') {
        await this.executeEnemyAvatarFinalLimbo(card);
      } else if (card.data.name === 'Golgothane') {
        const playerLimbo = this.controller.playerLimbo;
        if (playerLimbo.length > 0) {
          this.controller.addLog(`Enemy Golgothane: Shuffling all ${playerLimbo.length} player creatures from Limbo back into their deck.`);
          while (playerLimbo.length > 0) {
            const c = playerLimbo.pop()!;
            const { powerMarkers, weaknessMarkers, faceUp, isInvincible, isSuppressed, boardPresencePowerMarkers, ...baseData } = c.data;
            this.controller.playerDeck.push({ ...baseData });
            this.controller.disposeCard(c);
          }
          this.controller.playerDeck.sort(() => Math.random() - 0.5);
          this.moveToGraveyard(card);
        }
      } else if (card.data.name === 'Kaelarion') {
        const champions = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
          .filter(c => c !== null && (c as CardEntity).data.faceUp && (c as CardEntity).data.isChampion) as CardEntity[];
        if (champions.length > 0) {
          const target = pickChampionForLordAlaric(card, champions, this.controller.seals);
          if (target) {
            this.controller.addLog(`Enemy Kaelarion: Placing Champion ${target.data.name} on top of owner's deck.`);
            this.returnCreatureToOwnerDeck(target);
            this.moveToGraveyard(card);
          }
        }
      } else if (card.data.name === 'Alistar Elren') {
        const creatures = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
          .filter(c => c !== null && (c as CardEntity).data.faceUp) as CardEntity[];
        if (creatures.length > 0) {
          const target = pickBestHarmTarget(card, creatures, this.controller.seals);
          if (target) {
            this.applyAbilityEffect(target, { source: card, effect: 'place_weakness', markerWeakness: 3 });
            this.moveToGraveyard(card);
            this.controller.addLog(`Enemy Alistar Elren (Limbo): Places -3 Weakness Marker on ${target.data.name}.`);
          }
        }
      } else if (card.data.name === 'Valtarious') {
        const lycans = [...this.controller.playerBattlefield, ...this.controller.enemyBattlefield, ...this.controller.seals.map(s => s.champion)]
          .filter(c => c !== null && (c as CardEntity).data.faceUp && (c as CardEntity).data.faction === 'Lycan' && (c as CardEntity).data.isEnemy) as CardEntity[];
        if (lycans.length > 0) {
          const target = pickBestAllyPowerTarget(lycans, this.controller.seals);
          if (target) {
            target.data.powerMarkers += 3;
            target.updateVisualMarkers();
            this.moveToGraveyard(card);
            this.controller.addLog(`Enemy Valtarious (Limbo) places +3 Power Marker on ${target.data.name}.`);
          }
        }
      }
    }
    this.syncBoardPresencePowerMarkers();
    this.controller.updateState({});
  }

  private async executeEnemyMartyrLimbo(card: CardEntity): Promise<void> {
    if (!this.controller.enemyLimbo.includes(card) || card.data.name !== 'Tarkidos') return;
    const seal = pickTarkidosNeutralSeal(this.controller.seals);
    if (!seal) return;
    await this.controller.claimSeal(seal.index, Alignment.LIGHT, { type: 'ability', cardName: card.data.name });
    this.moveToGraveyard(card);
    this.controller.addLog(`Enemy Tarkidos purifies Seal ${seal.index + 1} from Limbo.`);
  }

  private async executeEnemyAvatarFinalLimbo(card: CardEntity): Promise<void> {
    if (!this.controller.enemyLimbo.includes(card)) return;
    const inPlay = (c: CardEntity) =>
      this.controller.playerBattlefield.includes(c) ||
      this.controller.enemyBattlefield.includes(c) ||
      this.controller.seals.some((s) => s.champion === c);
    const validTargets = [...new Set(this.controller.cardsThatBattledThisRound)].filter(inPlay);
    if (validTargets.length === 0) return;
    const target = pickAvatarFinalActTarget(card, validTargets, this.controller.seals);
    if (!target) return;
    this.applyAbilityEffect(target, {
      source: card,
      effect: 'saint_michael_destroy',
      targetType: 'battled',
      validTargets,
    });
    this.controller.addLog(`Enemy ${card.data.name} (Limbo) destroys ${target.data.name} that battled last round.`);
  }



  public async checkNullify(source: CardEntity): Promise<boolean> {
    // Card copy (Samyaza & Belphegor): "Nullify the activation of any Creature ability."
    if (source.data.type !== 'Creature') return false;

    const isEnemy = source.data.isEnemy;
    const opponentLimbo = isEnemy ? this.controller.playerLimbo : this.controller.enemyLimbo;
    const nullifier = opponentLimbo.find((c) => (c.data.name === 'Samyaza' || c.data.name === 'Belphegor') && !c.data.isHeldForRound);
    if (!nullifier || !opponentLimbo.includes(nullifier)) return false;

    if (!isEnemy) {
      if (shouldEnemyUseSamyazaAgainst(source)) {
        this.controller.addLog(`Enemy uses ${nullifier.data.name} from Limbo to Nullify ${source.data.name}'s ability!`);
        this.moveToGraveyard(nullifier);
        return true;
      }
      return false;
    }

    this.controller.updateState({
      instructionText: `Use ${nullifier.data.name} from Limbo to Nullify ${source.data.name}?`,
      currentPhase: Phase.ABILITY_TARGETING,
      decisionContext: 'FALLEN_ONE',
      decisionMessage: `Opponent revealed ${source.data.name}. Use ${nullifier.data.name} from your Limbo to nullify its ability? (${nullifier.data.name} is moved to your Graveyard.)`
    });

    const choice = await new Promise<'yes' | 'skip' | 'hold'>((resolve) => {
      (this.controller as any).nullifyCallback = resolve;
    });

    const nextPhase = ((this.controller as any).currentResolvingSealIndex ?? -1) !== -1 ? Phase.RESOLUTION : Phase.PREP;
    this.controller.updateState({
      currentPhase: nextPhase,
      instructionText: '',
      decisionContext: undefined,
      decisionMessage: undefined
    });

    if (choice === 'yes') {
      this.controller.addLog(`Player uses ${nullifier.data.name} from Limbo to Nullify ${source.data.name}'s ability!`);
      this.moveToGraveyard(nullifier);
      return true;
    } else if (choice === 'hold') {
      nullifier.data.isHeldForRound = true;
      this.controller.addLog(`${nullifier.data.name} is held for the rest of the round.`);
    }
    return false;
  }

  public moveToGraveyard(card: CardEntity) {
    const isEnemy = card.data.isEnemy;
    const limbo = isEnemy ? this.controller.enemyLimbo : this.controller.playerLimbo;
    const grave = isEnemy ? this.controller.enemyGraveyard : this.controller.playerGraveyard;
    const graveMesh = isEnemy ? this.controller.enemyGraveyardMesh : this.controller.playerGraveyardMesh;

    if (grave.includes(card)) return;

    const idx = limbo.indexOf(card);
    if (idx === -1) {
      this.controller.addLog(`${card.data.name} is not in Limbo and cannot be moved to the Graveyard this way.`);
      return;
    }
    limbo.splice(idx, 1);
    grave.push(card);

    gsap.to(card.mesh.position, {
      x: graveMesh.position.x + (Math.random() - 0.5),
      y: 0.2 + (grave.length * 0.05),
      z: graveMesh.position.z + (Math.random() - 0.5),
      duration: 0.8
    });
    this.controller.updateState({}); // Refresh counts
    this.syncBoardPresencePowerMarkers();
  }

  public async handleSealTargetAbility(source: CardEntity, isAI: boolean) {
    const pAlign = this.controller.state.playerAlignment;
    const eAlign = pAlign === Alignment.LIGHT ? Alignment.DARK : Alignment.LIGHT;
    let effect = source.data.sealEffect as Alignment | undefined;
    if (source.data.name === "Elowen Thornver") {
      effect = source.data.isEnemy ? eAlign : pAlign;
    }
    const corruptOnly = source.data.name === "Calmadious";
    const purifiedOnly = source.data.name === "Skarados";
    if (isAI) {
      const targetAlign = effect === Alignment.LIGHT ? Alignment.DARK : Alignment.LIGHT;
      let validSeals = this.controller.seals.filter(s => !s.champion && (s.alignment === targetAlign || s.alignment === Alignment.NEUTRAL));
      if (corruptOnly && effect === Alignment.LIGHT) validSeals = validSeals.filter(s => s.alignment === Alignment.DARK);
      if (purifiedOnly && effect === Alignment.DARK) validSeals = validSeals.filter(s => s.alignment === Alignment.LIGHT);
      if (validSeals.length > 0 && effect) {
        const seal = pickSealForEnemySealAbility(validSeals, effect, pAlign, eAlign);
        if (seal) {
          await this.controller.claimSeal(seal.index, effect, {
            type: 'ability',
            cardName: source.data.name
          });
        }
      }
      return Promise.resolve();
    } else {
      const targetAlign = effect === Alignment.LIGHT ? Alignment.DARK : Alignment.LIGHT;
      let validSeals = this.controller.seals.filter(s => !s.champion && (s.alignment === targetAlign || s.alignment === Alignment.NEUTRAL));
      if (corruptOnly && effect === Alignment.LIGHT) {
        validSeals = validSeals.filter(s => s.alignment === Alignment.DARK);
      } else if (purifiedOnly && effect === Alignment.DARK) {
        validSeals = validSeals.filter(s => s.alignment === Alignment.LIGHT);
      } else if (source.data.name === "Elowen Thornver") {
        validSeals = this.controller.seals.filter(s => !s.champion);
      }

      if (validSeals.length === 0) {
        this.controller.addLog(`${source.data.name}: No valid Seals to target. Ability skipped.`);
        return Promise.resolve();
      }

      this.controller.updateState({
        currentPhase: Phase.SEAL_TARGETING,
        instructionText: source.data.name === "Elowen Thornver"
          ? `Elowen Thornver: Select a Seal without a Champion to change to ${effect === Alignment.LIGHT ? 'Light' : 'Dark'}.`
          : corruptOnly && effect === Alignment.LIGHT
          ? "Calmadious: Select a Corrupted (Dark) Seal without a Champion to Purify."
          : purifiedOnly && effect === Alignment.DARK
          ? "Skarados: Select a Purified (Light) Seal without a Champion to Corrupt."
          : `Select an undefended seal to ${effect === Alignment.LIGHT ? 'PURIFY' : 'CORRUPT'}.`
      });
      this.controller.zoomOut();
      return new Promise<void>((resolve) => {
        (this.controller as any).resolutionCallback = resolve;
        (this.controller as any).pendingAbilityData = {
          source,
          effect: effect ?? pAlign,
          corruptOnly: corruptOnly && effect === Alignment.LIGHT,
          purifiedOnly: purifiedOnly && effect === Alignment.DARK
        };
      });
    }
  }
}
