// =============================================================================
// VISION OF FURY — interactive 3D wolf eye
// Vanilla JS + Three.js r158. No framework, no postprocessing, no tween libs.
//
// Architecture:
//   - One `eyeGroup` Object3D holds every part of the eye (sclera, iris, pupil,
//     cornea, lids). We rotate the GROUP to "look" — never the individual pieces.
//   - The night sky dome and the soft fade-ring live in the scene, NOT in the
//     eyeGroup, so they stay put while the eye moves.
//   - Shaders are loaded from /shaders and the iris "video" is a procedurally
//     animated canvas texture (swap it for a real <video> with wolfEye.swapVideo).
// =============================================================================

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shader loading
// ---------------------------------------------------------------------------
async function loadShaders() {
  const files = ['iris.vert', 'iris.frag', 'sclera.vert', 'sclera.frag'];
  const sources = await Promise.all(
    files.map((f) => fetch(`./shaders/${f}`).then((r) => {
      if (!r.ok) throw new Error(`Failed to load shader ${f}`);
      return r.text();
    }))
  );
  return {
    irisVert: sources[0],
    irisFrag: sources[1],
    scleraVert: sources[2],
    scleraFrag: sources[3],
  };
}

// ---------------------------------------------------------------------------
// Procedural texture generators (all canvas-based, zero external assets)
// ---------------------------------------------------------------------------

