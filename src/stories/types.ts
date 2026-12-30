export type ButtonStyle = 'primary' | 'success' | 'danger';

export type StreamSpeed = 'slow' | 'natural' | 'fast';

export interface ActiveButton {
  label: string;
  action: string;
  style?: ButtonStyle;
}

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  year: number;
  gutenbergId: number;
  downloadsLabel: string;
  mood: string;
  hook: string;
  liveChapterLabel?: string;
  available: boolean;
}

export interface SceneChoice {
  label: string;
  nextSceneId: string;
  style?: ButtonStyle;
  addFlag?: string;
  /** Optional whispered line echoed naturally right after the player acts. */
  reaction?: string;
  requiresFlag?: string;
  hideIfFlag?: string;
}

export interface StoryVariant {
  requiresFlag: string;
  text: string;
}

export interface LivingScene {
  id: string;
  /** Optional subtle header line (e.g., location/time stamp in monospace). */
  stamp?: string;
  /** Living paragraphs streamed smoothly like a writer typing in real time. */
  paragraphs: string[];
  /** Optional flag-reactive line woven into the scene when an earlier choice matters. */
  variants?: StoryVariant[];
  /** Short, instinctive Reply Keyboard impulses (never robotic Q&A prompts). */
  choices?: SceneChoice[];
  /** If set, concludes Chapter 1 cleanly with a cliffhanger path badge. */
  ending?: {
    id: string;
    label: string;
    title: string;
    closingLine: string;
  };
}

export interface ReaderState {
  chatId: string;
  username: string | null;
  bookId: string | null;
  sceneId: string | null;
  flags: string[];
  unlockedEndings: string[];
  speed: StreamSpeed;
  activeButtons: ActiveButton[];
  updatedAt: number;
}
