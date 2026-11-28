import { profileLabel } from '../engine/anon.js';
import { isAiGroup, withGroup } from '../group.js';
import { h, button, icon, toast, confirmSheet } from '../ui.js';
import { go } from '../router.js';
import * as store from '../store.js';
import { pageHeader } from '../components/layout.js';
import { outboxSize, dataSize, serverStatus, sync, shareDataFile, queueParticipant } from '../api.js';
import { canInstall, promptInstall, isStandalone, isIos, onInstallChange } from '../pwa.js';

function toggle(label, checked, onChange, hint = '') {
  const input = h('input', { type: 'checkbox', class: 'switch-input', role: 'switch' });
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'setting' }, h('span', { class: 'setting-text' }, h('b', {}, label), hint ? h('small', { class: 'muted' }, hint) : null), input, h('span', { class: 'switch', 'aria-hidden': 'true' }));
}

/** Ukuran huruf: kecil, normal, atau besar. Tiap pilihan ditulis dengan ukurannya sendiri sebagai contoh. */
function fontSizeSetting(current, onPick) {
  const options = [['small', 'Kecil'], ['normal', 'Normal'], ['large', 'Besar']];
  const group = h('div', { class: 'size-pick', role: 'radiogroup', 'aria-label': 'Ukuran huruf' },
    ...options.map(([value, label]) => {
      const input = h('input', { type: 'radio', name: 'font-size', value, class: 'size-input' });
      input.checked = current === value;
      input.addEventListener('change', () => onPick(value));
      return h('label', { class: 'size-option', 'data-size': value }, input, h('span', {}, label));
    }));
  return h('div', { class: 'font-setting' },
    h('span', { class: 'setting-text' }, h('b', {}, 'Ukuran huruf'), h('small', { class: 'muted' }, 'Pilih yang paling nyaman dibaca')),
    group);
}

function row(iconName, title, sub, href) {
  return h('a', { href, class: 'list-row' }, h('span', { class: 'list-icon' }, icon(iconName)),
    h('span', { class: 'list-text' }, h('b', {}, title), h('small', { class: 'muted' }, sub)), icon('chevron'));
}

/** Kelompok belajar: dengan AI atau bersama guru. Bisa diubah kapan saja. */
function groupCard() {
  return h('section', { class: 'card' }, toggle('Belajar dengan Pip (AI)', isAiGroup(), (on) => {
    const p = withGroup(store.getProfile(), on ? 'ai' : 'guru');
    store.setProfile(p);
    queueParticipant(p);
    sync();
    toast(on ? 'Mode belajar dengan Pip aktif' : 'Mode belajar bersama guru aktif');
  }, 'Matikan jika belajar bersama guru'));
}

