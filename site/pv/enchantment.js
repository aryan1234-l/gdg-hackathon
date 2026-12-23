// Coordinates are fractions of the closed board width. The buckle is fixed
// to the short return on the fore-edge. The seal rides the long, loose end.
const ease = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function enchant(model, light) {
  const count = light ? 9 : 15;
  const shell = document.createElement('div');
  shell.className = 'j-shell';
  shell.innerHTML = `
    <div class="j-wrap"></div>
    <div class="j-return"><i></i></div>
    ${'<div class="j-link"></div>'.repeat(count)}
    <div class="j-seal" role="img" aria-label="Build for the Hills • Est. 2027. Explore • Build • Innovate"></div>
    <div class="j-dust" aria-hidden="true"></div>`;
  model.append(shell);
  const wrap = shell.querySelector('.j-wrap');
  const clasp = shell.querySelector('.j-return');
  const buckle = clasp.firstElementChild;
  const seal = shell.querySelector('.j-seal');
  const links = [...shell.querySelectorAll('.j-link')];
  const length = .964 / count;
  links.forEach((el, i) => {
    el.style.width = `calc(${100 * length}% + 1px)`;
    el.style.backgroundPositionX = `${-100 * length * i}cqi`;
  });
  links.at(-1).classList.add('j-tip');

  const parts = [wrap, clasp, seal, ...links];
  const dust = shell.querySelector('.j-dust');
  const burst = [];
  for (let i = 0; i < (light ? 23 : 52); i++) {
    const spark = document.createElement('i');
    const flash = i % 4 === 0;
    const side = i % 2 ? 1 : -1;
    spark.className = 'j-spark j-shape' + (i % 7);
    spark.style.cssText = `
      left:${flash ? 50 : (i % 2 ? 102 : -2) + Math.random() * 10 - 5}%;
      top:${flash ? 50 : 10 + Math.random() * 100}%;
      --size:${.55 + Math.random()}cqi;
      --dx:${side * (6 + Math.random() * 17)}cqi;
      animation-duration:${3 + Math.random() * 4}s;
      animation-delay:-${Math.random() * 7}s`;
    if (flash) {
      spark.classList.add('j-flash');
      burst.push({ spark, x: (Math.random() - .5) * 145, y: -15 - Math.random() * 55 });
    }
    dust.append(spark);
  }
  new IntersectionObserver(([entry]) => {
    model.classList.toggle('j-visible', entry.isIntersecting);
  }).observe(model);

  let last = -1;
  return progress => {
    const p = Math.min(1, progress);
    if (last === p) return;
    last = p;
    const power = ease(0, .23, p) * (1 - ease(.43, .8, p));
    model.style.setProperty('--magic', power);
    shell.hidden = p === 1;
    if (shell.hidden) return;
    const release = ease(.12, .23, p);
    const pulse = Math.sin(Math.PI * ease(.09, .31, p));
    buckle.style.setProperty('--pulse', pulse);
    const peel = ease(.21, .42, p);
    const tuck = ease(.42, .54, p);
    const swing = ease(.23, .41, p);
    const stowed = p >= .54;
    if (seal.hidden !== stowed) {
      for (const part of parts) part.hidden = stowed;
    }
    if (!stowed) {
      // Walk a strip of constant-length leather from the spine. The tip
      // bows first, then the root follows and folds around the binding.
      let x = -.012 + .012 * peel + .97 * tuck;
      let z = .009 - .24 * ease(.35, .42, p);
      for (let i = 0; i < count; i++) {
        const u = (i + .5) / count;
        // The riveted centre stays rigid beneath the medallion. Flex
        // increases towards the loose tip and the attachment at the spine.
        const bend = ease(.79, .95, u) - ease(.21, .05, u);
        const angle = Math.PI * peel + bend * (.74 * Math.sin(Math.PI * peel)
          - .86 * release * (1 - peel));
        const dx = length * Math.cos(angle), dz = length * Math.sin(angle);
        const link = links[i];
        link.style.transform = `translate3d(${x * 100}cqi,0,${z * 100}cqi) rotateY(${-angle}rad)`;
        link.style.backgroundColor = `rgba(25,0,14,${.42 * Math.abs(Math.sin(angle))})`;
        if (i === (count - 1) / 2) {
          seal.style.transform = `translate3d(${(x + dx / 2) * 100}cqi,0,${(z + dz / 2) * 100}cqi) rotateY(${-angle}rad) translate3d(3cqi,0,1.45cqi)`;
        }
        x += dx;
        z += dz;
      }
      buckle.style.transform = `translateZ(${release * 4}cqi) rotateY(${-38 * release}deg) rotateZ(${release * 9}deg)`;
      clasp.style.transform = `translate3d(${-20 * tuck}cqi,0,${1.6 - 26 * ease(.35, .42, p)}cqi) rotateY(${180 * swing}deg)`;
      wrap.style.transform = `translateX(${-6 * tuck}cqi) rotateY(90deg) scaleX(${1 - tuck})`;
    }
    const t = ease(.46, .78, p);
    dust.style.opacity = 1 - ease(.58, .79, p);
    for (const { spark, x, y } of burst) {
      spark.style.opacity = Math.sin(Math.PI * t);
      spark.style.transform = `translate(${x * t}cqi,${y * t}cqi) rotate(${t}rad)`;
    }
  };
}
