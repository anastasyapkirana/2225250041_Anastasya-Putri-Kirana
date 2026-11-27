// Soal yang sedang tampil di layar, agar maskot bisa menawarkan "Bahas soal ini".
// Diisi oleh kartu soal (components/question.js). Tanpa DOM global lain.

let current = null; // { card: HTMLElement, get: () => konteks soal }

export function setActiveQuestion(card, get) {
  current = { card, get };
}

/** Konteks soal aktif, atau null bila kartunya sudah tidak tampil. */
export function activeQuestion() {
  if (!current || !current.card.isConnected) return null;
  return current.get();
}
