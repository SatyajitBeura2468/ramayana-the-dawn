// Story: sages in a ritual circle (Phase 3.5: fixed positions, ahuti loop, proximity blessings) + wildlife + Endless Survival wave director.
// Phase 4: Story mode runs the 5-Act campaign (js/campaign.js); this class owns the beast / false sage actors and the hooks.
import * as THREE from 'three';
import { audio } from './audio.js';
import { createSage, createWildlife, createGoldenBeast, createFalseSage } from './characters.js';
import { Campaign } from './campaign.js';

export const ACTS = [
  { id: 'I', atmos: 'dawn' }, { id: 'II', atmos: 'mist' }, { id: 'III', atmos: 'eclipse' },
  { id: 'IV', atmos: 'storm' }, { id: 'V', atmos: 'newdawn' }
];
const ORDER = ['rakshasa', 'danava', 'mayavi', 'agnidaitya', 'maricha', 'tataka', 'kumbhakarna'];
const MODS = [['Frenzied', 'spd', 1.3], ['Ironbound', 'hp', 1.4], ['Furious', 'dmg', 1.3]];

// name, robe, tall, jata, blessings (Sanskrit + English)
const SAGES = [
  ['Vishwamitra', 0xff9a2e, true, true, ['स्वस्ति, Rama. The yagna burns bright: guard it, and Dharma guards you.', 'सत्यमेव जयते: truth alone triumphs. Draw only for the righteous.', 'Your Kodanda was born for this hour, child of Raghu.']],
  ['Rishi Atri', 0xf2e8d0, false, false, ['ॐ शान्तिः शान्तिः शान्तिः, peace upon this ashram.', 'अग्नये स्वाहा: the offering reaches the gods.']],
  ['Rishi Gautama', 0xf2e8d0, false, false, ['यतो धर्मस्ततो जयः, where there is dharma, there is victory.', 'Walk gently, Rama; the forest is listening.']],
  ['Rishi Kanva', 0xff9a2e, false, false, ['सर्वे भवन्तु सुखिनः, may all beings be happy.', 'इदं न मम, \u201cthis is not mine\u201d: the yajna teaches surrender.']],
  ['Rishi Bharadvaja', 0xf2e8d0, false, true, ['असतो मा सद्गमय, lead us from untruth to truth.', 'May the flame of Agni steady your aim.']],
  ['Rishi Jabali', 0xe8d8b8, false, false, ['तेजस्वि नावधीतमस्तु, let our learning shine.', 'Rest here if you are wounded; the Tulsi heals.']],
  ['Rishi Sutikshna', 0xf2e8d0, false, false, ['Tulasi Maiya protects the weary: take her blessing, Rama.', 'ॐ, may her leaves ease every wound.']]
];

export class Story {
  constructor(combat, hud, world) {
    this.combat = combat; this.hud = hud; this.world = world; this.t = 0;
    this.mode = 'none'; this.wave = 0; this.queue = []; this.active = false; this.timer = 0; this.gap = 0; this.mod = null;
    const scene = combat.scene, R = world.ritual;
    // 6 sages standing in Yagna posture on reed mats 3.5-5.5m around the Yagna fire, facing the flames, + 1 sage tending the Tulsi shrine
    this.sages = [];
    SAGES.forEach(([name, robe, tall, jata, lines], i) => {
      const s = createSage({ name, robe, tall, jata }), seated = i < R.spots.length, sp = seated ? R.spots[i] : R.tulsi;
      s.group.position.set(sp.x, 0.05, sp.z); s.group.rotation.y = sp.yaw;   // y = 0.05: stand cleanly on top of the reed mat (no clipping through the ground)
      s.lines = lines; s.seated = seated; s.cyc = 6.5 + i * 0.7; s.fired = false; s.off = 0;
      scene.add(s.group); this.sages.push(s); world.obstacles.push({ x: sp.x, z: sp.z, r: 0.6 });
    });
    this.wildlife = createWildlife(scene, world);
    this.beast = null; this.falseSage = null;
    this.campaign = new Campaign({ story: this, combat, hud, world, audio });
    this.talk = null; this.talkT = 0; this.talkLine = 0; this._pp = new THREE.Vector3(1e9, 0, 1e9); this._ls = -99;
  }

  clearTalk() { if (this.talk) { this.talk = null; this.hud.dialogue('', ''); } }

  startEndless() {
    this.campaign.stop(); this.dropBeast(); this.dropFalseSage(); this.combat.onBossPhase = null;
    this.mode = 'endless'; this.wave = 0; this.queue = []; this.active = false; this.timer = 2.5; this.gap = 0; this.mod = null;
    this.clearTalk();
    this.world.setAtmosphere('dawn', 2);
    this.hud.setObjective('Survive the waves: awaken the astras');
  }
  startStory(act = 0) {
    this.mode = 'story'; this.wave = 0; this.queue = []; this.active = false; this.mod = null;
    this.clearTalk(); this.campaign.start(act);
  }
  addBeast(x, z) { this.dropBeast(); this.beast = createGoldenBeast(this.combat.scene, this.world); this.beast.group.position.set(x, this.world.groundY(x, z), z); return this.beast; }
  dropBeast() { if (this.beast) { this.beast.dispose(); this.beast = null; } }
  addFalseSage(x, z) {
    this.dropFalseSage(); const s = createFalseSage(); s.group.position.set(x, this.world.groundY(x, z), z);
    const r = this.combat.rama.group.position; s.group.rotation.y = Math.atan2(r.x - x, r.z - z); this.combat.scene.add(s.group); this.falseSage = s; return s;
  }
  dropFalseSage() { if (this.falseSage) { this.combat.scene.remove(this.falseSage.group); this.falseSage = null; } }
  inCine() { return this.campaign.inCine(); }
  skipCine() { this.campaign.skipCine(); }
  cineCamera(camera) { this.campaign.cineCamera(camera); }

