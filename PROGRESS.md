# PROGRESS — Ramayana: The Dawn (Part I)

Resume any time with: **"Continue from PROGRESS.md"**

- [x] **Phase 1 — Base mechanics + modular structure** (code written; needs your browser smoke-test)
  - `index.html`, `css/style.css`
  - `js/assets.js`, `js/audio.js`
  - `js/world.js`, `js/characters.js`, `js/combat.js`, `js/story.js`, `js/main.js`
  - Working: follow camera, mouse look, collisions, E/F/Q bow + arc + lock-on, X Raksha reflect, 5 Astras + matrix, Sanjeevani, Tulsi shrines, Web Audio, Endless Survival waves, Credits button.
- [ ] **Phase 2 — Geography: 4 zones + Dynamic Atmosphere**
  - Atmosphere controller + all 5 Act presets already exist in `world.js` (`world.setAtmosphere('eclipse', 4)`); Phase 2 builds the 4 zones, golden path, sculpted crags, Obsidian Gate, rock-ridge perimeter, compass waypoints.
- [ ] **Phase 3 — Character skins, models & PBR upgrades**
  - Flip `core:1` flags in `js/assets.js` for the remaining textures/models, reskin Rama, Sages, Asura variants, Subahu.
- [ ] **Phase 4 — Story campaign (Acts I–V), twist, boss, epilogue cinematic**
  - `Story` class in `js/story.js` currently runs Endless Survival only; `ACTS` table is ready.
- [ ] **Phase 5 — Credits polish, README, final verification**
  - Credits overlay exists (basic); final README, perf pass, console-error check.

## Notes
- All paths are relative (`./js/...`, `./css/...`) → works with `python3 -m http.server` and GitHub Pages sub-path.
- Three.js r128 loaded as ES modules via importmap (jsDelivr). Needs internet on first load; textures/models fall back to procedural if offline.
- Asura resist values: README-stated numbers used; unstated cells are my best guesses (see `RES` in `js/characters.js`).
