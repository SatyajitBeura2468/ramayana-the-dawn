// Story: Endless Survival wave director (Phase 1). Phase 4 adds the 5-Act campaign state machine.
import * as THREE from 'three';
import { audio } from './audio.js';

export const ACTS = [
  { id: 'I', atmos: 'dawn' }, { id: 'II', atmos: 'mist' }, { id: 'III', atmos: 'eclipse' },
  { id: 'IV', atmos: 'storm' }, { id: 'V', atmos: 'newdawn' }
];
const ORDER = ['rakshasa', 'danava', 'mayavi', 'agnidaitya', 'maricha', 'tataka', 'kumbhakarna'];
const MODS = [['Frenzied', 'spd', 1.3], ['Ironbound', 'hp', 1.4], ['Furious', 'dmg', 1.3]];

export class Story {
  constructor(combat, hud, world) {
    this.combat = combat; this.hud = hud; this.world = world;
    this.mode = 'none'; this.wave = 0; this.queue = []; this.active = false; this.timer = 0; this.gap = 0; this.mod = null;
  }

  startEndless() {
    this.mode = 'endless'; this.wave = 0; this.queue = []; this.active = false; this.timer = 2.5; this.gap = 0; this.mod = null;
    this.world.setAtmosphere('dawn', 2); audio.setAct('dawn');
    this.hud.setObjective('Survive the waves — awaken the astras');
  }
  startStory() { /* Phase 4 */ }

  update(dt) {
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
    const rr = Math.hypot(pos.x, pos.z); if (rr > 205) { pos.x *= 205 / rr; pos.z *= 205 / rr; }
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
    if (this.mode !== 'endless') return '';
    return `WAVE ${this.wave}  ·  ${this.combat.aliveCount() + this.queue.length} asuras  ·  ${this.combat.player.kills} slain`;
  }
}
