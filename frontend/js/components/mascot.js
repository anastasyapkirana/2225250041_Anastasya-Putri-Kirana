// Maskot kelinci mengambang (mirip assistive touch). Menempel di pinggir layar, bisa digeser.
// Dipencet: gelembung "Bingung? Yuk, tanya aku!" + pilihan Tanya AI / Bahas soal ini / Kartu Rumus.
// Hanya untuk kelompok AI. Disembunyikan di halaman tes agar penilaian adil. Tidak ada animasi hiasan.
import { h, icon } from '../ui.js';
import { go, currentPath } from '../router.js';
import * as store from '../store.js';
import * as content from '../content.js';
import { tutorAvailable } from '../api.js';
import { isAiGroup } from '../group.js';
import { activeQuestion } from '../tutor-context.js';
import { openFormulaSheet } from './formula.js';

const POS_KEY = 'mascotPos';
const SIZE = 44; // sama dengan --tap: batas terkecil yang masih nyaman disentuh
const EDGE = 8;
const DRAG_PX = 6;
// Halaman tanpa maskot: penilaian, angket, dan halaman Tanya AI itu sendiri.
const HIDDEN = [/^\/welcome$/, /^\/join$/, /^\/tanya$/, /^\/test\//, /^\/kuis$/, /^\/survey\//];

// Kelinci orisinal Metika (bukan karakter berhak cipta): kepala bulat, telinga panjang, mata garis.
const BUNNY_SVG = `
<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="mascot-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" style="stop-color: var(--cobalt-500)"/>
      <stop offset="1" style="stop-color: var(--cobalt-800)"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="18" fill="url(#mascot-bg)"/>
  <rect x="20" y="9" width="8" height="19" rx="4" style="fill: var(--white)"/>
  <rect x="33" y="9" width="8" height="19" rx="4" style="fill: var(--white)"/>
  <ellipse cx="30.5" cy="35" rx="17" ry="13.5" style="fill: var(--white)"/>
  <rect x="21" y="32" width="7" height="2" rx="1" style="fill: var(--navy-900)"/>
  <rect x="33" y="32" width="7" height="2" rx="1" style="fill: var(--navy-900)"/>
  <circle cx="45" cy="52" r="3.4" style="fill: var(--white)"/>
  <circle cx="51" cy="57" r="1.6" style="fill: var(--white)"/>
</svg>`;

let el = null;
let pop = null;
let guide = null;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function bounds() {
  const navH = document.body.classList.contains('is-focus') ? 0 : 76;
  return { maxX: window.innerWidth - SIZE - EDGE, minY: 64, maxY: window.innerHeight - SIZE - navH - EDGE };
}

function place(side, y) {
  const b = bounds();
  const yy = clamp(y, b.minY, Math.max(b.minY, b.maxY));
  el.style.left = `${side === 'left' ? EDGE : b.maxX}px`;
  el.style.top = `${yy}px`;
  el.dataset.side = side;
  return { side, y: yy };
}

function savedPos() {
  const p = store.get(POS_KEY, null);
  return p && (p.side === 'left' || p.side === 'right') && Number.isFinite(p.y)
    ? p : { side: 'right', y: window.innerHeight * 0.55 };
}

function closePop() {
  pop?.remove();
  pop = null;
  el?.setAttribute('aria-expanded', 'false');
}

function action(iconName, label, onClick) {
  return h('button', { type: 'button', class: 'mascot-action', onClick: () => { closePop(); onClick(); } },
    h('span', { class: 'mascot-action-icon' }, icon(iconName, { size: 22 })), h('span', {}, label));
}

function openPop() {
  closePop();
  const L = guide.labels;
  const q = activeQuestion();
  pop = h('div', { class: 'mascot-pop', role: 'dialog', 'aria-label': L.mascot_name },
    h('p', { class: 'mascot-say' }, L.mascot_say),
    h('div', { class: 'mascot-actions' },
      // Di halaman soal, Tanya Pip dibuka di atas soal agar kembali ke soal yang sama.
      action('sparkle', L.chat_title, () => (q ? import('../views/tanya.js').then((m) => m.openTanya()) : go('/tanya'))),
      q ? action('pencil', L.mascot_this, () => import('../views/tanya.js').then((m) => m.openTanya({ ...q, fresh: true }))) : null,
      action('formula', 'Kartu Rumus', () => openFormulaSheet(currentPath()))));
  document.body.append(pop);
  // Letakkan gelembung di sisi dalam maskot.
  const r = el.getBoundingClientRect();
  const w = pop.offsetWidth;
  const left = el.dataset.side === 'left' ? r.right + 8 : r.left - w - 8;
  pop.style.left = `${clamp(left, EDGE, window.innerWidth - w - EDGE)}px`;
  pop.style.top = `${clamp(r.top - 8, EDGE, window.innerHeight - pop.offsetHeight - EDGE)}px`;
  pop.dataset.side = el.dataset.side;
  el.setAttribute('aria-expanded', 'true');
  pop.querySelector('button')?.focus({ preventScroll: true });
}

function build() {
  el = h('button', {
    type: 'button', class: 'mascot', 'aria-label': guide.labels.mascot_name, 'aria-haspopup': 'dialog', 'aria-expanded': 'false', html: BUNNY_SVG,
  });
  let start = null;
  let moved = false;
  el.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop };
    moved = false;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < DRAG_PX) return;
    if (!moved) { moved = true; closePop(); el.classList.add('is-dragging'); }
    el.style.left = `${clamp(start.left + dx, 0, window.innerWidth - SIZE)}px`;
    el.style.top = `${clamp(start.top + dy, 0, window.innerHeight - SIZE)}px`;
  });
  const end = () => {
    if (!start) return;
    start = null;
    el.classList.remove('is-dragging');
    if (moved) {
      const side = el.offsetLeft + SIZE / 2 < window.innerWidth / 2 ? 'left' : 'right';
      store.set(POS_KEY, place(side, el.offsetTop));
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => {
    if (moved) { e.preventDefault(); moved = false; return; }
    if (pop) closePop(); else openPop();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop) { closePop(); el.focus(); } });
  document.addEventListener('pointerdown', (e) => {
    if (pop && !pop.contains(e.target) && !el.contains(e.target)) closePop();
  });
  window.addEventListener('resize', () => { if (el.isConnected) { const p = savedPos(); place(p.side, p.y); closePop(); } });
  document.body.append(el);
  const p = savedPos();
  place(p.side, p.y);
}

/** Panggil setiap ganti halaman. Menampilkan atau menyembunyikan maskot. */
export async function updateMascot() {
  closePop();
  const path = currentPath();
  const show = isAiGroup() && !HIDDEN.some((re) => re.test(path)) && (await tutorAvailable());
  if (!show) { el?.classList.add('hidden'); return; }
  if (!guide) guide = await content.rmt();
  if (!el) build();
  el.classList.remove('hidden');
  const p = savedPos();
  place(p.side, p.y);
}
