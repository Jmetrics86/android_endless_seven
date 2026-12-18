/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Updated to Variant-2026-08-13 as Canonical Ruleset
 */

import { CardData } from './types';

export const LIGHT_POOL: CardData[] = [
  {
    "name": "Tarkidos",
    "faction": "Avatars of light",
    "type": "Oathbringer",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. During the Battle step, +2 Power, +3 while Championing a Seal. Final Act: While in Limbo, you may move this Avatar into the Graveyard and Purify a Seal without a Champion.",
    "hasLimboAbility": true,
    "battleStepBonusPower": 2,
    "championBattleBonusPower": 3
  },
  {
    "name": "Grelyn Zilkos",
    "faction": "Avatars of light",
    "type": "Oathbringer",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. +2 Power, for each other Oathbringer in play. Flip: Take up to 3 Creatures from Limbo and place it in the Graveyard.",
    "dynamicFactionPowerBonus": {
      "faction": "Avatars of light",
      "bonusPerCard": 2,
      "excludeSelf": true
    }
  },
  {
    "name": "Dawn",
    "faction": "Avatars of light",
    "type": "Oathbringer",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. Flip: Gains a +2 Power Marker for each Oathbringer in play. Activate: If you have 4 Oathbringers in play with at least 1 Champion controlling a Seal, you Win the game.",
    "hasActivate": true
  },
  {
    "name": "Bella Winterfang",
    "faction": "Avatars of light",
    "type": "Oathbringer",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. Flip: Destroy any Creature on any Seal. Activate: Destroy 1 Marker type on any Creature.",
    "hasTargetedAbility": true,
    "effect": "destroy_creature_on_seal",
    "targetType": "creature_on_seal",
    "hasActivate": true
  },
  {
    "name": "Noble the Great",
    "faction": "Avatars of light",
    "type": "Oathbringer",
    "power": 9,
    "isChampion": false,
    "ability": "Haste: Resolve Battle before Flip abilities. After destroying a Creature in Battle, you may destroy any other Creature or Marker type in play.",
    "hasHaste": true
  },
  {
    "name": "Coal",
    "faction": "Avatars of light",
    "type": "Oathbringer",
    "power": 10,
    "isChampion": true,
    "ability": "Champion. Activate: If you control 5 or more Seals with Champions, you Win the game. Final Act: While in Limbo, you may move this Avatar into the Graveyard to prevent a Creature from Championing a Seal.",
    "hasActivate": true,
    "hasLimboAbility": true
  },
  {
    "name": "Calmadious",
    "faction": "Avatars of light",
    "type": "God",
    "power": 15,
    "isChampion": true,
    "ability": "Champion. Flip: Purify any Corrupted Seal without a Champion. Activate: Destroy any 1 Marker type.",
    "hasSealTargetAbility": true,
    "sealEffect": "LIGHT",
    "hasActivate": true
  },
  {
    "name": "Oriel the Bold",
    "faction": "Celestial",
    "type": "Creature",
    "power": 1,
    "isChampion": false,
    "ability": "+2 Power, for each Celestial in play. While this Creature has a Power Value of 1, it Cannot Battle or be Battled. Flip: Change the influence of any 1 Seal without a Champion.",
    "cannotBattleWhilePowerIs1": true,
    "hasSealTargetAbility": true,
    "dynamicFactionPowerBonus": {
      "faction": "Celestial",
      "bonusPerCard": 2,
      "excludeSelf": false
    }
  },
  {
    "name": "Remiel",
    "faction": "Celestial",
    "type": "Creature",
    "power": 2,
    "isChampion": false,
    "ability": "During the Flip step, +3 Power. Flip: Reveal any face-down card; its Flip ability is Nullified.",
    "hasNullify": true,
    "flipStepBonusPower": 3
  },
  {
    "name": "Anakim the Wise",
    "faction": "Celestial",
    "type": "Creature",
    "power": 3,
    "isChampion": false,
    "ability": "Flip: Cannot be destroyed by Battle this turn. Activate: Place a Ward Marker on any Vacant seal. The next time this seal would be Championed or influenced, remove the Ward Marker instead.",
    "hasActivate": true
  },
  {
    "name": "Jophiel",
    "faction": "Celestial",
    "type": "Creature",
    "power": 4,
    "isChampion": false,
    "ability": "Flip: Return any Creature in play to the top of its owner’s deck.",
    "hasTargetedAbility": true,
    "effect": "return",
    "targetType": "creature"
  },
  {
    "name": "Cassiel Haggis",
    "faction": "Celestial",
    "type": "Creature",
    "power": 5,
    "isChampion": false,
    "ability": "Flip: Reveal the top card of your deck. This Creature gains Power Markers equal to that Creature’s Power Value."
  },
  {
    "name": "Samyaza",
    "faction": "Celestial",
    "type": "Creature",
    "power": 6,
    "isChampion": false,
    "ability": "Haste: Resolve combat before Flip abilities. Final Act: While in Limbo, you may move this Creature into the Graveyard to Nullify the activation of any Creature ability.",
    "hasHaste": true,
    "hasLimboAbility": true
  },
  {
    "name": "Metatron",
    "faction": "Celestial",
    "type": "Creature",
    "power": 7,
    "isChampion": true,
    "ability": "Champion. While this Creature Champions a Seal, all other Celestials you control are unaffected by Creature abilities. Activate: Destroy 1 Marker type on any Creature.",
    "hasActivate": true
  },
  {
    "name": "Fenris Lightfoot",
    "faction": "Lycan",
    "type": "Creature",
    "power": 1,
    "isChampion": false,
    "ability": "Haste: Resolve Battle before Flip abilities. Any Creature that Battles this Creature is destroyed at the end of the Round.",
    "hasHaste": true,
    "destroyAttackerEndOfRound": true
  },
  {
    "name": "Luna",
    "faction": "Lycan",
    "type": "Creature",
    "power": 2,
    "isChampion": false,
    "ability": "During the Battle step, +3 Power. Final Act: While in Limbo, if your enemy changes the influence of a Seal without a Champion, you may move this Creature into the Graveyard and Nullify that Action.",
    "hasLimboAbility": true,
    "battleStepBonusPower": 3
  },
  {
    "name": "Varg Greyback",
    "faction": "Lycan",
    "type": "Creature",
    "power": 3,
    "isChampion": false,
    "ability": "During the Flip step, +4 Power. Flip: Place a +1 Power Marker on up to 3 Creatures.",
    "markerPower": 3,
    "needsAllocation": true,
    "flipStepBonusPower": 4
  },
  {
    "name": "Kaelo",
    "faction": "Lycan",
    "type": "Creature",
    "power": 4,
    "isChampion": false,
    "ability": "Flip: Choose a Creature in Limbo, place Power Markers on this Creature equal to that Creature's Power Value.",
    "hasTargetedAbility": true,
    "effect": "sentinel_absorb",
    "targetType": "limbo_creature"
  },
  {
    "name": "Valtarious",
    "faction": "Lycan",
    "type": "Creature",
    "power": 5,
    "isChampion": false,
    "ability": "+2 Power, for each Lycan in play. Final Act: While in Limbo, you may move this Creature into the Graveyard and give any Lycan in play a +3 Power Marker.",
    "hasLimboAbility": true,
    "dynamicFactionPowerBonus": {
      "faction": "Lycan",
      "bonusPerCard": 2,
      "excludeSelf": false
    }
  },
  {
    "name": "Ulfric Thorne",
    "faction": "Lycan",
    "type": "Creature",
    "power": 6,
    "isChampion": false,
    "ability": "Flip: Cannot be destroyed by Battle, this turn. Activate: Place a +2 Power Marker on any Creature.",
    "hasActivate": true
  },
  {
    "name": "Lucian Blackwood",
    "faction": "Lycan",
    "type": "Creature",
    "power": 7,
    "isChampion": true,
    "ability": "Champion. Haste: Resolve Battle before Flip abilities. Place a +2 Power Marker on this Creature after destroying an enemy Creature in Battle.",
    "hasHaste": true
  }
];

