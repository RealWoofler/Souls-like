import * as THREE from 'three';
import { ARENA_R } from './world.js?v=5c2f010f';

/**
 * Obraz bossa z mgły: czarna sylwetka z żywym, świecącym konturem.
 * 1. Kości (zwężające się kapsuły) rysują się do małej maski razem z głębią.
 * 2. Maska dostaje języki dymu, a każdy piksel obok ciała dowiaduje się, jak daleko ma do brzegu (jump flood).
 * 3. Z tej odległości jeden prostokąt na scenie rysuje czerń, kontur, poświatę, smużki i oczy, w prawdziwej głębi ciała.
 */
const N = 448, MAX = 160, { clamp } = THREE.MathUtils;
const NOISE = `
  float h1(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
  float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s/.9375; }
  float pn(vec2 p, float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=mod(i.x,n), b=mod(i.x+1.,n); return mix(mix(h1(vec2(a,i.y)),h1(vec2(b,i.y)),f.x),mix(h1(vec2(a,i.y+1.)),h1(vec2(b,i.y+1.)),f.x),f.y); }
  float fb2(vec2 p){ return (vn(p)*.62+vn(p*2.1+vec2(17.1,9.2))*.38); }`;
/** Ile ciała jeszcze jest: 0 całe, 1 nic. Znika od góry, strzępami. Pod podłogą nie ma go nigdy. */
const CUT = `uniform float uDiss, uH, uTn; varying vec3 vW;
  bool gone(){ if(vW.y<.02) return true; if(uDiss<=0.) return false; vec2 q=vec2(vW.x+vW.z*.7,vW.y)/uH; return (vW.y/uH)*.92+(fb(vec2(q.x*9.,q.y*6.-uTn*.5))-.5)*.75 > mix(1.75,-.42,pow(uDiss,.8)); }`;
const BONE = `attribute vec4 aA, aB; varying vec3 vW; varying float vZ;
  vec4 bone(){ vec3 d=aB.xyz-aA.xyz; float L=max(length(d),1e-4); vec3 y=d/L, x=normalize(cross(y,abs(y.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.))), z=cross(x,y);
    float e=step(0.,position.y); vec3 n=position-vec3(0.,e*2.-1.,0.)*.5; vec3 p=mix(aA.xyz,aB.xyz,e)+(x*n.x+y*n.y+z*n.z)*mix(aA.w,aB.w,e); vW=p; vec4 v=viewMatrix*vec4(p,1.); vZ=-v.z; return projectionMatrix*v; }`;
const QUAD = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const num = (value) => ({ value });

