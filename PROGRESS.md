# PROGRESS — Ramayana: The Dawn (Part I)

Resume any time with: **"Continue from PROGRESS.md"**

- [x] **Phase 1 — Base mechanics + modular structure** (code written; needs your browser smoke-test)
  - `index.html`, `css/style.css`, `js/assets.js`, `js/audio.js`, `js/world.js`, `js/characters.js`, `js/combat.js`, `js/story.js`, `js/main.js`
- [x] **Phase 2 — Geography: 4 zones + Dynamic Atmosphere** (`js/world.js`, arena radius 275)
  - Zones, golden paths, sculpted crags, Obsidian Gate, ridge ring, Act atmosphere presets (`world.setAtmosphere(name, secs)`), embers/lightning.
  - Story hooks: `world.setAltar('dormant'|'lit'|'black')`, `world.openGate()/closeGate()`, `world.gate`, `world.zones.*`, `world.zoneAt(pos)`, `hud.setWaypoint(vec)`.
- [x] **Phase 3 — Character skins, models & PBR upgrades** (`js/characters.js` rewritten, `js/story.js` updated)
  - Rama: Xbot rig, neel-megha skin, saffron `rough_linen` dhoti/sash, gold `metal_plate` kavacha/armbands/crown-band/kundala, jata, tilak, quiver, inlaid Kodanda with animated string.
  - Sages (Vishwamitra + 3 rishis) around the yagna fire with linen robes, beards, staff, kamandalu, breathing/chant sway (spawned by `Story`).
  - Asuras (all Soldier/Xbot rigs, per-type skins): Rakshasa/Danava leather + slate armor + curved horns + glowing eyes + maces; Mayavi = Xbot + violet emissive cloak + shadow aura + teleport particles; Agnidaitya = volcanic rock + scrolling `lavatile` emissive cracks; Maricha, Tataka, Kumbhakarna (slate, 2.4x), Meghnad.
  - **Subahu** (`createEnemy('subahu')`): 1.9x obsidian-slate armor, golden-crimson crown + horns, 3 floating dark-energy rings, flaming club. `RES.subahu` added.
  - `createGoldenBeast(scene)` (Fox.glb gold metal + emissive, sparkle trail, glowing footprints, `setRun()`, `setCrimson()`), `createFalseSage()` (CesiumMan, `reveal()`), `createWildlife(scene)` (parrots/storks circling, horses at the Glade, `setSilent(true)` for Act II).
  - `Story` now owns `sages`, `wildlife`, and a `beast` slot for Phase 4.
- [ ] **Phase 4 — Story campaign (Acts I–V), twist, boss, epilogue cinematic**
  - Enable Story Mode button in `index.html`; implement Acts I–V state machine in `js/story.js`; Subahu two-phase fight (needs shadow bolts, shockwave, shield + adds logic in `combat.js`); Epilogue cinematic + title cards; skip with Space.
- [ ] **Phase 5 — Credits polish, README, final verification**
  - Credits overlay exists (basic); final README, perf pass, console-error check.

## Notes
- All paths are relative → works with `python3 -m http.server` and GitHub Pages sub-path.
- Three.js r128 as ES modules via importmap (jsDelivr). Needs internet on first load; textures/models fall back to procedural if offline.
- Phase 2/3 assets are enabled via `core` flags set at import time in `world.js` / `characters.js`.
- Model sizes for Fox/Horse/Parrot/Stork/Cesium are auto-fitted with a bounding box (`fit()`), so no hard-coded scale guesses.
- Asura resist values: README-stated numbers used; unstated cells are tuned guesses (`RES` in `js/characters.js`).
- Code has NOT been run in a browser by me — paste console errors and I'll fix them first.
