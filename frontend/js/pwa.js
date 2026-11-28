// Install ke layar utama + service worker.
import { logEvent } from './api.js';
import * as content from './content.js';

let deferredPrompt = null;
const listeners = new Set();

export const canInstall = () => Boolean(deferredPrompt);
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
export function onInstallChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export async function promptInstall() {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  logEvent('install', { payload: { outcome } });
  deferredPrompt = null;
  listeners.forEach((fn) => fn());
  return outcome === 'accepted';
}

let updatePending = false;
/** True bila versi baru aplikasi sudah aktif dan halaman perlu dimuat ulang penuh. */
export const needsReload = () => updatePending;

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; listeners.forEach((fn) => fn()); });
  const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!('serviceWorker' in navigator) || !secure) return;
  // Versi baru mengambil alih saat halaman masih memakai kode lama: modul lama dan baru bisa bercampur
  // ("Halaman gagal dimuat"). Di halaman biasa langsung muat ulang penuh; saat siswa sedang mengerjakan
  // sesuatu (soal, game, chat = mode fokus) tunggu sampai pindah halaman agar isiannya tidak hilang.
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (document.body.classList.contains('is-focus')) updatePending = true;
    else location.reload();
  });
  navigator.serviceWorker.register('sw.js')
    .then((reg) => {
      // Cek versi baru juga saat aplikasi dibuka lagi dari latar belakang (HP jarang menutup tab).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
      return content.preloadAll();
    })
    .catch(() => { /* tidak didukung di lingkungan ini */ });
}
