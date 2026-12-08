// A "perfect play" planner for the survivability proof. Every 0.2 s it searches thousands of tap sequences (a beam
// search over the ball's physics, with a quick tap, a half charge or a full charge allowed every 0.05 s and the anti-mash rule included) and keeps only the
// ones that never touch a hazard for `horizon` seconds with the biggest ball (3 shells). It then plays the first part.
// If the track ever left no such path, the planner would be forced into a hit and the proof test would count it.
import { T, advance, rOf, hopSpeed } from '../js/game.js';

const FRAMES = 3, DT = 1 / 60;
const CHARGES = [null, 0, 0.5, 1];      // action 0 = wait; 1..3 = a jump of that charge           // one decision every 3 frames
export class PerfectBot {
  constructor(o = {}) { this.pad = o.pad ?? 2; this.horizon = o.horizon ?? 2.4; this.beam = o.beam ?? 1500; this.replan = o.replan ?? 4; this.plan = []; this.k = 0; this.tick = 0; this.frame = 0; this.dead = 0; }
  /** Beam search; returns the best action list (0 = wait, 1 = tap) and whether it survives to the horizon. */
  search(g, horizon = this.horizon) {
    const P = g.params, r = rOf(T.maxShells), pad = this.pad;
    const ticks = Math.round(horizon / (FRAMES * DT));
    const b0 = g.ball, since0 = Math.min(30, Math.round((g.time - g.lastTap) / DT));
    let layer = [{ x: b0.x, y: b0.y, vx: b0.vx, vy: b0.vy, shells: T.maxShells, since: since0, acts: [] }];
    let t = g.time, deepest = layer;
    for (let i = 0; i < ticks; i++) {
      const next = new Map();
      for (const s of layer) {
        for (let a = 0; a < CHARGES.length; a++) {
          const n = { x: s.x, y: s.y, vx: s.vx, vy: s.vy, shells: T.maxShells, since: s.since + FRAMES, acts: null };
          if (a) { n.vy = -hopSpeed(CHARGES[a], s.since * DT); n.since = FRAMES; }
          let ok = true;
          for (let f = 0; f < FRAMES * 2 && ok; f++) {   // the game itself steps in 1/120 s sub-steps
            advance(n, DT / 2, P);
            if (g.hazard(n.x, n.y, r + pad, t + (i * FRAMES * 2 + f + 1) * DT / 2)) ok = false;
          }
          if (!ok) continue;
          n.acts = s.acts.length < ticks ? s.acts.concat(a) : s.acts;
          const key = `${n.vx > 0 ? 1 : 0}|${Math.round(n.x / 10)}|${Math.round(n.y / 6)}|${Math.round(n.vy / 40)}|${Math.min(4, Math.round(n.since / 3))}`;
          if (!next.has(key)) next.set(key, n);
        }
      }
      if (!next.size) return { acts: deepest[0].acts, ok: false, depth: i };
      layer = [...next.values()];
      // keep the deepest-falling states, but always a spread across x so the beam does not collapse onto one lane
      layer.sort((p, q) => q.y - p.y || p.since - q.since);
      if (layer.length > this.beam) {
        const keep = layer.slice(0, this.beam >> 1), rest = layer.slice(this.beam >> 1);
        for (let j = 0; keep.length < this.beam && j < rest.length; j += Math.max(1, Math.floor(rest.length / (this.beam >> 1)))) keep.push(rest[j]);
        layer = keep;
      }
      deepest = layer;
    }
    return { acts: layer[0].acts, ok: true, depth: ticks, y: layer[0].y };
  }
  /** Call once per frame (1/60 s); returns { c } (the jump's charge) when it jumps, else false. */
  next(g) {
    if (this.frame % (FRAMES * this.replan) === 0) {
      let r = this.search(g);
      // pockets where waiting for the right wall phase is needed: look further ahead until the plan makes progress
      for (let h = this.horizon * 2; r.ok && r.y - g.ball.y < 120 && h <= this.horizon * 6; h += this.horizon) r = this.search(g, h);
      // a short look-ahead can walk into a dead end that a longer one sees coming: look further before giving up
      for (const m of [1.33, 2]) if (!r.ok) r = this.search(g, this.horizon * m);
      this.plan = r.acts; this.k = 0; if (!r.ok) this.dead++;
    }
    const atTick = this.frame % FRAMES === 0;
    let tap = false;
    if (atTick) { const a = this.plan[this.k++]; tap = a ? { c: CHARGES[a] } : false; }
    this.frame++;
    return tap;
  }
}
