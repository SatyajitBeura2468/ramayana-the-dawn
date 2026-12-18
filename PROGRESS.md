# PROGRESS: Ramayana: The Dawn (Part I)

Resume any time with: **"Continue from PROGRESS.md"**

- [x] **Phase 1: Base mechanics + modular structure** (code written; needs your browser smoke-test)
  - `index.html`, `css/style.css`, `js/assets.js`, `js/audio.js`, `js/world.js`, `js/characters.js`, `js/combat.js`, `js/story.js`, `js/main.js`
- [x] **Phase 2: Geography: 4 zones + Dynamic Atmosphere** (`js/world.js`, arena radius 275)
  - Zones, golden paths, sculpted crags, Obsidian Gate, ridge ring, Act atmosphere presets (`world.setAtmosphere(name, secs)`), embers/lightning.
  - Story hooks: `world.setAltar('dormant'|'lit'|'black')`, `world.openGate()/closeGate()`, `world.gate`, `world.zones.*`, `world.zoneAt(pos)`, `hud.setWaypoint(vec)`.
- [x] **Phase 3: Character skins, models & PBR upgrades** (`js/characters.js` rewritten, `js/story.js` updated)
  - Rama (Xbot rig, saffron/gold kit, Kodanda), Sages, Asuras (per-type triplanar skins), **Subahu** (`createEnemy('subahu')`), `createGoldenBeast(scene)`, `createFalseSage()`, wildlife (`setSilent(true)` for Act II). `Story` owns `sages`, `wildlife`, and a `beast` slot for Phase 4.
- [x] **Phase 3.5: Living World, Hyper-Realistic Details, Shaders & Wildlife** (checks passed headless; **needs your browser smoke-test**)
  - **New modules** (keeps every file small and fixable): `js/gfx.js`, `js/skyfx.js`, `js/fire.js`, `js/water.js`, `js/flora.js`, `js/dressing.js`, `js/ashram.js`.
  - **Flora (`flora.js`)**: Sal/Teak, Palash/Kadamba, bamboo, wind grass, wildflowers, ferns, boulders, fallen logs, all `InstancedMesh`, wind via guarded `onBeforeCompile`.
  - **Ashram (`ashram.js`, `story.js`)**: huts, Yagna Mandapa, Torana, flag, fire, sages around the fire with arm-offering sway and golden ahuti sparks, proximity blessings.
  - **Water (`water.js`)**: scrolling-normal water shader, shoreline foam, `world.splash(x,z,strength)`, koi, Thunder Falls with mist and rainbow.
  - **Wildlife (`characters.js`)**: deer herds, peacocks, circling birds, flamingos, horses, butterflies.
  - **Sky/lighting (`skyfx.js`, `world.js`)**: sun disc, Mie halo, FBM clouds, stars, god-ray shafts.
  - **Guardrails**: every `onBeforeCompile` is in try/catch; `world.validate(renderer, camera)` swaps any failed custom shader to a stock material.
- [x] **Phase 3.5.1: Code-review bugfix pass (5 fixes)**
  1. Dry bridge over the Thunder Falls pool (`world.onBridge`, `world.groundY`). 2. Sages stand on the reed mats. 3. All flamingos glide. 4. Lotus pads bob. 5. No em dashes in UI strings.
- [x] **Phase 3.6a: Controls + real rolling terrain** (`js/terrain.js`)
  - WASD and arrows, reliable Shift sprint, rolling hills `-1.82 m .. +7.45 m` flattened around the story zones, `W.heightAt / surfY / normalAt / groundY`, everything stands on the terrain.
- [x] **Phase 3.6b: Bone-rigged skins + full animation variety** (`js/rig.js`, `js/poses.js`)
  - Gear parented to real skeleton bones with world-scale-safe `attachToBone`, world-space bone layers and 2-bone IK (jump, landing, archer stance, Raksha, hit recoil, telegraphed asura melee, cast, stagger, stun, death collapse).
  - Soldier.glb faces -Z, so Soldier-based asuras are rotated by PI before gear attaches.
- [x] **Phase 3.7a: Grounded 3rd-person movement + unique asuras and elemental auras** (`js/main.js`, `js/characters.js`, `js/poses.js`, `js/combat.js`, `js/asuras.js` NEW; headless-verified, **needs your browser test**)
  1. **Camera and facing are separate**: `cam.yaw/cam.pitch` (mouse when pointer-locked, or hold right mouse and drag; the camera also swings gently behind Rama while he runs) and `pl.facingYaw`. Movement is camera-relative and normalised (W/Up forward, S/Down back, A/Left left, D/Right right). Free: Rama turns toward the direction he runs (damped shortest angle, rate 12). Aiming or drawing: facing locks to the camera and he strafes with Kodanda.
  2. **Stride match, no ice-skating**: walk 4.6 m/s with the walk clip at `timeScale = speed / 2.2`, sprint 10.2 m/s with the run clip at `speed / 5.4`, 0.18 s crossfade.
  3. **Grounded polish**: footstep dust puffs and soft Web Audio thuds triggered from the stride phase of the clip (`rama.stridePhase()`), damped camera walk/run bob (off while aiming), subtle camera lag and banking in turns, torso leans into turns (`pl.turnRate` goes to `rama.pose.turn`).
  4. **Nine unique asuras (`js/asuras.js`)**, all gear bone-parented, shared cached geometry/materials, no PointLights: Rakshasa (crimson talwar, tusks, bone necklace, crimson smoke), Danava (spiked bronze pauldrons, horned helm, gada, glowing hex shield on LeftForeArm, amber barrier dome while `shield > 0`, stomp dust + ring on smash), Mayavi (levitates +0.35 m bobbing, tattered violet cloak, 4 orbiting rune shards, phantom mist trail + cast burst), Agnidaitya (flame crown, lava vents, fire ring, embers, heat smoke, flaming club), Maricha (gold mask and horns, twin daggers, gold wind rings, speed sparks), Tataka (twisted antlers, bark spines, emerald spore cloud, regeneration tendrils), Kumbhakarna (2.4x, mossy obsidian crags, stone war-hammer, footfall and smash shockwave rings), Meghnad (indigo armour, crescent crest, crackling lightning arcs, storm-cloud ring, lightning staff), Subahu (crimson obsidian, 3-tier crown, 3 seal rings, flaming mace, pulsing rune circle, ember vortex).
  - Verified headless: all 9 types build and animate through aim/attack/cast/stagger/stun/death with no NaN, melee and boss-cast regression passes, every module passes `node --check` as ESM and every named import resolves.
  - Note: Q is aim and E is draw, so manual camera orbit is mouse (pointer lock) or right-drag, not Q/E.
