# GEMINI.md — Aturan Proyek Rantau Tycoon: Kongsi 100 Hari

Proyek ini adalah **Web Game 2D (Hybrid Phaser 3 + Next.js)** untuk **Tekinfo Hackathon 2026 (HMJ Tekinfo — Politeknik Negeri Padang)** kategori **Game Development**.

Keempat anggota tim menggunakan Google Antigravity di repository yang sama. **Setiap agen WAJIB mematuhi aturan di bawah ini.**

---

## 1. Sumber Kebenaran Bersama (Gunakan `@` Mention Saat Bekerja)
- Spesifikasi lengkap: `@docs/SPEC.md`
- Kontrak `EventBus` & API AI: `@docs/API_CONTRACT.md`
- Pembagian tugas & jadwal 24 jam: `@docs/TASKS.md`
- Rencana implementasi step-by-step: `@docs/superpowers/plans/2026-12-16-rantau-tycoon.md`
- Daftar aset & kredit atribusi: `@docs/ASSET_CHECKLIST.md` & `@docs/CREDITS.md`

---

## 2. Aturan Kritis Kompetisi (Pasal 12, 13, 14, 17, 19)
1. **DILARANG (Pasal 12B & 30):** Jangan menulis kode *core gameplay*, *Phaser scenes* (`src/game/**`), mesin ekonomi (`src/lib/game-engine.ts`, `src/lib/mato-calc.ts`), atau Route Handlers AI (`src/app/api/ai/**`) **sebelum *kick-off* 12 Desember 2026 pukul 10.00 WIB**.
2. **Commit Bertahap 24 Jam (Pasal 17):** Lakukan commit kecil dan jelas dari akun GitHub masing-masing selama lomba. **STOP commit sebelum *code freeze* 13 Desember pukul 10.00 WIB.**
3. **Atribusi (Pasal 14):** Setiap library, aset gambar/audio, atau sumber budaya baru wajib dicatat di `docs/CREDITS.md`.

---

## 3. Aturan Teknis Wajib (Anti-Bug Demo)
- **Stack:** Next.js 16 (App Router — baca `AGENTS.md` & `node_modules/next/dist/docs/` sebelum memakai API khusus Next 16), TypeScript strict, Tailwind CSS v4, shadcn/ui berbasis **`@base-ui/react`** (`base-nova`), **Phaser 3 (`^3.90.0`)**, Zustand, Google Gemini API (`@google/genai`, default `gemini-2.5-flash`), **Zod v4**, Vitest (`vitest.config.mts`), `localStorage` (tanpa database eksternal).
- **Catatan Penting Library (Anti-Error Kompilasi):**
  - **shadcn/ui (`@base-ui/react`, BUKAN Radix UI):** `<DialogTrigger>`, `<SheetTrigger>`, dan `<DialogClose>` memakai prop **`render={...}`**, **JANGAN** pakai `asChild`. `<Slider>` memakai `value` (`number | readonly number[]`) dan `onValueChange(value, eventDetails)`.
  - **Zod v4 (`^4.x`):** Gunakan `z.record(z.string(), schema)` (wajib 2 argumen), `err.issues` (bukan `err.errors`), dan `z.toJSONSchema()` bila diperlukan untuk Gemini `responseJsonSchema`.
  - **Phaser 3 (`^3.90.0`):** Gunakan API Phaser 3 standar (jangan pakai API breaking Phaser 4).
