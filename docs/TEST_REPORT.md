# Laporan Pengujian — Rantau Tycoon: Kongsi 100 Hari

> Bukti hasil pengembangan & pengujian otomatis (**Tekinfo Hackathon 2026 — Pasal 18 #6**).  
> Tanggal eksekusi: **19 Desember 2026** | Branch: `main` (setelah integrasi penuh Role 1–4 + fitur Dialog Pembuka Dinamis AI Bahasa Minangkabau & Evaluasi *Content-First*).

---

## 1. Ringkasan Gerbang Verifikasi (100% Lulus)

| Gerbang Verifikasi | Perintah | Status | Ringkasan Hasil |
| :--- | :--- | :--- | :--- |
| **Unit & Integration Tests** | `npm test` (`vitest run`) | **PASS** (exit `0`) | **12 / 12** file test lulus (**141 / 141** test cases passed, 0 failed) |
| **TypeScript Strict Check** | `npx tsc --noEmit` | **PASS** (exit `0`) | 0 error tipe di seluruh codebase (`strict: true`) |
| **ESLint (Next 16 + TS)** | `npm run lint` (`eslint`) | **PASS** (exit `0`) | 0 error, 0 warning |
| **Production Build & SSR Check** | `npm run build` (`next build`) | **PASS** (exit `0`) | Next.js 16.5.2 (Turbopack) kompilasi sukses (`3.4s`), TypeScript lulus, prerender statis `/` (`○`) bebas `window is not defined`, 4 Route Handler AI (`ƒ`) siap pakai |

---

## 2. Rincian Hasil Unit & Integration Test (`vitest run`)

| No | File Pengujian | Jumlah Tes | Status | Cakupan Utama |
| :-: | :--- | :-: | :-: | :--- |
| 1 | `tests/data/datasets.test.ts` | 2 | PASS | Integritas 12 kartu `data/minang-lore.json` (5 kuliner, 4 kato, 3 mato) & pemetaan 1-to-1 *Kato Nan Ampek* di 12 skenario `data/scenarios.json` |
| 2 | `tests/lib/schemas.test.ts` | 33 | PASS | Validasi & clamping Zod v4 untuk `/api/ai/dialogue`, `/api/ai/dialogue-opening`, `/api/ai/event`, `/api/ai/evaluate`, konversi JSON Schema Gemini, invarian *panjar*, serta total bobot 4 karyawan = `16,0` Mato |
| 3 | `tests/lib/mato-calc.test.ts` | 7 | PASS | **Review Focus #1:** Laba positif 50:50 & simulasi 55:45, Zakat `2,5%`, laba kotor negatif/nol di-clamp ke `0`, dan *over-panjar* menandai `hasRemainingPanjarDebt: true` |
| 4 | `tests/lib/game-engine.test.ts` | 18 | PASS | **Review Focus #2:** Validasi modal kerja 1 hari + simulasi *rolling daily* 33 hari Mode Demo tanpa bangkrut babak 1, pengaruh `teamMorale` (`+5%` / `-15%`), dan pemisahan *panjar* dari `grossProfit` |
| 5 | `tests/lib/store.test.ts` | 11 | PASS | **Review Focus #5:** State Zustand, auto-save `localStorage` berversi (`SAVE_VERSION = 1`), *early game over*, dan pemulihan otomatis dari JSON korup / versi lama |
| 6 | `tests/lib/gemini.test.ts` | 8 | PASS | Klien `@google/genai`, *Structured JSON Output*, dan mekanisme timeout `10_000 ms` |
| 7 | `tests/api/ai-routes.test.ts` | 35 | PASS | **Review Focus #3:** 4 endpoint AI (`/api/ai/dialogue`, `/api/ai/dialogue-opening`, `/api/ai/event`, `/api/ai/evaluate`) — live `isFallback: false`, evaluasi ketat *content-first* (`playerTone` sebelum `npcReply`), konsistensi `keliru` ↔ `upset`, Bahasa Minangkabau untuk sapaan & balasan NPC, deteksi pesan kasar/tidak sopan Indonesia/Minang (termasuk sapaan tak pantas ke Datuak/Sumando), batch prefetch pembuka dinamis, clamping delta out-of-bounds, dan fallback HTTP `200` (`isFallback: true`) pada 429/timeout/JSON rusak |
| 8 | `tests/game/event-bus.test.ts` | 10 | PASS | **Review Focus #4:** Kontrak `TypedEventBus` (5 Command React→Phaser & 3 Signal Phaser→React), unsubscribe bersih, `removeAllListeners`, dan replay payload terakhir |
| 9 | `tests/game/assets.test.ts` | 5 | PASS | Manifest seluruh tekstur, sprite, portrait, ikon, dan audio untuk `BootScene` & `LapauScene` |
| 10 | `tests/game/phaser-container.test.tsx` | 2 | PASS | **Review Focus #4:** React StrictMode double-mount hanya membuat 1 `Phaser.Game`, memancarkan `PHASER_TEARDOWN_EVENT`, dan memanggil `game.destroy(true)` pada unmount |
| 11 | `tests/setup/boilerplate.test.ts` | 6 | PASS | Versi Phaser 3 (`^3.90.0`), konfigurasi Next 16 & Vitest, keselarasan kontrak dokumen, dan verifikasi dimensi eksak 27 file aset PNG & WAV |
| 12 | `tests/setup/integration.test.tsx` | 4 | PASS | Integrasi penuh `src/app/page.tsx`, `layout.tsx`, & `globals.css`: palet *Warm Modern Minang*, alur utuh 3 babak **Mode Demo Juri** (Hari 0 → Hari 100), prefetch batch `POST /api/ai/dialogue-opening` saat *"Buka Lapau!"*, penerusan `openingLine` dinamis ke evaluator, tampilan badge *"Tersinggung / Marah"* pada mood `upset`, verifikasi 4/4 arketipe *Kato Nan Ampek*, badge *"Mode Cadangan"*, toggle rasio `50:50` vs `55:45`, *Buku Tambo*, serta pemulihan `localStorage` korup & *Lanjutkan Permainan* |
| | **Total** | **141** | **100% PASS** | |

---

## 3. Verifikasi 5 *Review Focus* Kritis (Anti-Bug Demo)

1. **Laba Kotor Negatif/Nol & *Over-Panjar* (`mato-calc.test.ts`):** Terbukti ketika `grossProfit <= 0`, seluruh `zakatAmount`, `ownerShare`, `employeePool`, dan `valuePerMato` bernilai `0`; ketika `totalPanjar > grossEntitlement`, `netTakeHome` tetap negatif dengan `hasRemainingPanjarDebt: true`.
2. **Validasi Modal *Rolling Daily* Mode Demo 33 Hari (`game-engine.test.ts` & `integration.test.tsx`):** Rencana masak harian normal lolos validasi 1 hari (`dailyIngredientCost <= cash`), berputar bergulir 33/33/34 hari tepat hingga Hari ke-100, dan menghasilkan **Nilai 1 Mato** realistis di rentang `Rp 1 jt – Rp 5 jt` pada simulasi standar.
3. **Output AI Rusak / Di Luar Batas / 429 / Timeout + Evaluasi *Content-First* (`ai-routes.test.ts`):** Seluruh 4 endpoint AI merespons HTTP `200` dengan payload tervalidasi & di-clamp Zod, menampilkan badge UI **"Mode Cadangan"** saat `isFallback: true`, serta mengunci reaksi marah (`keliru` + `upset` + penalti reputasi tegas) atas balasan kasar/tidak sopan baik pada Live AI maupun *Mode Cadangan*.
4. **Phaser 3 SSR Safety & React StrictMode Cleanup (`phaser-container.test.tsx`, `event-bus.test.ts`, & `npm run build`):** `PhaserContainer` dimuat via `next/dynamic(..., { ssr: false })`, build produksi Next.js 16 prerender `/` tanpa error `window is not defined`, dan unmount selalu memanggil `game.destroy(true)` serta melepas listener `gameEventBus`.
5. **Pemulihan `localStorage` Korup / Versi Lama (`store.test.ts` & `integration.test.tsx`):** Payload rusak (`"{corrupted json"`) maupun `saveVersion` usang pulih bersih ke layar judul tanpa *runtime crash*, dan fitur *Lanjutkan Permainan* memulihkan progres lintas fase termasuk saat kembali ke Fase Siang beserta prefetch dialog pembuka dinamis.

---

## 4. Bukti Output Build Produksi (`next build`)

```text
▲ Next.js 16.5.2 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 77ms
✓ Compiled successfully in 3.4s
  Finished TypeScript in 9.0s ...
✓ Generating static pages using 7 workers (8/8) in 482ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/ai/dialogue
├ ƒ /api/ai/dialogue-opening
├ ƒ /api/ai/evaluate
└ ƒ /api/ai/event

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
