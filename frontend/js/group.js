// Kelompok belajar dipilih siswa saat masuk (bisa diubah di Profil):
//   'ai'   = belajar mandiri dengan AI (Tanya AI, maskot, Tanya Mediator, refleksi)
//   'guru' = belajar bersama guru: semua fitur AI disembunyikan agar perbandingan adil.
// Kelompok dikirim ke server sebagai class_code 'AI' / 'GURU' untuk analisis penelitian.
// Profil lama dengan kode kelas berakhiran "-AI" tetap dianggap kelompok AI.
import * as store from './store.js';

export const AI_SUFFIX = '-AI';
export const GROUP_CODE = { ai: 'AI', guru: 'GURU' };

export function isAiGroup(profile = store.getProfile()) {
  if (!profile || profile.guest) return false;
  if (profile.group) return profile.group === 'ai';
  const code = String(profile.classCode || '').toUpperCase();
  return code === GROUP_CODE.ai || code.endsWith(AI_SUFFIX);
}

/** Profil baru dengan kelompok terpilih. */
export function withGroup(profile, group) {
  return { ...profile, group, classCode: GROUP_CODE[group] };
}
