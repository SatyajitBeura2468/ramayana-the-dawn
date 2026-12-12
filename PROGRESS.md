# PROGRESS — Ramayana: The Dawn (Part I)

Resume any time with: **"Continue from PROGRESS.md"**

- [x] **Phase 1 — Base mechanics + modular structure** (code written; needs your browser smoke-test)
  - `index.html`, `css/style.css`, `js/assets.js`, `js/audio.js`, `js/world.js`, `js/characters.js`, `js/combat.js`, `js/story.js`, `js/main.js`
  - Working: follow camera, mouse look, collisions, E/F/Q bow + arc + lock-on, X Raksha reflect, 5 Astras + matrix, Sanjeevani, Tulsi shrines, Web Audio, Endless Survival waves, Credits button.
- [x] **Phase 2 — Geography: 4 zones + Dynamic Atmosphere** (`js/world.js` rewritten; arena radius now 275)
  - Zone 1 Siddhashrama (0,-10): yagna fire, rangoli, 16 diyas, marigold garlands, 5 Tulsi shrines, 2 huts
  - Zone 2 Lotus Glade (110,-20): lotus pond (animated water normals), ruined sandstone pillars, sunlit mist
  - Zone 3 Scorched Banyan (-125,-45): ashen ground, gnarled dead trees, giant burnt banyan, basalt monoliths, Boundary Ward altar, crimson-grey mist
  - Zone 4 Thunder Falls (-10,-210): 4 layered vertex-displaced crags (mossy rock + gorge textures), animated waterfall, pool, sandstone causeway, Obsidian Gate with glowing runes
  - Golden pilgrimage paths: Ashram → Glade, Banyan altar, Bridge. Trees avoid paths.
  - Natural 96-rock ridge ring replaces the old wall (soft clamp at r=275).
  - Atmosphere: `world.setAtmosphere('dawn'|'mist'|'eclipse'|'storm'|'newdawn', seconds)` lerps sky/fog/sun/hemi + audio drone. Eclipse = drifting embers + flickering shrines. Storm = periodic lightning + thunder lighting the Falls.
  - Story hooks ready for Phase 4: `world.setAltar('dormant'|'lit'|'black')`, `world.openGate()/closeGate()`, `world.gate`, `world.zones.*` (Vector3 waypoints), `world.zoneAt(pos)`, `hud.setWaypoint(vec)` (compass already wired in main.js).
- [ ] **Phase 3 — Character skins, models & PBR upgrades**
  - Flip `core:1` flags in `js/assets.js` (leather, metalR, lava, fox, cesium, wildlife), reskin Rama, Sages (4 at Ashram), Asura variants, Subahu, Golden Illusion Beast.
- [ ] **Phase 4 — Story campaign (Acts I–V), twist, boss, epilogue cinematic**
  - `Story` class in `js/story.js` currently runs Endless Survival only; `ACTS` table is ready. Enable the Story Mode button in `index.html`.
- [ ] **Phase 5 — Credits polish, README, final verification**
  - Credits overlay exists (basic); final README, perf pass, console-error check.

## Notes
- All paths are relative (`./js/...`, `./css/...`) → works with `python3 -m http.server` and GitHub Pages sub-path.
- Three.js r128 loaded as ES modules via importmap (jsDelivr). Needs internet on first load; textures/models fall back to procedural if offline.
- Phase 2 textures (path, gorge, slate, volcanic, water, redSandstone) are enabled from `world.js` at import time.
- Asura resist values: README-stated numbers used; unstated cells are my best guesses (see `RES` in `js/characters.js`).
- Code has NOT been run in a browser by me — first smoke-test may surface small bugs; paste console errors and I'll fix them.