- **100% Deterministik untuk Uang (Anti-Goal #1):** Semua perhitungan kas, biaya bahan, HPP, margin, *food waste*, Zakat `2,5%`, potongan *panjar*, dan *Nilai 1 Mato* WAJIB dihitung oleh kode TypeScript (`src/lib/mato-calc.ts` & `src/lib/game-engine.ts`). **AI tidak pernah menghitung uang atau memutasi state secara tak terkendali.**
- **Akuntansi *Panjar* & *Rolling Daily*:**
  - *Panjar* memotong `cash` saat diberikan dan memotong `netTakeHome` karyawan di Hari ke-100, **TIDAK** mengurangi `grossProfit` maupun Zakat `2,5%`.
  - Validasi modal Fase Pagi hanya mengecek biaya bahan **1 hari** (`dailyIngredientCost <= cash`), lalu disimulasikan bergulir selama `daysPerRound` hari (`10` hari di Mode Penuh; `33/33/34` hari di Mode Demo Juri).
- **Pemetaan 1-to-1 *Kato Nan Ampek*:**
  - `datuak` → `mandaki`
  - `mahasiswa` → `mandata`
  - `adik_pelajar` → `manurun`
  - `sumando` → `malereang`
- **Keamanan Gemini API & Fallback:**
  - `GEMINI_API_KEY` hanya boleh dibaca di sisi server (`src/app/api/**` / `src/lib/ai/**`). Jangan pernah pakai prefix `NEXT_PUBLIC_`.
  - Semua panggilan Gemini wajib pakai timeout `10_000 ms`, validasi + *clamping* Zod, serta *graceful fallback* dengan `isFallback: true` dan badge UI *"Mode Cadangan"*.
- **Phaser 3 SSR Safety:**
  - Jangan pernah mengimpor `phaser` di Server Component. Semua kode Phaser dibungkus di `src/components/game/PhaserContainer.tsx` (`'use client'`) dan dimuat via `next/dynamic(..., { ssr: false })`.
  - Cleanup wajib memanggil `game.destroy(true)` dan melepas semua listener `gameEventBus` agar aman dari React StrictMode double-mount.
- **Visual & Estetika:** Palet *Warm Modern Minang* — latar `#FAF8F5`, permukaan `#FFFFFF`, teks `#1C1917` / `#57534E`, primer Marun `#8B1E1E`, aksen Emas Songket `#C89B3C`, gunakan kelas `tabular-nums` pada seluruh angka Rupiah & persen.

---

## 4. Batas Folder Kerja 4 Role (Anti Merge Conflict)
Kontrak bersama yang dikunci pada **Jam 0–2 di branch `main`** sebelum 4 tim memisah branch: `src/lib/types.ts`, `src/lib/constants.ts`, `src/lib/schemas.ts`, dan `tests/lib/schemas.test.ts`.
Setelah itu, jangan mengedit file di luar area Role kamu tanpa koordinasi tim:

| Role | PIC | Branch | Folder Milik Sendiri |
| :--- | :--- | :--- | :--- |
| **Role 1 — Phaser 3 Scene & Audio** | **Adit** | `feat/role1-phaser-scene` | `src/game/**`, `src/components/game/PhaserContainer.tsx`, `tests/game/**` |
| **Role 2 — React HUD, UI Fase & Tambo** | **Rutje** | `feat/role2-ui-hud` | `src/components/hud/**`, `src/components/phases/**`, `src/components/lore/**` |
| **Role 3 — Game Engine & AI Engineer** | **Rafi** | `feat/role3-engine-ai` | `src/lib/mato-calc.ts`, `src/lib/game-engine.ts`, `src/lib/store.ts`, `src/lib/ai/**`, `src/app/api/ai/**`, `tests/lib/**` *(selain `schemas.test.ts`)*, `tests/api/**` |
| **Role 4 — Integrasi, QA & Submission** | **Khairul** | `feat/role4-qa-docs` + `main` | `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/components/ui/**`, `data/**`, `docs/**`, `GEMINI.md`, `CLAUDE.md`, `README.md`, `tests/data/**`, `tests/setup/**` |

---

## 5. Perintah Verifikasi Wajib Sebelum Commit
Di PowerShell Windows (gunakan `npm.cmd` / `npx.cmd` bila ExecutionPolicy memblokir `.ps1`):
- Unit test: `npm.cmd test` (atau `npx.cmd vitest run`)
- Typecheck: `npx.cmd tsc --noEmit`
- Build produksi (cek SSR Phaser): `npm.cmd run build`
