import * as THREE from 'three';
import { toon } from './toon.js?v=8f37c416';

const UP = new THREE.Vector3(0, 1, 0), HOOK = new THREE.Vector3(0, 62, 0), D = new THREE.Vector3();

/** Waga wielkiego metronomu na długim pręcie: złota kula z okiem i ostrze w poprzek lotu, dokładnie tak szerokie jak pas, który rani. */
export class Pendulum {
  static W = 5.8;
  static TOP = 5.9; // na tej wysokości stoi ten, kto na niej jedzie
  constructor(scene) {
    const g = this.group = new THREE.Group(), gold = toon({ color: 0xc08a2c, hatch: true }), steel = toon({ color: 0xb9b2bd, hatch: true, side: THREE.DoubleSide }), ink = new THREE.MeshBasicMaterial({ color: 0x07040c }), eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, .75, .18) });
    const add = (geo, mat, x = 0, y = 0, z = 0, s = [1, 1, 1]) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(...s); m.castShadow = mat !== eye && mat !== ink; g.add(m); return m; }, ball = new THREE.SphereGeometry(1, 28, 18);
    add(ball, gold, 0, 3.7, 0, [2.35, 2.1, 1.5]); add(new THREE.TorusGeometry(2.1, .22, 8, 40), gold, 0, 3.7, 0); add(new THREE.CylinderGeometry(.5, .9, .8, 12), gold, 0, 5.75, 0);
    for (const q of [-1, 1]) { add(ball, eye, 0, 3.7, q * .95, [1.5, .95, .75]); add(ball, ink, 0, 3.7, q * 1.6, [.24, .82, .18]); } // oko patrzy w obie strony lotu
    const s = new THREE.Shape(); s.absarc(0, 3.1, 3, -2.86, -.28, false); s.quadraticCurveTo(0, .9, -2.88, 2.27); add(new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: true, bevelSize: .06, bevelThickness: .08, bevelSegments: 1, curveSegments: 24 }), steel, 0, .05, -.15);
    this.rod = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, 1, 8).translate(0, .5, 0), gold); this.rod.frustumCulled = false; scene.add(g, this.rod); this.hide();
  }
  hide() { this.on = this.group.visible = this.rod.visible = false; }
  /** Stawia wagę w punkcie p na wysokości y, zwróconą w stronę lotu; pręt zawsze sięga do haka pod stropem. Tuż przy kamerze znika, żeby nie zasłonić widoku. */
  put(p, y, angle, camera) {
    const g = this.group; this.on = true; g.position.set(p.x, y, p.z); g.rotation.y = angle; g.visible = this.rod.visible = Math.hypot(p.x - camera.position.x, p.z - camera.position.z) > 4.2;
    this.rod.position.set(p.x, y + 5.9, p.z); D.copy(HOOK).sub(this.rod.position); this.rod.scale.y = D.length(); this.rod.quaternion.setFromUnitVectors(UP, D.normalize());
  }
}
