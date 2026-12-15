import * as THREE from 'three';
import { ARENA_R } from './world.js?v=376cd87d';

const MAX = 400;
const mat4 = new THREE.Matrix4();

/** Kule bossa: jeden InstancedMesh, więc setki naraz są tanie. */
export class Orbs {
  constructor(G) {
    this.G = G;
    this.list = [];
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(.42, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .7, 1.5) }), MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    G.scene.add(this.mesh);
  }

  spawn(x, y, z, vx, vz, dmg = 12) {
    if (this.list.length < MAX) this.list.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, 0, vz), dmg, t: 0, pulled: false });
  }

  nearest(from, max) {
    let best = null, bd = max;
    for (const o of this.list) { const d = o.p.distanceTo(from); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  kill(o, pop = true) {
    const i = this.list.indexOf(o);
    if (i < 0) return;
    this.list.splice(i, 1);
    if (pop) this.G.fx.burst(o.p, { n: 8, color: [3, .5, 1], speed: 6, size: .3, life: .35 });
  }

  update(dt) {
    const { player } = this.G, t = this.G.time;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      o.t += dt;
      o.p.addScaledVector(o.v, dt);
      // kule schodzą na wysokość gracza, żeby lot był czytelny zza pleców
      if (!o.pulled) o.p.y += (1.15 - o.p.y) * (1 - Math.exp(-4 * dt));
      if (o.p.distanceTo(player.center) < .95) {
        const r = player.hurt(o.dmg, null, 5);
        if (r === true) this.kill(o);
        // odbicie i śmierć zmieniają listę, więc resztę dokończy następna klatka
        if (r) break;
      }
      if (o.t > 9 || Math.hypot(o.p.x, o.p.z) > ARENA_R + 4) this.list.splice(i, 1);
    }
    this.list.forEach((o, i) => {
      const s = Math.min(1, o.t * 5) * (1 + Math.sin(t * 12 + i) * .1);
      mat4.makeScale(s, s, s).setPosition(o.p);
      this.mesh.setMatrixAt(i, mat4);
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() { this.list.length = 0; this.mesh.count = 0; }
}
