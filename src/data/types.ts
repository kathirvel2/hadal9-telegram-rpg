export type ButtonStyle = 'primary' | 'success' | 'danger';

export interface KeyboardOption {
  label: string;
  action: string;
  style?: ButtonStyle;
}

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
  /** Last Reply Keyboard mapping so tapped button text routes accurately even after restarts. */
  activeButtons?: KeyboardOption[];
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
  style?: ButtonStyle;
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
  style?: ButtonStyle;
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
  /** Atmospheric transmission streamed live (via sendMessageDraft or typing pacing) before the card. */
  prelude?: string;
  /** In-universe radio intercept, log entry, or Choir whisper rendered inside a Telegram blockquote. */
  loreQuote?: string;
  /** Optional tap-to-reveal hidden detail rendered with <tg-spoiler>. */
  spoilerHint?: string;
  body: string;
  onEnterDelta?: StatDelta;
  onEnterItem?: string;
  onEnterFlag?: string;
  monsterId?: string;
  afterCombatNext?: {
    victory: string;
    narrowEscape: string;
    defeat: string;
  };
  endingId?: string;
  choices?: StoryChoice[];
}
