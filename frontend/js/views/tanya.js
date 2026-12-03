// Tanya AI: belajar mandiri lewat tanya-jawab dengan Mediator RMT (DeepSeek, lewat server).
// Hanya untuk kelompok AI (kode kelas berakhiran -AI). Riwayat chat hanya disimpan di HP ini.
import { h, html, button, feedback, escapeHtml } from '../ui.js';
import * as store from '../store.js';
import * as content from '../content.js';
import { focusHeader } from '../components/layout.js';
import { tutorAvailable, askChat, logEvent } from '../api.js';
import { isAiGroup } from '../group.js';

const KEY = 'tanyaChat';
export const CTX_KEY = 'tanyaCtx';
const KEEP = 30; // pesan yang disimpan di HP
const SEND = 10; // pesan terakhir yang dikirim ke server
const PHOTO_MAX = 1280; // sisi terpanjang foto (px) setelah diperkecil

/** Perkecil foto di HP (hemat kuota & token): JPEG, sisi terpanjang ≤ PHOTO_MAX. */
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, PHOTO_MAX / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/** Ubah teks balasan Pip menjadi HTML aman: baris baru, **tebal**, langkah bernomor. */
export function formatReply(text) {
  return String(text).split('\n').map((line) => {
    if (!line.trim()) return '<div class="chat-gap"></div>';
    const safe = escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const step = /^\d+\.\s/.test(line.trim());
    return `<p class="${step ? 'chat-line is-step' : 'chat-line'}">${safe}</p>`;
  }).join('');
}

const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };

/** Label kolom (boleh berisi <sub>) menjadi teks biasa: "U<sub>5</sub> =" → "U₅". */
export function plainLabel(label) {
  return String(label || '')
    .replace(/<sub>(\d+)<\/sub>/g, (_, d) => d.replace(/\d/g, (c) => SUB[c]))
    .replace(/<[^>]*>/g, '')
    .replace(/\s*=\s*$/, '')
    .trim();
}

/** Pertanyaan awal yang langsung terketik saat datang dari soal. */
export function draftQuestion(ctx, L) {
  const pairs = (ctx?.fields || [])
    .map((f, i) => [plainLabel(f), String(ctx.student?.[i] ?? '').trim()])
    .filter(([, v]) => v !== '')
    .map(([f, v]) => (f ? `${f} = ${v}` : v));
  return pairs.length ? L.chat_draft_answer.replace('{answers}', pairs.join(', ')) : L.chat_draft;
}

/**
 * Buka Tanya Pip sebagai lapisan di atas halaman soal. Soal di bawahnya tidak dibuat ulang,
 * jadi tombol X (atau tombol kembali HP) langsung kembali ke soal yang sama.
 */
export function openTanya(ctx = null) {
  if (ctx) store.set(CTX_KEY, ctx);
  const root = h('div', { class: 'page' });
  const layer = h('div', { class: 'tanya-layer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tanya Pip' }, root);
  const scrollY = window.scrollY;
  const back = document.activeElement;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    window.removeEventListener('popstate', close);
    window.removeEventListener('hashchange', close);
    layer.remove();
    document.body.classList.remove('has-layer');
    window.scrollTo(0, scrollY);
    back?.focus?.({ preventScroll: true });
  }
  document.body.classList.add('has-layer');
  document.body.append(layer);
  // Satu langkah riwayat agar tombol kembali HP menutup lapisan, bukan meninggalkan soal.
  history.pushState({ tanyaLayer: true }, '');
  window.addEventListener('popstate', close);
  window.addEventListener('hashchange', close);
  render(root, {}, { onClose: () => (history.state?.tanyaLayer ? history.back() : close()) }).catch(close);
}

/** Simpan soal yang sedang dikerjakan agar bisa dibahas di Tanya AI. */
export function setChatContext(ctx) {
  store.set(CTX_KEY, ctx);
}

