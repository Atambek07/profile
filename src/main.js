// ============================================================
// main.js — сценарий страницы NFC-карты:
// интро → карта (наклон + переворот) → о себе → игра → секрет → контакты → продажи
// ============================================================
import './styles/style.css';
import '@phosphor-icons/web/regular';
import '@phosphor-icons/web/fill';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initBackground } from './animations/webgl-bg.js';
import { burst, buzz, chime, initScratch } from './fx.js';
import { profile as P } from './profile.js';

gsap.registerPlugin(ScrollTrigger);

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const D = reduced ? 0 : 1; // множитель длительностей
const centerOf = (el) => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};

/* ---------- 1. Контент из profile.js ---------- */
document.querySelectorAll('[data-p]').forEach((el) => {
  el.textContent = el.dataset.p.split('.').reduce((o, k) => o?.[k], P) ?? '';
});
$('#year').textContent = new Date().getFullYear();

// первый визит запоминается: дата знакомства и предсказание не меняются при повторном открытии
let first = null;
try { first = JSON.parse(localStorage.getItem('nfc-first')); } catch { /* приватный режим / битые данные */ }
if (!first || typeof first.t !== 'number' || !P.fortunes[first.f]) {
  first = { t: Date.now(), f: Math.floor(Math.random() * P.fortunes.length) };
  try { localStorage.setItem('nfc-first', JSON.stringify(first)); } catch { /* без памяти — работаем как раньше */ }
}

// оборот карты: «момент знакомства» = первый визит
const now = new Date(first.t);
$('#m-date').textContent = now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
$('#m-time').textContent = now.toLocaleString('ru-RU', { weekday: 'long', hour: '2-digit', minute: '2-digit' });

$('#about').append(...P.about.split(' ').flatMap((w) => {
  const s = document.createElement('span');
  s.className = 'w';
  s.textContent = w;
  return [s, ' '];
}));

const C = P.contacts;
const enc = encodeURIComponent;
$('#tg').href = `https://t.me/${C.telegram}?text=${enc(C.greeting)}`;
$('#wa').href = `https://wa.me/${C.whatsapp}?text=${enc(C.greeting)}`;
$('#ig').href = `https://instagram.com/${C.instagram}`;
if (P.sales) $('#order').href = `https://t.me/${P.sales.seller}?text=${enc(P.sales.message)}`;
else $('.sales').remove();

/* ---------- 2. Приветствие по времени суток ---------- */
const h = new Date().getHours();
$('#hello').textContent =
  h >= 5 && h < 11 ? 'Доброе утро ☀️'
    : h >= 11 && h < 17 ? 'Добрый день 👋'
      : h >= 17 && h < 23 ? 'Добрый вечер ✨'
        : 'Доброй ночи 🌙';

/* ---------- 3. Фон ---------- */
let disposeBg = () => {};
if (!reduced) {
  try {
    disposeBg = initBackground();
  } catch (err) { // нет WebGL (Lockdown Mode, GPU в блок-листе) — страница работает без фона
    console.warn('WebGL-фон отключён:', err);
  }
}
if (import.meta.hot) import.meta.hot.dispose(() => disposeBg());

/* ---------- 4. Карта: наклон (гироскоп / курсор) + переворот ---------- */
const card = $('#card');
const inner = card.querySelector('.card__inner');
const tgt = { x: 0, y: 0 };
const cur = { x: 0, y: 0 };
let flip = 0;
let flipCur = 0;
let inputSeen = false;

addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  tgt.x = (e.clientX / innerWidth) * 2 - 1;
  tgt.y = (e.clientY / innerHeight) * 2 - 1;
  inputSeen = true;
}, { passive: true });

const onOrient = (e) => {
  if (e.gamma == null) return;
  tgt.x = Math.max(-1, Math.min(1, e.gamma / 30));
  tgt.y = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
  inputSeen = true;
};

function requestGyro() {
  const DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === 'function') {
    DOE.requestPermission()
      .then((s) => s === 'granted' && addEventListener('deviceorientation', onOrient))
      .catch(() => {}); // отказ — карта качается сама (idle-анимация ниже)
  } else {
    addEventListener('deviceorientation', onOrient);
  }
}

// карта ушла за экран — анимация наклона останавливается (экономия батареи на слабых телефонах)
let heroVisible = true;
let raf = 0;
new IntersectionObserver(([e]) => {
  heroVisible = e.isIntersecting;
  if (heroVisible && !raf) raf = requestAnimationFrame(tick);
}).observe($('.hero'));