export class Mgla {
  constructor(G, H, floor = true) {
    this.G = G; this.H = H; this.on = true;
    const T = this.T = num(0), Tn = num(0), diss = this.diss = num(0), h = num(H); this.Tn = Tn; this.hU = h; this.H0 = H;
    // --- kości: jedna geometria, tyle kopii, ile kości
    const cap = new THREE.CapsuleGeometry(1, 1, 5, 12), geo = this.geo = new THREE.InstancedBufferGeometry(); geo.index = cap.index; geo.setAttribute('position', cap.attributes.position);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); geo.setAttribute('aA', this.a); geo.setAttribute('aB', this.b); geo.instanceCount = 0;
    const maskMat = new THREE.ShaderMaterial({ uniforms: { uDiss: diss, uH: h, uTn: Tn }, vertexShader: `${BONE} void main(){ gl_Position=bone(); }`, fragmentShader: `${NOISE}${CUT} varying float vZ; void main(){ if(gone()) discard; gl_FragColor=vec4(1.,vZ,0.,1.); }` });
    const body = new THREE.Mesh(geo, maskMat); body.frustumCulled = false; this.maskScene = new THREE.Scene(); this.maskScene.add(body); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false;
    // --- cień na posadzce: ta sama bryła, niewidoczna, ale rzucająca cień
    const shade = this.shade = new THREE.Mesh(geo, new THREE.ShaderMaterial({ colorWrite: false, depthWrite: false, uniforms: { uDiss: diss, uH: h, uTn: Tn }, vertexShader: `${BONE} void main(){ gl_Position=bone(); }`, fragmentShader: 'void main(){ discard; }' }));
    shade.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: { uDiss: diss, uH: h, uTn: Tn }, vertexShader: `${BONE} void main(){ gl_Position=bone(); }`, fragmentShader: `#include <packing>\n${NOISE}${CUT} void main(){ if(gone()) discard; gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }` });
    shade.castShadow = true; shade.frustumCulled = false; G.scene.add(shade);
    // --- przejścia obrazu
    const rt = (o = {}) => new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, ...o });
    this.mask = rt({ depthBuffer: true }); this.ping = rt(); this.pong = rt();
    this.size = num(new THREE.Vector2(1, 1)); this.root = num(new THREE.Vector2()); this.unit = num(1); // prostokąt i ciało na ekranie, w wysokościach obrazu
    const ile = this.ile = num(N); const shared = { uN: ile, uT: T, uS: this.size, uRoot: this.root, uU: this.unit };
    const pass = (uniforms, frag) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, ...uniforms }, vertexShader: QUAD, fragmentShader: `uniform float uT, uU, uN; uniform vec2 uS, uRoot; varying vec2 vUv; ${NOISE} ${frag}` });
    // dym: brzeg wyciągnięty w górę w językach i drobne falowanie; wynik to ziarno: gdzie jest najbliższe ciało i jak głęboko
    this.amt = num(1);
    this.hotU = num(new THREE.Vector4());
    this.seed = pass({ uHot: this.hotU, tMask: num(this.mask.texture), uAmt: this.amt }, `uniform sampler2D tMask; uniform float uAmt; uniform vec4 uHot;
      void main(){ vec2 p=(vUv*uS-uRoot)/uU; float n=fb(vec2(p.x*13.+fb2(p*5.+uT*.2)*2.,p.y*4.2-uT*1.15)), g=vn(vec2(p.x*34.,p.y*11.-uT*2.3));
        float up=pow(smoothstep(.42,.86,n),1.5)*.105+pow(smoothstep(.5,1.,g),2.)*.022; vec2 w=vec2(fb2(p*9.+vec2(0.,-uT*.7))-.5,fb2(p*9.+vec2(31.,-uT*.7))-.5)*.022;
        vec2 hv=p-uHot.xy; float calm=1.-.8*exp(-pow(dot(hv,hv)/(uHot.z*uHot.z*1.3+1e-5),2.)); vec2 q=(p+(w-vec2((n-.5)*.02,up))*uAmt*calm)*uU+uRoot; vec4 m=texture2D(tMask,q/uS);
        gl_FragColor=m.r>.5?vec4(vUv,m.g,1.):vec4(-9.,-9.,0.,0.); }`);
    this.jump = pass({ tMap: num(null), uStep: num(1) }, `uniform sampler2D tMap; uniform float uStep;
      void main(){ vec4 best=vec4(-9.,-9.,0.,0.); float bd=1e9; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec4 s=texture2D(tMap,vUv+vec2(x,y)*uStep/uN); if(s.a<.5) continue; vec2 d=(s.xy-vUv)*uS; float l=dot(d,d); if(l<bd){ bd=l; best=s; } } gl_FragColor=best; }`);
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.screen.frustumCulled = false; this.flat = new THREE.Scene(); this.flat.add(this.screen); this.ortho = new THREE.Camera();
    // --- to, co widać
    const smooth = rt({ minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.dist = smooth; // odległość do brzegu, głębia najbliższego ciała, czy to ciało
    this.near = num(0);
    this.toDist = pass({ tMap: num(null) }, `uniform sampler2D tMap; void main(){ vec4 s=texture2D(tMap,vUv); float in_=step(length(s.xy-vUv),.7/uN)*s.a; gl_FragColor=vec4(s.a>.5?length((s.xy-vUv)*uS)/uU:9.,s.b,in_,s.a); }`);
    const u = this.u = { uTe: num(0), uWa: num(0), uN: ile, uSk: num(1), tD: num(smooth.texture), uT: T, uS: this.size, uRoot: this.root, uU: this.unit, uRect: num(new THREE.Vector4()), uP: num(new THREE.Vector2()), uEye: num([new THREE.Vector4(), new THREE.Vector4()]), uEyeA: num(new THREE.Vector2()), uHot: this.hotU, uHit: num(0), uEdge: num(new THREE.Vector4()), uDiss: diss, uVeil: num(0), uMg: num(new THREE.Vector4()) };
    this.view = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: u,
      vertexShader: 'uniform vec4 uRect; varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(uRect.xy+position.xy*uRect.zw,0.,1.); }',
      fragmentShader: `uniform sampler2D tD; uniform float uN, uTe, uWa, uSk, uT, uU, uHit, uDiss, uVeil; uniform vec2 uS, uRoot, uP, uEyeA; uniform vec4 uEye[2], uHot, uEdge, uMg; varying vec2 vUv; ${NOISE}
        float slit(vec2 p, vec4 e, float s){ p-=e.xy; float c=cos(e.z), n=sin(e.z); p=vec2(c*p.x+n*p.y,-n*p.x+c*p.y); float l=max(e.w,1e-4), k=clamp(p.x/l,-1.,1.), w=l*.34*(1.-k*k)*(1.+.35*k*s); return max(abs(p.y+l*.12*(1.-k*k))-w,abs(p.x)-l); }
        void main(){
          vec4 m=texture2D(tD,vUv); if(m.a<.02) discard; vec2 p=(vUv*uS-uRoot)/uU; float d=m.r, px=1./(uN*uU)*max(uS.x,uS.y), depth=m.g/max(m.a,.01);
          float body=smoothstep(.35,.65,m.b);
          float th=vn(p*15.+vec2(uT*.3,-uT*.9)), br=fb2(p*7.+vec2(3.,-uT*.55)); vec2 hv=p-uHot.xy; float sp=1.+uHot.w*3.*exp(-dot(hv,hv)/(uHot.z*uHot.z+1e-5))+uHit*1.5;
          float wd=(.0035+.0095*th*th*th+.003*th)*sqrt(sp)+px*.6;
          float l=(1.-body)*smoothstep(wd+px,wd*.45,d)*smoothstep(.26,.40,br+.10);
          float gl=(exp(-d*34.)*.24+exp(-d*10.)*.07)*(1.-body)*(1.+.45*(sp-1.))*(1.-.6*uEyeA.x*exp(-dot(p-(uEye[0].xy+uEye[1].xy)*.5,p-(uEye[0].xy+uEye[1].xy)*.5)*260.));
          gl*=mix(1.,smoothstep(.085,.015,d)*.6,uWa);
          float e=abs(d-(.018+.055*fb2(p*6.+vec2(9.,-uT*.8)))); float st=smoothstep(.0026+px,0.,e)*smoothstep(.56,.72,fb2(p*8.+vec2(40.,-uT*.9)))*(1.-body);
          vec2 gq=vec2(p.x*46.,p.y*30.-uT*2.6), gi=floor(gq); float dot_=0.; if(h1(gi)>.965){ vec2 o=fract(gq)-.5; dot_=smoothstep(.16,.02,length(o*vec2(1.,.65)))*smoothstep(.17,.02,d)*(1.-body); }
          // ręka przed tułowiem: cienki, słabszy kontur tam, gdzie głębia skacze
          float in2=0.; if(body>.5){ vec2 q=vec2(.0052*uU)/uS; float a=texture2D(tD,vUv+vec2(q.x,0.)).g, b=texture2D(tD,vUv-vec2(q.x,0.)).g, c=texture2D(tD,vUv+vec2(0.,q.y)).g, f=texture2D(tD,vUv-vec2(0.,q.y)).g; float far=max(max(a,b),max(c,f))-depth; in2=smoothstep(1.0,1.7,far/uSk)*smoothstep(.34,.55,br+.1); }
          vec3 col=vec3(.80,.90,1.)*gl+vec3(.95,.98,1.)*(l*(.90+.42*(sp-1.))+st*.55+dot_*.8+in2*.30);
          float ey=min(slit(p,uEye[0],1.),slit(p,uEye[1],-1.)); float on=uEyeA.x; vec3 eye=vec3(1.9,1.88,1.8)*smoothstep(px,-px*.5,ey)+vec3(.9,.95,1.)*(exp(-max(ey,0.)*150.)*.32+exp(-max(ey,0.)*40.)*.05); col+=eye*on;
          float a=body; vec2 bd=min((vUv-uEdge.xy),(uEdge.zw-vUv)); float fade=smoothstep(0.,.05,min(bd.x,bd.y)); col*=mix(fade,1.,body);
          vec2 mg=(p-uMg.xy)*vec2(1.35,1.); float veil=mix(1.,min(smoothstep(1.2,3.2,depth)*.8+.2,1.-.80*smoothstep(uMg.z,uMg.z*.55,length(mg)+(vn(p*22.+uT)-.5)*uMg.z*.35)*step(depth,uMg.w-.2)),uVeil); a*=veil; col*=veil; // prześwituje tylko tam, gdzie zasłania maga
          if(a<.004&&max(col.r,col.b)<.004) discard;
          gl_FragColor=vec4(col+(vec3(.002,.002,.004)-vec3(.070,.074,.078)*uTe)*a,a);
          float z=-max(depth-.55,.12); gl_FragDepth=clamp(((uP.x*z+uP.y)/-z)*.5+.5,0.,1.);
        }`,
    })); this.view.frustumCulled = false; this.view.renderOrder = 6; G.scene.add(this.view);
    if (floor) this.floor();
    // maska powstaje tuż przed rysowaniem sceny, gdy kamera już stoi na swoim miejscu
    const { world } = G, render = world.render; world.render = (...o) => { if (this.on) { if (this.geo.instanceCount && this.diss.value < 1) this.draw(); else this.view.visible = false; } render.apply(world, o); };
  }

  /** Mgła na podłodze: rozlewa się po całej arenie, a potem ze wszystkich stron ściąga się w jedno miejsce. */
  floor() {
    const u = this.f = { uT: this.T, uFrom: num(new THREE.Vector2()), uTo: num(new THREE.Vector2()), uMage: num(new THREE.Vector2()), uCam: num(new THREE.Vector2()), uOut: num(0), uIn: num(0), uPool: num(0), uWell: num(0) };
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(ARENA_R - .15, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uT, uOut, uIn, uPool, uWell; uniform vec2 uFrom, uTo, uMage, uCam; varying vec2 vP; ${NOISE}
        float field(vec2 p){ vec2 w=vec2(fb2(p*.22+uT*.16),fb2(p*.22+vec2(9.,-uT*.14)))-.5; return fb(p*.19+w*2.6+vec2(uT*.05,-uT*.07)); }
        void main(){
          vec2 a=vP-uFrom, b=vP-uTo; float ra=length(a), rb=length(b), ab=atan(b.y,b.x), aa=atan(a.y,a.x);
          // zasięg: wylewa się językami z miejsca, gdzie stał
          float far0=uOut*62.-6., reach=far0+clamp(far0/16.,.10,1.)*(-3.+pn(vec2(aa*4.9338,1.),31.)*7.+pn(vec2(aa*13.0507,uT*.6),82.)*3.)*(1.-uOut*.4); float d=reach-ra;
          // pole: gruba czerń z dziurami; przy zbieraniu przechodzi w strugi płynące do środka
          float still=field(vP); vec2 pol=vec2(cos(ab),sin(ab)); float lr=log(rb+1.2); float bend=vn(pol*3.1+4.)*3.+lr*.9; float run=pn(vec2(ab*2.5465+bend,lr*1.9+uT*1.7),16.)*.64+pn(vec2(ab*5.0930+bend*2.,lr*3.4+uT*2.6),32.)*.36, run2=pn(vec2(ab*7.6394+bend*3.,lr*4.2+uT*3.4),48.);
          float s=smoothstep(0.,.35,uIn); float f=mix(still,run*.80+run2*.20,s);
          float hole=mix(.40,.47,s); float body=f-hole;
          d=min(d,max(body*mix(7.5,min(5.,.9+rb*.42),s),uWell-ra+(pn(vec2(aa*2.5465,uT*.8),16.)-.5)*uWell*.5)); // tam, gdzie się zanurza, czerń jest pełna
          // zbieranie: krąg mgły kurczy się z całej areny do stóp
          float R=mix(66.,2.9,1.-pow(1.-uIn,1.9))*mix(1.,uPool,step(.999,uIn)); float edge=R*(1.-.42*uIn*pow(pn(vec2(ab*2.5465,uT*.9),16.),1.4))+ (pn(vec2(ab*8.9127,-uT*1.6),56.)-.5)*.9*uIn; d=min(d,edge-rb);
          // środek: tam zaraz wyrośnie, więc czerń jest pełna, a brzeg pali się najmocniej
          float core=(3.0+.7*pn(vec2(ab*3.8197,uT*1.4),24.))*smoothstep(.05,.6,uIn)*uPool; d=max(d,core-rb);
          // ogień maga wypala dziurę
          vec2 m=vP-uMage; float ma=atan(m.y,m.x); d=min(d,length(m)-(1.55+.5*pn(vec2(ma*3.8197,uT*2.),24.)));
          // oczy: przez chwilę patrzą z kilku miejsc naraz
          float eyes=smoothstep(.55,.95,uOut)*(1.-smoothstep(.0,.22,uIn));
          vec3 look=vec3(0.); float dark=0.; if(eyes>0.) for(int i=0;i<7;i++){ float n=float(i); vec2 at=vec2(sin(n*2.4+.7),cos(n*2.4+.7))*(6.+17.*fract(n*.618+.2)); float far=length(uCam-at); if(far<10.) continue; vec2 q=vP-at; vec2 z=normalize(uCam-at), x=vec2(-z.y,z.x); vec2 e=vec2(dot(q,x),dot(q,z)/3.2); e/=clamp(far*.075,.8,2.3); e.x=abs(e.x)-.62; float bl=smoothstep(.0,.25,sin(uT*1.3+n*2.1)+.75); float k=clamp(e.x/.42,-1.,1.); float sd=max(abs(e.y+e.x*.35)-.085*(1.-k*k)*bl,abs(e.x)-.42); dark=max(dark,smoothstep(1.7,.75,length(vec2(e.x+.1,e.y*1.5))+(vn(vP*1.1)-.5)*.7)*eyes); look+=(vec3(1.7,1.7,1.65)*smoothstep(.03,-.01,sd)+vec3(.8,.9,1.)*exp(-max(sd,0.)*6.)*.14)*eyes*bl; }
          float px=fwidth(d)+.012; float th=vn(vP*1.3+uT*.5); float w=.03+.075*th*th; float ink=max(smoothstep(-px,px,d),dark);
          float hot=smoothstep(core+2.2,core,rb)*smoothstep(.05,.5,uIn)*uPool;
          float line=smoothstep(w+px,w*.35,abs(d+w*.4))*(.45+.55*smoothstep(.3,.5,fb2(vP*.9+uT*.2)));
          // żyły w środku czerni: ta sama mgła, która zaraz będzie ciałem
          float v=abs(f-hole-.11), fv=fwidth(f)*1.2+.0015; float vein=smoothstep(.006+fv,.0,v)*smoothstep(.42,.62,vn(vP*.33+vec2(uT*.35,3.)))*ink*(1.-hot);
          vec3 c=vec3(.95,.98,1.)*(line*(.80+hot*1.3)+vein*mix(.26,.55,s))+vec3(.75,.88,1.)*exp(-abs(d)*2.2)*(.045+.30*hot)*step(-3.,d); c=c*(1.-dark)+look;
          float rim=smoothstep(${(ARENA_R - .15).toFixed(2)},${(ARENA_R - 1.6).toFixed(2)},length(vP)+vn(vP*1.5+uT*.3)*.8-.4); float al=ink*rim; c*=rim; if(al<.004&&c.b<.004) discard;
          gl_FragColor=vec4(c+vec3(.003,.003,.006)*al,al*.97);
        }`,
    })); this.ground.position.y = .10; this.ground.renderOrder = 3; this.ground.visible = false; this.G.scene.add(this.ground);
  }

  /** Skala ciała (zakończenie): grubość konturu, dym i rozpad rosną razem z nim. */
  wielki(s) { this.H = this.hU.value = this.H0 * s; this.u.uSk.value = s; }
  /** Teatr cieni (super atak maga): czerń oddaje z góry tyle, ile dołoży poświata ogromnej tarczy, a własna poświata kończy się, zanim widać brzeg prostokąta. */
  teatr(k, waska = k) { this.u.uTe.value = k; this.u.uWa.value = waska; }
  /** Gęstość maski: w scenie końcowej ciało zajmuje cały ekran, więc potrzebuje więcej punktów niż w walce. */
  ostro(on) { const n = on ? 832 : N; if (n === this.ile.value) return; this.ile.value = n; for (const t of [this.mask, this.ping, this.pong, this.dist]) t.setSize(n, n); }

  /** Lista kości: [ax, ay, az, ra, bx, by, bz, rb] w metrach świata. */
  bones(list) {
    const A = this.a.array, B = this.b.array, n = Math.min(MAX, list.length); for (let i = 0; i < n; i++) { const q = list[i]; for (let j = 0; j < 4; j++) { A[i * 4 + j] = q[j]; B[i * 4 + j] = q[j + 4]; } }
    this.a.needsUpdate = this.b.needsUpdate = true; this.geo.instanceCount = n; this.list = list;
  }

  show(on) { this.on = on; this.view.visible = this.shade.visible = on; if (!on && this.ground) this.ground.visible = false; }

  draw() {
    const { camera, world: { renderer } } = this.G, H = this.H, v = (this.v ??= new THREE.Vector3()), asp = camera.aspect, f = camera.projectionMatrix.elements; camera.updateMatrixWorld();
    // prostokąt na ekranie wokół ciała
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9, whole = false; const pad = .30 * H * .5;
    for (const q of this.list) for (const o of [0, 4]) { v.set(q[o], Math.max(0, q[o + 1]), q[o + 2]).applyMatrix4(camera.matrixWorldInverse); const z = -v.z; if (z < 1.2) { whole = true; continue; } const x = v.x * f[0] / z, y = v.y * f[5] / z, r = (q[o + 3] + pad) / z; x0 = Math.min(x0, x - r * f[0]); x1 = Math.max(x1, x + r * f[0]); y0 = Math.min(y0, y - r * f[5] * .6); y1 = Math.max(y1, y + r * f[5] * 1.15); }
    const e = this.u.uEdge.value.set(-1, -1, 2, 2); if (whole) { x0 = y0 = -1.04; x1 = y1 = 1.04; } if (x0 > 1 || x1 < -1 || y0 > 1 || y1 < -1) { this.view.visible = false; return; } this.view.visible = true;
    if (x0 < -1.08) x0 = -1.08; else e.x = 0; if (y0 < -1.08) y0 = -1.08; else e.y = 0; if (x1 > 1.08) x1 = 1.08; else e.z = 1; if (y1 > 1.08) y1 = 1.08; else e.w = 1;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2; this.u.uRect.value.set(cx, cy, hw, hh); this.size.value.set(hw * asp, hh);
    const C = this.cam, P = C.projectionMatrix.copy(camera.projectionMatrix), m = P.elements; for (let i = 0; i < 4; i++) { m[i * 4] = (m[i * 4] - cx * m[i * 4 + 3]) / hw; m[i * 4 + 1] = (m[i * 4 + 1] - cy * m[i * 4 + 3]) / hh; }
    C.projectionMatrixInverse.copy(P).invert(); C.matrixWorld.copy(camera.matrixWorld); C.matrixWorldInverse.copy(camera.matrixWorldInverse); C.matrixWorldAutoUpdate = false;
    this.u.uP.value.set(f[10], f[14]);
    // ciało na ekranie: gdzie stoi i ile zajmuje jego wysokość
    const at = this.at, put = (p) => { v.copy(p).applyMatrix4(camera.matrixWorldInverse); const z = Math.max(1.2, -v.z); return [((v.x * f[0] / z - cx) / hw * .5 + .5) * this.size.value.x, ((v.y * f[5] / z - cy) / hh * .5 + .5) * this.size.value.y, z]; };
    const r = put(at); this.root.value.set(r[0], r[1]); const U = this.unit.value = H * f[5] / r[2] * .5; // uS liczy cały prostokąt jako 2·hh/2
    const loc = (p) => { const q = put(p); return [(q[0] - r[0]) / U, (q[1] - r[1]) / U, r[2] / q[2]]; };
    const { eyes } = this; if (eyes) { const [L, R] = eyes.at.map(loc), k = L[2], w = Math.hypot(R[0] - L[0], R[1] - L[1]), roll = Math.atan2(R[1] - L[1], R[0] - L[0] || 1e-4), s = clamp(w / (.056 * k), .25, 1); const [a, b] = this.u.uEye.value, flip = R[0] < L[0]; const base = flip ? roll + Math.PI : roll; a.set(...(flip ? R : L).slice(0, 2), base - .42, .0235 * k * (.45 + .55 * s)); b.set(...(flip ? L : R).slice(0, 2), base + .42, .0235 * k * (.45 + .55 * s)); }
    { const q = loc((this.mg ??= new THREE.Vector3()).copy(this.G.player.pos).setY(this.G.player.pos.y + 1.25)); this.u.uMg.value.set(q[0], q[1], 1.75 / H * q[2], r[2] / q[2]); }
    const h = this.hot; if (h) { const q = loc(h.p); this.u.uHot.value.set(q[0], q[1], h.r * q[2], h.k); }
    // rysowanie
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, tone = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; const col = renderer.getClearColor(this.cc ??= new THREE.Color()), al = renderer.getClearAlpha(); renderer.setClearColor(0, 0);
    renderer.setRenderTarget(this.mask); renderer.render(this.maskScene, C);
    const go = (mat, to) => { this.screen.material = mat; renderer.setRenderTarget(to); renderer.render(this.flat, this.ortho); };
    go(this.seed, this.ping); let a = this.ping, b = this.pong; for (let s = Math.round(96 * this.ile.value / N); s >= 1; s = Math.floor(s / 2)) { this.jump.uniforms.tMap.value = a.texture; this.jump.uniforms.uStep.value = s; go(this.jump, b); [a, b] = [b, a]; }
    this.toDist.uniforms.tMap.value = a.texture; go(this.toDist, this.dist);
    renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = tone;
  }
}

/**
 * Czerń na podłodze pod pojedynczym ciosem: plama po uderzeniu dłonią, kałuża, z której wychodzi ręka, albo szpon biegnący po posadzce.
 * Zwraca { k: ile się rozlała (0..1), out: ile już znikło (0..1) }, którymi steruje atak.
 */
export function czern(G, at, { r = 5, len = 0, angle = 0, dur = 2, drops = 1 } = {}) {
  const u = { uK: num(0), uO: num(0), uT: num(Math.random() * 60), uR: num(r), uL: num(len), uDr: num(drops), uSd: num(1 + Math.random() * 40) }, w = len ? r + 1.4 : r * 1.75 + .6, g = len ? new THREE.PlaneGeometry(w * 2, len + 3).translate(0, -(len + 3) / 2 + 1.5, 0) : new THREE.PlaneGeometry(w * 2, w * 2);
  const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
    vertexShader: 'varying vec2 vP, vW; void main(){ vP=position.xz; vW=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uK,uO,uT,uR,uL,uSd,uDr; varying vec2 vP,vW; ${NOISE}
      void main(){ if(dot(vW,vW)>${((ARENA_R - .2) ** 2).toFixed(1)}) discard; float d;
        if(uL>0.){ float z=vP.y, front=uL*uK; float t=clamp(z/uL,0.,1.); float wd=uR*(.55+.45*sin(3.1416*min(1.,t*1.25+.12)))*(1.-smoothstep(.72,1.,t)*.86); wd*=smoothstep(front+.2,front-3.2,z); wd+=(vn(vec2(vP.x*.6+7.,z*1.5+uT*2.))-.5)*.75*step(.05,uK); d=min(wd-abs(vP.x+(vn(vec2(z*.33,uT*.4))-.5)*.7),z+.5); d-=uO*(uR+1.)*(.55+.9*vn(vec2(vP.x,z)*.8)); }
        else { // rozbryzg: krzywe płaty, kilka długich jęzorów w stronę ciosu, dziury przy brzegu i oderwane krople; każdy inny
          vec2 p=vP/uR; p+=(vec2(vn(p*1.9+uSd),vn(p*1.9+uSd+31.))-.5)*.62+(vec2(vn(p*5.3-uSd),vn(p*5.3+uSd+9.))-.5)*.15; float a=atan(p.y,p.x), l=length(p), fw=.5+.5*sin(a);
          float lobe=pn(vec2(a*.95493,uSd),6.), arm=pn(vec2(a*2.07,uSd*1.7),13.), fine=pn(vec2(a*6.6845,uSd+uT*.25),42.); float R=.40+.46*lobe+.62*pow(arm,3.2)*(.45+.9*fw)+.07*fine+.10*fw;
          d=R*uK-l; float hole=vn(p*3.4+uSd*2.3); d=min(d,(hole-.17)*.9+max(0.,.34-l)*2.);
          if(uDr>.5) for(int i=0;i<8;i++){ float n=float(i)+uSd*7.; float h=h1(vec2(n,3.1)), g=h1(vec2(n,8.7)), q=h1(vec2(n,5.3)); float b=mix(6.2832*h,1.5708+(h-.5)*2.4,step(.45,q)); vec2 dr=vec2(cos(b),sin(b)); vec2 e=vP/uR-dr*(.85+.72*g)*uK; float al=dot(e,dr), ac=dot(e,vec2(-dr.y,dr.x)); float sz=(.022+.10*q*q*q)*(1.3-g*.6); d=max(d,sz-length(vec2(al*mix(.75,.30,g),ac*(1.+al*3.)+(vn(e*14.+uSd)-.5)*sz*.9))-(1.-smoothstep(.25,.6,uK))*.6); }
          d*=uR; d-=uO*uR*(.6+.8*vn(vP*.9)); }
        float px=fwidth(d)+.012, ink=smoothstep(-px,px,d), th=vn(vP*1.7+uT*.8), w=.03+.08*th*th; float line=smoothstep(w+px,w*.3,abs(d+w*.4))*step(.02,uK); float glow=exp(-abs(d)*3.2)*.07*step(.01,uK);
        vec3 c=vec3(.95,.98,1.)*line*1.25+vec3(.75,.88,1.)*glow; float al=ink*.97; c*=1.-smoothstep(.8,1.,uO); if(al<.004&&c.b<.006) discard; gl_FragColor=vec4(c,al); }` }));
  m.position.set(at.x, .12, at.z); m.rotation.y = angle; m.renderOrder = 3; const out = { k: 0, out: 0 }, e = G.fx.mesh(m, dur, (k, dt) => { u.uT.value += dt; u.uK.value = out.k; u.uO.value = out.out; if (out.out >= 1) e.dead = true; }); out.e = e; return out;
}