export async function render(root, params = {}, { onClose = null } = {}) {
  const guide = await content.rmt();
  const L = guide.labels;
  root.classList.add('tanya');
  root.append(focusHeader({ title: L.chat_title, back: '/practice', onClose }));

  if (!isAiGroup()) {
    root.append(h('div', { class: 'card empty' }, h('p', {}, `Fitur ini untuk kelompok "${L.group_ai}".`)));
    return;
  }
  if (!(await tutorAvailable())) {
    root.append(h('div', { class: 'card empty' }, h('p', {}, L.error)));
    return;
  }

  let ctx = store.get(CTX_KEY, null);
  let msgs = store.get(KEY, []);
  let draft = '';
  // Datang dari soal: obrolan baru tentang soal itu, pertanyaan sudah terketik.
  if (ctx?.fresh) {
    msgs = ctx.reply?.content ? [{ role: 'assistant', content: ctx.reply.content, fn: ctx.reply.fn || null }] : [];
    store.set(KEY, msgs);
    draft = draftQuestion(ctx, L);
    const { fresh, reply, ...rest } = ctx;
    ctx = rest;
    store.set(CTX_KEY, ctx);
  }
  let busy = false;
  let photo = null; // data URL foto yang akan dikirim
  const shown = new WeakMap(); // pesan -> foto (hanya di memori, tidak disimpan di HP)

  const fileInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'sr-only', id: 'chat-photo', tabindex: '-1' });
  const photoBox = h('div', { class: 'chat-photo' });
  const photoBtn = button(L.photo_btn, { kind: 'ghost', cls: 'btn-sm', iconName: 'camera', onClick: () => fileInput.click() });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      photo = await shrinkPhoto(file);
    } catch {
      photo = null;
      photoBox.replaceChildren(feedback('hint', L.photo_error));
      return;
    }
    drawPhoto();
  });

  function drawPhoto() {
    photoBox.replaceChildren();
    if (!photo) return;
    photoBox.append(
      h('img', { src: photo, alt: L.photo_btn, class: 'chat-thumb' }),
      h('p', { class: 'muted small' }, L.photo_note),
      button(L.photo_remove, { kind: 'ghost', cls: 'btn-sm', iconName: 'x', onClick: () => { photo = null; drawPhoto(); } }));
  }

  const list = h('div', { class: 'chat-list', 'aria-live': 'polite' });
  const ctxBox = h('div', {});
  const chips = h('div', { class: 'chat-chips' });
  const input = h('textarea', { id: 'chat-input', class: 'chat-input', rows: 1, maxlength: 600, placeholder: L.chat_prompt });
  const send = button(L.chat_send, { kind: 'primary', cls: 'btn-sm', onClick: () => submit(input.value) });
  const reset = button(L.chat_new, { kind: 'ghost', cls: 'btn-sm', iconName: 'refresh', onClick: () => { msgs = []; save(); draw(); } });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(input.value); }
  });

  function save() { store.set(KEY, msgs.slice(-KEEP)); }

  function bubble(m) {
    if (m.role === 'user') {
      const pic = shown.get(m);
      return h('div', { class: 'chat-msg is-user' },
        pic ? h('img', { src: pic, alt: L.photo_btn, class: 'chat-thumb' }) : null,
        m.photo && !pic ? h('span', { class: 'muted small' }, L.photo_sent) : null,
        m.content);
    }
    const tag = m.fn ? `<span class="cog-chip">${escapeHtml(m.fn)}</span>` : '';
    return html('div', 'chat-msg is-ai', `${tag}${formatReply(m.content)}`);
  }

  function drawContext() {
    ctxBox.replaceChildren();
    if (!ctx) return;
    ctxBox.append(h('div', { class: 'card chat-context' },
      h('span', { class: 'hint-level' }, L.chat_context),
      html('div', 'q-prompt', ctx.prompt),
      button('Hapus', { kind: 'ghost', cls: 'btn-sm', iconName: 'x', onClick: () => { ctx = null; store.set(CTX_KEY, undefined); draw(); } })));
  }

  function drawChips() {
    chips.replaceChildren();
    if (msgs.some((m) => m.role === 'user')) return;
    const items = [...(ctx ? ['Bantu aku mengerjakan soal ini'] : []), ...guide.chips];
    chips.append(...items.map((t) => h('button', { type: 'button', class: 'chip-btn', onClick: () => submit(t) }, t)));
  }

  function draw() {
    drawContext();
    list.replaceChildren(bubble({ role: 'assistant', content: L.chat_hello }), ...msgs.map(bubble));
    // Tombol pembahasan lengkap di bawah balasan terakhir yang berupa langkah soal.
    const lastMsg = msgs.at(-1);
    if (lastMsg?.role === 'assistant' && lastMsg.kind === 'soal') {
      list.append(button(L.full_btn, { kind: 'secondary', cls: 'btn-sm chat-full', onClick: () => submit(L.full_request, { full: true }) }));
    }
    drawChips();
  }

  async function submit(text, { full = false } = {}) {
    const q = (String(text || '').trim() || (photo ? L.photo_default : '')).slice(0, 600);
    if (!q || busy) return;
    busy = true;
    send.disabled = true;
    input.value = '';
    const image = photo;
    const mine = { role: 'user', content: q, ...(image ? { photo: true } : {}) };
    if (image) shown.set(mine, image);
    msgs.push(mine);
    photo = null;
    drawPhoto();
    save();
    draw();
    const wait = h('p', { class: 'muted mediator-wait' }, L.thinking);
    list.append(wait);
    wait.scrollIntoView({ block: 'end', behavior: 'smooth' });

    const body = {
      messages: msgs.slice(-SEND).map(({ role, content: c }) => ({ role, content: c })),
      context: ctx ? { prompt: ctx.prompt, fields: ctx.fields, answers: ctx.answers, student: ctx.student } : null,
      image,
      full,
    };
    // Riwayat yang dikirim harus diawali pesan siswa.
    while (body.messages.length && body.messages[0].role !== 'user') body.messages.shift();
    try {
      const reply = await askChat(body);
      msgs.push({ role: 'assistant', content: reply.message, fn: reply.function_name || null, kind: reply.kind || null });
      logEvent('tutor', {
        item_id: ctx?.tid || null,
        payload: { mode: full ? 'chat_full' : 'chat', kind: reply.kind || null, source: reply.source, function: reply.function || null, len: q.length, context: Boolean(ctx), photo: Boolean(image) },
      });
      save();
      draw();
    } catch (err) {
      wait.replaceWith(feedback('hint', err.status === 429 ? 'Tunggu sebentar, lalu coba lagi.' : L.error));
    } finally {
      busy = false;
      send.disabled = false;
      list.lastElementChild?.scrollIntoView({ block: 'end', behavior: 'smooth' });
      input.focus({ preventScroll: true });
    }
  }

  draw();
  root.append(
    ctxBox,
    list,
    chips,
    h('div', { class: 'chat-compose' },
      h('label', { for: 'chat-input', class: 'sr-only' }, L.chat_prompt),
      photoBox,
      h('div', { class: 'chat-row' }, input, send),
      fileInput,
      h('div', { class: 'chat-actions' }, photoBtn, reset)));
  list.lastElementChild?.scrollIntoView({ block: 'end' });
  if (draft) {
    input.value = draft;
    input.focus({ preventScroll: true });
    input.setSelectionRange(draft.length, draft.length);
  }
}