export function render(root) {
  const profile = store.getProfile();
  const settings = store.getSettings();
  const tests = store.get('tests', {});
  const surveysDone = store.get('surveysDone', {});

  const saveSetting = (patch) => {
    store.setSettings({ ...store.getSettings(), ...patch });
    window.dispatchEvent(new Event('settingschange'));
  };

  const installBox = h('div', {});
  function drawInstall() {
    installBox.replaceChildren();
    if (isStandalone()) installBox.append(h('p', { class: 'muted small' }, '✓ Aplikasi sudah terpasang.'));
    else if (canInstall()) installBox.append(button('Pasang aplikasi', { iconName: 'download', onClick: promptInstall }));
    else if (isIos()) installBox.append(h('p', { class: 'muted small' }, 'Di iPhone: tekan Bagikan, lalu "Tambah ke Layar Utama".'));
    else installBox.append(h('p', { class: 'muted small' }, 'Di Chrome Android: buka menu ⋮, lalu "Instal aplikasi" atau "Tambahkan ke layar utama".'));
  }
  drawInstall();
  const off = onInstallChange(drawInstall);

  const versionLine = h('p', { class: 'muted small center' }, `Metika v${window.__APP_VERSION__} · Materi Barisan Aritmetika kelas VIII`);
  const syncText = h('small', { class: 'muted' });
  const drawSync = () => {
    const n = outboxSize();
    const st = serverStatus();
    syncText.textContent = n === 0 ? 'Semua data sudah terkirim.' : `${n} data menunggu dikirim${st === false ? ' (server tidak terhubung)' : ''}.`;
  };
  drawSync();

  root.append(
    pageHeader('Profil'),
    h('section', { class: 'card profile-card' },
      h('span', { class: 'avatar' }, icon('user', { size: 28 })),
      h('div', {}, h('b', {}, profile.guest ? 'Tamu' : profileLabel(profile)), h('p', { class: 'muted small' }, profile.guest ? 'Progres hanya tersimpan di HP ini.' : `ID ${profile.anonId.slice(0, 6)}…`))),

    ...(profile.guest ? [] : [h('h2', { class: 'section-title' }, 'Cara belajar'), groupCard()]),

    h('h2', { class: 'section-title' }, 'Pengaturan'),
    h('section', { class: 'card' },
      fontSizeSetting(settings.fontScale, (fontScale) => saveSetting({ fontScale })),
      toggle('Suara benar/salah', settings.sound, (on) => saveSetting({ sound: on }), 'Bunyi pendek saat memeriksa jawaban')),

    h('h2', { class: 'section-title' }, 'Pasang di HP'),
    h('section', { class: 'card' }, installBox),

    h('h2', { class: 'section-title' }, 'Tes dan angket'),
    h('section', { class: 'card list' },
      row('clipboard', 'Tes Awal', tests.pre ? `Selesai · skor ${tests.pre.score}/${tests.pre.total}` : '10 soal, sebelum belajar', '#/test/pre'),
      row('clipboard', 'Tes Akhir', tests.post ? `Selesai · skor ${tests.post.score}/${tests.post.total}` : '10 soal, setelah semua modul', '#/test/post'),
      row('check', 'Angket Beban Kognitif', surveysDone.cl_questionnaire ? 'Sudah diisi · terima kasih' : '10 pernyataan, ± 3 menit', '#/survey/cl_questionnaire'),
      row('check', 'Angket Kepraktisan', surveysDone.practicality ? 'Sudah diisi · terima kasih' : '7 pernyataan, ± 2 menit', '#/survey/practicality')),

    h('section', { class: 'card sync-card' },
      h('div', {}, h('b', {}, 'Sinkronisasi data'), h('br'), syncText),
      button('Kirim', { kind: 'secondary', cls: 'btn-sm', iconName: 'sync', onClick: async () => { await sync(); drawSync(); toast(outboxSize() ? 'Belum terkirim. Coba saat online.' : 'Terkirim ✓'); } })),

    h('section', { class: 'card share-card' },
      button('Bagikan file data', { kind: 'secondary', iconName: 'download', onClick: async () => {
        if (!dataSize()) {
          // Data yang terkirim sebelum arsip ada tidak tersalin, tapi sudah aman di server.
          toast(serverStatus() ? 'Semua datamu sudah aman di server. Tidak perlu kirim file.' : 'Belum ada data. Kerjakan tes atau angket dulu.', 3500);
          return;
        }
        const r = await shareDataFile();
        if (r === 'downloaded') toast('File tersimpan di folder Download. Kirim lewat WhatsApp.');
      } })),

    h('section', { class: 'danger-zone' },
      button('Reset progres belajar', { kind: 'ghost', onClick: async () => {
        if (!(await confirmSheet('Hapus semua progres, bintang, dan folder Ulas Lagi di HP ini?', { okLabel: 'Ya, reset' }))) return;
        ['progress', 'stats', 'review', 'tests', 'surveysDone', 'pretestDismissed'].forEach((k) => store.set(k, undefined));
        toast('Progres direset');
        go('/');
      } }),
      button('Ganti nama', { kind: 'ghost', onClick: async () => {
        if (!(await confirmSheet('Keluar dan masuk dengan nama lain? Progres di HP ini akan dihapus.', { okLabel: 'Ya, ganti' }))) return;
        const outbox = store.get('outbox', []);
        const archive = store.get('archive', []);
        store.clearAll();
        store.set('outbox', outbox); // data yang belum terkirim tetap dikirim
        store.set('archive', archive); // salinan data penelitian tetap ada untuk file data
        go('/welcome');
      } })),
    versionLine);
  // Kode pembaruan = nama cache service worker (berubah tiap rilis), untuk memastikan HP sudah versi terbaru.
  if ('caches' in window) {
    caches.keys()
      .then((keys) => {
        const build = keys.find((k) => k.startsWith('lb-'));
        if (build) versionLine.textContent = `Metika v${window.__APP_VERSION__} (${build.replace('lb-v', '')}) · Materi Barisan Aritmetika kelas VIII`;
      })
      .catch(() => {});
  }
  return off;
}