function tick(t) {
  raf = 0;
  if (!heroVisible) return;
  if (!inputSeen && !reduced) { // нет гироскопа/мыши — мягкое покачивание
    tgt.x = Math.sin(t / 1600) * 0.5;
    tgt.y = Math.cos(t / 2100) * 0.35;
  }
  cur.x += (tgt.x - cur.x) * 0.08;
  cur.y += (tgt.y - cur.y) * 0.08;
  flipCur += (flip - flipCur) * 0.1;
  inner.style.transform =
    `rotateX(${(-cur.y * 14).toFixed(2)}deg) rotateY(${(cur.x * 18 + flipCur).toFixed(2)}deg)`;
  card.style.setProperty('--mx', `${(50 + cur.x * 50).toFixed(1)}%`);
  card.style.setProperty('--my', `${(50 + cur.y * 50).toFixed(1)}%`);
  raf = requestAnimationFrame(tick);
}
raf = requestAnimationFrame(tick);

function toggleFlip() {
  flip = flip ? 0 : 180;
  if (reduced) flipCur = flip; // без анимации переворота
  card.classList.toggle('is-flipped', !!flip);
  card.setAttribute('aria-pressed', String(!!flip));
  buzz(15);
}
card.addEventListener('click', toggleFlip);
card.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFlip(); }
});

/* ---------- 5. Интро → появление карты ---------- */
const heroBits = ['.hint', '.tagline', '.scroll-cue'];
gsap.set(card, { opacity: 0 });
gsap.set(heroBits, { opacity: 0, y: 16 });
gsap.from('.intro > *:not(.intro__rings)', {
  opacity: 0, y: 24, stagger: 0.12, duration: 0.9 * D, ease: 'power3.out', delay: 0.2 * D,
});

$('#open').addEventListener('click', () => {
  requestGyro(); // iOS разрешает спросить только внутри тапа
  chime();
  buzz(30);
  document.body.classList.remove('is-locked');
  card.focus({ preventScroll: true }); // фокус не проваливается в body после исчезновения кнопки

  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .to('#intro', { clipPath: 'circle(0% at 50% 50%)', duration: 0.9 * D, ease: 'power3.inOut' })
    .set('#intro', { display: 'none' })
    .fromTo(card,
      { opacity: 0, y: 160, scale: 0.55, rotateX: 75, rotateZ: -12 },
      { opacity: 1, y: 0, scale: 1, rotateX: 0, rotateZ: 0, duration: 1.6 * D }, '-=0.35')
    .add(() => {
      card.classList.add('is-flash');
      burst(...centerOf(card), 50);
    }, '-=1.0')
    .to(heroBits, { opacity: 1, y: 0, stagger: 0.12, duration: 0.8 * D, ease: 'power3.out' }, '-=0.8');
}, { once: true });

/* ---------- 6. Скролл: текст «проявляется», блоки выплывают ---------- */
gsap.fromTo('#about .w', { opacity: 0.12 }, {
  opacity: 1,
  stagger: 0.1,
  ease: 'none',
  scrollTrigger: { trigger: '#about', start: 'top 85%', end: 'bottom 45%', scrub: true },
});

gsap.utils.toArray('.reveal').forEach((el) => {
  gsap.from(el, {
    opacity: 0, y: 60, duration: 1 * D, ease: 'power3.out',
    scrollTrigger: { trigger: el, start: 'top 88%' },
  });
});

/* ---------- 7. Колода вопросов: перемешана, без повторов до конца колоды ---------- */
const deck = [...P.questions].sort(() => Math.random() - 0.5);
let qi = -1;
const qCard = $('#q-card');
$('#q-draw').addEventListener('click', () => {
  qi = (qi + 1) % deck.length;
  buzz(15);
  gsap.timeline()
    .to(qCard, { x: 260, rotate: 18, opacity: 0, duration: 0.3 * D, ease: 'power2.in' })
    .add(() => {
      $('#q-text').textContent = deck[qi];
      $('#q-num').textContent = `${qi + 1} / ${deck.length}`;
    })
    .fromTo(qCard,
      { x: 0, y: 30, rotate: -4, scale: 0.92, opacity: 0 },
      { y: 0, rotate: 0, scale: 1, opacity: 1, duration: 0.6 * D, ease: 'back.out(1.6)' });
});

/* ---------- 8. Предсказание под стирающимся слоем ---------- */
$('#fortune').textContent = P.fortunes[first.f];
const scratchCover = $('#scratch-cover');
initScratch(scratchCover, P.fortuneCover, () => {
  gsap.to(scratchCover, { opacity: 0, duration: 0.6, onComplete: () => scratchCover.remove() });
  burst(...centerOf(scratchCover), 90);
  buzz([30, 50, 30]);
});
