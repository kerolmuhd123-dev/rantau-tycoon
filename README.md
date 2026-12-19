# Rantau Tycoon: Kongsi 100 Hari

> **Tekinfo Hackathon 2026 — HMJ Tekinfo Politeknik Negeri Padang (Kategori: Game Development)**  
> **Live Demo:** https://rantau-tycoon.vercel.app/

## 1. Deskripsi Produk
**Rantau Tycoon: Kongsi 100 Hari** adalah web game simulasi strategi & literasi budaya 2D berbasis **Hybrid Phaser 3 + Next.js + Google Gemini AI**. Pemain berperan sebagai anak muda Minangkabau yang merantau membuka Rumah Makan Padang dan menjalankannya hingga hari tutup buku **Siklus 100 Hari (*Sistem Mato*)**.

Fitur utama:
- **Kanvas 2D Interaktif (Phaser 3):** Interior *Lapau*, etalase piring 5 lauk Padang dinamis, gerak pelanggan & *Palung*, antrean pembayaran kasir dengan animasi koin & bantuan kasir (`E`), sistem renovasi/upgrade *Lapau*, siklus waktu Pagi–Malam, serta audio bernuansa Minang.
- **Pelestarian *Sistem Mato* 100 Hari:** Kalkulasi deterministik Laba Kotor, Zakat Usaha 2,5% (*Adat Basandi Syarak*), bagi hasil Pemodal : Pengelola (50:50 / 55:45), bobot *Mato*, pencatatan *panjar*, dan kartu perayaan Tutup Buku.
- **Literasi *Kato Nan Ampek* & *Buku Tambo* (12 Kartu):** Interaksi 1-to-1 keempat kaidah tutur (*Mandaki, Mandata, Manurun, Malereang*) dengan 4 arketipe pelanggan, tutorial interaktif 4 langkah (*Cara Main*), intro *Pulang ka Lapau*, serta koleksi 12 kartu pengetahuan kuliner & adat.
- **2 Mode Bermain:** *Mode Penuh* (10 babak = 100 hari) dan *Mode Demo Juri* (3 babak cepat = 100 hari, ~4 menit).

## 2. Teknologi dan Tools
- **Game Engine 2D:** Phaser 3 (`^3.90.0`, HTML5 Canvas `960×540`, `Phaser.Scale.FIT`, *typed EventBus*)
- **Web Framework & UI:** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide Icons
- **State & Validasi:** Zustand (`localStorage` auto-save berversi), Zod v4
- **Kecerdasan Buatan (AI):** Google Gemini API (`@google/genai`, default `gemini-2.5-flash`) dengan *Structured JSON Output* & *Cultural Grounding* (`data/minang-lore.json`)
- **Testing & Deployment:** Vitest, Testing Library, Vercel

## 3. Petunjuk Instalasi dan Konfigurasi (*Environment Variables*)
1. Pastikan **Node.js v20+** (disarankan v22/v24) sudah terpasang.
2. Clone repository dan pasang dependensi:
   ```bash
   git clone https://github.com/kerolmuhd123-dev/rantau-tycoon.git
   cd rantau-tycoon
   npm ci
   ```
3. Salin `.env.example` menjadi `.env.local` dan isi API Key Google Gemini:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```
   *(Catatan: `GEMINI_API_KEY` hanya dibaca di sisi server Next.js Route Handlers.)*

## 4. Petunjuk Menjalankan Produk
- **Mode Pengembangan (lokal):**
  ```bash
  npm run dev
  ```
  Buka `http://localhost:3000` di browser.
- **Menjalankan Unit & Integration Test:**
  ```bash
  npm test
  ```
- **Build Produksi:**
  ```bash
  npm run build
  npm start
  ```

## 5. Penjelasan Singkat Implementasi AI
Seluruh kalkulasi uang, HPP, Zakat 2,5%, *panjar*, dan *Sistem Mato* dijalankan 100% deterministik di TypeScript agar bebas kesalahan hitung, sementara **Google Gemini API (`gemini-2.5-flash`)** menggerakkan 4 endpoint AI di inti *gameplay* dengan *grounding* `data/minang-lore.json`, validasi & *clamping* **Zod v4**, timeout `10 detik`, dan *graceful fallback* transparan (`isFallback: true`):
1. **Dialog Pembuka Dinamis Bahasa Minang (`POST /api/ai/dialogue-opening`):** Membuat sapaan pembuka NPC dan 3 saran cepat secara dinamis saat *"Buka Lapau!"* sesuai arketipe pelanggan, menu, dan kondisi babak.
2. **Evaluator *Kato Nan Ampek* & *Content-First* (`POST /api/ai/dialogue`):** Menilai jawaban bebas dan pilihan gaya tutur pemain terhadap keempat kaidah *Kato Nan Ampek*, kesopanan isi pesan, serta pengetahuan kuliner Minang secara *real-time*, lalu mengembalikan reaksi NPC, skor budaya, dan kartu *Buku Tambo* yang terbuka.
3. **Dynamic Event Director & Penilaian Reputasi *Buah Bibir* (`POST /api/ai/event`):** Membaca *game state* terkini (kas, reputasi, moral tim, bahan termahal, lauk tersisa) untuk menghasilkan dilema khas perantauan dengan 3 kartu keputusan sekaligus menilai sentimen *Buah Bibir* yang memengaruhi ramai/sepinya arus pelanggan di Phaser pada babak berikutnya.
4. **AI Mentor *Mamak* (`POST /api/ai/evaluate`):** Menganalisis seluruh riwayat keputusan pemain selama 100 hari untuk menghasilkan rapor kepemimpinan, gelar *Saudagar*, dan *petatah-petitih* Minangkabau yang relevan.

*(Atribusi lengkap pihak ketiga tercatat di `docs/CREDITS.md`, dan bukti pengujian otomatis tercatat di `docs/TEST_REPORT.md`.)*
