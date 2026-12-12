// Page view (?plain, the default landing page, or when the 3D world can't
// start). site/pv/ builds a separate single-page site from the cards in
// #pages; the 3D view's markup is left as it is. See site/pv/build.js.
import { config } from '@engine/config.js';
import { preloadSkin } from '@engine/world/avatar.js';
import { build } from './pv/build.js';
import { split, reveal, tilt, magnetic, glow, ripple } from './pv/fx.js';
import { initHero } from './pv/hero.js';
import { initSections } from './pv/sections.js';
import { initEmbers } from './pv/embers.js';
import { measure, kick, reduced } from './pv/scroll.js';
import { initRegistration } from './register.js';

export function initPageView() {
  initRegistration();
  if (document.getElementById('pv')) return;
  // As the landing page (?plain) the page sits under a loading screen until it is
  // ready; as the 3D view's fallback it shows at once.
  const booting = document.documentElement.classList.contains('pv-boot');
  if (booting) document.documentElement.classList.add('pv-loading');
  const { root } = build({ mail: config.mailbox?.email || '' });
  document.body.classList.add('pv-on');
  // pv.css styles <html> by this class; html:has(body.pv-on) made every DOM
  // change (even a counter's text) re-check the root's style.
  document.documentElement.classList.add('pv-page');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#08111b');
  split(root);
  reveal(root);
  tilt(root);
  magnetic(root);
  glow(root);
  ripple(root);
  initHero(root);
  initSections(root, { skin: config.skin });
  initEmbers(root);
  measure(); kick();
  // Section positions are measured once and reused while scrolling. Re-measure
  // when the page view changes height (web fonts arriving, images, the past-events
  // rail sizing itself) and once the fonts are in: <html> keeps a fixed height,
  // so a watcher on it alone never fires. The resize event also refreshes the
  // modules that cache sizes.
  new ResizeObserver(() => { measure(); kick(); }).observe(root);
  document.fonts?.ready.then(() => dispatchEvent(new Event('resize')));

  // Wait until hero artwork, eager page images, and fonts finish loading & decoding so
  // the loading screen stays until everything reaches 100% cleanly.
  if (booting) {
    const setPct = p => document.documentElement.style.setProperty('--pct', String(p));
    setPct(14);
    waitForPageAssets(root, setPct).then(() => {
      measure(); kick();
      setTimeout(() => {
        document.documentElement.classList.remove('pv-loading');
        document.body.classList.add('pv-ready');
        setTimeout(() => document.body.classList.add('pv-done'), 360);
      }, 150);
    });
  }

  if (reduced) return;
  // On short hero layouts the first character is already on screen. Give the
  // title and buttons their entrance before starting the runner's GPU work.
  const introEnd = performance.now() + 800;
  const startRunner = () => import('./pv/mascot.js')
    .then(m => m.initMascot(root, { skin: config.skin }))
    .then(api => { window.__pv = { mascot: api }; })
    .catch(err => console.warn('Page view runner:', err));

  // Observe every station, including the one just below the fold after the hero intro.
  const nearStage = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    nearStage.disconnect();
    const delay = scrollY === 0 ? Math.max(0, introEnd - performance.now()) : 0;
    setTimeout(startRunner, delay);
  }, { rootMargin: '260px 0px' });
  root.querySelectorAll('[data-slot]').forEach(slot => nearStage.observe(slot));
}

// Wait for every active background image (Hero, Prizes, Echoes, Contact, Void),
// the character skin(s), eager page images, and fonts before hitting 100%.
async function waitForPageAssets(root, onProgress) {
  const heroMobile = matchMedia('(max-aspect-ratio: 4/5)').matches;
  const sectMobile = matchMedia('(max-aspect-ratio: 4/5), (max-width: 760px)').matches;
  const bgUrls = [
    `assets/hero-${heroMobile ? 'mobile' : 'bg'}.webp`,
    `assets/awards-${sectMobile ? 'mobile' : 'bg'}.webp`,
    `assets/echoes-${sectMobile ? 'mobile' : 'bg'}.webp`,
    'assets/contact-nether-bg.jpg',
    'assets/end-nebula-bg.jpg',
  ];
  const skinUrls = [...new Set([config.skin, 'assets/me.png'].filter(Boolean))];

  const eagerImgs = [...root.querySelectorAll('img')].filter(img => img.loading !== 'lazy' && img.getAttribute('src'));
  const seen = new Set(eagerImgs.map(img => new URL(img.getAttribute('src'), location.href).href));
  const extraBgs = bgUrls.filter(src => {
    const abs = new URL(src, location.href).href;
    if (seen.has(abs)) return false;
    seen.add(abs);
    return true;
  });

  const total = eagerImgs.length + extraBgs.length + skinUrls.length + 1; // +1 web fonts
  let done = 0;
  const bump = () => {
    done += 1;
    onProgress(Math.min(98, Math.round(14 + (done / total) * 84)));
  };

  const waitImg = img => new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      bump();
      resolve();
    };
    const decodeAndFinish = () => (img.decode ? img.decode().catch(() => {}).finally(finish) : finish());
    if (img.complete) return decodeAndFinish();
    img.addEventListener('load', decodeAndFinish, { once: true });
    img.addEventListener('error', finish, { once: true });
  });

  const bgPromises = extraBgs.map(src => {
    const img = new Image();
    const p = waitImg(img);
    img.src = src;
    return p;
  });
  const skinPromises = skinUrls.map(src => preloadSkin(src).finally(bump));
  const fontPromise = (document.fonts?.ready || Promise.resolve()).catch(() => {}).finally(bump);

  await Promise.race([
    Promise.all([...bgPromises, ...skinPromises, fontPromise, ...eagerImgs.map(waitImg)]),
    new Promise(resolve => setTimeout(resolve, 15000)),
  ]);
  onProgress(100);
}
