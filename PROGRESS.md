# PROGRESS — Ramayana: The Dawn (Part I)

Resume any time with: **"Continue from PROGRESS.md"**

- [x] **Phase 1 — Base mechanics + modular structure** (code written; needs your browser smoke-test)
  - `index.html`, `css/style.css`, `js/assets.js`, `js/audio.js`, `js/world.js`, `js/characters.js`, `js/combat.js`, `js/story.js`, `js/main.js`
- [x] **Phase 2 — Geography: 4 zones + Dynamic Atmosphere** (`js/world.js`, arena radius 275)
  - Zones, golden paths, sculpted crags, Obsidian Gate, ridge ring, Act atmosphere presets (`world.setAtmosphere(name, secs)`), embers/lightning.
  - Story hooks: `world.setAltar('dormant'|'lit'|'black')`, `world.openGate()/closeGate()`, `world.gate`, `world.zones.*`, `world.zoneAt(pos)`, `hud.setWaypoint(vec)`.
- [x] **Phase 3 — Character skins, models & PBR upgrades** (`js/characters.js` rewritten, `js/story.js` updated)
  - Rama (Xbot rig, saffron/gold kit, Kodanda), Sages, Asuras (per-type triplanar skins), **Subahu** (`createEnemy('subahu')`), `createGoldenBeast(scene)`, `createFalseSage()`, wildlife (`setSilent(true)` for Act II). `Story` owns `sages`, `wildlife`, and a `beast` slot for Phase 4.
- [x] **Phase 3.5 — Living World, Hyper-Realistic Details, Shaders & Wildlife** (checks passed headless; **needs your browser smoke-test**)
  - **New modules** (keeps every file small and fixable): `js/gfx.js` (rng, `pbr()` albedo+normal materials, `merge()`, `Pts` batched particles, shader guards + `windHook`, `validateShaders`), `js/skyfx.js`, `js/fire.js`, `js/water.js`, `js/flora.js`, `js/dressing.js`, `js/ashram.js`.
  - **Assets (`assets.js`)**: +13 `core` PBR textures (`barkN, sandstoneN, volcanicN, grass, grassN, leaf, leafN, pebble, pebbleN, bamboo, mossLog, cobble, cobbleN`) and `flamingo` GLB, all with procedural offline fallback. Normal maps attached to trees, sandstone temples/bridge/huts/shrines, basalt monoliths, banyan bark, cobble.
  - **Flora (`flora.js`)**: 280 Sal/Teak (flared bark trunk + 3-cluster `leafy_grass` crown), 70 Palash/Kadamba (crimson/saffron/gold blossoms), 140 bamboo stalks around the Glade (14 clumps), 5,200 wind-swaying grass tufts, 640 wildflowers, 300 ferns, 68 mossy boulders, 28 fallen logs — all `InstancedMesh`, wind via guarded `onBeforeCompile`.
  - **Ashram (`ashram.js`, `story.js`)**: 4 huts (door frames, thatch, marigold torans), 4-pillar Yagna Mandapa with saffron-gold roof, entrance Torana at (0,4), flagpole with vertex-wave flag, charred `volcanic`+`lava` logs + shader flames + 90 embers + smoke, kalash pots, sandalwood stacks, ghee ladles, petals, 2 smoking incense burners. **Sage bug fixed**: 6 sages now placed at 4.2–5.2 m around the fire (Vishwamitra due north at 5.2 m, was 15 m away) + 1 sage at a Tulsi shrine; arm-offering sway + golden **ahuti** sparks into the fire; Sanskrit/English **proximity blessings** within 6 m in Endless mode.
  - **Water (`water.js`)**: dual-scrolling `waternormals` ShaderMaterial with vertex swells, fresnel sky reflection, sun glint, animated shoreline foam; pebble banks + wet rocks; **`world.splash(x,z,strength)`** (rings + droplets + Web Audio) wired from `main.js` (`world.waterStep`: enter / wade / jump-land) and `combat.js` (arrows, Astras, enemy bolts); 10 koi; Thunder Falls = 3 curtains + 2 churning foam rings + 30 mist puffs + sunlit rainbow (dawn/mist/newdawn only); plunge pool at the fall base.
  - **Wildlife (`characters.js`)**: 12 spotted deer (3 herds; graze → alert <10 m → bound away when Rama sprints/fires, herd alarm), 6 peacocks (fan display), 10 circling Parrot/Stork, 5 Flamingos (`SIZE.flamingo = 0.015`, explicit scale; procedural bird fallback), 4 horses (graze/walk/trot, never frozen), 44 butterflies (instanced), 10 koi. Ambient 140 motes: pollen → fireflies (storm) → crimson embers (eclipse).
  - **Sky/lighting (`skyfx.js`, `world.js`)**: sun disc + Mie halo, FBM clouds, stars fading in on eclipse/storm, 10 god-ray shafts (dawn/mist/newdawn), warmer hemisphere ground + 3.4 m warm fire bounce so shadows never crush to black.
  - **Guardrails**: every `onBeforeCompile` is in try/catch; `world.validate(renderer, camera)` (called in `main.js`) checks real GLSL link status and swaps any failed custom shader to a stock material. Only 4 `PointLight`s (fire, altar ward, gate, lightning); diyas/braziers use additive glow points.
  - **Verification done** (headless Node, stubbed DOM, no GLBs): ESLint `no-undef`/syntax clean on all modules; `buildWorld` + 900 frames + all 5 atmospheres + splash + arrow/Astra-on-water + deer flee + proximity dialogue ran with zero exceptions. **Not done**: real-GPU render (GLSL link, FPS) and real GLB/texture loading — my sandbox cannot reach polyhaven/jsDelivr, so the 14 URLs are unverified (offline fallbacks cover a 404).
