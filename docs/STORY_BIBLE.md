# HADAL-9: THE SUNKEN SIGNAL — Story Bible

## Logline
**Year 2143. Depth: 9,840m.**  
Seven months after the deep-sea station **HADAL-9** transmitted *"The floor isn't rock"* and went silent, you pilot the salvage bathyscaphe *Pelagos-II* down the Vema Trench to recover its black box — only to discover an ancient living signal beneath the ocean floor.

## Micro-Stats (Option 2)
- **O₂ (`oxygen`, 0–100):** Air reserves. Drops during risky dives, prolonged clashes, and flooded breaches. Reaching `0` triggers *Claimed by the Trench*.
- **Hull (`hull`, 0–100):** Structural armor against crushing pressure and abyssal predators. Reaching `0` triggers *Claimed by the Trench*.
- **Clarity (`clarity`, 0–100):** Mental grip and comms signal against the hypnotic Choir resonance. Low Clarity opens eerie visions and alternate lines — high Clarity helps unlock the *Harmonic Covenant* true ending.

## Structure: Branch-and-Bottleneck + Replayable Codex
1. **Prologue — The Descent** (`descent_intro`): Approach HADAL-9 (active sonar, silent drift, or follow distress ping).
2. **Chapter 1 — The Flooded Airlock** (`airlock_entry` → `combat_glass_leech`): Dock and survive your first **automatic choice-driven encounter** against the *Glass Leech Swarm*.
3. **Chapter 2 — The Broken Dome (Exploration Hub)** (`station_hub`): Explore up to 3 wings (leaving for the abyss opens once you've checked at least **2 wings**, or immediately after unlocking the hatch!):
   - **Medbay & Cryo Bay** (`medbay_entry`): Find **Dr. Nadia Orlova** still frozen in Pod-04. Save her (`orlova_saved` + **Orlova's Keycard**) or salvage her pod's **Titanium Patch** + **O₂**.
   - **Specimen Vault** (`vault_entry` → `combat_dreadcrab`): Fight the **Scrap-Shell Dreadcrab** wearing remnants of HADAL-9's suits. Claim the **Pneumatic Lance** & **Living Pearl**.
   - **Comms Dome** (`comms_entry` → `combat_siphonophore`): Face the hypnotic **Choir Siphonophore** mimicking crew voices. Recover the **Choir Recorder (Black Box)** & learn the truth of HADAL-9.
4. **Chapter 3 — The Door Beneath** (`floor_hatch` → `cathedral_entry` → `combat_leviathan`): Bottleneck beneath the station into the **Sunken Cathedral**, where your earlier choices, allies, and relics shape the auto-combat clash with **The Trench Leviathan**.
5. **Finale — The Choice at 10,400m** (`finale_choice`): Up to 5 narrative climax choices leading to **6 unlockable endings**!

## Collectables / Relics (7)
| ID | Name | Source | Gameplay Effect |
| :--- | :--- | :--- | :--- |
| `abyssal_flare` | Magnesium Flare | Starting kit / Descent | +28 power vs light-sensitive monsters (*Glass Leech Swarm*) |
| `sonar_lure` | Harmonic Lure | Descent (active sonar) / Hub | +22 evasion & distraction bonus vs *Siphonophore* & *Leviathan* |
| `pressure_seal` | Titanium Patch | Medbay salvage / Airlock | Restores Hull; reduces incoming crushing damage |
| `hadal_keycard` | Dr. Orlova's Keycard | Save Dr. Orlova in Medbay | Unlocks acoustic turret override vs *Leviathan* & *Black Box Truth* ending |
| `harpoongun` | Pneumatic Lance | Specimen Vault | +32 armor-piercing combat power (*Dreadcrab* & *Leviathan*) |
| `biolum_core` | Living Pearl | Dreadcrab drop | Pulsing bio-core; heals Hull or fuels the *Harmonic Covenant* |
| `black_box` | Choir Recorder | Comms Dome | Reveals HADAL-9's final hour; unlocks *Black Box Truth* & *Harmonic Covenant* |

## Bestiary (4 Monsters — Auto-Combat Weaknesses)
| Monster | Weakness | Resistance | Drop |
| :--- | :--- | :--- | :--- |
| **Glass Leech Swarm** | `flare` (Blinding Light) | `ram` (Physical) | `pressure_seal` |
| **Scrap-Shell Dreadcrab** | `lance` (Armor-Piercing) | `drift` (Hiding) | `biolum_core` |
| **Choir Siphonophore** | `drift` (Total Silence) | `flare` (Bright Light) | `black_box` |
| **The Trench Leviathan** | `lure` / `resonate` (Harmonics) | `ram` (Brute Force) | *(Unlocks Finale)* |

## Endings (6 Unlockable Badges)
1. **Surface Ascension** (`ending_surface`) — Escape alive alone with warnings the world ignores.
2. **Black Box Truth** (`ending_truth`) — Escape with Dr. Orlova & the Choir Recorder. Humanity wakes up.
3. **Harmonic Covenant** (`ending_covenant`, *Secret True Ending*) — Requires `black_box` + `biolum_core` (or `leviathan_calmed`) and Clarity >= 40. Answer the Cathedral's chord.
4. **Iron Grave** (`ending_sacrifice`) — Overload HADAL-9's reactor to seal the trench forever.
5. **Echo of the Choir** (`ending_echo`) — Remain below inside the signal; become the next voice on sonar.
6. **Claimed by the Trench** (`ending_defeat`) — Hull implodes or O₂ hits zero before escape.

## Artwork Mapping (`assets/cards/`)
- `cover_hadal9.jpg` — Title screen & descent
- `scene_airlock.jpg` — Airlock & breach
- `monster_glass_leech.jpg` — Glass Leech Swarm card
- `scene_station_hub.jpg` — Broken Observation Dome & Iron Grave
- `scene_medbay.jpg` — Flooded Medbay & Dr. Orlova's cryopod
- `monster_dreadcrab.jpg` — Scrap-Shell Dreadcrab card
- `monster_siphonophore.jpg` — Choir Siphonophore card
- `relic_black_box.jpg` — Black Box discovery & Truth ending
- `scene_cathedral.jpg` — The Sunken Cathedral & Echo ending
- `monster_leviathan.jpg` — The Trench Leviathan boss card
- `ending_covenant.jpg` — Harmonic Covenant true ending
- `ending_surface.jpg` — Surface Ascension ending
