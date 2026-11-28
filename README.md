# Metika — Aplikasi Belajar Barisan Aritmetika (SMP Kelas VIII)

Aplikasi web progresif (**PWA**) untuk materi **Barisan Aritmetika (pola, beda, suku ke-n)**. Aplikasi ini dirancang dengan **Cognitive Load Theory** (mengelola beban intrinsik, menekan beban ekstrinsik, mendorong beban germane) dan bertujuan **menumbuhkan literasi matematika** siswa.

- Berjalan di **browser** (HP dan laptop) dan **bisa di-install ke layar utama Android** tanpa Play Store/App Store.
- Tetap bisa dipakai **offline** setelah dibuka pertama kali.
- Teknologi: **Python (FastAPI)** untuk backend dan **JavaScript (vanilla, ES Modules)** untuk frontend.

## Peta Dokumen Perencanaan

| File | Isi |
|---|---|
| [PRD.md](PRD.md) | Product Requirements Document: tujuan, pengguna, fitur, kebutuhan non-fungsional |
| [CLAUDE.md](CLAUDE.md) | Panduan kerja untuk Claude Code / developer saat membangun aplikasi |
| [docs/01-analisis-kebutuhan.md](docs/01-analisis-kebutuhan.md) | Ringkasan wawancara S01 → temuan → keputusan fitur (traceability) |
| [docs/02-desain-pembelajaran.md](docs/02-desain-pembelajaran.md) | Strategi pedagogis: CLT, literasi matematika (PISA), alur belajar, hint, umpan balik |
| [docs/03-konten-materi.md](docs/03-konten-materi.md) | Storyboard isi modul, contoh soal, bank soal, miskonsepsi |
| [docs/04-design-system.md](docs/04-design-system.md) | Palet warna, tipografi, komponen UI, layar-layar utama |
| [docs/05-arsitektur-teknis.md](docs/05-arsitektur-teknis.md) | Stack, struktur folder, API, model data, PWA/offline, deployment |
| [docs/06-roadmap.md](docs/06-roadmap.md) | Tahapan ADDIE, milestone pengembangan, checklist |
| [docs/07-rencana-evaluasi.md](docs/07-rencana-evaluasi.md) | Uji fitur, validasi ahli, angket beban kognitif, pretest–posttest |
| [docs/08-model-rmt.md](docs/08-model-rmt.md) | Ringkasan model Rigorous Mathematical Thinking (RMT) dan penerapannya, termasuk Mediator AI DeepSeek |

## Status

Analysis ✅ · Design ✅ · **Development ✅ (MVP v1.0)**. Berikutnya: validasi ahli dan uji coba (lihat [docs/06-roadmap.md](docs/06-roadmap.md)).

## Menjalankan di Laptop

```bash
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

- Buka **http://localhost:8000** di laptop.
- Di HP (Wi-Fi yang sama): buka **http://IP-LAPTOP:8000** (cek IP dengan `ipconfig`). Mode offline dan tombol "Pasang aplikasi" hanya aktif lewat HTTPS atau localhost, jadi untuk install di HP pakai link hasil deploy.
- Aktifkan **Mediator RMT (AI DeepSeek)**: salin `.env.example` menjadi `.env`, isi `DEEPSEEK_API_KEY=sk-...`, lalu jalankan ulang server. Cek `http://localhost:8000/api/health` → `"ai": true`. Cara mendapatkan key: [docs/08-model-rmt.md](docs/08-model-rmt.md#b3--cara-mendapatkan-dan-memasang-api-key-deepseek). Versi satu file HTML tidak memakai AI.
- **Dua kelompok:** saat masuk siswa memilih **Belajar dengan AI** (menu Tanya AI, maskot, Mediator) atau **Belajar dengan guru** (tanpa fitur AI). Bisa diubah di Profil.
- Aktifkan ekspor data: set env `ADMIN_TOKEN`, lalu `GET /api/admin/export.csv?table=events` dengan header `Authorization: Bearer <token>`.

## Satu File HTML (tanpa server, tanpa internet)