export const DARK_POOL: CardData[] = [
  {
    "name": "Golgothane",
    "faction": "Darkness",
    "type": "Graveborn",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. Flip: Destroy any Creature in play. Final Act: While in Limbo, you may move this Creature into the Graveyard and shuffle all Creatures in your enemy's Limbo back into their deck.",
    "hasTargetedAbility": true,
    "effect": "destroy",
    "targetType": "creature",
    "hasLimboAbility": true
  },
  {
    "name": "Lycandor",
    "faction": "Darkness",
    "type": "Graveborn",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. Flip: Place a -3 Weakness Marker on each enemy Creature in play."
  },
  {
    "name": "Umbarax",
    "faction": "Darkness",
    "type": "Graveborn",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. Flip: Cannot be destroyed by Battle this turn. After this Creature destroys a Creature in Battle, Place a +2 Power Marker on this Creature for each other Graveborn in play."
  },
  {
    "name": "Nix",
    "faction": "Darkness",
    "type": "Graveborn",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. Flip: You choose a Creature type; destroy all cards of that type. Activate: If you have 4 Graveborn in play with at least 1 Champion controlling a Seal, you Win the game.",
    "hasActivate": true,
    "effect": "destroy_creature_type"
  },
  {
    "name": "Pazoo",
    "faction": "Darkness",
    "type": "Graveborn",
    "power": 9,
    "isChampion": true,
    "ability": "Champion. +2 Power, for each other Graveborn in play. Flip: You may place any Creature you control in Limbo on top of your deck.",
    "dynamicFactionPowerBonus": {
      "faction": "Darkness",
      "bonusPerCard": 2,
      "excludeSelf": true
    }
  },
  {
    "name": "Karlyah",
    "faction": "Darkness",
    "type": "Graveborn",
    "power": 10,
    "isChampion": true,
    "ability": "Champion. Activate: If you have 5 or more Seals with Champions, you Win the game. Final Act: While in Limbo, you may move this Creature into the Graveyard to destroy a Creature that battled this turn.",
    "hasActivate": true,
    "hasLimboAbility": true
  },
  {
    "name": "Skarados",
    "faction": "Darkness",
    "type": "God",
    "power": 15,
    "isChampion": true,
    "ability": "Champion. Flip: Corrupt any Purified Seal without a Champion. Activate: Destroy any 1 Marker type.",
    "hasSealTargetAbility": true,
    "sealEffect": "DARK",
    "hasActivate": true
  },
  {
    "name": "Bacchus",
    "faction": "Daemon",
    "type": "Creature",
    "power": 1,
    "isChampion": false,
    "ability": "During the Flip step, +4 Power. Flip: Transfer all Power Markers in play to this Creature.",
    "hasGlobalAbility": true,
    "effect": "siphon_power_only",
    "flipStepBonusPower": 4
  },
  {
    "name": "Desire",
    "faction": "Daemon",
    "type": "Creature",
    "power": 2,
    "isChampion": false,
    "ability": "During the Flip step, +4 Power. Flip: All players must choose and Sacrifice a Creature in play.",
    "flipStepBonusPower": 4
  },
  {
    "name": "Zelus",
    "faction": "Daemon",
    "type": "Creature",
    "power": 3,
    "isChampion": false,
    "ability": "During the Battle step, +3 Power. Flip: Place a -2 Weakness Marker on any Creature in play with a Power Value equal to or greater than this Creature.",
    "hasTargetedAbility": true,
    "effect": "place_weakness",
    "targetType": "creature_power_gte",
    "markerWeakness": 2,
    "battleStepBonusPower": 3
  },
  {
    "name": "Belphegor",
    "faction": "Daemon",
    "type": "Creature",
    "power": 4,
    "isChampion": false,
    "ability": "Unaffected by Creature abilities. Flip: Place a -2 Weakness Marker on any Creature. Final Act: While in Limbo, you may move this Creature into the Graveyard to Nullify the activation of any Creature ability.",
    "abilityImmune": true,
    "hasLimboAbility": true,
    "hasTargetedAbility": true,
    "effect": "place_weakness",
    "targetType": "creature",
    "markerWeakness": 2
  },
  {
    "name": "Mammon",
    "faction": "Daemon",
    "type": "Creature",
    "power": 5,
    "isChampion": false,
    "ability": "Flip: Cannot be destroyed by Battle this turn. Activate: Transfer all Power Markers in play to this Creature.",
    "hasActivate": true
  },
  {
    "name": "Alistar Elren",
    "faction": "Daemon",
    "type": "Creature",
    "power": 6,
    "isChampion": false,
    "ability": "Flip: Place a -3 Weakness Marker on any Creature in play. Final Act: While in Limbo, you may move this Creature into the Graveyard and place a -3 Weakness Marker on any Creature in play.",
    "hasLimboAbility": true,
    "hasTargetedAbility": true,
    "effect": "place_weakness",
    "targetType": "creature",
    "markerWeakness": 3
  },
  {
    "name": "Bogva",
    "faction": "Daemon",
    "type": "Creature",
    "power": 7,
    "isChampion": true,
    "ability": "Champion. Flip: Place a -1 Weakness Marker on each enemy Creature in play. Activate: Destroy any Creature in play that has a Weakness Marker on it.",
    "hasActivate": true,
    "markerWeakness": 1
  },
  {
    "name": "Cyprian",
    "faction": "Vampyre",
    "type": "Creature",
    "power": 1,
    "isChampion": false,
    "ability": "Cannot Battle or be Battled. Flip: Place a +3 Power Marker on any Creature. Sacrifice this Creature at the end of the Round.",
    "hasTargetedAbility": true,
    "effect": "place_power",
    "targetType": "creature",
    "markerPower": 3,
    "cannotBattleOrBeBattled": true,
    "sacrificeEndOfTurn": true
  },
  {
    "name": "Valerius Nightshade",
    "faction": "Vampyre",
    "type": "Creature",
    "power": 2,
    "isChampion": false,
    "ability": "During the Battle step, +3 Power. Haste: Resolve Battle before Flip abilities. Any Creature Battling this Creature has its Flip ability Nullified.",
    "hasHaste": true,
    "battleStepBonusPower": 3
  },
  {
    "name": "Elowen Thornver",
    "faction": "Vampyre",
    "type": "Creature",
    "power": 3,
    "isChampion": false,
    "ability": "During the Battle step, +3 Power. Any Creature that Battles this Creature is destroyed at the end of the round.",
    "battleStepBonusPower": 3,
    "destroyAttackerEndOfRound": true
  },
  {
    "name": "Kaelarion",
    "faction": "Vampyre",
    "type": "Creature",
    "power": 4,
    "isChampion": false,
    "ability": "Flip: Destroy any one Creature. At the end of the round place a +2 Power Marker on this Creature. Final Act: While in Limbo, you may move this Creature into the Graveyard and place a Champion on top of its owner's deck.",
    "hasTargetedAbility": true,
    "effect": "destroy",
    "targetType": "creature",
    "hasLimboAbility": true
  },
  {
    "name": "Sulvian Vane",
    "faction": "Vampyre",
    "type": "Creature",
    "power": 5,
    "isChampion": false,
    "ability": "Haste: Resolve Battle before Flip abilities. Any Creature that Battles this Creature is placed on top of its owner’s deck.",
    "hasHaste": true
  },
  {
    "name": "Duke Aren Drakos",
    "faction": "Vampyre",
    "type": "Creature",
    "power": 6,
    "isChampion": false,
    "ability": "During the Battle step, +2 Power. Flip: Return any Creature in play to the top of its owner’s deck.",
    "hasTargetedAbility": true,
    "effect": "return",
    "targetType": "creature",
    "battleStepBonusPower": 2
  },
  {
    "name": "Lord Alaric",
    "faction": "Vampyre",
    "type": "Creature",
    "power": 7,
    "isChampion": true,
    "ability": "Champion. +2 Power, for each other Vampyr in play. Flip: Return any Creature to the top of its owner's deck.",
    "hasTargetedAbility": true,
    "effect": "return",
    "targetType": "creature",
    "dynamicFactionPowerBonus": {
      "faction": "Vampyre",
      "bonusPerCard": 2,
      "excludeSelf": true
    }
  }
];

export const GAME_CONSTANTS = {
  SEVEN: 7,
  SLOT_SPACING: 3.8,
  CARD_W: 2.2,
  CARD_H: 3.2,
  TABLE_SIZE: 400,
  /** Play area table surface (sits on floor under seals/zones). */
  TABLE_PLAY_WIDTH: 48,
  TABLE_PLAY_DEPTH: 20
};

export const GAME_VERSION = "0.0.20";
