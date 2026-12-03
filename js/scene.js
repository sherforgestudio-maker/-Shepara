/* =========================================================
   SHEPARA — WebGL stage
   Perfume bottles in a dark studio, hidden behind a two-layer
   curtain that opens with scroll progress.
   ========================================================= */
import * as THREE from "three";
import { createBottles, materials, LAYOUTS } from "./bottles.js";
import { backdropShader, floorShader, mistShader, particleShader, curtainShader } from "./shaders.js";

const CURTAIN_Z = 3.2;
const LOOK_Y = 1.25;

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const display = (hex) => new THREE.Color(hex).convertLinearToSRGB(); // for raw shaders

/* A warm photo-studio environment: strip lights and a gold softbox.
   It is only used for reflections (glass, gold caps). */
function createStudioEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x040302);

  const panel = (w, h, color, strength, x, y, z) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    env.add(p);
  };
  panel(0.9, 9, "#fff1d2", 7, -6, 1, 3);    // left strip light
  panel(0.9, 9, "#fff1d2", 6, 6, 1, 3);     // right strip light
  panel(7, 7, "#e8c878", 2.2, 0, 9, 0);     // top gold softbox
  panel(12, 0.7, "#d4af37", 3, 0, 2, -8);   // golden rim behind
  panel(0.5, 8, "#fff1d2", 3.2, -3.2, 1, 9); // front strips: vertical highlights
  panel(0.3, 8, "#fff1d2", 2.6, 3.6, 1, 9);  //   on the flat glass faces
  panel(3, 3, "#fff4d6", 0.6, 0, 3, 9);     // gentle front fill
  panel(16, 16, "#3a2a10", 0.35, 0, -7, 0); // warm floor bounce

  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  return texture;
}