```bash
python scripts/build_single_html.py   # menghasilkan dist/metika.html (± 350 KB)
```

- Klik dua kali `dist/metika.html` untuk membukanya di Chrome/Edge. File ini bisa dikirim lewat WhatsApp, Google Drive, atau flashdisk.
- Semua materi, latihan, game, dan kuis berjalan. Progres siswa tersimpan di browser masing-masing.
- Batasan: data penelitian **tidak** terkirim ke server, dan file ini tidak bisa di-"Instal" sebagai aplikasi. Untuk itu, pakai server lokal atau hasil deploy.
- Jalankan ulang perintah di atas setiap kali kode atau konten berubah.

## Deploy (link HTTPS permanen, gratis)

1. Push folder ini ke GitHub.
2. Buka render.com → **New + → Blueprint** → pilih repo. File [render.yaml](render.yaml) sudah disiapkan (ADMIN_TOKEN dibuat otomatis). Saat diminta, isi `DEEPSEEK_API_KEY` dengan key DeepSeek (sama dengan di `.env`).
3. Setelah selesai, buka `https://metika-xxxx.onrender.com` di Chrome Android → menu ⋮ → **Instal aplikasi**.

> Paket gratis Render menghapus database saat server restart. Ekspor CSV secara rutin selama masa uji coba.

### Alternatif gratis tanpa kartu: Vercel

1. Masuk ke vercel.com dengan akun GitHub → **Add New… → Project** → pilih repo ini → **Import**.
2. Sebelum Deploy, buka **Environment Variables**: tambah `DEEPSEEK_API_KEY` = key DeepSeek. Lalu **Deploy**.
3. Link aplikasi: `https://<nama-project>.vercel.app` (bisa di-install dari Chrome HP). Setiap push ke GitHub otomatis ter-deploy ulang.

Konfigurasi ada di [vercel.json](vercel.json), [.vercelignore](.vercelignore), dan [api/index.py](api/index.py). Database di Vercel ada di `/tmp` dan bisa hilang kapan saja, jadi data penelitian utama (tes, kuesioner) dikumpulkan di luar aplikasi.

### Hugging Face Spaces (Docker kini perlu akun PRO)

1. Daftar di huggingface.co → **New → Space**: nama `metika`, SDK **Docker** (Blank), hardware **CPU basic (free)**, **Public**.
2. Di Space: **Files → Add file → Create a new file**, buat `Dockerfile` dan `README.md` dengan isi dari [deploy/huggingface/](deploy/huggingface/). Space mengambil kode terbaru dari GitHub repo ini saat build.
3. **Settings → Variables and secrets → New secret**: `DEEPSEEK_API_KEY` = key DeepSeek.
4. Tunggu status **Running**. Link aplikasi: `https://<username>-metika.hf.space` (bisa di-install dari Chrome HP).
5. Setiap ada push baru ke GitHub: **Settings → Factory rebuild** agar Space memakai kode terbaru.

> Database Space gratis ada di `/tmp` dan hilang saat Space restart/tidur. Siswa tetap bisa memakai **Bagikan file data**.

## Pengujian

```bash
python scripts/validate_content.py   # validasi semua soal (9 template × 200 sampel acak)
pytest                               # 44 test backend + konten
node --test "frontend/tests/*.test.mjs"   # 10 test engine JS (generator, checker, miskonsepsi)
python scripts/analyze_results.py    # olah data uji coba (akurasi, miskonsepsi, beban, N-gain)
```

## Struktur Kode

| Folder | Isi |
|---|---|
| `content/` | Semua materi, template soal, kuis, tes, angket (JSON) — ubah konten di sini |
| `backend/app/` | FastAPI: API konten, penerimaan data penelitian, ekspor CSV, solver Python |
| `frontend/js/engine/` | Logika murni: parser ekspresi, generator soal, pemeriksa + miskonsepsi |
| `frontend/js/components/` | Kartu soal, kuis, ruang kerja soal cerita, visual pola, Kartu Rumus |
| `frontend/js/views/` | Satu file per layar |
| `scripts/` | Validasi konten, pembuat ikon, analisis hasil |