- [x] **Phase 3.5.1 — Code-review bugfix pass (5 fixes)** (**needs your browser test before Phase 4 starts**)
  1. **Dry bridge over the Thunder Falls pool** (`world.js`, `water.js`, `main.js`): new `world.onBridge(x, z)` (`|x+10| < 3.2 && -251 < z < -197`) and `world.groundY(x, z)` (`0.3` on the bridge, else `0`). `updatePlayer` now clamps Rama's `y` to `world.groundY(...)` instead of a hardcoded `0`, so he walks on top of the stone deck. `world.inWater(x, z)` returns `null` on the bridge, so walking, jump-landing and arrows there never splash through the stone.
  2. **Sunken sages** (`story.js`): all 7 sages now stand at `y = 0.05` on the reed mats (was `-0.5`), keeping the arm-offering ritual sway; no ground clipping.
  3. **Wading flamingos** (`characters.js`): `Flamingo.glb` only has a wing-flap clip, so the 2 `wade` flamingos are now low `glide` flyers over the Lotus Pond (`h = 3.2` / `4.2`, orbit radius `12` / `16`). All 5 flamingos now glide.
  4. **Bobbing lotus pads** (`world.js`): the 22 pads + their blossoms are stored and bobbed in `W.anim` around `y = 0.25 + sin(x*0.8 + t*1.3) * 0.025` (blossoms ride 0.27 above their pad), so pond swells never clip over them.
  5. **Em dashes removed from UI strings** (`story.js`): every `\u2014` in the `SAGES` blessings and in `hud.setObjective` replaced with a colon or comma.
  - Phase 4 hooks added: `world.onBridge`, `world.groundY` (anything that walks the causeway, e.g. enemies or cutscene paths, should use `groundY` too).
- [ ] **Phase 4 — Story campaign (Acts I–V), twist, boss, epilogue cinematic**
  - Enable Story Mode button in `index.html`; implement Acts I–V state machine in `js/story.js`; Subahu two-phase fight (needs shadow bolts, shockwave, shield + adds logic in `combat.js`); Epilogue cinematic + title cards; skip with Space.
- [ ] **Phase 5 — Credits polish, README, final verification**
  - Credits overlay exists (basic); final README, perf pass, console-error check.

## Notes
- All paths are relative → works with `python3 -m http.server` and GitHub Pages sub-path.
- Three.js r128 as ES modules via importmap (jsDelivr). Needs internet on first load; textures/models fall back to procedural if offline.
- Phase 2/3 assets are enabled via `core` flags set at import time in `world.js` / `characters.js`; Phase 3.5 assets are `core` in `assets.js`.
- Model sizes use explicit measured scales (`SIZE` in `js/characters.js`, now incl. `flamingo: 0.015`), no auto-fit.
- Asura resist values: README-stated numbers used; unstated cells are tuned guesses (`RES` in `js/characters.js`).
- Phase 3.5 hooks for Phase 4: `world.ritual` (sage spots, `ahuti()`), `world.splash/inWater`, `story.wildlife.update(dt,t,pos,speed,fired)`, `combat.lastShot`.
- Perf: ~880 renderable objects before frustum culling (deer/peacocks are multi-mesh); if FPS dips on weak GPUs, first lever is the grass count (`NG` in `flora.js`) then shadow-casting trees.
- Code has NOT been run in a real browser by me — paste console errors and I'll fix them first.
