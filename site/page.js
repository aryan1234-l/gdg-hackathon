// Page view (?plain, the default landing page, or when the 3D world can't
// start). site/pv/ builds a separate single-page site from the cards in
// #pages; the 3D view's markup is left as it is. See site/pv/build.js.
import { config } from '@engine/config.js';
import { buildLanding, buildSections } from './pv/build.js';
import { split, reveal, tilt, magnetic, glow, ripple } from './pv/fx.js';
import { initHero } from './pv/hero.js';
import { initSections } from './pv/sections.js';
import { initEmbers } from './pv/embers.js';
import { measure, reduced, resetGovernor } from './pv/scroll.js';
import { initRegistration } from './register.js';

function createLoader() {
  const loader = document.querySelector('html.pv-boot #loading');
  if (!loader) return () => {};
  const fill = loader.querySelector('.bar i');
  const counter = loader.querySelector('.loading-pct');
  const status = loader.querySelector('.loading-label');
  const digits = [' 1', '01234567890', '01234567890'].map(chars => {
    const strip = document.createElement('span');
    strip.textContent = [...chars].join('\n');
    return strip;
  });
  counter.replaceChildren(...digits);

  let value = 10, target = 10, from = 10, start = 0, frame = 0;
  function draw() {
    fill.style.transform = `scaleX(${value / 100})`;
    // Roll the next column only as the previous one crosses from 9 to 0.
    const tens = Math.floor(value / 10) % 10;
    const ones = value % 10;
    const carry = Math.max(0, ones - 9);
    digits[0].style.transform = `translateY(-${Math.max(0, value - 99)}em)`;
    digits[1].style.transform = `translateY(-${tens + carry}em)`;
    digits[2].style.transform = `translateY(-${ones}em)`;
  }
  draw();

  function advance(now) {
    const duration = target === 100 ? 140 : 320;
    const t = Math.min(1, Math.max(0, now - start) / duration);
    value = target - (target - from) * (1 - t) ** 3;
    draw();
    frame = t < 1 ? requestAnimationFrame(advance) : 0;
  }

  return (fraction, label) => {
    if (status.textContent !== label) status.textContent = label;
    const next = Math.round(fraction * 100);
    if (next <= target) return;
    target = next;
    if (reduced) {
      value = target;
      draw();
      return;
    }
    start = performance.now();
    from = value;
    if (!frame) frame = requestAnimationFrame(advance);
  };
}

// Let the browser paint the loader between DOM creation, layout and WebGL setup.
const yieldTask = () => window.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));

async function finishLoader(setLoader) {
  const loader = document.getElementById('loading');
  setLoader(1, 'Opening PeakHacks…');
  await new Promise(requestAnimationFrame);
  resetGovernor(1800);
  loader?.classList.add('done');
  document.documentElement.classList.remove('pv-loading');
  measure();
  if (loader) setTimeout(() => loader.remove(), reduced ? 0 : 560);
}

async function prepareRunner(root) {
  if (reduced) return;
  try {
    const [m] = await Promise.all([
      import('./pv/mascot.js'),
      import('@engine/world/avatar.js').then(({ preloadSkin }) => preloadSkin(config.skin)),
    ]);
    // Context creation can block the main thread on a cold GPU. Give the
    // hero a paint opportunity first, with a deadline for busy devices.
    if (window.requestIdleCallback) await new Promise(resolve => requestIdleCallback(resolve, { timeout: 350 }));
    else await yieldTask();
    const api = await m.initMascot(root, { skin: config.skin });
    (window.__pv ??= {}).mascot = api;
    if (!api) root.classList.add('no-mascot');
    await api?.ready;
  } catch (err) {
    root.classList.add('no-mascot');
    console.warn('Page view runner:', err);
  }
}

export async function initPageView() {
  const setLoader = createLoader();
  initRegistration();
  if (document.getElementById('pvBar')) return finishLoader(setLoader);
  setLoader(0.2, 'Building sections…');
  document.body.classList.add('pv-on');
  document.documentElement.classList.add('pv-page');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#08111b');
  const root = buildLanding();
  if (reduced) root.classList.add('no-mascot');
  const hero = initHero(root);
  const title = root.querySelector('.pv-wordmark-img');
  const artwork = Promise.allSettled([hero.ready, title.decode(), document.fonts.ready]);
  setLoader(0.55, 'Loading artwork & skins…');

  // Paint the first viewport before laying out the longer, offscreen sections.
  const intro = artwork.then(() => finishLoader(setLoader));
  await yieldTask();
  buildSections(root, config.mailbox?.email || '');
  const runner = prepareRunner(root);
  split(root);
  reveal(root);
  tilt(root);
  magnetic(root);
  glow(root);
  ripple(root);
  await yieldTask();

  const sections = initSections(root, { skin: config.skin });
  initEmbers(root);
  new ResizeObserver(measure).observe(root);

  // The full-screen intro waits for the first viewport. The navigation line
  // tracks the rest of the same preload, including both page-view renderers.
  await preloadPageAssets(root, [runner, sections.ready, intro]);
}

async function preloadPageAssets(root, assets) {
  const sectMobile = matchMedia('(max-aspect-ratio: 4/5), (max-width: 760px)').matches;
  const backgrounds = [
    `assets/awards-${sectMobile ? 'mobile' : 'bg'}.webp`,
    `assets/crew-${sectMobile ? 'mobile' : 'bg'}.webp`,
    `assets/echoes-${sectMobile ? 'mobile' : 'bg'}.webp`,
    'assets/legacy-bg.webp',
    'assets/tracks-autumn-bg.webp',
    'assets/end-nebula-bg.jpg',
  ];
  const images = new Map();
  for (const img of root.querySelectorAll('img[src]')) {
    if (img.classList.contains('pv-wordmark-img')) continue;
    if (img.loading === 'lazy') img.loading = 'eager';
    images.set(img.currentSrc || img.src, img);
  }
  for (const src of backgrounds) {
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = 'low';
    img.src = src;
    images.set(img.src, img);
  }
  for (const img of images.values()) assets.push(img.decode());

  const bar = root.querySelector('.pv-progress');
  let done = 0;
  const bump = () => bar?.style.setProperty('--loaded', String(++done / assets.length));
  await Promise.all(assets.map(asset => Promise.resolve(asset).then(bump, bump)));
  bar?.classList.add('is-loaded');
}
