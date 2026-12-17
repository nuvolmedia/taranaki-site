// Scroll effects, flip cards, the quiz and the buy bar. No libraries, no storage, no tracking.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ----- flip cards ----- */
for (const card of $$('.flip')) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'flip__btn';
  btn.setAttribute('aria-pressed', 'false');
  btn.innerHTML = '<span class="sr"></span><svg aria-hidden="true"><use href="#flip"/></svg>';
  $('.sr', btn).textContent = `Flip the ${$('h3', card).textContent} card`;
  btn.addEventListener('click', () => btn.setAttribute('aria-pressed', card.classList.toggle('is-flipped')));
  card.append(btn);
}

/* ----- quiz: one answer at a time. Nothing is saved or sent. ----- */
{
  const box = $('.quiz__box');
  const answers = $$('.quiz__a', box);
  const cta = $('.btn', box);
  const picks = document.createElement('div');
  picks.className = 'quiz__tabs';
  picks.setAttribute('role', 'group');
  picks.setAttribute('aria-labelledby', 'quiz-title');
  for (const a of answers) {
    const btn = document.createElement('button');
    const name = $('h3', a);
    btn.type = 'button';
    btn.textContent = name.textContent;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      for (const b of picks.children) b.setAttribute('aria-pressed', b === btn);
      for (const x of answers) x.hidden = x !== a;
      cta.hidden = false;
    });
    picks.append(btn);
    name.className = 'sr';
    a.hidden = true;
  }
  cta.hidden = true;
  $('.quiz__answers', box).setAttribute('aria-live', 'polite');
  box.prepend(picks);
}

/* ----- buy bar: on between the hero button leaving the top of the screen and the final button
   arriving at the bottom. Each button is watched with the screen stretched past it, so a jump
   straight to the footer still counts as having passed it. ----- */
const bar = $('#bar');
let beforeHero = true;
let reachedFinal = false;
const showBar = () => bar.classList.toggle('is-on', !beforeHero && !reachedFinal);
new IntersectionObserver(([e]) => { beforeHero = e.isIntersecting; showBar(); }, { rootMargin: '0px 0px 99999px 0px' }).observe($('#hero [data-cta]'));
new IntersectionObserver(([e]) => { reachedFinal = e.isIntersecting; showBar(); }, { rootMargin: '99999px 0px 0px 0px' }).observe($('#final [data-cta]'));

/* ----- scroll ----- */
const hero = $('#hero');
const layers = $$('[data-depth]', hero).map((el) => ({ el, d: +el.dataset.depth }));
const tabs = $('#tabs');
const tabEls = $$('.tabs__field span', tabs);
const tabEnd = $('.tabs__end', tabs);
const count = $('#tabcount');
const word = $('#tabword');
const scenes = $$('.scene');
const inners = scenes.map((s) => $('.scene__in', s));
let bottle = null;
let queued = false;
let lastCount = 7;

function frame() {
  queued = false;
  // read everything first, then write
  const vh = innerHeight;
  const y = scrollY;
  const heroH = hero.offsetHeight;
  const tr = tabs.getBoundingClientRect();
  const rects = scenes.map((s) => s.getBoundingClientRect());

  if (y < heroH) {
    for (const p of layers) p.el.style.transform = `translate3d(0,${(y * p.d).toFixed(1)}px,0)`;
    if (bottle) bottle.scroll(clamp(y / (heroH * 0.85)));
  }
  if (tr.top < vh && tr.bottom > 0) {
    const p = clamp(-tr.top / (tr.height - vh));
    let open = 7;
    tabEls.forEach((el, i) => {
      const q = clamp((p - 0.05 - i * 0.1) / 0.11);
      el.style.setProperty('--p', q.toFixed(3));
      if (q > 0.5) open--;
    });
    tabEnd.style.setProperty('--p', clamp((p - 0.58) / 0.2).toFixed(3));
    if (open !== lastCount) {
      lastCount = open;
      count.textContent = open;
      word.textContent = open === 1 ? 'tab open' : 'tabs open';
    }
  }
  for (let i = 0; i < scenes.length - 1; i++) {
    const covered = clamp(1 - (rects[i + 1].top - rects[i].top) / rects[i].height);
    inners[i].style.transform = covered ? `scale(${(1 - covered * 0.06).toFixed(4)})` : '';
  }
}
const queue = () => {
  if (!queued) { queued = true; requestAnimationFrame(frame); }
};

function setMotion() {
  if (still.matches) {
    removeEventListener('scroll', queue);
    removeEventListener('resize', queue);
    [...layers.map((p) => p.el), ...inners].forEach((el) => { el.style.transform = ''; });
  } else {
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue, { passive: true });
    if (scrollY) queue();   // at the top the CSS already shows the opening state
  }
}
still.addEventListener('change', setMotion);
setMotion();

/* ----- 3D bottle: files download once the page is idle, but the scene is only built on the
   visitor's first scroll, touch, mouse move or key press, so it never slows the page load.
   The photo stays if WebGL is missing. ----- */
const LABEL = 'img/label-flat.webp';
const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
const wake = ['scroll', 'pointermove', 'pointerdown', 'touchstart', 'keydown'];
let started = false;

async function startBottle() {
  if (started) return;
  started = true;
  wake.forEach((t) => removeEventListener(t, startBottle));
  try {
    const { mountBottle } = await import('./bottle.js');
    bottle = await mountBottle($('#bottle'), { src: LABEL, still });
    if (!bottle) return;
    $('.bottle__hint').hidden = false;
    if (scrollY && !still.matches) queue();
  } catch (e) {
    console.warn('3D bottle unavailable, keeping the photo', e);
  }
}
const warm = () => idle(() => {
  import('./bottle.js').catch(() => {});
  new Image().src = LABEL;
});

wake.forEach((t) => addEventListener(t, startBottle, { passive: true }));
if (scrollY) startBottle();
if (document.readyState === 'complete') warm();
else addEventListener('load', warm, { once: true });
