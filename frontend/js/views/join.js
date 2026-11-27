import { h, button, icon, feedback, choiceList } from '../ui.js';
import { go } from '../router.js';
import * as store from '../store.js';
import { anonId, guestId, normalizeName } from '../engine/anon.js';
import { withGroup } from '../group.js';
import { queueParticipant, logEvent, sync } from '../api.js';

export function render(root) {
  const code = h('input', { id: 'student-name', class: 'text-input', autocomplete: 'off', maxlength: '40', placeholder: 'contoh: Tasya Kirana', autocapitalize: 'words' });
  const no = h('input', { id: 'student-no', class: 'text-input', inputmode: 'numeric', autocomplete: 'off', maxlength: '3', placeholder: 'contoh: 10' });
  const GROUPS = ['ai', 'guru'];
  let group = null;
  const { list: groupList, buttons: groupBtns } = choiceList(['Belajar dengan Pip (AI)', 'Belajar dengan guru'], {
    name: 'Cara belajar',
    onPick: (i) => {
      group = GROUPS[i];
      groupBtns.forEach((b, j) => { b.setAttribute('aria-checked', String(i === j)); b.classList.toggle('is-picked', i === j); });
    },
  });
  const fb = h('div', {});

  function save(profile) {
    store.setProfile(profile);
    queueParticipant(profile);
    logEvent('app_open', { payload: { first: true } });
    sync();
    go('/');
  }

  const form = h('form', {
    class: 'card join-card',
    onSubmit: (e) => {
      e.preventDefault();
      const c = normalizeName(code.value);
      const n = no.value.trim();
      if (!c || !/^\d{1,3}$/.test(n)) {
        fb.replaceChildren(feedback('hint', 'Isi nama dan nomor absen (angka).'));
        return;
      }
      if (!group) {
        fb.replaceChildren(feedback('hint', 'Pilih cara belajarmu dulu, ya.'));
        return;
      }
      save(withGroup({ anonId: anonId(c, n), name: c, studentNo: n, joinedAt: new Date().toISOString(), guest: false }, group));
    },
  },
  h('label', { for: 'student-name', class: 'field-label' }, 'Nama'),
  code,
  h('label', { for: 'student-no', class: 'field-label' }, 'Nomor absen'),
  no,
  h('p', { class: 'field-label', id: 'group-label' }, 'Cara belajar (tanya gurumu)'),
  groupList,
  fb,
  button('Masuk', { type: 'submit' }),
  h('p', { class: 'muted small' }, icon('check', { size: 16 }), ' Namamu hanya tersimpan di perangkat ini.'));

  root.classList.add('join');
  root.append(
    h('h1', {}, 'Halo! 👋'),
    h('p', { class: 'muted' }, 'Ayo isi nama dan nomor absenmu!'),
    form,
    h('button', {
      type: 'button', class: 'link-btn',
      onClick: () => save({ anonId: guestId(), classCode: 'TAMU', studentNo: '-', joinedAt: new Date().toISOString(), guest: true }),
    }, 'Masuk sebagai tamu'));
  code.focus();
}
