# Laporan Pengujian — Rantau Tycoon: Kongsi 100 Hari

> Bukti hasil pengembangan & pengujian otomatis (**Tekinfo Hackathon 2026 — Pasal 18 #6**).  
> Tanggal eksekusi: **20 Desember 2026** | Branch: `main` (pasca integrasi penuh Role 1–4, Dialog Pembuka Dinamis AI Bahasa Minangkabau, Evaluasi *Content-First*, AI Penilaian Reputasi *Buah Bibir*, UI Seru Tahap 1–5, Upgrade Lapau, serta Antrean Kasir & Bantu Kasir `E` di Phaser 3).  
> Live Demo: https://rantau-tycoon.vercel.app/

---

## 1. Ringkasan Gerbang Verifikasi (100% Lulus)

| Gerbang Verifikasi | Perintah | Status | Ringkasan Hasil |
| :--- | :--- | :--- | :--- |
| **Unit & Integration Tests** | `npm test` (`vitest run`) | **PASS** (exit `0`) | **28 / 28** file test lulus (**295 / 295** test cases passed, 0 failed) |
| **TypeScript Strict Check** | `npx tsc --noEmit` | **PASS** (exit `0`) | 0 error tipe di seluruh codebase (`strict: true`) |
| **ESLint (Next 16 + TS)** | `npm run lint` (`eslint`) | **PASS** (exit `0`) | 0 error, 0 warning |
| **Production Build & SSR Check** | `npm run build` (`next build`) | **PASS** (exit `0`) | Next.js 16.5.2 (Turbopack) kompilasi sukses (`3.0s`), TypeScript lulus (`8.3s`), prerender statis `/` (`○`) bebas `window is not defined`, 5 Route Handler (`ƒ`) siap pakai |

---

## 2. Rincian Hasil Unit & Integration Test (`vitest run`)

| No | File Pengujian | Jumlah Tes | Status | Cakupan Utama |
| :-: | :--- | :-: | :-: | :--- |
| 1 | `tests/data/datasets.test.ts` | 2 | PASS | Integritas 12 kartu `data/minang-lore.json` & pemetaan 1-to-1 *Kato Nan Ampek* di `data/scenarios.json` |
| 2 | `tests/lib/schemas.test.ts` | 33 | PASS | Validasi & clamping Zod v4 untuk 4 endpoint AI, konversi JSON Schema Gemini, invarian *panjar*, & total `16,0` Mato |
| 3 | `tests/lib/mato-calc.test.ts` | 7 | PASS | **Review Focus #1:** Laba positif 50:50 & simulasi 55:45, Zakat `2,5%`, laba kotor ≤ 0 di-clamp ke `0`, & flag *over-panjar* |
| 4 | `tests/lib/game-engine.test.ts` | 20 | PASS | **Review Focus #2:** Validasi modal 1 hari + simulasi *rolling daily* 33 hari Mode Demo, modifier `teamMorale`, trafik reputasi, & pemisahan *panjar* dari `grossProfit` |
| 5 | `tests/lib/store.test.ts` | 11 | PASS | **Review Focus #5:** State Zustand, auto-save `localStorage` berversi (`SAVE_VERSION = 1`), *early game over*, & pemulihan JSON korup/usang |
| 6 | `tests/lib/store-upgrades.test.ts` | 13 | PASS | Pembelian & persistensi level upgrade *Lapau* di store |
| 7 | `tests/lib/upgrades.test.ts` | 13 | PASS | Definisi katalog upgrade, level maksimum, & perhitungan efek kapasitas/layanan |
| 8 | `tests/lib/upgrade-economy.test.ts` | 7 | PASS | Dampak ekonomi upgrade terhadap batas porsi, efisiensi, & biaya |
| 9 | `tests/lib/settings.test.ts` | 8 | PASS | Pengaturan audio, kecepatan teks mengetik, & persistensi preferensi pemain |
| 10 | `tests/lib/gemini.test.ts` | 8 | PASS | Klien `@google/genai`, *Structured JSON Output*, & timeout `10_000 ms` |
| 11 | `tests/api/ai-routes.test.ts` | 36 | PASS | **Review Focus #3:** 4 endpoint AI (`/api/ai/dialogue`, `/api/ai/dialogue-opening`, `/api/ai/event`, `/api/ai/evaluate`) — live `isFallback: false`, evaluasi *content-first*, *reputation assessment*, clamping delta, & fallback HTTP `200` (`isFallback: true`) pada 429/timeout/JSON rusak |
| 12 | `tests/game/event-bus.test.ts` | 10 | PASS | **Review Focus #4:** Kontrak `TypedEventBus`, unsubscribe bersih, `removeAllListeners`, & replay payload terakhir |
| 13 | `tests/game/assets.test.ts` | 5 | PASS | Manifest tekstur, sprite, portrait, ikon, & audio untuk `BootScene` & `LapauScene` |
| 14 | `tests/game/phaser-container.test.tsx` | 2 | PASS | **Review Focus #4:** React StrictMode double-mount aman & memanggil `game.destroy(true)` pada unmount |
| 15 | `tests/game/growtopia-movement.test.ts` | 11 | PASS | Logika pergerakan karakter & interaksi di kanvas Phaser |
| 16 | `tests/game/upgrade-visuals.test.ts` | 6 | PASS | Pembaruan visual *Lapau* sesuai level upgrade |
| 17 | `tests/game/renovation-logic.test.ts` | 4 | PASS | Logika efek renovasi & transisi visual di `LapauScene` |
| 18 | `tests/components/lobby.test.tsx` | 11 | PASS | Layar Lobby, menu utama, dialog *Cara Main* & *Kredit*, serta pengaturan & konfirmasi hapus save |
| 19 | `tests/components/intro-logic.test.ts` | 13 | PASS | Logika pemutaran intro *Pulang ka Lapau* (penuh pertama kali, singkat berikutnya) |
| 20 | `tests/components/intro-transition.test.tsx` | 13 | PASS | Komponen dialog transisi Rumah Gadang & pepatah (aksesibel + tombol lewati) |
| 21 | `tests/components/howto-tour.test.tsx` | 8 | PASS | Tutorial interaktif 4 langkah (latihan porsi, kuis Kato, kartu keputusan, & Mato) |
| 22 | `tests/components/morning-market.test.tsx` | 14 | PASS | Modal Pasar Pagi: 4 lapak harga, ramalan keramaian, stepper porsi + bonus Dapur, meter modal, & petunjuk reputasi |
| 23 | `tests/components/dialogue-fun.test.tsx` | 8 | PASS | Kartu arah *Kato Nan Ampek*, efek teks mengetik, & reaksi emoji/koin di `DialogueModal` |
| 24 | `tests/components/evening-cards.test.tsx` | 3 | PASS | Kartu keputusan Event Sore (angka tersembunyi + panah arah efek + animasi balik) |
| 25 | `tests/components/settlement-report.test.tsx` | 9 | PASS | Kartu perayaan Tutup Buku, bintang peringkat, kriteria, nilai akhir, & piring laba |
| 26 | `tests/components/upgrade-sheet.test.tsx` | 8 | PASS | Panel Upgrade *Lapau*: tampilan level, efek berikutnya, harga, & saldo kas |
| 27 | `tests/setup/boilerplate.test.ts` | 6 | PASS | Versi Phaser `^3.90.0`, konfigurasi Next 16 & Vitest, keselarasan kontrak, & dimensi eksak 27 file aset PNG & WAV |
| 28 | `tests/setup/integration.test.tsx` | 6 | PASS | Integrasi penuh `page.tsx`, `layout.tsx`, & `globals.css`: siklus 3 babak **Mode Demo Juri** (Lobby → Hari ke-100), prefetch `/api/ai/dialogue-opening`, mood `upset`, intro *Pulang ka Lapau*, skala gelombang pelanggan dari AI *Buah Bibir*, & pemulihan `localStorage` |
| | **Total** | **295** | **100% PASS** | |

---

## 3. Verifikasi 5 *Review Focus* Kritis (Anti-Bug Demo)

1. **Laba Kotor Negatif/Nol & *Over-Panjar* (`mato-calc.test.ts`):** Terbukti saat `grossProfit <= 0`, seluruh `zakatAmount`, `ownerShare`, `employeePool`, dan `valuePerMato` bernilai `0`; saat `totalPanjar > grossEntitlement`, `netTakeHome` tetap negatif dengan `hasRemainingPanjarDebt: true`.
2. **Validasi Modal *Rolling Daily* Mode Demo 33 Hari (`game-engine.test.ts` & `integration.test.tsx`):** Rencana masak harian normal lolos validasi 1 hari (`dailyIngredientCost <= cash`), berputar bergulir 33/33/34 hari tepat hingga Hari ke-100, dan menghasilkan **Nilai 1 Mato** realistis pada simulasi standar.
3. **Output AI Rusak / Di Luar Batas / 429 / Timeout + Evaluasi *Content-First* (`ai-routes.test.ts`):** Seluruh 4 endpoint AI merespons HTTP `200` dengan payload tervalidasi & di-clamp Zod, menampilkan badge UI **"Mode Cadangan"** saat `isFallback: true`, serta mengunci reaksi tegas atas balasan tidak sopan baik di Live AI maupun *Mode Cadangan*.
4. **Phaser 3 SSR Safety & React StrictMode Cleanup (`phaser-container.test.tsx`, `event-bus.test.ts`, & `npm run build`):** `PhaserContainer` dimuat via `next/dynamic(..., { ssr: false })`, build produksi prerender `/` tanpa error `window is not defined`, dan unmount memanggil `game.destroy(true)` serta melepas listener `gameEventBus`.
5. **Pemulihan `localStorage` Korup / Versi Lama (`store.test.ts` & `integration.test.tsx`):** Payload rusak maupun `saveVersion` usang pulih bersih ke layar judul tanpa *runtime crash*.

---

## 4. Bukti Output Build Produksi (`next build`)

```text
▲ Next.js 16.5.2 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 102ms
✓ Compiled successfully in 3.0s
  Finished TypeScript in 8.3s ...
✓ Generating static pages using 7 workers (8/8) in 572ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/ai/dialogue
├ ƒ /api/ai/dialogue-opening
├ ƒ /api/ai/evaluate
├ ƒ /api/ai/event
└ ƒ /api/upgrades/overrides

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
