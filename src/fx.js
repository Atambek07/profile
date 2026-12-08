// ============================================================
// fx.js — маленькие «вау»-эффекты без зависимостей:
// burst (салют частиц), scratch (стирающийся слой), chime (звук), buzz (вибро)
// ============================================================

/* ---------- салют частиц из точки (x, y) ---------- */
const COLORS = ['#00f0ff', '#8a2be2', '#ff5fd2', '#ffe66d', '#ffffff'];
let parts = [];
let raf = 0;

export function burst(x, y, count = 70) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.getElementById('burst');
  const ctx = cv.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio, 2);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 3 + Math.random() * 7;
    parts.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 3,
      r: 2 + Math.random() * 3,
      c: COLORS[i % COLORS.length],
      life: 1,
    });
  }
  if (raf) return;
  const tick = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter((p) => p.life > 0);
    for (const p of parts) {
      p.vy += 0.22; // гравитация
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.012;
      ctx.globalAlpha = Math.max(p.life, 0);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = parts.length ? requestAnimationFrame(tick) : 0;
    if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  raf = requestAnimationFrame(tick);
}

/* ---------- лёгкая вибрация (Android; iOS молча игнорирует) ---------- */
export const buzz = (ms = 12) => navigator.vibrate?.(ms);

/* ---------- мягкий звук «открытия» через WebAudio, без файлов ---------- */
export function chime() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ac = new AC();
  [659.25, 987.77, 1318.5].forEach((f, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    const t = ac.currentTime + i * 0.09;
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 1);
  });
  setTimeout(() => ac.close(), 1500);
}

/* ---------- стирающийся слой; onDone — когда стёрто > 45% ---------- */
export function initScratch(canvas, label, onDone) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const dpr = Math.min(window.devicePixelRatio, 2);
  let done = false;
  let last = null;
  let moves = 0;

  function paint() {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // «фольга»
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2a2f3a');
    g.addColorStop(0.35, '#6d7487');
    g.addColorStop(0.5, '#c9cfdc');
    g.addColorStop(0.65, '#6d7487');
    g.addColorStop(1, '#2a2f3a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '600 18px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`✦ ${label} ✦`, w / 2, h / 2);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 42;
  }
  // рисуем после загрузки шрифта и перерисовываем при смене размера (поворот, перенос строк).
  // shortcut: перерисовка сбрасывает уже стёртое; ок, пока поворачивают до начала стирания
  let lastSize = '';
  const ro = new ResizeObserver(([e]) => {
    const { width, height } = e.contentRect;
    const size = `${Math.round(width)}x${Math.round(height)}`;
    if (done || !width || size === lastSize) return;
    lastSize = size;
    paint();
  });
  document.fonts.ready.then(() => ro.observe(canvas));

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function cleared() {
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 4 * 16) { total++; if (data[i] === 0) clear++; }
    return clear / total;
  }

  canvas.addEventListener('pointerdown', (e) => {
    last = pos(e);
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last || done) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last = p;
    if (++moves % 6 === 0) buzz(4);
    if (moves % 10 === 0 && cleared() > 0.45) {
      done = true;
      onDone();
    }
  });
  const up = () => { last = null; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}
