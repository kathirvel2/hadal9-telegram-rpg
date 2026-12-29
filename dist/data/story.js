                                            

export const START_NODE_ID = 'descent_intro';

export const STORY_NODES                            = {
  // ── PROLOGUE ────────────────────────────────────────────────────────────────
  descent_intro: {
    id: 'descent_intro',
    chapter: 'PROLOGUE  •  9,840m',
    title: 'The Sunken Signal',
    cardKey: 'cover_hadal9',
    prelude:
      'YEAR 2143 — VEMA TRENCH\nPressure: 980 atm  |  Surface link: LOST\nIntercepting loop #4,118 from HADAL-9...\n"Come down. The floor isn’t rock."',
    loreQuote: 'REC-001: "Stop pinging active sonar. Whatever sleeps below the basalt remembers bells."',
    body:
      'Your bathyscaphe *Pelagos-II* drifts between knife-black canyon walls. Far below, a lone cyan dome blooms through falling marine snow.\n\nThe distress beacon hums against your sternum like a second pulse.\n\nHow do you approach HADAL-9?',
    spoilerHint: 'Silent drifts save oxygen — active pings wake the deep but dislodge salvage.',
    onEnterItem: 'abyssal_flare',
    choices: [
      {
        label: '📡 Ping active sonar sweep',
        nextNodeId: 'airlock_entry',
        style: 'primary',
        delta: { oxygen: -4, clarity: -6 },
        addItem: 'sonar_lure',
        addFlag: 'sonar_pinged',
        preludeText:
          'Your sonar rings like a sunken cathedral bell. Far below, something colossal *answers* — and a drifting Harmonic Lure snags cleanly on your grapple.',
      },
      {
        label: '🤫 Cut lamps & drift silent',
        nextNodeId: 'airlock_entry',
        style: 'success',
        delta: { oxygen: +5, clarity: +6 },
        addFlag: 'silent_approach',
        preludeText:
          'Thrusters fall quiet. *Pelagos-II* sinks on breath alone, slipping beneath the shadow of the trench unseen.',
      },
      {
        label: '🔥 Ride beacon straight to dock',
        nextNodeId: 'airlock_entry',
        style: 'danger',
        delta: { hull: -6, oxygen: 0, clarity: -4 },
        addItem: 'pressure_seal',
        preludeText:
          'Thermal currents slam titanium against the guide pylon — yet your clamp tears loose a fresh Titanium Patch from the outer locker.',
      },
    ],
  },

  // ── CHAPTER 1: THE FLOODED AIRLOCK ──────────────────────────────────────────
  airlock_entry: {
    id: 'airlock_entry',
    chapter: 'CHAPTER 1  •  AIRLOCK',
    title: 'Ankle-Deep Darkness',
    cardKey: 'scene_airlock',
    loreQuote: 'LOG-044: "Lock wheel jammed at 03:12. It taps in fours, waiting for glass to thaw."',
    body:
      'The collar seals with a wet iron boom. Amber beacons strobe across freezing black water pooling over rusted steel grates.\n\n*Tap. Tap. Tap. Tap.*\n\nOn the scratched porthole, frost splits outward into a pale spiderweb.',
    choices: [
      {
        label: '🔍 Peer closer through the porthole',
        nextNodeId: 'combat_glass_leech',
        style: 'primary',
        delta: { clarity: -6 },
        preludeText:
          'Electric cyan threads uncoil inside the dark — dozens of translucent leeches slamming straight at the glass!',
      },
      {
        label: '🛡️ Seal the inner bulkhead now',
        nextNodeId: 'combat_glass_leech',
        style: 'danger',
        delta: { oxygen: -4, hull: +4 },
        preludeText:
          'The wheel shrieks halfway shut — too late! Glowing glass ribbons spill furiously through the overhead vent.',
      },
    ],
  },

  combat_glass_leech: {
    id: 'combat_glass_leech',
    chapter: 'ENCOUNTER 1  •  AIRLOCK',
    title: 'Glass Leech Swarm',
    cardKey: 'monster_glass_leech',
    loreQuote: 'SPECIMEN NOTE: "Blind in dark water. Magnesium white burns their nerve-knots."',
    body:
      'The swarm coils through the flooded corridor, cyan nerves snapping like live copper as they hunt the warmth of your suit seal.',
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
    prelude: 'The hatch exhales salt mist. Before you rises a drowned cathedral of cracked glass.',
    loreQuote: 'STATION BOARD: "Check 2 wings to pull hatch breakers. Do NOT open the Floor Hatch unescorted."',
    body:
      'Tungsten desk lamps burn softly over drowned consoles. Outside, amber vents smoke into endless midnight water.\n\nThree wings branch outward. Beneath your boots, a heavy circular **Floor Hatch** hums with a low four-note chord.',
    choices: [
      {
        label: '🧪 Medbay — Pulsing cryo pod',
        nextNodeId: 'medbay_entry',
        style: 'success',
        incrementWing: true,
        condition: { hideIfFlag: 'medbay_done' },
      },
      {
        label: '🔱 Specimen Vault — Breach bay',
        nextNodeId: 'vault_entry',
        style: 'danger',
        incrementWing: true,
        condition: { hideIfFlag: 'vault_done' },
      },
      {
        label: '📡 Comms Dome — Ghost radio',
        nextNodeId: 'comms_entry',
        style: 'primary',
        incrementWing: true,
        condition: { hideIfFlag: 'comms_done' },
      },
      {
        label: '🌀 Unseal the Floor Hatch (Ch. 3)',
        nextNodeId: 'floor_hatch',
        style: 'success',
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
    loreQuote: 'MED-TAG: "DR. NADIA ORLOVA — CHIEF ACOUSTICIAN. Reserve Power: 11%."',
    body:
      'Rime peels from a solitary glowing cryopod knee-deep in still water. Behind clouded frost, a woman’s eyes snap awake.\n\nThe dying capacitor leaves time for one mercy — or one cold calculation.',
    spoilerHint: 'Saving Dr. Orlova unlocks her defense relay & the Black Box Truth ending.',
    choices: [
      {
        label: '💚 Thaw & revive Dr. Orlova',
        nextNodeId: 'medbay_saved',
        style: 'success',
        delta: { oxygen: -8, clarity: +12 },
        addFlag: 'orlova_saved',
        addItem: 'hadal_keycard',
      },
      {
        label: '🔧 Divert power to O₂ & Hull',
        nextNodeId: 'medbay_salvaged',
        style: 'danger',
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
    loreQuote: 'ORLOVA: "Listen closely — it isn’t hunting us. It’s only answering when we scream."',
    body:
      'Nadia breathes warm mist into the freezing bay and presses her crimson **Command Keycard** into your glove. Within minutes, she bridges HADAL-9’s acoustic relay directly to *Pelagos-II*.\n\n*Ally joined: Dr. Orlova will back you below.*',
    choices: [
      {
        label: '↩️ Return to Observation Dome',
        nextNodeId: 'station_hub',
        style: 'primary',
      },
    ],
  },

  medbay_salvaged: {
    id: 'medbay_salvaged',
    chapter: 'CHAPTER 2  •  MEDBAY',
    title: 'Cold Arithmetic',
    cardKey: 'scene_medbay',
    loreQuote: 'MONITOR: "Pod-04 vitals flatlined. Reserve oxygen routed to Pelagos-II."',
    body:
      'Frost seals the viewport opaque. Your tanks hiss comfortably toward full, and a fresh Titanium Patch locks onto your belt.\n\nThe silence in the room weighs heavier than the ocean above.',
    choices: [
      {
        label: '↩️ Return to Observation Dome',
        nextNodeId: 'station_hub',
        style: 'primary',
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
    onEnterItem: 'harpoongun',
    loreQuote: 'VAULT-03: "Recovered object beats once every 14 seconds. Scavengers won’t leave it."',
    body:
      'Torn chains drift in the cold surge. Along the dry catwalk gleams a salvaged **Pneumatic Lance**.\n\nBelow the grate, barnacled claws scrape upward — bolted with torn orange sleeves from HADAL-9’s vanished dive team.',
    choices: [
      {
        label: '🔱 Snatch the Lance & engage!',
        nextNodeId: 'combat_dreadcrab',
        style: 'danger',
        delta: { clarity: +4 },
      },
      {
        label: '🫧 Check suit tank for spare O₂',
        nextNodeId: 'combat_dreadcrab',
        style: 'primary',
        delta: { oxygen: +12, hull: -8 },
      },
    ],
  },

  combat_dreadcrab: {
    id: 'combat_dreadcrab',
    chapter: 'ENCOUNTER 2  •  VAULT',
    title: 'Scrap-Shell Dreadcrab',
    cardKey: 'monster_dreadcrab',
    loreQuote: 'SCANNER: "Weak hydraulic joints exposed between fused suit plates."',
    body:
      'The armored titan heaves from the flooded pit and crunches onto the rail. Beneath its ribcage pulses a brilliant cyan orb.',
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
    loreQuote: 'HUD MATCH: "Harmonic signature of pearl matches Floor Hatch — 99.4%."',
    body:
      'Warm mist curls from the cracked shell. Nestled between fused titanium ribs glows a **Living Pearl** — pulsing calmly in exact rhythm with the Floor Hatch below.',
    choices: [
      {
        label: '↩️ Return to Observation Dome',
        nextNodeId: 'station_hub',
        style: 'primary',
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
    loreQuote: 'STATIC: "—do not answer the violet ribbons—they learn your voice in seconds—"',
    body:
      'Glass ribs hang open to the trench. Beside the shattered radio dish drifts a luminous ribbon-colony, humming fragments of missing crew roll-calls.\n\nClamped to the desk base waits the glowing **Choir Recorder**.',
    choices: [
      {
        label: '🤫 Slip in quietly for Black Box',
        nextNodeId: 'combat_siphonophore',
        style: 'success',
        delta: { clarity: +6 },
      },
      {
        label: '📡 Jam the dish to cut static',
        nextNodeId: 'combat_siphonophore',
        style: 'primary',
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
    loreQuote: 'WARNING: "High-beam strobes trigger aggressive chorus discharge."',
    body:
      'Violet filaments unfurl like cathedral stained glass — softly singing a lullaby in *your exact voice* through the open cockpit speaker.',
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
    loreQuote: 'DAY 209: "The ocean floor opened. It isn’t stone — it’s a door listening for ten thousand years."',
    body:
      'You wrench the weathered **Choir Recorder** free from steel grating. Cyan acoustic waves shimmer above its scratched lens — undeniable proof of what woke beneath HADAL-9.',
    choices: [
      {
        label: '↩️ Return to Observation Dome',
        nextNodeId: 'station_hub',
        style: 'primary',
      },
    ],
  },

  // ── CHAPTER 3: THE DOOR BENEATH ─────────────────────────────────────────────
  floor_hatch: {
    id: 'floor_hatch',
    chapter: 'CHAPTER 3  •  10,120m',
    title: 'The Door Beneath',
    cardKey: 'scene_cathedral',
    prelude: 'The circular Floor Hatch unseals with a sub-bass note that vibrates in your teeth.\nGolden-cyan starlight rises from beneath the crust.',
    loreQuote: 'SONAR: "Carved geometry extends 400 meters deep. Age estimate: older than ice."',
    body:
      'You lower *Pelagos-II* through the rift beneath HADAL-9.\n\nObsidian pillars etched with pulsing cyan runes tower out of the silt like a **Sunken Cathedral**. Before its arch, a shadow vast as a cruiser uncoils.',
    choices: [
      {
        label: '👁️ Approach the arch carefully',
        nextNodeId: 'combat_leviathan',
        style: 'primary',
        delta: { oxygen: -4 },
      },
      {
        label: '🔋 Top up O₂ & Hull from umbilical',
        nextNodeId: 'combat_leviathan',
        style: 'success',
        delta: { oxygen: +14, hull: +12, clarity: -4 },
      },
    ],
  },

  combat_leviathan: {
    id: 'combat_leviathan',
    chapter: 'FINAL ENCOUNTER  •  10,400m',
    title: 'The Trench Leviathan',
    cardKey: 'monster_leviathan',
    loreQuote: 'CATHEDRAL CHORD: "Three notes of warning. One note waiting for an answer."',
    body:
      'A single luminous eye larger than your bathyscaphe locks onto your beam. Every relic, scar, and ally you earned decides how this night ends.',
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
    prelude: 'Silence settles softly across the trench floor.\nAhead, the monolith ring breathes golden-cyan light.',
    loreQuote: 'FINAL LOG: "Ten thousand meters of water above. One frequency below. Choose what rises."',
    body:
      'Emergency ballast is armed. The morning Pacific hangs far overhead — while the ancient Choir waits quietly for your reply.\n\nHow does HADAL-9 end?',
    choices: [
      {
        label: '🌟 Answer the chord (True Ending)',
        nextNodeId: 'ending_covenant',
        style: 'success',
        condition: { requiresItem: 'black_box', minClarity: 35 },
      },
      {
        label: '📡 Bring Orlova & Black Box home',
        nextNodeId: 'ending_truth',
        style: 'success',
        condition: { requiresFlag: 'orlova_saved', requiresItem: 'black_box' },
      },
      {
        label: '🛡️ Overload reactor & seal trench',
        nextNodeId: 'ending_sacrifice',
        style: 'danger',
      },
      {
        label: '🌀 Cut thrusters & join the Choir',
        nextNodeId: 'ending_echo',
        style: 'primary',
      },
      {
        label: '🌅 Fire ballast — escape alone',
        nextNodeId: 'ending_surface',
        style: 'primary',
      },
    ],
  },

  // ── ENDINGS (6) ─────────────────────────────────────────────────────────────
  ending_covenant: {
    id: 'ending_covenant',
    chapter: 'EPILOGUE  •  TRUE ENDING',
    title: 'Harmonic Covenant',
    cardKey: 'ending_covenant',
    body: 'You answer the Cathedral chord with the Choir Recorder and Living Pearl.',
    endingId: 'ending_covenant',
  },
  ending_truth: {
    id: 'ending_truth',
    chapter: 'EPILOGUE  •  GOOD ENDING',
    title: 'Black Box Truth',
    cardKey: 'relic_black_box',
    body: 'You ascend beside Dr. Orlova, carrying undeniable acoustic proof.',
    endingId: 'ending_truth',
  },
  ending_surface: {
    id: 'ending_surface',
    chapter: 'EPILOGUE  •  SURVIVAL',
    title: 'Surface Ascension',
    cardKey: 'ending_surface',
    body: 'Emergency ballast fires. Amber dawn breaks over the waves.',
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
    body: 'Cockpit lamps fade as the obsidian pillars begin to sing.',
    endingId: 'ending_echo',
  },
  ending_defeat: {
    id: 'ending_defeat',
    chapter: 'EPILOGUE  •  BAD ENDING',
    title: 'Claimed by the Trench',
    cardKey: 'monster_leviathan',
    body: 'Pressure claims the last seam of titanium.',
    endingId: 'ending_defeat',
  },
};


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/data/story.ts