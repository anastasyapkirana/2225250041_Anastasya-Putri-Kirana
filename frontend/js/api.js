// Antrean data penelitian (offline-first). Event disimpan di "outbox" lalu
// dikirim ke server saat online. Jika server tidak ada, app tetap berjalan.
import * as store from './store.js';
import { isAiGroup } from './group.js';

export const APP_VERSION = '1.2.0';
const OUTBOX_MAX = 3000;
const ARCHIVE_MAX = 3000; // salinan semua data (juga yang sudah terkirim) untuk file data
const BATCH = 200;
let serverOk = null; // null = belum dicek
let aiOk = false; // Mediator RMT (DeepSeek) aktif di server?
let probe = null;
let syncing = false;

function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

// Data inti penelitian tidak pernah dibuang walau antrean penuh.
const KEEP_TYPES = new Set(['test_done', 'quiz_done', 'module_done', 'challenge_done', 'practice_done']);
const isCore = (x) => x.kind !== 'event' || KEEP_TYPES.has(x.body?.type);

function capped(list, max) {
  while (list.length > max) {
    const i = list.findIndex((x) => !isCore(x));
    list.splice(i === -1 ? 0 : i, 1);
  }
  return list;
}

function enqueue(kind, body) {
  store.update('outbox', [], (box) => capped([...box, { kind, body }], OUTBOX_MAX));
  // Salinan tetap disimpan setelah terkirim, agar "Bagikan file data" selalu berisi semua data.
  store.update('archive', [], (arc) => capped([...arc, { kind, body }], ARCHIVE_MAX));
}

/** Semua data penelitian di HP ini: arsip + antrean (tanpa duplikat). */
function allItems() {
  const seen = new Set();
  const key = (x) => (x.kind === 'participant' ? `p:${x.body?.anon_id}:${x.body?.class_code}` : `${x.kind}:${x.body?.client_id}`);
  return [...store.get('archive', []), ...store.get('outbox', [])].filter((x) => {
    const k = key(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export const dataSize = () => allItems().length;

export function logEvent(type, { module_id = null, item_id = null, payload = {} } = {}) {
  const profile = store.getProfile();
  if (!profile) return;
  enqueue('event', {
    client_id: uuid(),
    anon_id: profile.anonId,
    type,
    module_id,
    item_id: item_id ? String(item_id).slice(0, 64) : null,
    payload,
    client_ts: new Date().toISOString(),
  });
}

export function queueSurvey(kind, module_id, answers) {
  const profile = store.getProfile();
  if (!profile) return;
  enqueue('survey', {
    client_id: uuid(), anon_id: profile.anonId, kind, module_id, answers, client_ts: new Date().toISOString(),
  });
}

export function queueParticipant(profile) {
  enqueue('participant', { anon_id: profile.anonId, class_code: profile.classCode, app_version: APP_VERSION });
}

export const outboxSize = () => store.get('outbox', []).length;

/**
 * Bagikan semua data yang belum terkirim sebagai file JSON (untuk versi tanpa server).
 * Berisi semua data di HP ini (juga yang sudah terkirim ke server). File boleh dikirim berkali-kali,
 * duplikat dibuang saat digabung (scripts/import_data.py).
 */
export async function shareDataFile() {
  const profile = store.getProfile();
  const data = {
    app: 'metika', format: 1, app_version: APP_VERSION,
    anon_id: profile?.anonId || null, exported_at: new Date().toISOString(),
    items: allItems(),
  };
  const day = data.exported_at.slice(0, 10);
  const name = `metika-data-${(data.anon_id || 'tamu').slice(0, 6)}-${day}.json`;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = globalThis.File ? new File([blob], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Data Metika' });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
export const serverStatus = () => serverOk;

async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function checkServer() {
  try {
    const res = await fetch('api/health', { cache: 'no-store' });
    serverOk = res.ok && (res.headers.get('content-type') || '').includes('json');
    aiOk = serverOk ? Boolean((await res.json()).ai) : false;
  } catch {
    serverOk = false;
    aiOk = false;
  }
  return serverOk;
}

/** Apakah Mediator RMT bisa dipakai? Butuh kelompok AI + server + DEEPSEEK_API_KEY + online. */
export async function tutorAvailable() {
  if (!isAiGroup() || !navigator.onLine) return false;
  if (serverOk === null) probe ||= checkServer().finally(() => { probe = null; });
  if (probe) await probe;
  return Boolean(serverOk && aiOk);
}

/**
 * Tanya Mediator RMT. Tidak mengirim identitas siswa.
 * @returns {Promise<{message: string, function: string|null, function_name: string|null, source: string}>}
 */
export async function askTutor(body, path = 'api/tutor') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal,
    });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Kirim percakapan Tanya AI. */
export const askChat = (body) => askTutor(body, 'api/tutor/chat');

/** Kirim isi outbox. Aman dipanggil berkali-kali. */
export async function sync() {
  if (syncing || !navigator.onLine) return;
  syncing = true;
  try {
    if (!serverOk && !(await checkServer())) return;
    let box = store.get('outbox', []);
    while (box.length) {
      const head = box[0];
      let taken;
      if (head.kind === 'event') {
        taken = [];
        while (taken.length < BATCH && box[taken.length]?.kind === 'event') taken.push(box[taken.length]);
        await post('api/events', { events: taken.map((x) => x.body) });
      } else {
        taken = [head];
        await post(head.kind === 'survey' ? 'api/surveys' : 'api/participants', head.body);
      }
      box = store.update('outbox', [], (cur) => cur.slice(taken.length));
    }
  } catch (err) {
    // 422 = data rusak: buang item terdepan agar antrean tidak macet.
    if (err.status === 422) store.update('outbox', [], (cur) => cur.slice(1));
    else serverOk = null;
  } finally {
    syncing = false;
  }
}

export function startAutoSync() {
  window.addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync(); });
  setInterval(() => sync(), 60_000);
  sync();
}
