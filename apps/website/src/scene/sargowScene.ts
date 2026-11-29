import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CubicBezierCurve3,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  FogExp2,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Points,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * The Sargow mark in 3D: a glass star, two learners rising, an open book, a ring of ice
 * crystals and a field of "learner" particles. Shapes follow apps/admin/public/favicon.svg
 * (64-unit viewBox, converted with toV below). Scroll animations only write to `state`;
 * every frame eases the scene toward it, so scrubbing stays smooth.
 */
export type Quality = 'high' | 'low';

export type SceneState = {
  /** 0 → loose star; 1 → full logo (star, learners, book). */
  assemble: number;
  /** Page flipping inside the open book, 0..1 loops through the pages. */
  flip: number;
  /** Particle rise speed. */
  speed: number;
  /** 0 → particles drift; 1 → they gather into a ring around the logo. */
  converge: number;
  /** Extra light on the star (join section). */
  glow: number;
  groupX: number;
  groupY: number;
  groupScale: number;
  camZ: number;
  /** Turns the whole logo, in radians. */
  turn: number;
};

export type SargowScene = {
  state: SceneState;
  setPointer: (x: number, y: number) => void;
  tick: (timeSeconds: number, deltaMs: number) => void;
  resize: () => void;
};

const BRAND = {
  navy: '#071B35',
  blue: '#1255A5',
  sky: '#1E7FE0',
  cyan: '#16BDE0',
  purple: '#6A2FB3',
  purpleLight: '#8B4FD8',
};

/** Logo viewBox (0..64, y down) → scene units (y up, ~6.4 wide). */
const toV = (x: number, y: number) => new Vector2((x - 32) / 10, -(y - 32) / 10);

const starShape = (points: Array<[number, number]>, cx: number, cy: number) => {
  const shape = new Shape();
  points.forEach(([x, y], i) => {
    const v = toV(x, y).sub(toV(cx, cy));
    if (i === 0) shape.moveTo(v.x, v.y);
    else shape.lineTo(v.x, v.y);
  });
  shape.closePath();
  return shape;
};

/** One learner's body from the logo path; mirrored for the right-hand learner. Pivot = foot of the swoosh. */
const learnerShape = (mirror: boolean) => {
  const m = (x: number, y: number) => {
    const base = toV(mirror ? 64 - 28.7 : 28.7, 48.5);
    return toV(mirror ? 64 - x : x, y).sub(base);
  };
  const s = new Shape();
  const p0 = m(9, 22);
  s.moveTo(p0.x, p0.y);
  const c = (a: [number, number], b: [number, number], e: [number, number]) => {
    const [p1, p2, p3] = [m(...a), m(...b), m(...e)];
    s.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
  };
  c([14, 29], [20, 32], [25.5, 33.5]);
  c([27.3, 38.5], [27.7, 43.1], [28.7, 48.5]);
  c([22, 44.5], [16, 38.5], [13.5, 32]);
  c([12, 28.5], [10.5, 25.5], [9, 22]);
  return s;
};

/** Half of a book stroke as a 3D curve, relative to the spine point. */
const halfCurve = (pts: Array<[number, number]>, spine: [number, number]) => {
  const sp = toV(...spine);
  const [a, b, c, d] = pts.map(([x, y]) => {
    const v = toV(x, y).sub(sp);
    return new Vector3(v.x, v.y, 0);
  });
  return new CubicBezierCurve3(a, b, c, d);
};

