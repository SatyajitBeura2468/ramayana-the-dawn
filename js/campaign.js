// Campaign (Phase 4): Acts I-V as a beat runner (say, go, chase, fight, boss, fn) + the Act V epilogue cinematic.
// THREE-free on purpose: positions are plain {x, z} objects, so the whole state machine can be tested headless with stubs.
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const TITLES = ['The Yagna Begins', 'Mist in the Glade', 'The False Sage', 'Storm at the Obsidian Gate', 'The New Dawn'];
const ATMOS = ['dawn', 'mist', 'eclipse', 'storm', 'newdawn'];
// Astra slots unlocked at the START of each act (0 Arrow, 1 Agni, 2 Varuna, 3 Vayu, 4 Naga, 5 Brahma); Brahma is granted mid-boss in Act IV
const UNLOCK = [[1, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0], [1, 1, 1, 1, 0, 0], [1, 1, 1, 1, 1, 0], [1, 1, 1, 1, 1, 1]];
const SHOTS = [6.5, 7, 7, 7];
const CARDS = [
  ['\u0965 \u0938\u0924\u094d\u092f\u092e\u0947\u0935 \u091c\u092f\u0924\u0947 \u0965', 'Subahu, Warden of the Obsidian Gate, has fallen.'],
  ['The Yagna Burns Unbroken', 'Six days. Six nights. Not one spark was lost.'],
  ['Dharma Has a Guardian', 'Vishwamitra blesses the young prince of Ayodhya.'],
  ['PART I COMPLETE', 'Part II: The Golden Deer \u00b7 Coming Soon']
];
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Campaign {
  constructor(ctx) {
    this.c = ctx; this.act = 0; this.checkpoint = 0; this.q = []; this.b = null; this.pend = -1;
    this.boss = null; this.cine = null; this.over = true; this.goal = null; this.beastRun = null; this.dlgT = 0; this.sagePos = null;
  }

  actRoman() { return ROMAN[this.act]; }

  // where Rama stands when an act (re)starts
  startPos(n) {
    const z = this.c.world.zones;
    if (n === 2) return { x: z.glade.x + 8, z: z.glade.z, yaw: -Math.PI / 2 };
    return { x: 0, z: 6, yaw: Math.PI };
  }

  start(act = 0) {
    const { story, combat } = this.c;
    this.stop(); story.dropBeast(); story.dropFalseSage();
    combat.onBossPhase = (e, p) => this.onPhase(e, p);
    combat.player.unlocked = UNLOCK[act].map(Boolean);
    this.over = false; this.enter(act);
  }

  stop() {
    this.over = true; this.cine = null; this.q = []; this.b = null; this.pend = -1; this.boss = null; this.goal = null; this.beastRun = null; this.dlgT = 0;
    this.c.hud.cine(false); this.c.hud.card('', '');
  }

  gate(open) { const w = this.c.world; if (w.gate.open !== open) { if (open) w.openGate(); else w.closeGate(); } }

  enter(n) {
    const { hud, world } = this.c;
    this.act = this.checkpoint = n; this.b = null; this.q = n < 4 ? this.acts(n) : [];
    world.setAtmosphere(ATMOS[n], 3);
    world.setAltar(n === 0 ? 'dormant' : 'lit');
    this.gate(n >= 3);
    hud.banner('ACT ' + ROMAN[n], TITLES[n]);
    if (n === 4) { this.startCine(); return; }   // Act V is the epilogue cinematic
    this.next();
  }

  next() { this.b = this.q.shift() || null; if (this.b && this.b.enter) this.b.enter(); }

  finish() {
    const b = this.b; this.b = null; if (b.exit) b.exit();
    if (b.kind === 'say' && !(this.q[0] && this.q[0].kind === 'say')) this.c.hud.dialogue('', '');
    if (this.pend >= 0) { const n = this.pend; this.pend = -1; this.enter(n); } else this.next();
  }

  update(dt) {
    if (this.over) return;
    if (this.cine) { this.updateCine(dt); return; }
    if (!this.c.combat.player.alive) return;
    this.beastStep(dt);
    if (this.dlgT > 0 && !(this.b && this.b.kind === 'say')) { this.dlgT -= dt; if (this.dlgT <= 0) this.c.hud.dialogue('', ''); }
    if (this.b && this.b.update(dt)) this.finish();
  }

  // ---------- beat builders ----------
  say(name, text, secs = 4.6) {
    let t = 0;
    return { kind: 'say', enter: () => this.c.hud.dialogue(name, text), update: dt => { t += dt; return t >= secs; } };
  }
  fn(f) { return { kind: 'fn', update: () => { f(); return true; } }; }
  nextAct(n) { return this.fn(() => { this.pend = n; }); }
  go(get, r, obj) {
    const { hud, combat } = this.c;
    return {
      kind: 'go', enter: () => hud.setObjective(obj), exit: () => hud.setWaypoint(null),
      update: () => { const p = get(); hud.setWaypoint(p); return hyp(combat.rama.group.position, p) < r; }
    };
  }
  chase(goal) {
    const { hud, combat, story, audio } = this.c;
    return {
      kind: 'chase', enter: () => { this.goal = goal; hud.setObjective('Follow the golden deer'); },
      update: () => {
        const b = story.beast; if (!b) return true;
        hud.setWaypoint(b.group.position);
        if (hyp(b.group.position, goal) < 3) {
          const p = b.group.position; combat.parts.burst({ x: p.x, y: p.y + 1, z: p.z }, 0xffd24a, 90, 8, 1.4, -1);
          audio.thunder(); this.goal = null; this.beastRun = null; hud.setWaypoint(null); story.dropBeast(); return true;
        }
        return false;
      }
    };
  }
  // waves: array of waves, each an array of [type, count, mods?, at?]; a wave starts once the field is clear
  fight(waves, center, obj, ban) {
    const { hud, combat } = this.c;
    let wi = -1, gap = 0, last = -1; const qu = [];
    return {
      kind: 'fight',
      enter: () => { if (ban) hud.banner(ban[0], ban[1]); hud.setObjective(obj); hud.setWaypoint(null); },
      update: dt => {
        if (qu.length) { gap -= dt; if (gap <= 0) { this.spawnAt(qu.shift(), center()); gap = 0.45; } }
        else if (combat.aliveCount() === 0) {
          if (wi + 1 >= waves.length) return true;
          wi++; waves[wi].forEach(([type, n, mods, at]) => { for (let i = 0; i < n; i++) qu.push({ type, mods, at }); }); gap = 0.8;
          if (wi > 0) hud.banner('WAVE ' + (wi + 1) + ' OF ' + waves.length, '');
        }
        const left = combat.aliveCount() + qu.length;
        if (left !== last) { last = left; hud.setObjective(obj + ' (' + left + ' left)'); }
        return false;
      }
    };
  }
  bossBeat() {
    const { hud } = this.c;
    return {
      kind: 'boss', enter: () => { hud.setObjective('Slay Subahu: jump his shockwave, reflect his bolts with X'); hud.setWaypoint(null); },
      update: () => !!this.boss && this.boss.dead && this.boss.deathT > 1.4
    };
  }

  spawnAt(s, c) {
    const { combat } = this.c, m = Object.assign({ spd: 1, hp: 1, dmg: 1 + 0.1 * this.act }, s.mods);
    let p = s.at ? (typeof s.at === 'function' ? s.at() : s.at) : null;
    if (!p) { const a = Math.random() * 6.283, r = 24 + Math.random() * 8; p = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r }; }
    const rr = Math.hypot(p.x, p.z); if (rr > 255) p = { x: p.x * 255 / rr, z: p.z * 255 / rr };
    return combat.spawn(s.type, p, m);
  }

  // ---------- the five acts ----------
  acts(n) {
    const { story, combat, hud, world, audio } = this.c, Z = world.zones, P = combat.player;
    const say = (a, b, c) => this.say(a, b, c), go = (a, b, c) => this.go(a, b, c), fn = f => this.fn(f), fight = (a, b, c, d) => this.fight(a, b, c, d);
    const vish = () => story.sages[0].group.position;
    const reward = (slots, flash, title, sub, sanj) => fn(() => {
      slots.forEach(i => { P.unlocked[i] = true; });
      if (sanj) P.sanj = Math.min(P.maxSanj, P.sanj + 1);
      hud.banner(title, sub); hud.flash(flash); audio.revive();
    });
    if (n === 0) return [
      go(vish, 5.5, 'Speak with Guru Vishwamitra'),
      say('Vishwamitra', 'Rama, son of Dasharatha, you have come. For six days and six nights this yagna must burn unbroken.'),
      say('Vishwamitra', 'The asuras of the dark forest will not allow it. They fear what the sacred fire will awaken.'),
      say('Vishwamitra', 'Guard the Mandapa, child of Raghu. Draw your bow only to defend, never to hunt.'),
      say('Vishwamitra', 'The sun is rising. Stand ready: they are coming.', 3.6),
      fight([[['rakshasa', 3]], [['rakshasa', 3], ['danava', 1]]], () => Z.ashram, 'Defend the Yagna', ['THE FIRST ASSAULT', 'Protect the sacred fire']),
      fn(() => world.setAltar('lit')),
      reward([1], '#ffe9a0', 'AGNI ASTRA AWAKENED', 'Press 1 to select it', false),
      say('Vishwamitra', 'The flame answers you. Take the Agni Astra, Rama: fire for those who come from the dark.'),
      say('Vishwamitra', 'But hear me. Not every enemy walks in the open. Beware what glitters in the forest.'),
      this.nextAct(1)
    ];
    if (n === 1) return [
      fn(() => story.addBeast(Z.ashram.x + 32, Z.ashram.z + 6)),
      say('Rama', 'A golden deer, inside the ashram grove? Such a creature should not exist.', 4.2),
      go(() => story.beast.group.position, 13, 'Approach the golden deer'),
      this.chase({ x: Z.glade.x - 20, z: Z.glade.z }),
      say('Rama', 'Gone, like smoke. And this mist is no mist of the forest.', 3.6),
      fight([[['rakshasa', 4], ['mayavi', 2]], [['maricha', 2], ['danava', 1], ['mayavi', 2]]], () => Z.glade, 'Break the ambush', ['AMBUSH', 'The deer was bait']),
      reward([2, 3], '#9ad0ff', 'VARUNA AND VAYU ASTRAS AWAKENED', 'Keys 2 and 3 \u00b7 Sanjeevani restored', true),
      say('Rama', 'It was a lure. They drew me away from the yagna!', 3.4),
      say('Rama', 'Back to the ashram. Swiftly!', 2.6),
      this.nextAct(2)
    ];
    if (n === 2) return [
      go(() => Z.ashram, 24, 'Return to the ashram (hold Shift to sprint)'),
      fn(() => { const c = world.ritual.center; story.addFalseSage(c.x + 2.6, c.z + 2.6); }),
      say('Stranger in Saffron', 'Rama! Thank the gods you are safe. Vishwamitra sends me to find you.', 3.8),
      go(() => story.falseSage.group.position, 5, 'Speak with the stranger in saffron'),
      say('Stranger in Saffron', 'The yagna is complete. Lay down your bow at the Mandapa: weapons are no longer needed.', 4.4),
      fn(() => this.reveal()),
      say('Maricha', 'Fool of Raghu! You chased my deer while Subahu breaks the Gate!', 3.8),
      fn(() => story.dropFalseSage()),
      fight([[['maricha', 1, { hp: 6, dmg: 1.5 }, () => this.sagePos], ['rakshasa', 3]], [['tataka', 1, { hp: 2 }], ['danava', 2], ['mayavi', 2]]], () => Z.ashram, 'Break the illusion', ['MARICHA', 'Master of illusions']),
      fn(() => { world.setAltar('lit'); world.openGate(); audio.thunder(); hud.shake(0.5); }),
      reward([4], '#7aff7a', 'NAGA ASTRA AWAKENED', 'Key 4 \u00b7 The Obsidian Gate has opened', true),
      say('Vishwamitra', 'The illusion is broken. But the Obsidian Gate stands open, Rama: Subahu comes for the sacred fire.', 4.6),
      say('Vishwamitra', 'Take the Naga Astra. Go north to the Gate and end this.', 3.8),
      this.nextAct(3)
    ];
    return [   // n === 3
      go(() => Z.gate, 36, 'March north to the Obsidian Gate'),
      fn(() => this.spawnBoss()),
      say('Subahu', 'The yagna dies tonight, little prince. The Gate hungers.', 4),
      this.bossBeat(),
      this.nextAct(4)
    ];
  }

  reveal() {
    const { story, world, audio, hud, combat } = this.c, s = story.falseSage, p = s.group.position;
    this.sagePos = { x: p.x, z: p.z };
    s.reveal(); world.setAltar('black'); audio.thunder(); hud.shake(0.6); hud.flash('#a01010');
    combat.parts.burst({ x: p.x, y: p.y + 1, z: p.z }, 0xff2010, 80, 8, 1.2, -2);
    hud.banner('THE FALSE SAGE', 'It was Maricha all along');
  }

  spawnBoss() {
    const { combat, world, hud, audio } = this.c, g = world.zones.gate;
    this.boss = combat.spawn('subahu', { x: g.x, z: g.z - 12 }, { hp: 0.8, dmg: 0.9, spd: 1 });
    hud.banner('SUBAHU', 'Warden of the Obsidian Gate'); audio.thunder(); hud.shake(0.5);
  }

  onPhase(e, p) {
    if (e !== this.boss || p !== 2) return;
    const { hud, combat } = this.c;
    combat.player.unlocked[5] = true; combat.player.energy = 100;
    hud.banner('SUBAHU ENRAGED', 'His shield rises: slay the adds, then strike');
    hud.dialogue('Vishwamitra', 'Rama! Take the Brahmastra (key 5): let it fall upon his shield!'); this.dlgT = 7;
  }

  // the golden deer: waits for Rama, then runs for its goal
  beastStep(dt) {
    const b = this.c.story.beast; if (!b || !this.goal) return;
    const g = b.group.position, r = this.c.combat.rama.group.position, d = hyp(g, this.goal), far = hyp(g, r) > 20;
    const run = !far && d > 3;
    if (run !== this.beastRun) { this.beastRun = run; b.setRun(run); }
    if (!run) return;
    const dx = this.goal.x - g.x, dz = this.goal.z - g.z, L = Math.hypot(dx, dz) || 1, s = Math.min(L, 7.5 * dt);
    g.x += dx / L * s; g.z += dz / L * s; b.group.rotation.y = Math.atan2(dx, dz);
  }

  hudText() {
    const b = this.boss;
    if (b && !b.dead && this.act === 3) {
      const A = b.ai || { p: 1 };
      return 'SUBAHU  ' + Math.ceil(100 * b.hp / b.maxHp) + '%  \u00b7  Phase ' + (A.p === 2 ? 'II' : 'I') + (b.shield > 0 ? '  \u00b7  SHIELD ' + Math.ceil(b.shield) : '');
    }
    return 'ACT ' + ROMAN[this.act] + '  \u00b7  ' + TITLES[this.act] + '  \u00b7  ' + this.c.combat.player.kills + ' slain';
  }

  // ---------- Act V: epilogue cinematic (Space skips) ----------
  startCine() {
    const { combat, hud, world, audio } = this.c, p = combat.player;
    this.q = []; this.b = null; this.boss = null; this.goal = null;
    combat.clearEnemies(); p.invuln = 1e6; p.aim = p.drawing = p.rapid = false;
    this.cine = { t: 0, shot: -1, local: 0, dur: SHOTS[0] };
    hud.cine(true); hud.dialogue('', ''); hud.setObjective(''); hud.setWaypoint(null);
    world.setAtmosphere('newdawn', 6); world.setAltar('lit'); audio.conch();
  }
  inCine() { return !!this.cine; }
  skipCine() { if (this.cine) this.endCine(); }
  endCine() { this.cine = null; this.over = true; this.c.hud.card('', ''); this.c.hud.cine(false); this.c.hud.finishStory(); }
  updateCine(dt) {
    const C = this.cine; C.t += dt;
    let s = 0, acc = 0;
    for (; s < SHOTS.length; s++) { if (C.t < acc + SHOTS[s]) break; acc += SHOTS[s]; }
    if (s >= SHOTS.length) { this.endCine(); return; }
    C.local = C.t - acc; C.dur = SHOTS[s];
    if (s !== C.shot) {
      C.shot = s; this.c.hud.card(CARDS[s][0], CARDS[s][1]);
      if (s === 1) { const c = this.c.world.ritual.center; this.c.hud.teleport(c.x, c.z + 9, Math.PI); }   // cut to the ashram: Rama faces the Yagna fire
    }
  }
  cineCamera(camera) {
    const C = this.cine; if (!C) return;
    const { world, combat } = this.c, r = combat.rama.group.position, c = world.ritual.center, t = C.local, k = t / C.dur;
    let px, py, pz, lx, ly, lz;
    if (C.shot === 0) { const a = Math.PI * 0.85 + t * 0.14, d = 7.5 - k * 1.5; px = r.x + Math.sin(a) * d; py = r.y + 1.0 + k * 0.7; pz = r.z + Math.cos(a) * d; lx = r.x; ly = r.y + 1.5; lz = r.z; }
    else if (C.shot === 1) { px = c.x + 24; py = 3 + k * 17; pz = c.z + 14; lx = c.x; ly = 3; lz = c.z; }
    else if (C.shot === 2) { const a = 0.9 + t * 0.16; px = c.x + Math.sin(a) * 26; py = 11; pz = c.z + Math.cos(a) * 26; lx = c.x; ly = 2; lz = c.z; }
    else { px = r.x + 2.6 - k * 0.6; py = r.y + 1.5; pz = r.z - 3.4; lx = r.x; ly = r.y + 1.5; lz = r.z; }
    py = Math.max(py, world.groundY(px, pz) + 0.6);
    camera.position.set(px, py, pz); camera.lookAt(lx, ly, lz);
  }
}
