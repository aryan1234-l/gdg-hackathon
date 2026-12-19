// Reusable Minecraft-inspired advancement notification + subtle audio player.

const DEFAULT_SOUND = 'assets/sfx/minecraft-rare-achievement.mp3';
const DEFAULT_VOLUME = 0.18;
const DEFAULT_DURATION_MS = 4500;
const LEAVE_DURATION_MS = 380;
const IMAGE_WAIT_MS = 250;

export const ACHIEVEMENTS = {
  website: {
    id: 'website',
    image: 'assets/achivements/spawn.webp',
    header: 'Advancement Made!',
    title: 'Spawn Point Set',
    description: "You've entered the arena.",
    sound: DEFAULT_SOUND,
    volume: DEFAULT_VOLUME,
  },
  '3d': {
    id: '3d',
    image: 'assets/achivements/portal.webp',
    header: 'Advancement Made!',
    title: 'Portal Crossed',
    description: "You've entered the PeakHacks world!",
    sound: DEFAULT_SOUND,
    volume: DEFAULT_VOLUME,
  },
};

const imageStatus = new Map();
let hostEl = null;
let sharedAudio = null;
let hideTimer = null;
let cleanupTimer = null;
let waitTimer = null;
let renderSeq = 0;

export function registerAchievement(id, config) {
  if (!id || !config) return;
  ACHIEVEMENTS[id] = {
    id,
    sound: DEFAULT_SOUND,
    volume: DEFAULT_VOLUME,
    ...config,
  };
}

export function resolveAchievement(sourceOrConfig) {
  if (typeof sourceOrConfig === 'string') {
    return ACHIEVEMENTS[sourceOrConfig] || ACHIEVEMENTS.website;
  }
  if (sourceOrConfig && typeof sourceOrConfig === 'object') {
    const base = ACHIEVEMENTS[sourceOrConfig.id] || ACHIEVEMENTS.website;
    return { ...base, ...sourceOrConfig };
  }
  return ACHIEVEMENTS.website;
}

export function preloadAchievement(sourceOrConfig) {
  const cfg = resolveAchievement(sourceOrConfig);
  if (!cfg.image || typeof Image === 'undefined') return Promise.resolve(false);
  const cached = imageStatus.get(cfg.image);
  if (cached === 'loaded') return Promise.resolve(true);
  if (cached === 'error') return Promise.resolve(false);

  return new Promise(resolve => {
    const probe = new Image();
    probe.decoding = 'async';
    probe.onload = () => {
      const ok = probe.naturalWidth > 0;
      imageStatus.set(cfg.image, ok ? 'loaded' : 'error');
      resolve(ok);
    };
    probe.onerror = () => {
      imageStatus.set(cfg.image, 'error');
      resolve(false);
    };
    probe.src = cfg.image;
  });
}

function ensureHost() {
  if (hostEl && document.body.contains(hostEl)) return hostEl;
  hostEl = document.getElementById('achievementToastHost');
  if (!hostEl) {
    hostEl = document.createElement('div');
    hostEl.id = 'achievementToastHost';
    hostEl.className = 'achievement-toast-host';
    hostEl.setAttribute('popover', 'manual');
    hostEl.setAttribute('role', 'status');
    hostEl.setAttribute('aria-live', 'polite');
    hostEl.setAttribute('aria-atomic', 'true');
    document.body.append(hostEl);
  }
  return hostEl;
}

function showInTopLayer(host) {
  if (typeof host.showPopover !== 'function') return;
  try {
    if (host.matches(':popover-open')) host.hidePopover();
    host.showPopover();
  } catch {
    // Fallback to fixed z-index positioning if popover API rejects.
  }
}

function hideFromTopLayer(host) {
  if (!host || typeof host.hidePopover !== 'function') return;
  try {
    if (host.matches(':popover-open')) host.hidePopover();
  } catch {}
}

export function playAchievementSound(src = DEFAULT_SOUND, volume = DEFAULT_VOLUME) {
  if (!src || typeof Audio === 'undefined') return;
  try {
    const resolvedSrc = new URL(src, location.href).href;
    if (!sharedAudio) {
      sharedAudio = new Audio();
      sharedAudio.preload = 'auto';
    }
    if (sharedAudio.src !== resolvedSrc) {
      sharedAudio.src = src;
    }
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
    const clamped = Math.min(1, Math.max(0, Number(volume)));
    sharedAudio.volume = Number.isFinite(clamped) ? clamped : DEFAULT_VOLUME;

    const promise = sharedAudio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {});
    }
  } catch {
    // Handle playback errors gracefully without disturbing registration UX.
  }
}