/** A page surface lofted between two curves (top edge and bottom edge of the open book). */
const loft = (top: CubicBezierCurve3, bottom: CubicBezierCurve3, bottomOffsetY: number, segments = 28) => {
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const a = top.getPoint(t);
    const b = bottom.getPoint(t);
    positions.push(a.x, a.y, a.z, b.x, b.y + bottomOffsetY, b.z);
    if (i < segments) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

const glowTexture = () => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(22,189,224,0.55)');
  g.addColorStop(0.6, 'rgba(106,47,179,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
};

const particleMaterial = (pixelRatio: number) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: 0.35 },
      uConverge: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uSize: { value: 26 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uConverge;
      uniform float uPixelRatio;
      uniform float uSize;
      attribute float aSeed;
      attribute vec3 aTarget;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        // Learners rising: every particle drifts up and wraps around.
        p.y = mod(p.y + uTime * uSpeed * (0.35 + aSeed * 0.65) + 11.0, 22.0) - 11.0;
        p.x += sin(uTime * 0.35 + aSeed * 6.2831) * 0.35;
        p.z += cos(uTime * 0.28 + aSeed * 9.0) * 0.35;
        // Constellation: a slowly turning ring around the logo.
        float a = uTime * 0.12;
        vec3 t = vec3(aTarget.x * cos(a) - aTarget.z * sin(a), aTarget.y, aTarget.x * sin(a) + aTarget.z * cos(a));
        float k = smoothstep(0.0, 1.0, clamp(uConverge * 1.25 - aSeed * 0.25, 0.0, 1.0));
        p = mix(p, t, k);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.35 + aSeed * 0.9) * uPixelRatio / -mv.z;
        vColor = aColor;
        vAlpha = 0.45 + 0.55 * sin(uTime * 1.6 + aSeed * 40.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vColor, a * vAlpha);
      }
    `,
  });

/**
 * @param onTooSlow called once if the device still can't keep up after every downgrade; the
 *   caller should hide the canvas and show the static logo. The scene stops rendering after it.
 */
export const createSargowScene = (
  canvas: HTMLCanvasElement,
  quality: Quality,
  onTooSlow: () => void = () => {},
): SargowScene => {
  const high = quality === 'high';
  const renderer = new WebGLRenderer({
    canvas,
    antialias: high,
    alpha: false,
    powerPreference: high ? 'high-performance' : 'low-power',
  });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, high ? 2 : 1.25);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  scene.background = new Color(BRAND.navy);
  scene.fog = new FogExp2(BRAND.navy, 0.035);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 14);

  scene.add(new AmbientLight('#9fb8ff', 0.35));
  const key = new DirectionalLight('#ffffff', 1.4);
  key.position.set(4, 6, 8);
  scene.add(key);
  const cyanLight = new PointLight(BRAND.cyan, 30, 20);
  cyanLight.position.set(-4, 3, 5);
  scene.add(cyanLight);
  const purpleLight = new PointLight(BRAND.purpleLight, 26, 20);
  purpleLight.position.set(4, -2, 4);
  scene.add(purpleLight);

  // ---------- Logo ----------
  const logo = new Group();
  scene.add(logo);

  const bevel = { bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: high ? 4 : 2, curveSegments: high ? 24 : 12 };

  const starMat = new MeshPhysicalMaterial({
    color: BRAND.cyan,
    emissive: '#0b6f8a',
    emissiveIntensity: 0.6,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    iridescence: high ? 0.6 : 0,
  });
  const star = new Mesh(
    new ExtrudeGeometry(
      starShape(
        [[32, 2.5], [34.3, 9.7], [41.5, 12], [34.3, 14.3], [32, 21.5], [29.7, 14.3], [22.5, 12], [29.7, 9.7]],
        32,
        12,
      ),
      { depth: 0.22, ...bevel },
    ).center(),
    starMat,
  );
  logo.add(star);
  const starHome = toV(32, 12);

  const smallStarGeo = new ExtrudeGeometry(
    starShape([[22, 12.5], [23, 15], [25.5, 16], [23, 17], [22, 19.5], [21, 17], [18.5, 16], [21, 15]], 22, 16),
    { depth: 0.1, ...bevel, bevelThickness: 0.03, bevelSize: 0.02 },
  ).center();
  const smallStarMat = new MeshPhysicalMaterial({ color: BRAND.sky, emissive: '#0d3f7a', emissiveIntensity: 0.6, roughness: 0.2, clearcoat: 1 });
  const smallStars = [toV(22, 16), toV(42, 16)].map((pos) => {
    const m = new Mesh(smallStarGeo, smallStarMat);
    m.position.set(pos.x, pos.y, 0.1);
    logo.add(m);
    return m;
  });

  const glow = new Sprite(new SpriteMaterial({ map: glowTexture(), blending: AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.setScalar(5);
  logo.add(glow);

  const learner = (mirror: boolean, color: string, emissive: string) => {
    const group = new Group();
    const mat = new MeshPhysicalMaterial({ color, emissive, emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 });
    const body = new Mesh(new ExtrudeGeometry(learnerShape(mirror), { depth: 0.2, ...bevel }), mat);
    body.position.z = -0.1;
    const headPos = toV(mirror ? 41 : 23, 27).sub(toV(mirror ? 64 - 28.7 : 28.7, 48.5));
    const head = new Mesh(new SphereGeometry(0.42, high ? 48 : 24, high ? 32 : 16), mat);
    head.position.set(headPos.x, headPos.y, 0);
    group.add(body, head);
    const base = toV(mirror ? 64 - 28.7 : 28.7, 48.5);
    group.position.set(base.x, base.y, 0);
    logo.add(group);
    return group;
  };
  const learnerLeft = learner(false, BRAND.purple, '#3a1470');
  const learnerRight = learner(true, BRAND.sky, '#0a4f86');
  const learnerBaseY = learnerLeft.position.y;

  // Book: two halves hinged on the spine; each half = top stroke, glowing bottom stroke and pages.
  const spine1: [number, number] = [32, 54];
  const topL = halfCurve([[32, 54], [25, 47.9], [16.5, 46.9], [7, 50.5]], spine1);
  const topR = halfCurve([[32, 54], [39, 47.9], [47.5, 46.9], [57, 50.5]], spine1);
  const botL = halfCurve([[32, 59.4], [26, 55.2], [19.2, 54.4], [12, 57]], spine1);
  const botR = halfCurve([[32, 59.4], [38, 55.2], [44.8, 54.4], [52, 57]], spine1);
  const strokeMat = new MeshPhysicalMaterial({ color: '#e8f2ff', emissive: '#7fa8e0', emissiveIntensity: 0.12, roughness: 0.25, clearcoat: 1 });
  const glowStrokeMat = new MeshStandardMaterial({ color: BRAND.cyan, emissive: BRAND.cyan, emissiveIntensity: 0.45, roughness: 0.3 });
  const pageMat = new MeshPhysicalMaterial({
    color: '#9ec9ff',
    emissive: '#1d4f8f',
    emissiveIntensity: 0.15,
    roughness: 0.5,
    side: DoubleSide,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const tubeSeg = high ? 64 : 32;
  const bookHalf = (top: CubicBezierCurve3, bottom: CubicBezierCurve3) => {
    const half = new Group();
    half.add(new Mesh(new TubeGeometry(top, tubeSeg, 0.13, 10, false), strokeMat));
    half.add(new Mesh(new TubeGeometry(bottom, tubeSeg, 0.1, 10, false), glowStrokeMat));
    half.add(new Mesh(loft(top, bottom, 0), pageMat));
    return half;
  };
  const book = new Group();
  const spinePos = toV(...spine1);
  book.position.set(spinePos.x, spinePos.y, 0);
  const halfL = bookHalf(topL, botL);
  const halfR = bookHalf(topR, botR);
  book.add(halfL, halfR);
  // Flipping pages, hinged on the spine, sweeping right → left.
  const flipPages = Array.from({ length: 4 }, (_, i) => {
    const m = new Mesh(loft(topR, botR, -0.05 * i), pageMat.clone());
    (m.material as MeshPhysicalMaterial).opacity = 0.18;
    book.add(m);
    return m;
  });
  logo.add(book);

  // ---------- Ice-crystal ring ----------
  const crystalCount = high ? 150 : 70;
  const crystalMat: Material = high
    ? new MeshPhysicalMaterial({ color: '#c9f1ff', roughness: 0.06, transmission: 0.92, thickness: 0.5, ior: 1.45, iridescence: 0.4, metalness: 0 })
    : new MeshStandardMaterial({ color: '#8fdcf0', roughness: 0.2, metalness: 0.4, transparent: true, opacity: 0.85 });
  const crystals = new InstancedMesh(new IcosahedronGeometry(0.13, 0), crystalMat, crystalCount);
  const crystalData = Array.from({ length: crystalCount }, (_, i) => ({
    angle: (i / crystalCount) * Math.PI * 2 + Math.random() * 0.2,
    radius: 4.2 + (Math.random() - 0.5) * 1.1,
    y: (Math.random() - 0.5) * 0.6,
    scale: 0.4 + Math.random() * 1.4,
    spin: new Vector3(Math.random(), Math.random(), Math.random()),
  }));
  // Matrices are written once; each frame only the ring group turns (cheap on weak phones).
  const dummy = new Object3D();
  crystalData.forEach((c, i) => {
    dummy.position.set(Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius);
    dummy.rotation.set(c.spin.x * 6, c.spin.y * 6, c.spin.z * 6);
    dummy.scale.setScalar(c.scale);
    dummy.updateMatrix();
    crystals.setMatrixAt(i, dummy.matrix);
  });
  crystals.instanceMatrix.needsUpdate = true;
  const ringSpin = new Group();
  ringSpin.add(crystals);
  const ring = new Group();
  ring.rotation.set(1.15, 0, 0.25);
  ring.add(ringSpin);
  scene.add(ring);

  // ---------- Particles ----------
  const count = high ? 2600 : 900;
  const pos = new Float32Array(count * 3);
  const target = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const palette = [new Color(BRAND.cyan), new Color(BRAND.purpleLight), new Color('#ffffff'), new Color(BRAND.sky)];
  for (let i = 0; i < count; i += 1) {
    pos[i * 3] = (Math.random() - 0.5) * 26;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 22;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 16 - 2;
    const a = Math.random() * Math.PI * 2;
    const r = 3.4 + Math.pow(Math.random(), 2) * 2.4;
    target[i * 3] = Math.cos(a) * r;
    target[i * 3 + 1] = (Math.random() - 0.5) * 1.2 + Math.sin(a * 3) * 0.25;
    target[i * 3 + 2] = Math.sin(a) * r;
    seeds[i] = Math.random();
    const c = palette[i % palette.length];
    colors.set([c.r, c.g, c.b], i * 3);
  }
  const pGeo = new BufferGeometry();
  pGeo.setAttribute('position', new BufferAttribute(pos, 3));
  pGeo.setAttribute('aTarget', new BufferAttribute(target, 3));
  pGeo.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  pGeo.setAttribute('aColor', new BufferAttribute(colors, 3));
  const pMat = particleMaterial(pixelRatio);
  const particles = new Points(pGeo, pMat);
  particles.frustumCulled = false;
  scene.add(particles);

  // ---------- Post ----------
  let composer: EffectComposer | undefined;
  let bloom: UnrealBloomPass | undefined;
  if (high) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new Vector2(256, 256), 0.45, 0.5, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // ---------- State ----------
  const state: SceneState = {
    assemble: 0,
    flip: 0,
    speed: 0.35,
    converge: 0,
    glow: 0,
    groupX: 0,
    groupY: 0,
    groupScale: 1,
    camZ: 14,
    turn: 0,
  };
  const live = { ...state };
  const pointer = new Vector2();
  const pointerLive = new Vector2();

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    bloom?.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();

  const clamp01 = (v: number) => MathUtils.clamp(v, 0, 1);
  const easeOutBack = (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return t <= 0 ? 0 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  // ---------- Frame-rate governor ----------
  // Every 1.5 s, if the page ran under ~45 fps, step down one level:
  // 1 bloom off → 2 resolution 1x → 3 half the particles and crystals → 4 stop (static logo).
  let level = 0;
  let stopped = false;
  let windowMs = 0;
  let windowFrames = 0;
  let warmedUp = false;
  const degrade = () => {
    level += 1;
    if (level === 1) {
      composer = undefined;
      bloom = undefined;
    } else if (level === 2) {
      renderer.setPixelRatio(1);
      pMat.uniforms.uPixelRatio.value = 1;
      resize();
    } else if (level === 3) {
      pGeo.setDrawRange(0, Math.floor(count / 2));
      crystals.count = Math.floor(crystalCount / 2);
    } else {
      stopped = true;
      onTooSlow();
    }
  };
  const govern = (deltaMs: number) => {
    // Ignore gaps from background tabs or long pauses.
    if (deltaMs > 250) return;
    windowMs += deltaMs;
    windowFrames += 1;
    if (windowMs < 1500) return;
    const fps = (windowFrames * 1000) / windowMs;
    windowMs = 0;
    windowFrames = 0;
    if (!warmedUp) {
      warmedUp = true; // first window includes shader compiling
      return;
    }
    if (fps < 45) degrade();
  };

  const tick = (time: number, deltaMs: number) => {
    if (stopped) return;
    govern(deltaMs);
    const dt = Math.min(deltaMs / 1000, 0.05);
    const k = 1 - Math.exp(-dt * 5);
    (Object.keys(state) as Array<keyof SceneState>).forEach((key) => {
      live[key] += (state[key] - live[key]) * k;
    });
    pointerLive.lerp(pointer, 1 - Math.exp(-dt * 3));

    // Assembly phases: star → learners → book.
    const pStar = clamp01(live.assemble / 0.34);
    const pLearners = clamp01((live.assemble - 0.3) / 0.36);
    const pBook = clamp01((live.assemble - 0.6) / 0.4);

    star.position.set(
      MathUtils.lerp(0, starHome.x, pStar),
      MathUtils.lerp(0.3, starHome.y, easeInOut(pStar)),
      MathUtils.lerp(0.8, 0.1, pStar),
    );
    star.scale.setScalar(MathUtils.lerp(2.1, 1, easeInOut(pStar)) * (1 + live.glow * 0.08));
    const freeSpin = time * 0.6;
    const settled = Math.sin(time * 0.8) * 0.25;
    star.rotation.y = MathUtils.lerp(freeSpin % (Math.PI * 2), settled, easeInOut(pStar));
    star.rotation.z = Math.sin(time * 0.5) * 0.08;
    starMat.emissiveIntensity = 0.6 + live.glow * 1.4;
    glow.position.copy(star.position);
    glow.scale.setScalar((4 + live.glow * 4) * star.scale.x * 0.8);
    smallStars.forEach((s, i) => {
      s.scale.setScalar(easeOutBack(pStar));
      s.rotation.y = time * (i ? -0.9 : 0.9);
    });

    [learnerLeft, learnerRight].forEach((l, i) => {
      const g = easeOutBack(pLearners);
      l.scale.setScalar(Math.max(g, 0.0001));
      l.position.y = learnerBaseY - (1 - pLearners) * 1.2 + Math.sin(time * 1.1 + i) * 0.05 * pLearners;
      l.rotation.y = (i ? -1 : 1) * (1 - pLearners) * 0.8 + Math.sin(time * 0.7 + i * 2) * 0.12 * pLearners;
    });

    const open = easeInOut(pBook);
    book.scale.setScalar(Math.max(easeOutBack(clamp01(pBook * 1.4)), 0.0001));
    halfL.rotation.y = (1 - open) * 1.45;
    halfR.rotation.y = -(1 - open) * 1.45;
    // Pages sweep from the right half to the left one as `flip` runs.
    flipPages.forEach((page, i) => {
      const local = clamp01(live.flip * 1.6 - i * 0.18);
      const angle = -(1 - open) * 1.45 - Math.sin(local * Math.PI) * 0.25 + local * Math.PI;
      page.rotation.y = MathUtils.lerp(-(1 - open) * 1.45, angle, open);
      page.visible = open > 0.05;
    });

    // Whole logo: layout offset, scroll turn and pointer parallax.
    logo.position.set(live.groupX, live.groupY, 0);
    logo.scale.setScalar(live.groupScale);
    logo.rotation.y = live.turn + pointerLive.x * 0.35;
    logo.rotation.x = -pointerLive.y * 0.18;

    ring.position.copy(logo.position);
    ring.scale.setScalar(live.groupScale * (1 + (1 - live.assemble) * 0.15));
    ring.rotation.z = 0.25 + pointerLive.x * 0.1;
    ringSpin.rotation.y = time * 0.12;
    ringSpin.scale.setScalar(1 - live.converge * 0.25);

    pMat.uniforms.uTime.value = time;
    pMat.uniforms.uSpeed.value = live.speed;
    pMat.uniforms.uConverge.value = live.converge;
    particles.position.copy(logo.position);

    camera.position.set(pointerLive.x * 0.6, pointerLive.y * 0.4, live.camZ);
    camera.lookAt(logo.position.x * 0.3, logo.position.y * 0.3, 0);

    if (composer) composer.render();
    else renderer.render(scene, camera);
  };

  return {
    state,
    setPointer: (x, y) => pointer.set(x, y),
    tick,
    resize,
  };
};

/** Can this device run the 3D scene well enough? */
export const pickQuality = (): Quality | undefined => {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (!document.documentElement.classList.contains('motion')) return undefined;
  if (nav.connection?.saveData) return undefined;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 2) return undefined;
  try {
    const test = document.createElement('canvas');
    if (!test.getContext('webgl2')) return undefined;
  } catch {
    return undefined;
  }
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const small = window.innerWidth < 900;
  const weakCpu = (nav.hardwareConcurrency ?? 4) <= 4;
  return touch || small || weakCpu ? 'low' : 'high';
};
