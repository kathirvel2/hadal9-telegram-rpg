                                           

/**
 * Curated shelf of the most downloaded / acclaimed public-domain sci-fi classics
 * from Project Gutenberg. Chapter 1 of Twenty Thousand Leagues Under the Seas is live now;
 * the remaining titles are staged cleanly for future chapters.
 */
export const STORY_LIBRARY             = [
  {
    id: '20k_leagues',
    title: 'Twenty Thousand Leagues Under the Seas',
    author: 'Jules Verne',
    year: 1870,
    gutenbergId: 164,
    downloadsLabel: '44k+ PG downloads',
    mood: 'Deep ocean · Mystery · Wonder',
    hook: 'Something faster than a frigate and lit like iron fire is tearing ships open in the dark Pacific.',
    liveChapterLabel: 'Chapter 1 — Live',
    available: true,
  },
  {
    id: 'frankenstein',
    title: 'Frankenstein',
    author: 'Mary Shelley',
    year: 1818,
    gutenbergId: 84,
    downloadsLabel: '118k+ PG downloads',
    mood: 'Gothic · Creation · Regret',
    hook: 'Rain lashes the skylight as something stitched from winter silence opens yellow eyes.',
    available: false,
  },
  {
    id: 'war_of_the_worlds',
    title: 'The War of the Worlds',
    author: 'H. G. Wells',
    year: 1898,
    gutenbergId: 36,
    downloadsLabel: '50k+ PG downloads',
    mood: 'Invasion · Survival · Dread',
    hook: 'A green cylinder unscrews itself in the quiet Surrey heath while the crowd leans too close.',
    available: false,
  },
  {
    id: 'time_machine',
    title: 'The Time Machine',
    author: 'H. G. Wells',
    year: 1895,
    gutenbergId: 35,
    downloadsLabel: '45k+ PG downloads',
    mood: 'Mystery · Far future · Ruin',
    hook: 'The brass lever slips forward, and the candlelit parlour melts into the year 802,701.',
    available: false,
  },
  {
    id: 'invisible_man',
    title: 'The Invisible Man',
    author: 'H. G. Wells',
    year: 1897,
    gutenbergId: 5230,
    downloadsLabel: '30k+ PG downloads',
    mood: 'Paranoia · Thriller · Snow',
    hook: 'A bandaged stranger checks into a village inn and pays in silence for a locked door.',
    available: false,
  },
  {
    id: 'journey_center',
    title: 'Journey to the Centre of the Earth',
    author: 'Jules Verne',
    year: 1864,
    gutenbergId: 18857,
    downloadsLabel: '27k+ PG downloads',
    mood: 'Expedition · Underground',
    hook: 'A coded parchment slips from an old Icelandic book pointing into the throat of a volcano.',
    available: false,
  },
  {
    id: 'dr_moreau',
    title: 'The Island of Doctor Moreau',
    author: 'H. G. Wells',
    year: 1896,
    gutenbergId: 159,
    downloadsLabel: '26k+ PG downloads',
    mood: 'Horror · Ethics · Isolation',
    hook: 'After the wreck, the screaming in the jungle stops sounding like animals.',
    available: false,
  },
];

export function getBookById(id        )                       {
  return STORY_LIBRARY.find((b) => b.id === id);
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/stories/library.ts