- [x] **Phase 3.7b: Ultra-dense living world + abundant wildlife + 4-season weather** (`js/seasons.js` NEW, `js/fauna.js` NEW, `flora.js`, `dressing.js`, `characters.js`, `audio.js`, `main.js`, `index.html`; headless-verified, **needs your browser test**)
  1. **Lush and packed, biased to the playable corridors** (golden paths, Ashram outskirts, Glade, r < 220 m): 580 Sal/Teak, 130 Palash/Kadamba, 24 bamboo clumps (240 stalks), 14,000 wind grass tufts clustered around clearings, paths, hills and ponds, 1,500 wildflowers, 750 ferns and leafy bushes, 420 instanced river reeds and cattails ringing the Lotus Pond, Thunder Falls pool and plunge pool. Pilgrimage landmarks along the three paths: 12 lantern posts, 6 marigold garland arches, 4 weathered shrine ruins (all with collision). Measured headless: all counts hit their targets; world build stays well under a second in Node.
  2. **Wildlife** (`characters.js` + `fauna.js`): 5 sacred Ashram cows (Nandini, Kapila, Surabhi, Shyama, Gauri) grazing just outside Siddhashrama, head-nodding and tail-swaying; 8 langur monkeys perched in trees (with a branch) or on the ground near the Glade ruins, scratching, chattering and hopping between perches when Rama comes close; 24 spotted deer in 5 herds (one right outside the Ashram clearing); 12 peacocks; 10 rabbits that dart through the grass near the paths; 18 circling parrots and storks; 6 gliding flamingos; 4 high-soaring eagles; 100 butterflies and 40 dragonflies (instanced); 20 koi (10 existing plus 10 new in the larger ponds).
  3. **Four Ritus (`js/seasons.js`)**, cycle live with **T** (HUD toast) or pick in Settings, plus an Auto-Cycle toggle: Vasanta (360 tumbling petals, warm golden light), Varsha (1,100 slanted rain streaks, raindrop rings on ponds, rain ambience via `audio.setRain`, emerald wet-mist, distant thunder and lightning flashes), Sharad (380 spiralling amber and crimson leaves on wind gusts, amber haze), Hemanta (22 silver ground-fog banks, 240 frost-mist motes, cool gold light). All particle layers live in a local 55 m volume that follows the player; atmosphere modifiers are applied after `world.update` each frame so they sit on top of the Act presets. The season system is attached as `world.seasons`.
  - Verified headless: all four seasons ran 240 frames each with the right layers visible, no NaN, animals stress-tested standing next to rabbits, monkeys and cows, every module passes `node --check` as ESM, every named import resolves, no em dashes in any file.
- [ ] **Phase 4: Story campaign (Acts I-V), twist, boss, epilogue cinematic** (WAITING for your browser test of 3.6 and 3.7)
  - Enable Story Mode button in `index.html`; implement Acts I-V state machine in `js/story.js`; Subahu two-phase fight (shadow bolts, shockwave, shield + adds logic in `combat.js`); Epilogue cinematic + title cards; skip with Space.
- [ ] **Phase 5: Credits polish, README, final verification**

## Notes
- All paths are relative, so it works with `python3 -m http.server` and GitHub Pages sub-path.
- Three.js r128 as ES modules via importmap (jsDelivr). Needs internet on first load; textures/models fall back to procedural if offline.
- Model sizes use explicit measured scales (`SIZE` in `js/characters.js`), no auto-fit.
- Hooks for Phase 4: `world.ritual`, `world.splash/inWater`, `world.groundY/heightAt/surfY/normalAt`, `world.treeSpots / pathDense / landmarks`, `world.seasons.set(i)/next()`, `createGoldenBeast(scene, world)`, `rama.pose / onFire / onHit / onShield / stridePhase`, enemy telegraph state `e.atkT / e.castT / e.stag / e.pose`, `js/rig.js` helpers, `dressAsura(kit)` in `js/asuras.js`.
- Perf levers if FPS dips: grass count (`NG` in `flora.js`), shadow-casting trees, `GROUND_SEG` in `terrain.js`, season particle counts in `seasons.js`.
- Never use em dashes in code, comments or UI strings.
- Code has NOT been run in a real browser by me. Paste console errors and I will fix them first.