function clearTimers() {
  clearTimeout(hideTimer);
  clearTimeout(cleanupTimer);
  clearTimeout(waitTimer);
  hideTimer = null;
  cleanupTimer = null;
  waitTimer = null;
}

function buildFallback(cfg) {
  const box = document.createElement('div');
  box.className = 'achievement-toast-fallback';
  box.hidden = true;

  const badge = document.createElement('span');
  badge.className = 'achievement-toast-badge';
  badge.setAttribute('aria-hidden', 'true');

  const copy = document.createElement('div');
  copy.className = 'achievement-toast-copy';

  const header = document.createElement('span');
  header.className = 'achievement-toast-header';
  header.textContent = cfg.header || 'Advancement Made!';

  const title = document.createElement('strong');
  title.className = 'achievement-toast-title';
  title.textContent = cfg.title || 'Portal Crossed';

  const desc = document.createElement('span');
  desc.className = 'achievement-toast-desc';
  desc.textContent = cfg.description || '';

  copy.append(header, title);
  if (desc.textContent) copy.append(desc);
  box.append(badge, copy);
  return box;
}

export function showAchievement(sourceOrConfig, options = {}) {
  const cfg = resolveAchievement(sourceOrConfig);
  const duration = Number.isFinite(options.duration) ? options.duration : DEFAULT_DURATION_MS;
  const playSound = options.playSound !== false;
  const seq = ++renderSeq;

  clearTimers();

  if (playSound) {
    playAchievementSound(cfg.sound ?? DEFAULT_SOUND, cfg.volume ?? DEFAULT_VOLUME);
  }

  const host = ensureHost();
  host.replaceChildren();

  const toast = document.createElement('div');
  toast.className = `achievement-toast achievement-toast--${cfg.id || 'custom'}`;
  toast.dataset.achievement = cfg.id || 'custom';
  toast.setAttribute('aria-label', [cfg.header, cfg.title, cfg.description].filter(Boolean).join(' — '));

  const fallback = buildFallback(cfg);
  const img = document.createElement('img');
  img.className = 'achievement-toast-img';
  img.alt = `${cfg.title}: ${cfg.description}`.trim();
  img.decoding = 'async';
  img.draggable = false;
  img.hidden = true;

  toast.append(img, fallback);
  host.append(toast);
  showInTopLayer(host);

  let revealed = false;
  const reveal = () => {
    if (seq !== renderSeq || revealed) return;
    revealed = true;
    clearTimeout(waitTimer);
    waitTimer = null;
    requestAnimationFrame(() => {
      if (seq !== renderSeq) return;
      // Force layout before adding is-visible so the slide-in transition always runs.
      void toast.offsetWidth;
      toast.classList.add('is-visible');
    });
    hideTimer = setTimeout(() => {
      if (seq !== renderSeq) return;
      toast.classList.remove('is-visible');
      toast.classList.add('is-leaving');
      cleanupTimer = setTimeout(() => {
        if (seq !== renderSeq) return;
        toast.remove();
        hideFromTopLayer(host);
      }, LEAVE_DURATION_MS);
    }, duration);
  };

  const activateFallback = () => {
    if (seq !== renderSeq) return;
    img.hidden = true;
    img.remove();
    fallback.hidden = false;
    reveal();
  };

  const activateImage = () => {
    if (seq !== renderSeq) return;
    fallback.hidden = true;
    img.hidden = false;
    reveal();
  };

  if (!cfg.image || imageStatus.get(cfg.image) === 'error') {
    activateFallback();
    return toast;
  }

  img.addEventListener('load', () => {
    if (seq !== renderSeq) return;
    if (img.naturalWidth > 0) {
      imageStatus.set(cfg.image, 'loaded');
      activateImage();
    } else {
      imageStatus.set(cfg.image, 'error');
      activateFallback();
    }
  }, { once: true });

  img.addEventListener('error', () => {
    imageStatus.set(cfg.image, 'error');
    activateFallback();
  }, { once: true });

  img.src = cfg.image;

  if (img.complete) {
    if (img.naturalWidth > 0) {
      imageStatus.set(cfg.image, 'loaded');
      activateImage();
    } else {
      imageStatus.set(cfg.image, 'error');
      activateFallback();
    }
  } else {
    waitTimer = setTimeout(() => {
      if (seq !== renderSeq || revealed) return;
      fallback.hidden = false;
      reveal();
    }, IMAGE_WAIT_MS);
  }

  return toast;
}

export function clearAchievement() {
  renderSeq++;
  clearTimers();
  if (hostEl) {
    hostEl.replaceChildren();
    hideFromTopLayer(hostEl);
  }
}
