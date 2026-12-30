                                              

export const LEAGUES_CH1_START = 'ny_hotel';

/**
 * Twenty Thousand Leagues Under the Seas (Jules Verne, PG #164)
 * Chapter 1 — "The Shifting Reef"
 *
 * Pure present-tense living prose designed for natural-speed streaming.
 * No artificial images, no Q&A prompts, no stat clutter — just story, tension,
 * character voices, and instinctive impulses in the moment.
 */
export const LEAGUES_CH1_SCENES                              = {
  ny_hotel: {
    id: 'ny_hotel',
    stamp: 'NEW YORK  •  JUNE 1867',
    paragraphs: [
      'A damp summer rain needles the tall windows of the Fifth Avenue Hotel. Inside, the desk lamp throws a warm brass circle across scattered newspapers — every front page screaming the same rumour.',
      '<i>An enormous spindle of dark iron. Faster than a steamer. Seen off Australia by the Governor Higginson… then vanishing into open water without a ripple.</i>',
      'On the edge of your blotter lies a heavy envelope sealed in blue Navy wax. The ink smells fresh: <i>To M. Aronnax, Professor of the Paris Museum.</i>',
      'Outside, Conseil folds your coat in calm silence, waiting to see if you are going home to France… or back to sea.',
    ],
    choices: [
      {
        label: 'Break the wax seal on the letter',
        nextSceneId: 'hobson_letter',
        style: 'primary',
        addFlag: 'eager_scientist',
        reaction: 'Your thumb cracks the cool wax cleanly in half. The room seems to go quieter.',
      },
      {
        label: 'Study the Scotia hull sketch first',
        nextSceneId: 'scotia_sketch',
        style: 'success',
        addFlag: 'studied_scotia',
        reaction: 'You spread the dry-dock diagram under the lamp. Something about that cut still bothers you.',
      },
    ],
  },

  scotia_sketch: {
    id: 'scotia_sketch',
    stamp: 'DRY-DOCK REPORT  •  LIVERPOOL',
    paragraphs: [
      'Thirteenth of April, 1867. Calm sea, fair wind. The mail-steamer <i>Scotia</i> barely shuddered — until seawater roared into her fifth compartment.',
      'Look at the Liverpool engineer’s chalk trace: a clean two-yard triangle punched straight through <i>one and three-eighth inches</i> of forged iron.',
      'No jagged tearing. No broken tooth lodged inside. Whatever struck her went in with unimaginable force… and withdrew as neatly as a blade.',
      'Behind you, Conseil glances down at the sealed Navy letter beside your elbow. “I believe, Monsieur, that Paris can wait another season.”',
    ],
    choices: [
      {
        label: 'Open Secretary Hobson’s letter',
        nextSceneId: 'hobson_letter',
        style: 'primary',
        reaction: 'You fold the sketch carefully inside your coat pocket and lift the Navy envelope.',
      },
    ],
  },

  hobson_letter: {
    id: 'hobson_letter',
    stamp: 'U.S. FRIGATE ABRAHAM LINCOLN  •  BROOKLYN',
    paragraphs: [
      'The message is three lines long — urgent, polite, unmistakable.',
      '<blockquote>“If you will consent to join the <i>Abraham Lincoln</i> in this expedition, Commander Farragut has a cabin at your disposal. — J. B. Hobson, Secretary of Marine.”</blockquote>',
      'Three seconds earlier, you had no thought of chasing a sea monster. Now your pulse knocks softly against your ribs. By dusk, coal smoke hangs thick over New York harbour as the fast frigate slips past Fire Island into the black Atlantic.',
      'Days turn into weeks. The crew grows quiet and restless — until late one afternoon, you find the giant Canadian harpooner <b>Ned Land</b> leaning against the starboard rail, sharpening a steel barb in the salt wind.',
    ],
    variants: [
      {
        requiresFlag: 'studied_scotia',
        text: 'Your fingers brush the folded <i>Scotia</i> sketch in your pocket — proof that whatever waits below is heavier than rumour.',
      },
    ],
    choices: [
      {
        label: 'Suggest it could be a giant narwhal',
        nextSceneId: 'ned_debate',
        style: 'success',
        addFlag: 'theory_beast',
        reaction: 'Ned pauses his whetstone and lets out a low bark of laughter.',
      },
      {
        label: 'Whisper that it might be an iron vessel',
        nextSceneId: 'ned_debate',
        style: 'primary',
        addFlag: 'theory_machine',
        reaction: 'Ned stops sharpening completely, his grey eyes narrowing across the dark water.',
      },
    ],
  },

  ned_debate: {
    id: 'ned_debate',
    stamp: 'NORTH PACIFIC  •  NOVEMBER 2, 1867',
    paragraphs: [
      '“Tell me straight, Professor,” Ned murmurs, tilting his chin at the empty grey horizon. “I’ve chased whales from Hudson Bay to the South Seas. Never met one that could punch through an armoured plate like wet paper.”',
    ],
    variants: [
      {
        requiresFlag: 'theory_beast',
        text: 'He rubs the back of his neck, half grinning, half uneasy. “A horn big enough to sink the <i>Scotia</i>? If you’re right, sir, it’ll take more than my arm to bring it up.”',
      },
      {
        requiresFlag: 'theory_machine',
        text: 'He lowers his voice beneath the wind. “A submarine built by men? Then God help the crew hiding down there — and God help us when we find it.”',
      },
    ],
    choices: [
      {
        label: 'Look forward where the sailors gather',
        nextSceneId: 'three_days',
        style: 'primary',
        addFlag: 'with_ned',
        reaction: 'A hush ripples down the deck as Commander Farragut steps onto the bridge.',
      },
      {
        label: 'Quietly find Conseil by the stern',
        nextSceneId: 'three_days',
        style: 'success',
        addFlag: 'with_conseil',
        reaction: 'You leave Ned to his blade; Conseil stands motionless beside the rail, watching the faint phosphorescence of the wake.',
      },
    ],
  },

  three_days: {
    id: 'three_days',
    stamp: 'NORTH PACIFIC  •  NIGHT WATCH',
    paragraphs: [
      'Four months of empty ocean have worn the sailors thin. Up on the bridge, <b>Commander Farragut</b> makes a quiet pact — three more days, no more. If the sea gives up nothing, the helm turns south for home.',
      'By November 5th, the wind drops flat. The stars vanish behind low cloud. Every eye on the frigate strains into velvet black water — silent except for the thump of the screw and the hiss of steam along the hull.',
      'Then, two cables off the starboard bow, the dark ocean begins to <i>glow</i>.',
      'Not foam. Not moonlight. An enormous pale oval resting softly twenty feet beneath the surface — breathing a cold electric light that climbs every sailor’s face.',
    ],
    variants: [
      {
        requiresFlag: 'with_conseil',
        text: 'Conseil does not blink. “Monsieur,” he whispers calmly, “I have catalogued three hundred jellyfish. None of them shine like a lantern under iron.”',
      },
      {
        requiresFlag: 'with_ned',
        text: 'Ned Land’s massive hand drops hard on your shoulder. His whisper barely clears the silence: “That’s no reef, Professor. It’s turning.”',
      },
    ],
    choices: [
      {
        label: 'Shout for Farragut to hold course',
        nextSceneId: 'the_circle',
        style: 'danger',
        addFlag: 'warned_bridge',
        reaction: 'Your voice cracks across the still deck — and instantly the glow beneath the water stops.',
      },
      {
        label: 'Lean over the rail without a sound',
        nextSceneId: 'the_circle',
        style: 'primary',
        addFlag: 'watched_close',
        reaction: 'You hold your breath against the cold brass. Two hundred feet below, the shape lengthens — and rushes toward the keel.',
      },
    ],
  },

  the_circle: {
    id: 'the_circle',
    stamp: '23:14  •  FOURTEEN KNOTS',
    paragraphs: [
      'The <i>Abraham Lincoln</i> surges ahead at full steam, boilers roaring red into the night sky. It makes no difference.',
      'Effortlessly, the dark oval matches her speed — double her speed — wheeling around the frigate in luminous ribbons like drifting sparks.',
      'Two miles off, it cuts back across the blackness like an express train under water. Twenty feet from your hull, it stops dead. Its light snaps out completely… only to flare up ten seconds later on the <i>opposite side of the ship</i>.',
      'Somewhere forward, Ned Land climbs onto the martingale boom, arm drawn back, eyes locked on the dark ridge breaking the foam. The entire crew stops breathing.',
    ],
    variants: [
      {
        requiresFlag: 'watched_close',
        text: 'Closer than anyone else, you catch what no lantern showed: thin parallel seams along its dark back — smooth, riveted, unmistakably forged.',
      },
    ],
    choices: [
      {
        label: 'Watch Ned Land hurl the harpoon',
        nextSceneId: 'iron_ring',
        style: 'danger',
        addFlag: 'struck_iron',
        reaction: 'The steel arcs down through pale mist with a terrible hiss.',
      },
      {
        label: 'Brace hard against the iron shroud',
        nextSceneId: 'iron_ring',
        style: 'success',
        addFlag: 'braced_impact',
        reaction: 'You wrap both forearms around tarred rope a heartbeat before the deck erupts.',
      },
    ],
  },

  iron_ring: {
    id: 'iron_ring',
    stamp: '23:21  •  COLLISION',
    paragraphs: [
      '<i>Clang.</i>',
      'Not the dull thud of flesh and bone — a sharp, ringing scream of <b>steel striking steel</b>.',
      'In that single instant, blinding white glare flares upward from the sea, washing masts, sails, and frightened faces stark as noon. A colossal wave of water slams straight across the forecastle — tearing the rudder, snapping rigging, hurling you cleanly off the rail into freezing black air.',
      'Salt closes over your ears. Above you, the frigate’s shrinking stern lantern slides away into fog… while something hard and curved rises steadily directly beneath your boots.',
    ],
    variants: [
      {
        requiresFlag: 'braced_impact',
        text: 'Even tossed over the rail, your grip spared your ribs — your lungs hold a clean deep breath as your knees strike wet metal.',
      },
      {
        requiresFlag: 'theory_machine',
        text: 'A dizzying clarity flashes through the cold: <i>you were right.</i> Not a whale. Not a monster. An engine of human hands beneath the sea.',
      },
    ],
    choices: [
      {
        label: 'Drag yourself onto the wet iron plate',
        nextSceneId: 'on_the_hull',
        style: 'primary',
        reaction: 'Your palms slide across riveted steel warm from hidden engines below.',
      },
    ],
  },

  on_the_hull: {
    id: 'on_the_hull',
    stamp: 'OPEN PACIFIC  •  BEFORE DAWN',
    paragraphs: [
      'The <i>Abraham Lincoln</i> is gone. Only wind, swollen black waves, and the strange island of iron lifting beneath you.',
      'Through the mist, two familiar voices answer yours — breathless, soaked, alive. Conseil swims calmly to the edge; Ned Land pulls himself up cursing quietly, knuckles bleeding from the rope.',
      '“Look down, Professor,” Ned says, tapping the hull with his boot heel. It rings hollow. Seamless boiler plate, thicker than any warship afloat.',
      'Beneath your feet, the metal begins to vibrate. The horizon tilts as water foams along the flanks — it is starting to submerge.',
    ],
    choices: [
      {
        label: 'Hammer hard on the steel hatch',
        nextSceneId: 'ending_knock',
        style: 'danger',
        requiresFlag: 'struck_iron',
      },
      {
        label: 'Call down calmly as Conseil steadies you',
        nextSceneId: 'ending_calm',
        style: 'success',
        requiresFlag: 'with_conseil',
      },
      {
        label: 'Grip Ned’s sleeve & face the opening hatch',
        nextSceneId: 'ending_drift',
        style: 'primary',
      },
    ],
  },

  // ── CHAPTER 1 CLIFFHANGER ENDINGS (3) ───────────────────────────────────────
  ending_knock: {
    id: 'ending_knock',
    stamp: 'END OF CHAPTER 1',
    paragraphs: [
      'Ned drives his heel against the curved plate — once, twice, a furious drumbeat swallowed by the night sea. You brace for salt water to drag you under.',
      'Instead, bolts grind smoothly inside the hull. A square hatch yawns open at your feet, pouring warm amber light across three drenched faces.',
      'Eight silent men in dark oiled caps rise from the stairwell — neither shouting nor hesitating — and draw you quietly down into the belly of the machine before the Pacific closes overhead.',
    ],
    ending: {
      id: 'ch1_knock',
      label: 'Cliffhanger 1/3 · Defiant Knock',
      title: 'Beneath the Iron Sky',
      closingLine: 'The hatch seals above you with a soft pneumatic sigh. Below, a strange captain waits in silence.',
    },
  },

  ending_calm: {
    id: 'ending_calm',
    stamp: 'END OF CHAPTER 1',
    paragraphs: [
      'You tell Ned to hold still. Through the cold roar of the waves, you lay one flat palm against the warm rivet line — waiting instead of fighting.',
      'A low vibration answers beneath your fingers. A second later, the iron plate splits softly apart in a halo of golden lamp-glow, revealing steep brass steps descending into dry, salt-free air.',
      'Masked crewmen lift you gently down, one by one. Behind you, the night ocean folds cleanly over the last trace of the surface world.',
    ],
    ending: {
      id: 'ch1_calm',
      label: 'Cliffhanger 2/3 · Quiet Passage',
      title: 'A Door Opens Below',
      closingLine: 'Dry warmth wraps your shoulders as distant organ music echoes faintly along the steel corridor.',
    },
  },

  ending_drift: {
    id: 'ending_drift',
    stamp: 'END OF CHAPTER 1',
    paragraphs: [
      'Cold waves lick past your waist as the great iron spindle slips downward. Ned catches your collar, Conseil locks his hands around yours — three specks of stubborn life refusing the dark.',
      'Then the surface beneath your boots cracks wide open. Warm air rushes upward, smelling faintly of electricity and polished wood.',
      'Hands seize your wrists in absolute silence and guide you inside. The stars vanish behind bolted steel… and your descent truly begins.',
    ],
    ending: {
      id: 'ch1_drift',
      label: 'Cliffhanger 3/3 · Taken Under',
      title: 'The Nautilus Awakens',
      closingLine: 'The frigate vanishes into memory. Tomorrow, you meet the man who built a kingdom beneath the seas.',
    },
  },
};


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/stories/twenty_thousand_leagues_ch1.ts