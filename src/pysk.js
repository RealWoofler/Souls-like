import * as THREE from 'three';
import { ink } from './nadgryziony_tusz.js?v=8f37c416';

/** Finał tnie Malgora płaszczyzną, więc pysk też musi się dać przeciąć. userData.near: ma już własną siatkę blisko kamery. */
function cuttable(m) {
  m.clipping = true; m.userData.near = true;
  m.vertexShader = m.vertexShader.replace('void main(){', '\n#include <clipping_planes_pars_vertex>\nvoid main(){').replace(/}\s*$/, '\n#if NUM_CLIPPING_PLANES > 0\nvClipPosition=-(modelViewMatrix*vec4(position,1.)).xyz;\n#endif\n}');
  m.fragmentShader = m.fragmentShader.replace(' void main(){', '\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>\n'); return m;
}
/** Czarne gardło z karminowymi zębami. uV: ile się w nim tli (0 zgaszone), uHot: rozjaśnienie przy otwartym pysku i po trafieniu. */
const gullet = (live) => cuttable(ink(`float r=length(vP), a=atan(vP.y,vP.x), t=a/6.28318*17.+uT*.12, f=abs(fract(t)-.5)*2., e1=.86-.24*(1.-f)*(.6+.4*h(mod(floor(t),17.)))-.03*sin(uT*2.+floor(t));
  c=vec4(INK,1.); if(r>.98||vP.y<-.46) discard; if(r>e1&&r<.95) c=vec4(CRIM*mix(.22,uHot,uV),1.); if(r>e1+.05&&r<.9) c=vec4(ROSE*mix(.16,.8*uHot,uV),1.);
  if(!gl_FrontFacing) c=vec4(INK,1.);`, { uV: live, uHot: 1 }, undefined, { low: true, transparent: false, depthWrite: true }));

/** Pysk Malgora. Co pożarł, widać po całym ciele (przemiany.js), a sam pysk jest czysty. */
export class Maw {
  constructor(boss) {
    this.boss = boss; this.G = boss.G; this.gapeT = 0;
    this.throat = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), gullet(1)); this.throat.position.set(0, -1, .75); this.throat.frustumCulled = false;
    this.dark = gullet(0); // paszcza podróbki: sama przygaszona czerń
  }
  /** Środek paszczy w świecie: zamknięta jest wyżej, bo to dolna szczęka opada. */
  mouth(o = new THREE.Vector3()) { const b = this.boss; return b.mesh.localToWorld(o.set(0, THREE.MathUtils.lerp(-.6, -1.15, THREE.MathUtils.clamp(b.mouth + b.gape * .3, 0, 1)), 2.4)); }
  update(dt) {
    const b = this.boss, u = this.throat.material.uniforms; this.gapeT = Math.max(0, this.gapeT - dt);
    u.uT.value = this.dark.uniforms.uT.value = this.G.time; u.uHot.value = .82 + THREE.MathUtils.clamp(b.mouth, 0, 1) * .3 + b.flash * .5 + (b.stunned ? .15 : 0);
  }
}