  update(dt) {
    this.t += dt;
    const rg = this.combat.rama.group.position, step = this._pp.x > 1e8 ? 0 : Math.hypot(rg.x - this._pp.x, rg.z - this._pp.z);
    this._pp.copy(rg);
    const spd = step / Math.max(dt, 1e-3), fired = this.combat.lastShot !== this._ls; this._ls = this.combat.lastShot;
    // sages: ritual loop (arm-offering sway + periodic golden ahuti into the fire)
    this.sages.forEach(s => {
      if (s.seated) {
        const c = (this.t + s.cyc) % s.cyc, want = c > 4 && c < 5.6 ? 1 : 0;
        s.off += (want - s.off) * Math.min(1, dt * 2.5); s.setOffer(s.off);
        if (!s.fired && c > 4.9) { s.fired = true; const y = s.group.rotation.y; this.world.ritual.ahuti(s.group.position.x + Math.sin(y) * 0.5, 0.95, s.group.position.z + Math.cos(y) * 0.5); }
        if (c < 1) s.fired = false;
      }
      s.update(dt, this.t);
    });
    this.wildlife.update(dt, this.t, rg, spd, fired);
    if (this.beast) this.beast.update(dt);
    if (this.falseSage) this.falseSage.update(dt);
    // proximity blessings (free roam / endless): within 6m of a sage
    if (this.mode === 'endless' && this.combat.player.alive) {
      let near = null, bd = 6;
      for (const s of this.sages) { const d = Math.hypot(rg.x - s.group.position.x, rg.z - s.group.position.z); if (d < bd) { bd = d; near = s; } }
      if (near && near !== this.talk) { this.talk = near; this.talkT = 0; this.hud.dialogue(near.name, near.lines[this.talkLine++ % near.lines.length]); }
      else if (this.talk) {
        const d = Math.hypot(rg.x - this.talk.group.position.x, rg.z - this.talk.group.position.z);
        if (d > 7) this.clearTalk();
        else { this.talkT += dt; if (this.talkT > 8) { this.talkT = 0; this.hud.dialogue(this.talk.name, this.talk.lines[this.talkLine++ % this.talk.lines.length]); } }
      }
    } else if (this.talk) this.clearTalk();
    if (this.mode === 'story') { this.campaign.update(dt); return; }
    if (this.mode !== 'endless' || !this.combat.player.alive) return;
    if (!this.active) { this.timer -= dt; if (this.timer <= 0) this.beginWave(); return; }
    if (this.queue.length) { this.gap -= dt; if (this.gap <= 0) { this.spawnNext(); this.gap = 0.4; } return; }
    if (this.combat.aliveCount() === 0) this.endWave();
  }

  beginWave() {
    const w = ++this.wave, boss = w % 5 === 0;
    let n = Math.min(14, 2 + 2 * w); if (boss) n = Math.max(1, n - 4);
    const unlocked = ORDER.slice(0, Math.min(ORDER.length, w)), newest = unlocked[unlocked.length - 1];
    this.queue = [];
    for (let i = 0; i < n; i++) this.queue.push(i < Math.ceil(n / 2) ? newest : unlocked[(Math.random() * unlocked.length) | 0]);
    if (boss) this.queue.unshift('meghnad');
    this.mod = w >= 2 ? MODS[(w - 2) % 3] : null;
    this.active = true; this.gap = 0;
    this.hud.banner('WAVE ' + w, boss ? 'Meghnad approaches' : (this.mod ? this.mod[0] : 'The forest stirs'));
    if (boss) audio.thunder();
  }

  spawnNext() {
    const w = this.wave, pl = this.combat.rama.group.position, a = Math.random() * Math.PI * 2, r = 26 + Math.random() * 10;
    const pos = new THREE.Vector3(pl.x + Math.cos(a) * r, 0, pl.z + Math.sin(a) * r);
    const rr = Math.hypot(pos.x, pos.z); if (rr > 260) { pos.x *= 260 / rr; pos.z *= 260 / rr; }
    const mods = { spd: 1 + 0.05 * w, hp: 1, dmg: 1 + 0.12 * (w - 1) };
    if (this.mod) mods[this.mod[1]] *= this.mod[2];
    this.combat.spawn(this.queue.shift(), pos, mods);
  }

  endWave() {
    this.active = false; this.timer = 5;
    if (this.wave % 5 === 0) { const p = this.combat.player; p.sanj = Math.min(p.maxSanj, p.sanj + 1); this.hud.banner('SANJEEVANI +1', 'Boss wave cleared'); }
    else this.hud.banner('WAVE CLEARED', '');
  }

  hudText() {
    if (this.mode === 'story') return this.campaign.hudText();
    if (this.mode !== 'endless') return '';
    return `WAVE ${this.wave}  \u00b7  ${this.combat.aliveCount() + this.queue.length} asuras  \u00b7  ${this.combat.player.kills} slain`;
  }
}
