export interface StatDelta {
  oxygen?: number;
  hull?: number;
  clarity?: number;
}

export interface PlayerStats {
  oxygen: number;
  hull: number;
  clarity: number;
}

export interface CombatRecord {
  monsterId: string;
  monsterName: string;
  tacticLabel: string;
  outcome: 'VICTORY' | 'NARROW_ESCAPE' | 'DEFEAT';
  rounds: string[];
  relicProcs: string[];
  delta: StatDelta;
  lootItemId?: string;
}

export interface PlayerState {
  chatId: string;
  username: string | null;
  nodeId: string;
  oxygen: number;
  hull: number;
  clarity: number;
  flags: string[];
  items: string[];
  visited: string[];
  wingCount: number;
  lastCombat: CombatRecord | null;
  runCount: number;
  updatedAt: number;
}

export interface UnlockSummary {
  endings: string[];
  monsters: string[];
  relics: string[];
}

export type TacticAffinity = 'weak' | 'neutral' | 'resist';

export interface CombatTactic {
  id: string;
  label: string;
  shortDesc: string;
  affinity: TacticAffinity;
  bonusItemId?: string;
  bonusFlag?: string;
  basePower: number;
  riskOxygen?: number;
  riskHull?: number;
  riskClarity?: number;
  calmsBoss?: boolean;
  requiresItem?: string;
  requiresFlag?: string;
}

export interface MonsterDef {
  id: string;
  name: string;
  title: string;
  cardKey: string;
  threat: number;
  hp: number;
  attack: number;
  weakHint: string;
  lore: string;
  lootItemId?: string;
  tactics: CombatTactic[];
}

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  rarity: 'Common' | 'Rare' | 'Relic';
  description: string;
  cardKey?: string;
}

export interface EndingDef {
  id: string;
  code: string;
  title: string;
  icon: string;
  tier: 'TRUE ENDING' | 'GOOD ENDING' | 'MYSTERY' | 'SACRIFICE' | 'SURVIVAL' | 'BAD ENDING';
  cardKey: string;
  summary: string;
  epilogue: string;
}

export interface ChoiceCondition {
  requiresItem?: string;
  requiresFlag?: string;
  hideIfFlag?: string;
  minOxygen?: number;
  minHull?: number;
  minClarity?: number;
  maxClarity?: number;
  minWings?: number;
}

export interface StoryChoice {
  label: string;
  nextNodeId: string;
  delta?: StatDelta;
  addItem?: string;
  removeItem?: string;
  addFlag?: string;
  incrementWing?: boolean;
  preludeText?: string;
  condition?: ChoiceCondition;
}

export interface StoryNode {
  id: string;
  chapter: string;
  title: string;
  cardKey: string;
  /** Optional short dramatic beat sent right before the main card (with typing indicator). */
  prelude?: string;
  body: string;
  /** Automatically apply these changes when arriving at the node (first time per visit). */
  onEnterDelta?: StatDelta;
  onEnterItem?: string;
  onEnterFlag?: string;
  /** If set, this node launches an automatic choice-driven combat encounter. */
  monsterId?: string;
  afterCombatNext?: {
    victory: string;
    narrowEscape: string;
    defeat: string;
  };
  /** If set, this node concludes the run with an ending card. */
  endingId?: string;
  choices?: StoryChoice[];
}
