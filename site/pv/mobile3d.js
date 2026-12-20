// Adaptive, in-flow 3D for touch phones.
// Unlike the desktop position:fixed mascot overlay (which lags behind native
// compositor scrolling on real phones and can float over cards), each scene
// mounts directly inside its own section slot so it scrolls at native 60–120 Hz.
// At most one WebGL2 context is kept alive at a time to stay inside mobile
// GPU/memory budgets; scenes pause when offscreen or when the tab is hidden.
import { reduced } from './scroll.js';

let active = null; // { id, dispose }
let generation = 0;
let threePromise = null;
let avatarPromise = null;
let trophyBytesPromise = null;

function loadThree() {
  return (threePromise ??= import('three'));
}

function loadAvatarMod() {
  return (avatarPromise ??= import('@engine/world/avatar.js'));
}

function loadTrophyBytes() {
  return (trophyBytesPromise ??= fetch('assets/models/trophy.bin').then(r => {
    if (!r.ok) throw new Error('Trophy HTTP ' + r.status);
    return r.arrayBuffer();
  }));
}

export function releaseMobile3D(exceptId = null) {
  generation++;
  if (!active || active.id === exceptId) return;
  const prev = active;
  active = null;
  try { prev.dispose(); } catch {}
}

function makeRenderer(THREE, canvas) {
  const attrs = { alpha: true, antialias: false, powerPreference: 'low-power', premultipliedAlpha: true };
  const context = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs);
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...attrs });
  renderer.setPixelRatio(1); // Cap DPR at 1 on mobile to prevent fill-rate stalls.
  renderer.setClearColor(0x000000, 0);
  renderer.debug.checkShaderErrors = false;
  return renderer;
}

function sizeToSlot(renderer, camera, slot) {
  const w = Math.max(1, Math.round(slot.clientWidth));
  const h = Math.max(1, Math.round(slot.clientHeight));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  return [w, h];
}

function startLoop(renderFrame, isVisible) {
  let raf = 0, last = 0, acc = 0, stopped = false;
  const tick = now => {
    raf = 0;
    if (stopped || document.hidden || !isVisible()) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.033;
    last = now;
    acc += dt;
    // Cap mobile 3D animations at ~30 fps while keeping native scroll 60–120 Hz.
    if (acc >= 1 / 30 - 0.002) {
      renderFrame(acc);
      acc = 0;
    }
    raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (!raf && !stopped && !document.hidden && isVisible()) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const stop = () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    last = 0;
  };
  return {
    kick,
    stop,
    dispose() { stopped = true; stop(); },
  };
}