// Animated amber/gold aurora-spiral that stands in for the iris video feed.
function createIrisCanvas() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  function draw(t) {
    const cx = size / 2;
    const cy = size / 2;

    // Deep base.
    ctx.fillStyle = '#1a0c02';
    ctx.fillRect(0, 0, size, size);

    // Radial amber glow.
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.55);
    grad.addColorStop(0, 'rgba(255, 210, 120, 0.95)');
    grad.addColorStop(0.35, 'rgba(225, 140, 30, 0.85)');
    grad.addColorStop(0.7, 'rgba(150, 70, 10, 0.7)');
    grad.addColorStop(1, 'rgba(30, 12, 2, 0.9)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Slowly rotating spiral / aurora filaments.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.0003);
    const arms = 7;
    for (let a = 0; a < arms; a++) {
      ctx.rotate((Math.PI * 2) / arms);
      ctx.beginPath();
      for (let i = 0; i < 80; i++) {
        const rr = i * 3.0;
        const ang = i * 0.12 + Math.sin(t * 0.001 + i * 0.2) * 0.25;
        const x = Math.cos(ang) * rr;
        const y = Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const hue = 35 + Math.sin(t * 0.0008 + a) * 12;
      ctx.strokeStyle = `hsla(${hue}, 95%, ${55 + Math.sin(t * 0.002 + a) * 10}%, 0.5)`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();

    // Bright molten core.
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.18);
    core.addColorStop(0, 'rgba(255, 245, 210, 0.9)');
    core.addColorStop(1, 'rgba(255, 180, 60, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, size, size);
  }

  return { canvas, draw };
}

// Starfield for the sky dome.
function createSkyTexture() {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Night gradient.
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#01010a');
  g.addColorStop(0.5, '#050510');
  g.addColorStop(1, '#000006');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // A faint nebula smudge for atmosphere.
  const neb = ctx.createRadialGradient(w * 0.7, h * 0.35, 20, w * 0.7, h * 0.35, 500);
  neb.addColorStop(0, 'rgba(40, 10, 30, 0.35)');
  neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, w, h);

  // 800 stars of varying size + opacity.
  for (let i = 0; i < 800; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 0.5 + Math.random() * 1.5;
    const o = 0.3 + Math.random() * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${o})`;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft radial fade ring that dissolves the eye's silhouette into the sky —
// dark at the edges, transparent in the center, so there's no hard rectangle.
function createGlowTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, size * 0.22, cx, cx, size * 0.5);
  g.addColorStop(0, 'rgba(5, 5, 8, 0)');
  g.addColorStop(0.55, 'rgba(5, 5, 8, 0.0)');
  g.addColorStop(0.78, 'rgba(3, 3, 6, 0.7)');
  g.addColorStop(1, 'rgba(2, 2, 5, 1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

// "VISIONOFFURY" rendered in a cracked, vein-fed gothic style.
// White marks on black so the shader can read .r as a reveal mask.
function createVeinTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const text = 'VISIONOFFURY';
  // Sit the text in the upper-front band of the projected decal.
  const baseY = size * 0.34;
  ctx.font = "800 78px 'Cinzel', serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Letter-spaced manual layout so we can grow veins from each glyph.
  const spacing = 64;
  const totalW = (text.length - 1) * spacing;
  let x = size / 2 - totalW / 2;
  const letterCenters = [];
  for (const ch of text) {
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ch, x, baseY);
    ctx.restore();
    letterCenters.push({ x, y: baseY });
    x += spacing;
  }

  // Fine radiating "veins" from each glyph for the cracked-skin feel.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  for (const c of letterCenters) {
    const branches = 5 + Math.floor(Math.random() * 4);
    for (let b = 0; b < branches; b++) {
      let px = c.x;
      let py = c.y + 26;
      let ang = Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      const segs = 6 + Math.floor(Math.random() * 6);
      for (let s = 0; s < segs; s++) {
        ang += (Math.random() - 0.5) * 0.7;
        const len = 8 + Math.random() * 16;
        px += Math.cos(ang) * len;
        py += Math.sin(ang) * len;
        ctx.lineTo(px, py);
      }
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

// ---------------------------------------------------------------------------
// Main bootstrap
// ---------------------------------------------------------------------------
async function init() {
  const shaders = await loadShaders();

  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );
  camera.position.set(0, 0, 3);

  // --- Lighting -------------------------------------------------------------
  const ambient = new THREE.AmbientLight(0x111111, 2.0);
  scene.add(ambient);

  const pointLight = new THREE.PointLight(0xfff0e0, 30, 50);
  pointLight.position.set(3, 4, 4); // top-right specular on the cornea
  scene.add(pointLight);

  const lightDir = new THREE.Vector3(3, 4, 4).normalize();

  // --- Night sky dome -------------------------------------------------------
  const skyGeo = new THREE.SphereGeometry(50, 32, 32);
  const skyMat = new THREE.MeshBasicMaterial({
    map: createSkyTexture(),
    side: THREE.BackSide,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // --- Soft fade ring (kills the hard rectangle) ----------------------------
  const glowGeo = new THREE.PlaneGeometry(5, 5);
  const glowMat = new THREE.MeshBasicMaterial({
    map: createGlowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const glowPlane = new THREE.Mesh(glowGeo, glowMat);
  glowPlane.position.z = 1.2; // in front, framing the eye into the dark
  glowPlane.renderOrder = 5;
  scene.add(glowPlane);

  // =========================================================================
  // THE EYE — everything below goes into eyeGroup so it rotates as one.
  // =========================================================================
  const eyeGroup = new THREE.Group();
  scene.add(eyeGroup);

  // 1. Sclera (white of the eye) — slightly egg-shaped.
  const veinTex = createVeinTexture();
  const scleraMat = new THREE.ShaderMaterial({
    vertexShader: shaders.scleraVert,
    fragmentShader: shaders.scleraFrag,
    uniforms: {
      scleraColor: { value: new THREE.Color(0xded6cf) },
      veinColor: { value: new THREE.Color(0xcc0000) },
      veinTexture: { value: veinTex },
      revealAmount: { value: 0 },
      lightDir: { value: lightDir },
      time: { value: 0 },
    },
  });
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 64), scleraMat);
  sclera.scale.set(1.15, 1.0, 1.0);
  eyeGroup.add(sclera);

  // 2. Iris — the video disc, sitting on the front of the eyeball.
  const iris = createIrisCanvas();
  let videoTexture = new THREE.CanvasTexture(iris.canvas);
  videoTexture.colorSpace = THREE.SRGBColorSpace;

  const irisMat = new THREE.ShaderMaterial({
    vertexShader: shaders.irisVert,
    fragmentShader: shaders.irisFrag,
    uniforms: {
      videoTexture: { value: videoTexture },
      time: { value: 0 },
    },
    transparent: true,
  });
  const irisMesh = new THREE.Mesh(new THREE.CircleGeometry(0.38, 64), irisMat);
  // The iris/pupil/cornea live in a small front assembly so the spec's
  // relative z offsets (0.15 / 0.16) keep their ordering while the whole
  // cluster sits on the surface of the radius-1 sclera.
  const frontGroup = new THREE.Group();
  frontGroup.position.z = 0.8;
  eyeGroup.add(frontGroup);

  irisMesh.position.z = 0.15;
  irisMesh.renderOrder = 1;
  frontGroup.add(irisMesh);

  // 3. Pupil.
  const pupil = new THREE.Mesh(
    new THREE.CircleGeometry(0.14, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  pupil.position.z = 0.16;
  pupil.renderOrder = 2;
  frontGroup.add(pupil);

  // 4. Cornea dome — a glassy front cap with refraction + specular highlight.
  const corneaGeo = new THREE.SphereGeometry(0.45, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const corneaMat = new THREE.MeshPhysicalMaterial({
    transmission: 0.95,
    roughness: 0.0,
    metalness: 0.0,
    ior: 1.4,
    thickness: 0.5,
    transparent: true,
    clearcoat: 1.0,
    clearcoatRoughness: 0.0,
  });
  const cornea = new THREE.Mesh(corneaGeo, corneaMat);
  cornea.rotation.x = Math.PI * 0.5; // cap opens toward +z (the camera)
  cornea.position.z = 0.02;
  cornea.renderOrder = 3;
  frontGroup.add(cornea);

  // 5. Eyelids — dark fur-colored shapes that sweep to the center on blink.
  const lidColor = 0x080604;
  function makeUpperLid() {
    const shape = new THREE.Shape();
    const w = 1.9;
    shape.moveTo(-w, 0);
    shape.lineTo(-w, 1.8);
    shape.lineTo(w, 1.8);
    shape.lineTo(w, 0);
    // Curved lid margin (bottom edge) bowing downward toward center.
    shape.quadraticCurveTo(0, -0.55, -w, 0);
    return new THREE.ShapeGeometry(shape, 32);
  }
  function makeLowerLid() {
    const shape = new THREE.Shape();
    const w = 1.9;
    shape.moveTo(-w, 0);
    shape.lineTo(-w, -1.8);
    shape.lineTo(w, -1.8);
    shape.lineTo(w, 0);
    shape.quadraticCurveTo(0, 0.4, -w, 0);
    return new THREE.ShapeGeometry(shape, 32);
  }
  const lidMat = new THREE.MeshStandardMaterial({
    color: lidColor,
    roughness: 0.95,
    metalness: 0.0,
  });

  const upperLid = new THREE.Mesh(makeUpperLid(), lidMat);
  const lowerLid = new THREE.Mesh(makeLowerLid(), lidMat);
  upperLid.position.z = lowerLid.position.z = 1.3; // in front of the cornea cap
  upperLid.renderOrder = lowerLid.renderOrder = 4;

  // Open vs. closed Y offsets. Open: lid margins parked off the visible eye.
  const lids = {
    upperOpen: 1.05,
    upperClosed: -0.02,
    lowerOpen: -1.05,
    lowerClosed: 0.02,
  };
  upperLid.position.y = lids.upperOpen;
  lowerLid.position.y = lids.lowerOpen;
  eyeGroup.add(upperLid);
  eyeGroup.add(lowerLid);

  // =========================================================================
  // Interaction state
  // =========================================================================
  let targetRotX = 0;
  let targetRotY = 0;
  let mouseActive = false;
  let autoRotate = true; // drifts until the user takes control
  let usingGyro = false;

  // --- Mouse tracking -------------------------------------------------------
  window.addEventListener('mousemove', (e) => {
    const mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    const mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
    targetRotY = mouseX * 0.35; // max ~20° horizontal
    targetRotX = mouseY * 0.2;  // max ~12° vertical (note: down-look = +X)
    mouseActive = true;
    autoRotate = false;
  });

  // --- Mobile gyroscope -----------------------------------------------------
  const gyroBtn = document.getElementById('gyro-btn');

  function enableGyro() {
    usingGyro = true;
    autoRotate = false;
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null || e.beta == null) return;
      // gamma: left/right tilt (-90..90). beta: front/back tilt (-180..180).
      targetRotY = THREE.MathUtils.clamp((e.gamma / 45) * 0.35, -0.5, 0.5);
      targetRotX = THREE.MathUtils.clamp(((e.beta - 45) / 45) * 0.2, -0.4, 0.4);
    });
  }

  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (isTouch) {
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      // iOS 13+ requires an explicit user gesture to grant motion access.
      gyroBtn.style.display = 'block';
      gyroBtn.addEventListener('click', async () => {
        try {
          const res = await DeviceOrientationEvent.requestPermission();
          if (res === 'granted') enableGyro();
        } catch (_) { /* fall back to auto-drift */ }
        gyroBtn.style.display = 'none';
      });
    } else if (typeof DeviceOrientationEvent !== 'undefined') {
      // Android / non-gated browsers: just listen.
      enableGyro();
    }
    // If no gyro fires, autoRotate stays true → auto-drift fallback.
  }

  // =========================================================================
  // Blink system — manual 3-phase tween (close / hold / open).
  // =========================================================================
  let blinkState = null; // { startTime, resolve }

  // Fast-start / slow-end for closing.
  const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
  // Slow-start / fast-end for opening.
  const easeInQuad = (t) => t * t;

  const CLOSE_MS = 120;
  const HOLD_MS = 60;
  const OPEN_MS = 180;
  const TOTAL_MS = CLOSE_MS + HOLD_MS + OPEN_MS;

  function blink() {
    if (blinkState) return blinkState.promise; // ignore re-trigger mid-blink
    let resolveFn;
    const promise = new Promise((res) => (resolveFn = res));
    blinkState = { startTime: performance.now(), resolve: resolveFn, promise };
    return promise;
  }

  function updateBlink(now) {
    if (!blinkState) return;
    const t = now - blinkState.startTime;

    let close; // 0 = fully open, 1 = fully closed
    if (t < CLOSE_MS) {
      close = easeOutQuad(t / CLOSE_MS);
    } else if (t < CLOSE_MS + HOLD_MS) {
      close = 1;
    } else if (t < TOTAL_MS) {
      close = 1 - easeInQuad((t - CLOSE_MS - HOLD_MS) / OPEN_MS);
    } else {
      close = 0;
      upperLid.position.y = lids.upperOpen;
      lowerLid.position.y = lids.lowerOpen;
      const done = blinkState.resolve;
      blinkState = null;
      done();
      return;
    }

    upperLid.position.y = THREE.MathUtils.lerp(lids.upperOpen, lids.upperClosed, close);
    lowerLid.position.y = THREE.MathUtils.lerp(lids.lowerOpen, lids.lowerClosed, close);
  }

  canvas.addEventListener('click', () => blink());

  // =========================================================================
  // Public API
  // =========================================================================
  window.wolfEye = {
    blink,
    // Swap the iris feed for a real looping video (or any media URL).
    swapVideo(url) {
      const video = document.createElement('video');
      video.src = url;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      video.play().catch(() => {});
      const vt = new THREE.VideoTexture(video);
      vt.colorSpace = THREE.SRGBColorSpace;
      irisMat.uniforms.videoTexture.value = vt;
      videoTexture = vt; // stops the canvas updater from overwriting it
    },
    setAutoRotate(enabled) {
      autoRotate = !!enabled;
    },
  };

  // =========================================================================
  // Render loop
  // =========================================================================
  let frame = 0;
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    const elapsed = clock.getElapsedTime();
    frame++;

    // Auto-drift fallback (desktop idle or no gyro): slow sine on both axes.
    if (autoRotate && !mouseActive && !usingGyro) {
      targetRotX = Math.sin(Date.now() * 0.0005) * 0.1;
      targetRotY = Math.sin(Date.now() * 0.0003) * 0.15;
    }

    // Smooth lerp toward the target — this is what makes the eye feel alive.
    eyeGroup.rotation.y += (targetRotY - eyeGroup.rotation.y) * 0.08;
    eyeGroup.rotation.x += (targetRotX - eyeGroup.rotation.x) * 0.08;

    // VISIONOFFURY reveal when looking upward (rotation.x < -0.12).
    // Looking up = negative X rotation; map [-0.12, -0.32] → [0, 1].
    const up = THREE.MathUtils.clamp((-eyeGroup.rotation.x - 0.12) / 0.2, 0, 1);
    scleraMat.uniforms.revealAmount.value +=
      (up - scleraMat.uniforms.revealAmount.value) * 0.1;
    scleraMat.uniforms.time.value = elapsed;
    irisMat.uniforms.time.value = elapsed;

    // Animate the iris canvas every 2nd frame (perf), only while it's a canvas.
    if (videoTexture.isCanvasTexture && frame % 2 === 0) {
      iris.draw(now);
      videoTexture.needsUpdate = true;
    }

    updateBlink(now);

    renderer.render(scene, camera);
  }

  // --- Resize ---------------------------------------------------------------
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  });

  // --- Reveal scene ---------------------------------------------------------
  const loader = document.getElementById('loader');
  const hint = document.getElementById('hint');
  loader.classList.add('hidden');
  setTimeout(() => hint.classList.add('hidden'), 6000);

  animate();
}

init().catch((err) => {
  console.error(err);
  const loader = document.getElementById('loader');
  if (loader) loader.textContent = 'THE EYE FAILED TO AWAKEN — ' + err.message;
});
