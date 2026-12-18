// The runner reads these offsets after its usual section positioning.
// x and y are relative to its standing height, z is in world units.
const REST = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, scale: 1 };
export const aboutEntrance = { ...REST };

export function initAbout(root) {
  const section = root.querySelector('#about');
  const grid = section.querySelector('.pv-about-grid');
  const panel = section.querySelector('.pv-about-panel');
  const desktop = matchMedia('(min-width: 900px) and (min-height: 560px) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadEntrance().catch(err => console.warn('About scroll entrance:', err));
  }, { rootMargin: '20% 0px' });

  function watch() {
    if (desktop.matches) observer.observe(section);
    else observer.disconnect();
  }
  desktop.addEventListener('change', watch);
  watch();

  async function loadEntrance() {
    desktop.removeEventListener('change', watch);
    const { gsap, ScrollTrigger } = await import('../../vendor/gsap/gsap-scroll-trigger.min.js');
    gsap.registerPlugin(ScrollTrigger);

    gsap.matchMedia().add(desktop.media, () => {
      const entrance = gsap.timeline({
        scrollTrigger: {
          trigger: grid,
          start: 'top 96%',
          end: 'top 24%',
          scrub: true,
        },
      });

      entrance.fromTo(panel, {
        xPercent: -65, y: 42, z: -340, rotationY: -42, rotationX: 12, rotationZ: -5,
        scale: 0.82, opacity: 0.18, transformPerspective: 1050,
      }, {
        xPercent: -5, y: -5, z: -24, rotationY: 4, rotationX: -2, rotationZ: 0.6,
        scale: 0.98, opacity: 1, duration: 0.76, ease: 'sine.inOut',
      }, 0).to(panel, {
        xPercent: 0, y: 0, z: 0, rotationY: 0, rotationX: 0, rotationZ: 0,
        scale: 1, duration: 0.24, ease: 'sine.inOut',
      }, 0.76).set(panel, { transformPerspective: 0 }, 1);

      entrance.fromTo(aboutEntrance, {
        x: 1.18, y: 0.34, z: -7, yaw: -0.48, roll: -0.11, scale: 0.87,
      }, {
        x: 0.11, y: -0.025, z: 0.34, yaw: 0.08, roll: 0.035, scale: 1.01,
        duration: 0.64, ease: 'sine.out',
      }, 0.07).to(aboutEntrance, { ...REST, duration: 0.29, ease: 'sine.inOut' }, 0.71);

      return () => Object.assign(aboutEntrance, REST);
    });
  }
}
