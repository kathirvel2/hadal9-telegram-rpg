                                            

export const START_NODE_ID = 'descent_intro';

export const STORY_NODES                            = {
  // ── PROLOGUE ────────────────────────────────────────────────────────────────
  descent_intro: {
    id: 'descent_intro',
    chapter: 'PROLOGUE  •  9,840m',
    title: 'The Sunken Signal',
    cardKey: 'cover_hadal9',
    prelude:
      'Year 2143. Pressure hull groaning at 980 atmospheres.\nSeven months ago, station HADAL-9 sent four words — *"The floor isn\'t rock."* — and vanished.',
    body:
      'Your bathyscaphe *Pelagos-II* drifts between obsidian canyon walls. Below, a faint cyan glass dome glows through falling marine snow.\n\nThe distress beacon pulses inside your headset like a second heartbeat.\n\nHow do you approach HADAL-9?',
    onEnterItem: 'abyssal_flare',
    choices: [
      {
        label: 'Ping active sonar sweep',
        nextNodeId: 'airlock_entry',
        delta: { oxygen: -4, clarity: -6 },
        addItem: 'sonar_lure',
        addFlag: 'sonar_pinged',
        preludeText: 'Your active ping rings like a bronze bell. Something massive *answers* from the trench floor — and a loose Harmonic Lure canister floats past your grapple.',
      },
      {
        label: 'Cut lamps & drift silent',
        nextNodeId: 'airlock_entry',
        delta: { oxygen: +5, clarity: +6 },
        addFlag: 'silent_approach',
        preludeText: 'You kill the thrusters and sink through pitch silence. The darkness breathes around you, unnoticed.',
      },
      {
        label: 'Follow distress beacon straight in',
        nextNodeId: 'airlock_entry',
        delta: { hull: -6, oxygen: 0, clarity: -4 },
        addItem: 'pressure_seal',
        preludeText: 'Vent drafts shove you hard against the dock pylon, scraping titanium — yet you snag a fresh Titanium Patch from the docking locker.',
      },
    ],
  },

  // ── CHAPTER 1: THE FLOODED AIRLOCK ──────────────────────────────────────────
  airlock_entry: {
    id: 'airlock_entry',
    chapter: 'CHAPTER 1  •  AIRLOCK',
    title: 'Ankle-Deep Darkness',
    cardKey: 'scene_airlock',
    body:
      'The docking collar locks with a wet boom. Inside, amber beacons sweep across ankle-deep black water. Condensation freezes on the rusted bulkhead.\n\nSomething taps the scratched porthole — not once, but in a steady, hungry rhythm.\n\nA thin crack spiders across the glass.',
    choices: [
      {
        label: 'Inspect the porthole closely',
        nextNodeId: 'combat_glass_leech',
        delta: { clarity: -6 },
        preludeText: 'Translucent pale ribbons uncoil in a sudden cyan flash, slamming against the glass!',
      },
      {
        label: 'Seal the inner bulkhead immediately',
        nextNodeId: 'combat_glass_leech',
        delta: { oxygen: -4, hull: +4 },
        preludeText: 'The hydraulic wheel jams halfway — and dozens of glowing glass leeches slip through the vent grate!',
      },
    ],
  },

  combat_glass_leech: {
    id: 'combat_glass_leech',
    chapter: 'ENCOUNTER 1  •  AIRLOCK',
    title: 'Glass Leech Swarm',
    cardKey: 'monster_glass_leech',
    body:
      'The swarm spills into the corridor, cyan nerve-threads flashing like live wires as they seek the warmth of your suit seal.',
    monsterId: 'glass_leech',
    afterCombatNext: {
      victory: 'station_hub',
      narrowEscape: 'station_hub',
      defeat: 'ending_defeat',
    },
  },

  // ── CHAPTER 2: THE BROKEN DOME (EXPLORATION HUB) ────────────────────────────
  station_hub: {
    id: 'station_hub',
    chapter: 'CHAPTER 2  •  HADAL-9 DOME',
    title: 'The Observation Dome',
    cardKey: 'scene_station_hub',
    prelude:
      'The pressure door hisses open onto a cathedral of cracked glass and black seawater.',
    body:
      'Emergency desk lamps still glow warmly above drowned consoles. Outside, hydrothermal vents bleed amber smoke into the midnight trench.\n\nThree corridors branch from the dome. Beneath your boots, a heavy circular **Floor Hatch** hums with a deep four-note chord.\n\nWhere do you go?',
    choices: [
      {
        label: 'Medbay — Check pulsing cryo signal',
        nextNodeId: 'medbay_entry',
        incrementWing: true,
        condition: { hideIfFlag: 'medbay_done' },
      },
      {
        label: 'Specimen Vault — Heavy armor bay',
        nextNodeId: 'vault_entry',
        incrementWing: true,
        condition: { hideIfFlag: 'vault_done' },
      },
      {
        label: 'Comms Dome — Faint radio voices',
        nextNodeId: 'comms_entry',
        incrementWing: true,
        condition: { hideIfFlag: 'comms_done' },
      },
      {
        label: 'Unseal the Floor Hatch (Chapter 3)',
        nextNodeId: 'floor_hatch',
        condition: { minWings: 2 },
      },
    ],
  },

  // ── WING A: MEDBAY & DR. ORLOVA ─────────────────────────────────────────────
  medbay_entry: {
    id: 'medbay_entry',
    chapter: 'CHAPTER 2  •  MEDBAY',
    title: 'Cryopod Zero-Four',
    cardKey: 'scene_medbay',
    onEnterFlag: 'medbay_done',
    body:
      'Frost peels off a single powered cryopod standing knee-deep in still water. Through the ice, a woman’s eyes snap open.\n\nThe terminal reads: *DR. NADIA ORLOVA — CHIEF ACOUSTICIAN. Reserve Power: 11%.*\n\nYou only have time and battery for one action.',
    choices: [
      {
        label: 'Thaw & revive Dr. Orlova',
        nextNodeId: 'medbay_saved',
        delta: { oxygen: -8, clarity: +12 },
        addFlag: 'orlova_saved',
        addItem: 'hadal_keycard',
      },
      {
        label: 'Divert pod power to salvage patch & O₂',
        nextNodeId: 'medbay_salvaged',
        delta: { oxygen: +22, hull: +18, clarity: -14 },
        addFlag: 'orlova_left',
        addItem: 'pressure_seal',
      },
    ],
  },

  medbay_saved: {
    id: 'medbay_saved',
    chapter: 'CHAPTER 2  •  MEDBAY',
    title: 'A Living Witness',
    cardKey: 'scene_medbay',
    body:
      'Nadia gasps warm mist into the cold room, clutching your wrist. "You came down? Listen — *it isn\'t hostile unless we scream at it.*" \n\nShe presses her **Command Keycard** into your palm and sets up an acoustic relay to *Pelagos-II*.\n\n*Ally gained: Dr. Orlova will back you in the final descent.*',
    choices: [
      {
        label: 'Return to Observation Dome',
        nextNodeId: 'station_hub',
      },
    ],
  },

  medbay_salvaged: {
    id: 'medbay_salvaged',
    chapter: 'CHAPTER 2  •  MEDBAY',
    title: 'Cold Arithmetic',
    cardKey: 'scene_medbay',
    body:
      'The frost thickens and the heart monitor flattens to a soft green line. Your oxygen tanks hiss back toward full, and a fresh Titanium Patch seals your satchel.\n\nYou force yourself not to look back at the glass.',
    choices: [
      {
        label: 'Return to Observation Dome',
        nextNodeId: 'station_hub',
      },
    ],
  },

  // ── WING B: SPECIMEN VAULT & DREADCRAB ──────────────────────────────────────
  vault_entry: {
    id: 'vault_entry',
    chapter: 'CHAPTER 2  •  SPECIMEN VAULT',
    title: 'Broken Containment',
    cardKey: 'monster_dreadcrab',
    onEnterFlag: 'vault_done',
    body:
      'Torn containment chains sway in the current. On a dry catwalk rests a salvageable **Pneumatic Lance** — just above something breathing beneath the grated floor.\n\nBarnacled claws scrape upward wearing pieces of an orange crew suit.',
    onEnterItem: 'harpoongun',
    choices: [
      {
        label: 'Snatch the Pneumatic Lance & engage!',
        nextNodeId: 'combat_dreadcrab',
        delta: { clarity: +4 },
      },
      {
        label: 'Check dead diver suit for spare O₂ first',
        nextNodeId: 'combat_dreadcrab',
        delta: { oxygen: +12, hull: -8 },
      },
    ],
  },

  combat_dreadcrab: {
    id: 'combat_dreadcrab',
    chapter: 'ENCOUNTER 2  •  VAULT',
    title: 'Scrap-Shell Dreadcrab',
    cardKey: 'monster_dreadcrab',
    body:
      'The armored titan surges out of the flooded pit, clamping down hard on the catwalk rail. Something glowing cyan pulses beneath its chest plate.',
    monsterId: 'mire_crab',
    afterCombatNext: {
      victory: 'vault_after',
      narrowEscape: 'vault_after',
      defeat: 'ending_defeat',
    },
  },

  vault_after: {
    id: 'vault_after',
    chapter: 'CHAPTER 2  •  SPECIMEN VAULT',
    title: 'The Living Pearl',
    cardKey: 'scene_station_hub',
    body:
      'Steam rises from the Dreadcrab\'s cracked shell. Nestled inside a rib of fused titanium sits a warm cyan orb — a **Living Pearl** pulsing softly in rhythm with the Floor Hatch below.\n\nYour hull scanner logs an unmistakable harmonic match.',
    choices: [
      {
        label: 'Return to Observation Dome',
        nextNodeId: 'station_hub',
      },
    ],
  },

  // ── WING C: COMMS DOME & SIPHONOPHORE ───────────────────────────────────────
  comms_entry: {
    id: 'comms_entry',
    chapter: 'CHAPTER 2  •  COMMS DOME',
    title: 'The Singing Dish',
    cardKey: 'monster_siphonophore',
    onEnterFlag: 'comms_done',
    body:
      'The outer dome is shattered open to the trench. Inside, a luminous ribbon-creature drifts beside the dish — repeating fragments of human voices.\n\nClamped to the console base sits the glowing **Choir Recorder (Black Box)**.',
    choices: [
      {
        label: 'Enter quietly for the Black Box',
        nextNodeId: 'combat_siphonophore',
        delta: { clarity: +6 },
      },
      {
        label: 'Jam the dish first to clear static',
        nextNodeId: 'combat_siphonophore',
        delta: { oxygen: -6, clarity: -4 },
        addFlag: 'dish_jammed',
      },
    ],
  },

  combat_siphonophore: {
    id: 'combat_siphonophore',
    chapter: 'ENCOUNTER 3  •  COMMS DOME',
    title: 'Choir Siphonophore',
    cardKey: 'monster_siphonophore',
    body:
      'Violet filaments bloom wide like stained glass, humming a lullaby in *your own voice* from the open cockpit speaker.',
    monsterId: 'echo_jelly',
    afterCombatNext: {
      victory: 'comms_after',
      narrowEscape: 'comms_after',
      defeat: 'ending_defeat',
    },
  },

  comms_after: {
    id: 'comms_after',
    chapter: 'CHAPTER 2  •  COMMS DOME',
    title: 'Seven Minutes of Proof',
    cardKey: 'relic_black_box',
    body:
      'You pry the weathered **Choir Recorder** free from the steel grate. Cyan waveforms flicker across its cracked lens.\n\nOne audio timestamp plays cleanly: *"Day 209. The trench floor opened. It isn\'t stone — it\'s a door that\'s been listening for ten thousand years."*',
    choices: [
      {
        label: 'Return to Observation Dome',
        nextNodeId: 'station_hub',
      },
    ],
  },

  // ── CHAPTER 3: THE DOOR BENEATH ─────────────────────────────────────────────
  floor_hatch: {
    id: 'floor_hatch',
    chapter: 'CHAPTER 3  •  10,120m',
    title: 'The Door Beneath',
    cardKey: 'scene_cathedral',
    prelude:
      'The heavy circular hatch unseals with a sub-bass thrum that rattles your teeth. Cold golden-cyan light pours upward.',
    body:
      'You lower *Pelagos-II* through the jagged rift beneath HADAL-9.\n\nTowering obsidian pillars carved with luminous geometric seams rise from the silt like a **Sunken Cathedral**. It is impossibly old — and humming awake.\n\nBefore the arch, a shadow vast as a warship uncoils.',
    choices: [
      {
        label: 'Approach the glowing arch carefully',
        nextNodeId: 'combat_leviathan',
        delta: { oxygen: -4 },
      },
      {
        label: 'Top up reserves from station umbilical (+O₂ / +Hull)',
        nextNodeId: 'combat_leviathan',
        delta: { oxygen: +14, hull: +12, clarity: -4 },
      },
    ],
  },

  combat_leviathan: {
    id: 'combat_leviathan',
    chapter: 'FINAL ENCOUNTER  •  10,400m',
    title: 'The Trench Leviathan',
    cardKey: 'monster_leviathan',
    body:
      'A single cyan eye bigger than your submarine locks onto your floodlight. Every relic and ally you gathered now counts.',
    monsterId: 'abyss_wyrm',
    afterCombatNext: {
      victory: 'finale_choice',
      narrowEscape: 'finale_choice',
      defeat: 'ending_defeat',
    },
  },

  // ── FINALE: THE CHOICE AT 10,400m ───────────────────────────────────────────
  finale_choice: {
    id: 'finale_choice',
    chapter: 'FINALE  •  THE CATHEDRAL',
    title: 'The Last Transmission',
    cardKey: 'scene_cathedral',
    prelude:
      'Silence settles across the trench floor. Ahead, the monolith ring opens like a steady pulse.',
    body:
      'Your emergency ballast is primed. The surface is 10,400 meters above — and the Choir is waiting for your answer.\n\nWhat becomes of HADAL-9 and *Pelagos-II*?',
    choices: [
      {
        label: 'Answer the chord (Harmonic Covenant)',
        nextNodeId: 'ending_covenant',
        condition: { requiresItem: 'black_box', minClarity: 35 },
      },
      {
        label: 'Bring Orlova & Black Box to the surface',
        nextNodeId: 'ending_truth',
        condition: { requiresFlag: 'orlova_saved', requiresItem: 'black_box' },
      },
      {
        label: 'Overload reactor & seal the trench',
        nextNodeId: 'ending_sacrifice',
      },
      {
        label: 'Cut thrusters & drift into the Choir',
        nextNodeId: 'ending_echo',
      },
      {
        label: 'Fire emergency ballast — escape alone',
        nextNodeId: 'ending_surface',
      },
    ],
  },

  // ── ENDINGS (6) ─────────────────────────────────────────────────────────────
  ending_covenant: {
    id: 'ending_covenant',
    chapter: 'EPILOGUE  •  TRUE ENDING',
    title: 'Harmonic Covenant',
    cardKey: 'ending_covenant',
    body: 'You broadcast the Choir Recorder alongside the pulsing cyan pearl.',
    endingId: 'ending_covenant',
  },
  ending_truth: {
    id: 'ending_truth',
    chapter: 'EPILOGUE  •  GOOD ENDING',
    title: 'Black Box Truth',
    cardKey: 'relic_black_box',
    body: 'You ascend beside Dr. Orlova, carrying undeniable proof.',
    endingId: 'ending_truth',
  },
  ending_surface: {
    id: 'ending_surface',
    chapter: 'EPILOGUE  •  SURVIVAL',
    title: 'Surface Ascension',
    cardKey: 'ending_surface',
    body: 'Emergency ballast fires. Sunlight pierces the gloom.',
    endingId: 'ending_surface',
  },
  ending_sacrifice: {
    id: 'ending_sacrifice',
    chapter: 'EPILOGUE  •  SACRIFICE',
    title: 'Iron Grave',
    cardKey: 'scene_station_hub',
    body: 'You lock the reactor overload and hold the hatch shut.',
    endingId: 'ending_sacrifice',
  },
  ending_echo: {
    id: 'ending_echo',
    chapter: 'EPILOGUE  •  MYSTERY',
    title: 'Echo of the Choir',
    cardKey: 'scene_cathedral',
    body: 'Your ascent lamps fade out as the ancient pillars begin to sing.',
    endingId: 'ending_echo',
  },
  ending_defeat: {
    id: 'ending_defeat',
    chapter: 'EPILOGUE  •  BAD ENDING',
    title: 'Claimed by the Trench',
    cardKey: 'monster_leviathan',
    body: 'Pressure overcomes the last seam of titanium.',
    endingId: 'ending_defeat',
  },
};


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/data/story.ts