function createParticles(count, box, isFront) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = THREE.MathUtils.randFloat(box.x[0], box.x[1]);
    positions[i * 3 + 1] = THREE.MathUtils.randFloat(box.y[0], box.y[1]);
    positions[i * 3 + 2] = THREE.MathUtils.randFloat(box.z[0], box.z[1]);
    const bokeh = Math.random() < (isFront ? 0.25 : 0.1);
    sizes[i] = bokeh ? THREE.MathUtils.randFloat(8, 18) : THREE.MathUtils.randFloat(1.2, 4);
    phases[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    ...particleShader,
    uniforms: {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: 1 },
      uRangeY: { value: new THREE.Vector2(box.y[0], box.y[1]) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function createMist(width, height, seed, color) {
  const material = new THREE.ShaderMaterial({
    ...mistShader,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uScroll: { value: 0 },
      uSeed: { value: seed },
      uColor: { value: display(color) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
}

export function createExperience(canvas, { reduceMotion, isMobile }) {
  /* ---------- Renderer ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: "high-performance" });
  let maxDpr = isMobile ? 1.5 : 1.75;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false;
  renderer.setClearColor(0x080808, 1);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  const scene = new THREE.Scene();      // bottles + studio
  const overlay = new THREE.Scene();    // curtain + front mist/particles
  scene.environment = createStudioEnvironment(renderer);

  /* ---------- Studio ---------- */
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 24),
    new THREE.ShaderMaterial({
      ...backdropShader,
      uniforms: { uTime: { value: 0 }, uLight: { value: 0 }, uGlowCenter: { value: new THREE.Vector2(0, -2.2) } },
      depthWrite: false,
    })
  );
  backdrop.position.set(0, 4, -7);
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 24),
    new THREE.ShaderMaterial({ ...floorShader, uniforms: { uLight: { value: 0 } }, transparent: true, depthWrite: false })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -1;
  floor.renderOrder = 1;
  scene.add(floor);

  /* ---------- Bottles + mirrored reflection ---------- */
  const { group, bottles } = createBottles();
  const reflection = group.clone(true);
  scene.add(group, reflection);
  group.traverse((o) => { if (o.material === materials.glass) o.renderOrder = 2; });

  /* ---------- Lights (reflections on glass and gold respond to these) ---------- */
  const keyLight = new THREE.DirectionalLight(0xffe2b0, 1.2);
  keyLight.position.set(-3, 6, 5);
  const rimLight = new THREE.DirectionalLight(0xd4af37, 1.4);
  rimLight.position.set(0, 4, -6);
  const cursorLight = new THREE.PointLight(0xffd59a, 0, 0, 2);
  cursorLight.position.set(0, 2, 4);
  scene.add(keyLight, rimLight, cursorLight);

  /* ---------- Atmosphere ---------- */
  const mistBack = createMist(18, 7, 3.1, "#d4af37");
  mistBack.position.set(0, 1.6, -2.2);
  mistBack.renderOrder = 3;
  scene.add(mistBack);

  const particleScale = isMobile ? 0.5 : 1;
  const dustBack = createParticles(Math.round(420 * particleScale), { x: [-9, 9], y: [-1, 7], z: [-6, 1.5] }, false);
  scene.add(dustBack);

  /* ---------- Curtain ---------- */
  const blurTarget = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true });
  const shared = {
    uScene: { value: blurTarget.texture },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uHalfW: { value: 5 },
    uHeight: { value: 8 },
    uMouse: { value: new THREE.Vector2(99, 99) },
    uMouseStrength: { value: 0 },
    uSweep: { value: -6 },
    uIntensity: { value: 0 },
  };

  const LAYERS = [
    // heavy champagne satin (back), opens first
    { z: 0, folds: 7, depth: 0.1, alpha: 0.97, sheer: 0.35, dark: "#1e1407", light: "#8f6d33", sheen: "#d9b867" },
    // sheer organza (front), opens later and slower
    { z: 0.35, folds: 12, depth: 0.05, alpha: 0.32, sheer: 0.75, dark: "#2a1d0b", light: "#a88a4f", sheen: "#e8c878" },
  ];
  const segX = isMobile ? 140 : 220;
  const curtainGeometry = new THREE.PlaneGeometry(1, 1, segX, 48);
  const curtains = [];
  LAYERS.forEach((layer, li) => {
    [-1, 1].forEach((side) => {
      const material = new THREE.ShaderMaterial({
        ...curtainShader,
        uniforms: {
          ...shared,
          uOpen: { value: 0 },
          uSide: { value: side },
          uFolds: { value: layer.folds },
          uDepth: { value: layer.depth },
          uPhase: { value: side * 1.3 + li * 2.1 },
          uDark: { value: display(layer.dark) },
          uLight: { value: display(layer.light) },
          uSheen: { value: display(layer.sheen) },
          uSheer: { value: layer.sheer },
          uAlpha: { value: layer.alpha },
        },
        transparent: true,
        depthWrite: li === 0,
      });
      const m = new THREE.Mesh(curtainGeometry, material);
      m.position.z = CURTAIN_Z + layer.z;
      m.frustumCulled = false;
      m.renderOrder = 10 + li;
      m.userData.layer = li;
      overlay.add(m);
      curtains.push(m);
    });
  });

  const mistFront = createMist(16, 6, 7.7, "#e8c878");
  mistFront.position.set(0, 0.4, CURTAIN_Z + 0.9);
  mistFront.renderOrder = 20;
  overlay.add(mistFront);

  const dustFront = createParticles(Math.round(70 * particleScale), { x: [-5, 5], y: [-2, 5], z: [CURTAIN_Z + 0.8, CURTAIN_Z + 3.5] }, true);
  dustFront.renderOrder = 21;
  overlay.add(dustFront);

  /* ---------- Layout ---------- */
  let baseDist = 9.5;
  let dollyEnd = 0.84;
  let lookY = LOOK_Y;
  let width = 1;
  let height = 1;

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const aspect = width / height;
    const portrait = aspect < 0.85;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height, false);

    camera.aspect = aspect;
    camera.fov = portrait ? 42 : 32;
    camera.updateProjectionMatrix();

    const layout = portrait ? LAYOUTS.narrow : LAYOUTS.wide;
    bottles.forEach((b, i) => {
      b.userData.base = layout[i];
      b.position.set(layout[i].x, 0, layout[i].z);
    });

    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const groupHalfW = portrait ? 2.0 : 3.3;
    dollyEnd = portrait ? 0.98 : 0.84; // portrait screens have less width to spare
    baseDist = Math.max(portrait ? 9 : 9.5, (groupHalfW / (tanHalf * aspect)) * 1.05);
    lookY = portrait ? 1.0 : LOOK_Y;

    // curtain must cover the view at its widest (camera furthest away)
    const far = baseDist * 1.06 - CURTAIN_Z;
    shared.uHalfW.value = tanHalf * aspect * far * 1.15;
    shared.uHeight.value = tanHalf * far * 2 * 1.4;
    curtains.forEach((c) => (c.position.y = lookY + 0.6));

    const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
    shared.uResolution.value.copy(buffer);
    const bw = Math.max(2, Math.round(buffer.x / 5));
    const bh = Math.max(2, Math.round(buffer.y / 5));
    blurTarget.setSize(bw, bh);
    shared.uTexel.value.set(1 / bw, 1 / bh);

    const pr = renderer.getPixelRatio();
    dustBack.material.uniforms.uPixelRatio.value = pr;
    dustFront.material.uniforms.uPixelRatio.value = pr;
  }

  /* ---------- Per-frame update ---------- */
  let time = 0;
  let intro = reduceMotion ? 1 : 0;
  const introStart = performance.now(); // intro runs on the clock, even if frames drop
  const look = new THREE.Vector2(0, 0);    // smoothed pointer (-1..1)
  const raycaster = new THREE.Raycaster();
  const curtainPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -CURTAIN_Z);
  const hit = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const ndc = new THREE.Vector2();

  function update(dt, progress, pointer) {
    if (!reduceMotion) {
      time += dt;
      intro = Math.min(1, (performance.now() - introStart) / 3200);
    }
    const introEase = intro * intro * (3 - 2 * intro);
    const ease = 1 - Math.exp(-dt * 3);

    // Scroll story
    const openBack = smooth(0.1, 0.68, progress);
    const openFront = smooth(0.15, 0.8, progress);
    const reveal = smooth(0.1, 0.88, progress);
    const light = introEase * (0.55 + 0.45 * reveal);

    // Pointer (desktop: mouse, mobile: last touch)
    const px = pointer.active ? pointer.nx : 0;
    const py = pointer.active ? pointer.ny : 0;
    look.x += (px - look.x) * ease;
    look.y += (py - look.y) * ease;

    // Camera: slow dolly in as the curtain opens + gentle cursor parallax
    const dist = baseDist * lerp(1.06, dollyEnd, reveal);
    // (looking slightly lower at the end leaves room for the finale text)
    camera.position.set(look.x * 0.45, lookY + 0.75 - reveal * 0.5 - look.y * 0.25, dist);
    camera.lookAt(look.x * 0.1, lookY - reveal * 0.45, 0);

    // Bottles scale into view, float, turn and lean towards the cursor
    const scale = lerp(0.88, 1, reveal);
    group.scale.setScalar(scale);
    group.position.z = lerp(-0.9, 0, reveal);
    reflection.scale.set(scale, -scale, scale);
    reflection.position.z = group.position.z;
    group.rotation.y = reflection.rotation.y = look.x * 0.08;

    camera.updateMatrixWorld();
    bottles.forEach((b, i) => {
      const d = b.userData;
      let near = 0;
      let dx = 0;
      if (pointer.active) {
        tmp.set(b.position.x, 1.2, b.position.z).applyMatrix4(group.matrixWorld).project(camera);
        dx = (pointer.x - (tmp.x * 0.5 + 0.5) * width);
        const dy = (pointer.y - (-tmp.y * 0.5 + 0.5) * height);
        near = smooth(300, 40, Math.hypot(dx, dy));
      }
      d.lean += ((dx / 300) * 0.07 * near - d.lean) * ease;
      d.lift += (near * 0.1 - d.lift) * ease;
      d.glow += (near - d.glow) * ease;

      const float = Math.sin(time * 0.6 + d.phase) * 0.05 + 0.05;
      b.position.y = float + d.lift;
      b.rotation.y = d.base.ry + Math.sin(time * 0.22 + d.phase) * 0.18;
      b.rotation.z = -d.lean;

      const r = reflection.children[i];
      r.position.copy(b.position);
      r.rotation.copy(b.rotation);

      d.liquids.forEach((l) => (l.material.uniforms.uGlow.value = light * (0.85 + 0.5 * d.glow)));
    });

    // Lighting rises out of darkness, then brightens with the reveal
    materials.glass.envMapIntensity = 2.6 * light;
    materials.gold.envMapIntensity = materials.goldFaceted.envMapIntensity = 1.5 * light;
    materials.lacquer.envMapIntensity = 1.4 * light;
    keyLight.intensity = 1.2 * light;
    rimLight.intensity = 1.6 * light;
    backdrop.material.uniforms.uLight.value = light;
    backdrop.material.uniforms.uTime.value = time;
    floor.material.uniforms.uLight.value = light;

    // Cursor light: reflections on the glass follow the pointer
    cursorLight.intensity = (pointer.active ? 26 : 10) * introEase;
    cursorLight.position.x += (look.x * 4 - cursorLight.position.x) * ease;
    cursorLight.position.y += (2.2 - look.y * 2 - cursorLight.position.y) * ease;

    // Curtain
    curtains.forEach((c) => (c.material.uniforms.uOpen.value = c.userData.layer === 0 ? openBack : openFront));
    shared.uTime.value = time;
    shared.uIntensity.value = introEase;
    shared.uSweep.value = lerp(-shared.uHalfW.value * 1.2, shared.uHalfW.value * 1.2, smooth(0.0, 0.7, progress)) + Math.sin(time * 0.15) * 0.8;

    if (pointer.active) {
      ndc.set(pointer.nx, -pointer.ny);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(curtainPlane, hit)) {
        shared.uMouse.value.set(hit.x, hit.y - curtains[0].position.y);
      }
    }
    shared.uMouseStrength.value += ((pointer.active ? 1 - openBack : 0) - shared.uMouseStrength.value) * ease;

    // Mist & particles
    const midScroll = Math.sin(clamp01(progress) * Math.PI);
    mistBack.material.uniforms.uOpacity.value = introEase * (0.45 + 0.4 * midScroll);
    mistFront.material.uniforms.uOpacity.value = introEase * (0.15 + 0.35 * midScroll);
    [mistBack, mistFront].forEach((m) => {
      m.material.uniforms.uTime.value = time;
      m.material.uniforms.uScroll.value = progress;
    });
    [dustBack, dustFront].forEach((p) => {
      p.material.uniforms.uTime.value = time;
      p.material.uniforms.uScroll.value = progress;
      p.material.uniforms.uOpacity.value = introEase;
    });

    render(openFront < 0.999);
  }

  function render(curtainVisible) {
    renderer.setRenderTarget(blurTarget);
    renderer.clear();
    if (curtainVisible) renderer.render(scene, camera);

    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.render(overlay, camera);
  }

  function lowerQuality() {
    maxDpr = 1;
    resize();
  }

  resize();
  return { update, resize, lowerQuality };
}