async function mountAboutAvatar(slot, skin) {
  const [THREE, { createAvatar }] = await Promise.all([loadThree(), loadAvatarMod()]);
  if (!slot.isConnected) return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'pv-inline-3d pv-inline-avatar';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = makeRenderer(THREE, canvas);
  if (!renderer) return null;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
  camera.position.set(0, 1.0, 5.1);
  camera.lookAt(0, 0.92, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x77736e, 2.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(2.5, 3.8, 6);
  scene.add(key);

  const av = createAvatar(skin);
  av.root.position.set(0, -0.22, 0);
  scene.add(av.root);
  slot.append(canvas);

  sizeToSlot(renderer, camera, slot);
  let visible = true, t = 0, nextWave = 1.6, lost = false;
  const motion = { speed: 0, run: false, fly: -1, lookYaw: 0, lookPitch: 0 };

  const loop = startLoop(dt => {
    if (lost) return;
    t += dt;
    if (t >= nextWave && !reduced) {
      av.wave();
      nextWave = t + 5.5 + Math.random() * 2.5;
    }
    av.root.rotation.y = Math.sin(t * 0.7) * 0.14;
    motion.lookYaw = Math.sin(t * 0.95) * 0.22;
    motion.lookPitch = Math.sin(t * 0.6) * 0.06;
    av.update(dt, motion);
    renderer.render(scene, camera);
  }, () => visible);

  // Render first frame immediately so there is no pop-in delay.
  renderer.render(scene, camera);
  if (!reduced) loop.kick();

  const onTap = () => { av.wave(); loop.kick(); };
  canvas.addEventListener('pointerdown', onTap, { passive: true });
  const onLost = e => { e.preventDefault(); lost = true; loop.stop(); };
  const onRestored = () => { lost = false; renderer.render(scene, camera); if (!reduced) loop.kick(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const ro = new ResizeObserver(() => {
    sizeToSlot(renderer, camera, slot);
    if (!lost) renderer.render(scene, camera);
  });
  ro.observe(slot);

  const onVis = () => { if (document.hidden) loop.stop(); else if (!reduced) loop.kick(); };
  document.addEventListener('visibilitychange', onVis);

  return {
    setVisible(v) {
      visible = v;
      if (v && !reduced) loop.kick(); else loop.stop();
    },
    dispose() {
      loop.dispose();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', onTap);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      av.material?.map?.dispose?.();
      av.material?.dispose?.();
      renderer.dispose();
      canvas.remove();
    },
  };
}

async function mountAwardsTrophy(slot) {
  const [THREE, bytes] = await Promise.all([loadThree(), loadTrophyBytes()]);
  if (!slot.isConnected) return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'pv-inline-3d pv-inline-trophy';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = makeRenderer(THREE, canvas);
  if (!renderer) return null;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  camera.position.set(0, 0.62, 3.35);
  camera.lookAt(0, 0.52, 0);

  scene.add(new THREE.HemisphereLight(0xfff5dc, 0x4b3f33, 2.2));
  const key = new THREE.DirectionalLight(0xffe7a8, 2.1);
  key.position.set(2.5, 4.0, 5.5);
  scene.add(key);

  const count = new DataView(bytes).getUint32(0, true);
  const xyz = new Int16Array(bytes, 4, count * 3);
  const rgb = new Uint8Array(bytes, bytes.byteLength - count * 3);
  const firstIndex = xyz.byteOffset + xyz.byteLength;
  const indices = new Uint16Array(bytes, firstIndex, (rgb.byteOffset - firstIndex) / 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const model = new THREE.Mesh(geometry, material);
  model.rotation.x = -Math.PI / 2;
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);
  const holder = new THREE.Group();
  holder.scale.setScalar(1.05 / (box.max.y - box.min.y));
  holder.add(model);
  scene.add(holder);
  slot.append(canvas);

  sizeToSlot(renderer, camera, slot);
  let visible = true, t = 0, lost = false;

  const loop = startLoop(dt => {
    if (lost) return;
    t += dt;
    holder.rotation.y = Math.sin(t * 0.65) * 0.55;
    holder.position.y = Math.sin(t * 1.45) * 0.03;
    renderer.render(scene, camera);
  }, () => visible);

  renderer.render(scene, camera);
  if (!reduced) loop.kick();

  const onLost = e => { e.preventDefault(); lost = true; loop.stop(); };
  const onRestored = () => { lost = false; renderer.render(scene, camera); if (!reduced) loop.kick(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const ro = new ResizeObserver(() => {
    sizeToSlot(renderer, camera, slot);
    if (!lost) renderer.render(scene, camera);
  });
  ro.observe(slot);

  const onVis = () => { if (document.hidden) loop.stop(); else if (!reduced) loop.kick(); };
  document.addEventListener('visibilitychange', onVis);

  return {
    setVisible(v) {
      visible = v;
      if (v && !reduced) loop.kick(); else loop.stop();
    },
    dispose() {
      loop.dispose();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export function initMobile3D(root, { skin = 'assets/me.png' } = {}) {
  if (!('IntersectionObserver' in window)) return { release: releaseMobile3D };

  const slots = [
    { id: 'about', el: root.querySelector('.pv-slot-about'), mount: el => mountAboutAvatar(el, skin) },
    { id: 'trophy', el: root.querySelector('.pv-slot-trophy'), mount: el => mountAwardsTrophy(el) },
  ].filter(s => s.el);

  const mounted = new Map();
  const pending = new Set();

  for (const s of slots) {
    const io = new IntersectionObserver(async ([entry]) => {
      const hit = Boolean(entry?.isIntersecting);
      const ctrl = mounted.get(s.id);
      if (hit) {
        // Keep at most one active WebGL2 context across the mobile page.
        if (!ctrl && !pending.has(s.id)) {
          pending.add(s.id);
          releaseMobile3D(s.id);
          const myGen = generation;
          try {
            const next = await s.mount(s.el);
            if (!next) return;
            // If another section or End Dimension took over while loading, dispose immediately.
            if (myGen !== generation || (active && active.id !== s.id)) {
              next.dispose();
              return;
            }
            const entryCtrl = {
              id: s.id,
              setVisible: next.setVisible,
              dispose() {
                mounted.delete(s.id);
                next.dispose();
              },
            };
            mounted.set(s.id, entryCtrl);
            active = entryCtrl;
          } catch (err) {
            console.warn(`Mobile 3D (${s.id}):`, err);
          } finally {
            pending.delete(s.id);
          }
        } else {
          ctrl?.setVisible(true);
        }
      } else {
        ctrl?.setVisible(false);
      }
    }, { rootMargin: '120px 0px' });
    io.observe(s.el);
  }

  return { release: releaseMobile3D };
}
