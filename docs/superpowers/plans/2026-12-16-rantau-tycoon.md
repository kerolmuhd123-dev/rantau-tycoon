# Rantau Tycoon: Kongsi 100 Hari Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **CRITICAL LEGAL GATE (Tekinfo Hackathon 2026 — Pasal 12A vs 12B & Pasal 30):**
> - **Tahap A (Tasks 1–3)** hanya menyiapkan *boilerplate* kosong, konfigurasi tim, panduan aset, dan dataset referensi terbuka → **100% LEGAL dieksekusi sebelum *kick-off***.
> - **Tahap B (Tasks 4–11)** berisi *core gameplay*, *Phaser scenes*, kalkulator *Sistem Mato*, dan implementasi AI → **DILARANG dieksekusi sebelum *kick-off* (12 Desember 2026 pukul 10.00 WIB)**.

**Goal:** Membangun web game simulasi 2D **Rantau Tycoon: Kongsi 100 Hari** (Hybrid Phaser 3 + Next.js + Gemini AI) yang mengajarkan praktik ekonomi adat *Sistem Mato 100 Hari*, keempat kaidah tutur *Kato Nan Ampek*, dan filosofi kuliner Minangkabau dalam 24 jam oleh 4 orang menggunakan Google Antigravity.

**Architecture:** Aplikasi Next.js App Router (TypeScript + Tailwind + shadcn/ui) berperan sebagai host UI, pengelola state deterministik (`zustand` + `localStorage`), dan server proxy 3 endpoint AI Gemini (`@google/genai`). Kanvas 2D `960×540` dijalankan oleh **Phaser 3** (dimuat dinamis tanpa SSR) yang berkomunikasi dua arah dengan React melalui *typed EventBus*.

**Tech Stack:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Lucide Icons, Phaser 3, Zustand, Google Gemini API (`@google/genai`, default `gemini-2.5-flash`), Zod, Vitest, Vercel.

**Spec:** [docs/SPEC.md](../../SPEC.md)

## Global Constraints

- **Kategori & Batas H-1 (Pasal 4 & 9):** Kategori `Game Development`; Nama Produk `Rantau Tycoon: Kongsi 100 Hari` (≤ 60 char); Deskripsi Singkat ≤ 300 char.
- **Larangan Pra-Lomba (Pasal 12B & 30):** Nol kode *core logic*, *Phaser scenes*, dan integrasi AI sebelum 12 Desember 10.00 WIB.
- **100% Deterministik untuk Uang (Anti-Goal #1):** Seluruh hitungan kas, biaya bahan, HPP, *food waste*, Zakat `2.5%`, *panjar*, dan *Nilai 1 Mato* WAJIB dihitung oleh kode TypeScript (`mato-calc.ts` & `game-engine.ts`), tidak pernah diserahkan bebas ke AI.
- **Akuntansi *Panjar* & *Rolling Daily*:** *Panjar* memotong kas berjalan dan hak terima bersih karyawan di Hari ke-100, namun TIDAK mengurangi `grossProfit` maupun Zakat `2.5%`. Validasi modal Fase Pagi mengecek biaya bahan 1 hari (`dailyIngredientCost <= cash`), lalu disimulasikan bergulir selama `daysPerRound` hari (`10` hari di Mode Penuh; `33/34` hari di Mode Demo Juri).
- **Pemetaan 1-to-1 *Kato Nan Ampek*:** `datuak` → `mandaki`, `mahasiswa` → `mandata`, `adik_pelajar` → `manurun`, `sumando` → `malereang`.
- **AI Budget & Transparansi (Pasal 13 & 28):** Timeout ketat `10_000 ms` ke `process.env.GEMINI_MODEL || 'gemini-2.5-flash'`, seluruh delta divalidasi & di-clamp via Zod, dan fallback pada 429/5xx/timeout WAJIB menyertakan `isFallback: true` serta badge UI *"Mode Cadangan"*.
- **Phaser SSR Safety & Resolusi:** Seluruh import Phaser berada di balik `next/dynamic(..., { ssr: false })`; kanvas logis `960×540` dengan `Phaser.Scale.FIT` dan `autoCenter: CENTER_BOTH`, aman di proyektor `1280×720` / `1366×768`.
- **Commit & Berkas Wajib (Pasal 14, 16–19):** Repo GitHub **Publik** dengan riwayat commit bertahap selama 24 jam, `README.md` (5 bagian Pasal 17), `Dokumentasi_NamaTim.pdf` (7 judul Pasal 18), `Presentasi_NamaTim`, `SuratKeaslian_NamaTim.pdf`, dan berhenti commit pada *code freeze* **13 Desember 10.00 WIB**.

## Review Focus

1. **Laba Kotor Negatif / Nol & *Over-Panjar* di `calculateMatoSettlement` (Task 5):** Jika `grossProfit <= 0`, maka `zakatAmount`, `ownerShare`, `employeePool`, dan `valuePerMato` wajib `0` (tidak boleh negatif); jika `totalPanjar > grossEntitlement`, `netTakeHome` tetap bernilai negatif dengan `hasRemainingPanjarDebt: true`.
2. **Validasi Modal *Rolling Daily* di Mode Demo Juri 33 Hari (Task 5):** Rencana masak harian `Rp 1.200.000/hari` pada Mode Demo (`33 hari/babak`, kas awal `Rp 15.000.000`) wajib lolos validasi dan berputar harian positif tanpa error saldo kurang, sedangkan rencana harian melebihi kas (`> Rp 15.000.000/hari`) wajib ditolak.
3. **Output AI Rusak / Di Luar Batas / 429 / Timeout pada `/api/ai/*` (Task 7):** Jika Gemini mengembalikan `cashDelta: 999_999_999`, JSON rusak, HTTP 429, atau melewati timeout `10_000 ms`, endpoint wajib merespons HTTP `200` memakai fallback tervalidasi Zod dengan `isFallback: true` (tidak pernah melempar `500` saat demo).
4. **StrictMode Double-Mount & Cleanup Phaser 3 di Next.js (Task 8):** Mount–unmount–remount `PhaserContainer` wajib memanggil `game.destroy(true)` dan melepas semua listener `EventBus` agar tidak muncul kanvas ganda atau event `customer:select` ganda, serta aman dari SSR.
5. **Data `localStorage` Korup atau Versi Lama Saat Reload (Task 6):** JSON terpotong, field hilang, atau `saveVersion` usang di `localStorage` wajib pulih otomatis ke state awal yang bersih tanpa *runtime crash*.

---

## File Structure

### Tahap A — Pra-Lomba *(Legal Pasal 12A — Root: `C:\Users\asus\.gemini\antigravity\scratch\rantau-tycoon`)*
- `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.mts`, `.env.example`, `.gitignore` — Boilerplate kosong Next.js App Router + Tailwind + Vitest + dependensi terpasang (`phaser@^3.90.0`, `@google/genai`, `zod`, `zustand`, `lucide-react`).
- `GEMINI.md` — Aturan main otomatis untuk 4 Antigravity (stack, batas folder per Role, aturan deterministik vs AI, larangan Pasal 12B).
- `docs/SPEC.md` — Salinan dokumen desain final (`rantau-tycoon-design.md`).
- `docs/API_CONTRACT.md` — Kontrak lengkap `EventBus` & 3 endpoint AI (`/api/ai/dialogue`, `/api/ai/event`, `/api/ai/evaluate`).
- `docs/TASKS.md` — Papan pembagian tugas & jadwal 24 jam 4 Role.
- `docs/ASSET_CHECKLIST.md` — Daftar 26 file aset visual/audio pra-lomba beserta dimensi & penamaan persis.
- `docs/CREDITS.md` — Log atribusi aset, library, model AI, dan referensi budaya *(Pasal 14 & 18 #7)*.
- `README.md` — Template 5 bagian wajib *(Pasal 17 ayat 5)*.
- `data/minang-lore.json` — Dataset referensi terbuka **12 Kartu Tambo Literasi** + sumber.
- `data/scenarios.json` — Dataset **12 Skenario Pembuka NPC** (3 per arketipe *Kato Nan Ampek*) + 3 `quickReplies`.
- `tests/data/datasets.test.ts` — Tes integritas dataset JSON pra-lomba.

### Tahap B — Eksekusi 24 Jam *(Dimulai Saat Kick-Off 12 Des 10.00 WIB — Pasal 12B)*
- **Shared Kontrak (Jam 0–2, `main`):** `src/lib/types.ts`, `src/lib/constants.ts`, `src/lib/schemas.ts`, `tests/lib/schemas.test.ts`.
- **Role 3 (`feat/role3-engine-ai`):** `src/lib/mato-calc.ts`, `src/lib/game-engine.ts`, `src/lib/store.ts`, `src/lib/ai/gemini.ts`, `src/lib/ai/fallbacks.ts`, `src/app/api/ai/dialogue/route.ts`, `src/app/api/ai/event/route.ts`, `src/app/api/ai/evaluate/route.ts`, plus unit test di `tests/lib/*` & `tests/api/*`.
- **Role 1 (`feat/role1-phaser-scene`):** `src/game/event-bus.ts`, `src/game/config.ts`, `src/game/scenes/BootScene.ts`, `src/game/scenes/LapauScene.ts`, `src/components/game/PhaserContainer.tsx`, `tests/game/event-bus.test.ts`.
- **Role 2 (`feat/role2-ui-hud`):** `src/components/hud/TopHud.tsx`, `src/components/phases/TitleScreen.tsx`, `src/components/phases/MorningModal.tsx`, `src/components/phases/DialogueModal.tsx`, `src/components/phases/EveningEventModal.tsx`, `src/components/phases/SettlementModal.tsx`, `src/components/lore/TamboDrawer.tsx`.
- **Role 4 + Integrasi (`main`):** `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/components/ui/**`, `docs/TEST_REPORT.md`, `README.md` (finalisasi), `Dokumentasi_NamaTim.pdf`, `Presentasi_NamaTim`, `SuratKeaslian_NamaTim.pdf`, video cadangan ≤ 2 menit.

---

# TAHAP A — Persiapan Pra-Lomba *(100% Legal Menurut Pasal 12A)*

### Task 1: Boilerplate Kosong Next.js + Phaser 3 + Vitest *(Role 4)*

**Files:**
- Create: `C:\Users\asus\.gemini\antigravity\scratch\rantau-tycoon\package.json` (via `create-next-app` + install paket)
- Create: `C:\Users\asus\.gemini\antigravity\scratch\rantau-tycoon\vitest.config.ts`
- Create: `C:\Users\asus\.gemini\antigravity\scratch\rantau-tycoon\.env.example`
- Create: `C:\Users\asus\.gemini\antigravity\scratch\rantau-tycoon\public\assets\{bg,sprites,portraits,icons,audio}\.gitkeep`

**Interfaces:**
- Consumes: None
- Produces: Project Next.js App Router kosong dengan `phaser`, `@google/genai`, `zod`, `zustand`, `lucide-react`, Tailwind CSS, shadcn/ui, dan script `npm test` (`vitest run`). **TIDAK ada** kode gameplay, *Phaser scenes*, atau AI route handlers.

- [ ] **Step 1: Scaffold proyek Next.js kosong di `C:\Users\asus\.gemini\antigravity\scratch\rantau-tycoon`**
  Jalankan `npx create-next-app@latest rantau-tycoon --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"` di `C:\Users\asus\.gemini\antigravity\scratch`, lalu install dependensi inti: `npm install phaser @google/genai zod zustand lucide-react` dan dev dependency: `npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react`.

- [ ] **Step 2: Inisialisasi shadcn/ui dasar dan folder aset kosong**
  Jalankan `npx shadcn@latest init -d` dan tambahkan komponen dasar (`button`, `card`, `badge`, `dialog`, `sheet`, `slider`, `progress`, `tabs`). Buat direktori kosong `public/assets/bg`, `public/assets/sprites`, `public/assets/portraits`, `public/assets/icons`, `public/assets/audio` (masing-masing dengan `.gitkeep`).

- [ ] **Step 3: Konfigurasi `vitest.config.ts`, script test di `package.json`, dan `.env.example`**
  Tambahkan alias `@` → `./src` di `vitest.config.ts`, tambah `"test": "vitest run"` di `package.json`, dan tulis `.env.example` berisi:
  `GEMINI_API_KEY=` dan `GEMINI_MODEL=gemini-2.5-flash`.

- [ ] **Step 4: Verifikasi boilerplate kosong build & test tanpa error**
  Run: `npm run build` dan `npx vitest run --passWithNoTests`
  Expected: Build Next.js selesai dengan exit code `0`, Vitest selesai dengan exit code `0`, dan tidak ada file di `src/game/` atau `src/app/api/`.

- [ ] **Step 5: Commit boilerplate kosong**
  ```bash
  git init
  git add .
  git commit -m "chore: initialize empty Next.js + Phaser 3 + Gemini boilerplate (Pasal 12A)"
  ```

---

### Task 2: Paket Sinkronisasi 4 Antigravity & Dokumen Pra-Lomba *(Role 4)*

**Files:**
- Create: `GEMINI.md`
- Create: `docs/SPEC.md`
- Create: `docs/API_CONTRACT.md`
- Create: `docs/TASKS.md`
- Create: `docs/ASSET_CHECKLIST.md`
- Create: `docs/CREDITS.md`
- Create: `docs/superpowers/plans/2026-12-16-rantau-tycoon.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: `rantau-tycoon-design.md`, `rantau-tycoon-plan.md`
- Produces: Aturan otomatis `GEMINI.md` dan 6 file referensi bersama di `docs/` agar ke-4 Antigravity mematuhi batas folder Role 1–4, kontrak `EventBus`/API, dan kepatuhan Pasal 12–20.

- [ ] **Step 1: Tulis `GEMINI.md` di root repository**
  Muat secara ringkas (< 12 KB): tujuan proyek *Rantau Tycoon*, tech stack (Hybrid Phaser 3 + Next.js), aturan mutlak **Pasal 12B** (jangan buat kode inti sebelum kick-off), aturan **Deterministik vs AI**, peta batas folder Role 1–4, perintah `npm test` & `npm run build`, serta instruksi merujuk `@docs/SPEC.md` dan `@docs/API_CONTRACT.md`.

- [ ] **Step 2: Salin desain final ke `docs/SPEC.md` dan rencana ini ke `docs/superpowers/plans/2026-12-16-rantau-tycoon.md`**
  Pastikan isi identik dengan artefak yang disetujui user.

- [ ] **Step 3: Tulis `docs/API_CONTRACT.md`, `docs/TASKS.md`, `docs/ASSET_CHECKLIST.md`, dan `docs/CREDITS.md`**
  - `docs/API_CONTRACT.md`: tabel lengkap `EventBus` commands/signals & schema JSON request/response 3 endpoint AI (`/api/ai/dialogue`, `/api/ai/event`, `/api/ai/evaluate`).
  - `docs/TASKS.md`: checklist per Role 1–4 dan jadwal 24 jam (Jam 0–2, 2–10, 10–16, 16–21, 21–24) plus pengingat H-1 (11 Des ≤ 23.59 WIB) & Code Freeze (13 Des 10.00 WIB).
  - `docs/ASSET_CHECKLIST.md`: daftar eksak 26 file aset (`lapau-interior.png`, 7 sprite `64×64`, 5 portrait `128×128`, 9 ikon `48×48`, 5 audio `.mp3`) dengan kolom status & pembuat.
  - `docs/CREDITS.md`: tabel kosong siap isi untuk lisensi & atribusi seluruh aset, library, model Gemini, dan sumber budaya *(Pasal 14 & 18 #7)*.

- [ ] **Step 4: Siapkan kerangka `README.md` (5 bagian wajib Pasal 17 ayat 5)**
  Buat heading lengkap: `1. Deskripsi Produk`, `2. Teknologi dan Tools`, `3. Petunjuk Instalasi dan Konfigurasi (.env)`, `4. Petunjuk Menjalankan Produk`, `5. Penjelasan Implementasi AI` (bagian implementasi ditandai untuk dilengkapi saat 24 jam).

- [ ] **Step 5: Verifikasi kelengkapan file dokumentasi & Commit**
  Run: cek seluruh file eksis (`Test-Path GEMINI.md, docs/SPEC.md, docs/API_CONTRACT.md, docs/TASKS.md, docs/ASSET_CHECKLIST.md, docs/CREDITS.md, README.md`)
  Expected: semua `True`.
  ```bash
  git add GEMINI.md docs/ README.md
  git commit -m "docs: add 4-agent Antigravity rules, specs, API contract, and asset checklist"
  ```

---

### Task 3: Dataset Referensi Budaya & Skenario Pembuka NPC *(Role 4 — Legal Pasal 12A ayat 6)*

**Files:**
- Create: `data/minang-lore.json`
- Create: `data/scenarios.json`
- Test: `tests/data/datasets.test.ts`

**Interfaces:**
- Consumes: Pemetaan 5 lauk, 4 *Kato Nan Ampek*, 3 pilar *Sistem Mato*, dan 4 `CustomerArchetype` dari `docs/SPEC.md`.
- Produces:
  - `data/minang-lore.json`: Array tepat **12 objek** `{ id: string, category: 'kuliner' | 'kato' | 'mato', title: string, minangTerm: string, summary: string, culturalLesson: string, sourceRef: string }`.
  - `data/scenarios.json`: Array **12 objek** `{ id: string, archetype: 'datuak' | 'mahasiswa' | 'adik_pelajar' | 'sumando', expectedKatoStyle: 'mandaki' | 'mandata' | 'manurun' | 'malereang', dishId: 'rendang' | 'dendeng' | 'tunjang' | 'ayam_pop' | 'kakap', targetLoreId: string, openingLine: string, contextHint: string, quickReplies: [string, string, string] }`.

- [ ] **Step 1: Tulis test validasi integritas dataset di `tests/data/datasets.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import lore from '@/../data/minang-lore.json';
import scenarios from '@/../data/scenarios.json';

describe('Minangkabau open reference datasets', () => {
  it('contains exactly 12 unique lore cards covering kuliner (5), kato (4), and mato (3)', () => {
    expect(lore).toHaveLength(12);
    expect(new Set(lore.map((l) => l.id)).size).toBe(12);
    expect(lore.filter((l) => l.category === 'kuliner')).toHaveLength(5);
    expect(lore.filter((l) => l.category === 'kato')).toHaveLength(4);
    expect(lore.filter((l) => l.category === 'mato')).toHaveLength(3);
    for (const item of lore) {
      expect(item.sourceRef.trim().length).toBeGreaterThan(3);
    }
  });

  it('maps all 4 CustomerArchetypes 1-to-1 to all 4 Kato Nan Ampek styles with valid lore IDs', () => {
    const loreIds = new Set(lore.map((l) => l.id));
    const expectedMap = {
      datuak: 'mandaki',
      mahasiswa: 'mandata',
      adik_pelajar: 'manurun',
      sumando: 'malereang',
    } as const;
    expect(scenarios.length).toBeGreaterThanOrEqual(12);
    for (const [arch, kato] of Object.entries(expectedMap)) {
      const subset = scenarios.filter((s) => s.archetype === arch);
      expect(subset.length).toBeGreaterThanOrEqual(3);
      for (const s of subset) {
        expect(s.expectedKatoStyle).toBe(kato);
        expect(loreIds.has(s.targetLoreId)).toBe(true);
        expect(s.quickReplies).toHaveLength(3);
      }
    }
  });
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal sebelum dataset dibuat**
  Run: `npx vitest run tests/data/datasets.test.ts`
  Expected: FAIL (file JSON belum ada).

- [ ] **Step 3: Susun `data/minang-lore.json` (12 kartu) dan `data/scenarios.json` (12 skenario)**
  Tulis konten budaya Minangkabau yang autentik, ringkas, akurat (5 lauk: `lore-rendang`, `lore-dendeng`, `lore-tunjang`, `lore-ayam-pop`, `lore-kakap`; 4 kato: `lore-mandaki`, `lore-mandata`, `lore-manurun`, `lore-malereang`; 3 mato: `lore-sistem-mato`, `lore-zakat-abs`, `lore-panjar-rantau`), dan lengkapi `sourceRef` untuk atribusi Pasal 14. Tulis 12 skenario pembuka (3 per arketipe) lengkap dengan 3 `quickReplies` (1 tepat, 1 netral, 1 kurang tepat agar edukatif).

- [ ] **Step 4: Verifikasi test dataset lulus & Commit**
  Run: `npx vitest run tests/data/datasets.test.ts`
  Expected: PASS (2 tests passed).
  ```bash
  git add data/ tests/data/datasets.test.ts
  git commit -m "data: add curated Minangkabau lore and Kato Nan Ampek opening scenarios (Pasal 12A)"
  ```

---

# TAHAP B — Eksekusi 24 Jam Saat Lomba *(MULAI HANYA SETELAH KICK-OFF 12 DES 10.00 WIB — PASAL 12B!)*

### Task 4: Kontrak Tipe Bersama, Konstanta Master & Skema Zod *(Jam 0–2 — Bersama di `main`)*

**Files:**
- Create: `src/lib/types.ts`
- Create: `src/lib/constants.ts`
- Create: `src/lib/schemas.ts`
- Test: `tests/lib/schemas.test.ts`

**Interfaces:**
- Consumes: `data/minang-lore.json`, `data/scenarios.json`
- Produces:
  - Union types: `DishId`, `IngredientId`, `CustomerArchetype`, `KatoStyle`, `GamePhase`, `GameMode`, `EmployeeId`, `MoodType`.
  - Data types: `DishDefinition`, `IngredientPriceMap`, `PanjarEntry`, `EmployeeState`, `RoundSummary`, `DecisionLogEntry`, `MatoSettlement`, `DialogueRequest`, `DialogueResponse`, `EventRequest`, `EventResponse`, `EvaluateRequest`, `EvaluateResponse`, `GameState`.
  - Constants: `STARTING_CASH = 15_000_000`, `STARTING_REPUTATION = 50`, `STARTING_MORALE = 75`, `DAILY_FIXED_OPS = 220_000`, `ZAKAT_RATE = 0.025`, `INGREDIENTS`, `DISHES`, `INITIAL_EMPLOYEES`, `MODE_CONFIG`.
  - Schemas: `dialogueResponseSchema`, `eventResponseSchema`, `evaluateResponseSchema`, `clampEventEffects()`.

- [ ] **Step 1: Tulis test skema & clamping Zod di `tests/lib/schemas.test.ts`**
  Assert bahwa:
  1. `clampEventEffects` membatasi `cashDelta` ke `[-2_000_000, 2_000_000]`, `reputationDelta` ke `[-15, 15]`, `moraleDelta` ke `[-15, 15]`, dan `panjarAmount` ke `[0, 1_000_000]`.
  2. `dialogueResponseSchema` menolak `katoGrade` tak dikenal dan membatasi `reputationDelta` ke `[-10, 15]` serta `bonusTipRp` ke `[0, 150_000]`.
  3. `INITIAL_EMPLOYEES` berjumlah 4 orang dengan total `mato` persis `16.0` (`6 + 5 + 3 + 2`).

- [ ] **Step 2: Jalankan test untuk verifikasi FAIL**
  Run: `npx vitest run tests/lib/schemas.test.ts`
  Expected: FAIL (modul belum ada).

- [ ] **Step 3: Implementasikan `src/lib/types.ts`, `src/lib/constants.ts`, dan `src/lib/schemas.ts`**
  Kunci seluruh nama field persis sesuai `docs/API_CONTRACT.md` dan `docs/SPEC.md` (termasuk `MODE_CONFIG`: `full` = 10 babak × 10 hari; `demo` = 3 babak dengan `[33, 33, 34]` hari = 100 hari tepat).

- [ ] **Step 4: Jalankan test & typecheck, lalu Commit di `main` (titik cabang 4 Role!)**
  Run: `npx vitest run tests/lib/schemas.test.ts` dan `npx tsc --noEmit`
  Expected: PASS tanpa error TypeScript.
  ```bash
  git add src/lib/types.ts src/lib/constants.ts src/lib/schemas.ts tests/lib/schemas.test.ts
  git commit -m "feat: lock shared TypeScript contracts, game constants, and Zod schemas"
  ```

---

### Task 5: Engine Deterministik *Sistem Mato* & *Rolling Daily* Economy *(Jam 2–6 — Role 3, `feat/role3-engine-ai`)*

**Files:**
- Create: `src/lib/mato-calc.ts`
- Create: `src/lib/game-engine.ts`
- Test: `tests/lib/mato-calc.test.ts`
- Test: `tests/lib/game-engine.test.ts`

**Interfaces:**
- Consumes: `src/lib/types.ts`, `src/lib/constants.ts`
- Produces:
  - `calculateMatoSettlement(input: { totalSalesRevenue: number; totalIngredientCost: number; totalFixedOpsCost: number; totalOtherNetRp: number; employees: EmployeeState[]; ownerSharePct?: number }): MatoSettlement`
  - `generateMarketPrices(round: number, rng?: () => number): IngredientPriceMap`
  - `calculateDishHpp(dishId: DishId, prices: IngredientPriceMap): { hpp: number; marginRp: number; marginPct: number }`
  - `validateDailyPlan(portions: Record<DishId, number>, prices: IngredientPriceMap, currentCash: number): { valid: boolean; dailyIngredientCost: number; error?: string }`
  - `simulateRollingRound(input: { portions: Record<DishId, number>; prices: IngredientPriceMap; daysInRound: number; reputation: number; teamMorale: number; crowdMultiplier: number; startingCash: number }): RoundSummary`
  - `applyEventChoice(state: GameState, effects: EventChoiceEffects): GameState`

- [ ] **Step 1: Tulis failing tests di `tests/lib/mato-calc.test.ts` (termasuk Review Focus #1)**
  Tes wajib:
  1. `test_profitable_cycle_50_50`: `grossProfit = 61_538_462` → `zakatAmount = 1_538_462`, `netProfit = 60_000_000`, `ownerShare = 30_000_000`, `employeePool = 30_000_000`, `totalMatoPoints = 16`, `valuePerMato = 1_875_000`, panjar dipotong dari `netTakeHome` tanpa memotong `grossProfit`.
  2. `test_simulation_55_45_split`: `ownerSharePct = 55` membagi tepat 55:45 dan `ownerShare + employeePool === netProfit`.
  3. `test_negative_gross_profit_clamps_zakat_and_mato_to_zero` *(Review Focus #1)*: `grossProfit = -5_000_000` → `zakatAmount === 0`, `ownerShare === 0`, `employeePool === 0`, `valuePerMato === 0`.
  4. `test_over_panjar_flags_remaining_debt` *(Review Focus #1)*: karyawan dengan `grossEntitlement = 500_000` dan `totalPanjar = 900_000` menghasilkan `netTakeHome = -400_000` dan `hasRemainingPanjarDebt === true`.

- [ ] **Step 2: Tulis failing tests di `tests/lib/game-engine.test.ts` (termasuk Review Focus #2)**
  Tes wajib:
  1. `test_demo_mode_33_days_rolls_daily_without_turn1_bankruptcy` *(Review Focus #2)*: rencana harian `~Rp 1.200.000/hari` pada `startingCash = 15_000_000` dan `daysInRound = 33` lulus `validateDailyPlan` dan menghasilkan `endingCash > 0` setelah simulasi bergulir 33 hari.
  2. `test_daily_plan_exceeding_cash_is_rejected` *(Review Focus #2)*: rencana harian yang biaya bahan 1 harinya `> 15_000_000` mengembalikan `{ valid: false }`.
  3. `test_morale_modifier_affects_demand`: `teamMorale = 80` menjual lebih banyak dibanding `teamMorale = 30` pada input identik.
  4. `test_panjar_deducts_cash_separately_and_excludes_from_gross_profit`: `applyEventChoice` dengan `cashDelta: 0, panjarEmployeeId: 'rian', panjarAmount: 500_000` mengurangi `cash` tepat `500_000`, menambahkan 1 entri ke `panjarHistory` Ajo Rian, dan tidak mengubah `totalOtherNetRp`.

- [ ] **Step 3: Jalankan kedua file test untuk verifikasi FAIL**
  Run: `npx vitest run tests/lib/mato-calc.test.ts tests/lib/game-engine.test.ts`
  Expected: FAIL.

- [ ] **Step 4: Implementasikan `src/lib/mato-calc.ts` dan `src/lib/game-engine.ts`**
  Ikuti persis rumus di `docs/SPEC.md` Bagian 5.4 (termasuk pembulatan `Math.round`/`Math.floor` dan pembatas `reputation` & `teamMorale` pada `[0, 100]`).

- [ ] **Step 5: Verifikasi semua test PASS & Commit**
  Run: `npx vitest run tests/lib/mato-calc.test.ts tests/lib/game-engine.test.ts`
  Expected: PASS (semua 8+ tests passed).
  ```bash
  git add src/lib/mato-calc.ts src/lib/game-engine.ts tests/lib/mato-calc.test.ts tests/lib/game-engine.test.ts
  git commit -m "feat: implement deterministic Sistem Mato and rolling daily game engine"
  ```

---

### Task 6: Client Game Store & `localStorage` Auto-Save *(Jam 6–8 — Role 3, `feat/role3-engine-ai`)*

**Files:**
- Create: `src/lib/store.ts`
- Test: `tests/lib/store.test.ts`

**Interfaces:**
- Consumes: `src/lib/types.ts`, `src/lib/constants.ts`, `src/lib/game-engine.ts`, `src/lib/mato-calc.ts`
- Produces: Hook Zustand `useGameStore` dengan aksi: `startNewGame(mode: GameMode)`, `submitMorningPlan(portions: Record<DishId, number>)`, `applyDialogueOutcome(result: DialogueResponse)`, `finishNoonPhase()`, `applyEveningChoice(choice: EventChoice)`, `setOwnerSharePct(pct: number)`, `unlockLore(loreId: string)`, `hydrateFromStorage()`, `resetGame()`.

- [ ] **Step 1: Tulis failing tests di `tests/lib/store.test.ts` (termasuk Review Focus #5)**
  Tes wajib:
  1. `test_start_demo_mode_initializes_3_rounds_and_persists_to_localStorage`.
  2. `test_early_gameover_triggers_when_cash_or_reputation_or_morale_hits_zero`: saat `teamMorale` turun menjadi `0`, `phase` berpindah ke `'gameover'` dengan `gameOverReason: 'morale'`.
  3. `test_corrupted_or_stale_localStorage_recovers_cleanly` *(Review Focus #5)*: mengisi `localStorage` dengan string rusak `"{broken json"` dan objek dengan `saveVersion: 0` → `hydrateFromStorage()` tidak melempar error dan mengembalikan state awal yang valid.

- [ ] **Step 2: Jalankan test untuk verifikasi FAIL**
  Run: `npx vitest run tests/lib/store.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implementasikan `src/lib/store.ts`**
  Tambahkan `SAVE_VERSION = 1` dan kunci penyimpanan `'rantau-tycoon-save-v1'`, serta guard `typeof window !== 'undefined'` agar 100% aman dari SSR.

- [ ] **Step 4: Verifikasi PASS & Commit**
  Run: `npx vitest run tests/lib/store.test.ts`
  Expected: PASS.
  ```bash
  git add src/lib/store.ts tests/lib/store.test.ts
  git commit -m "feat: add Zustand game store with versioned localStorage persistence"
  ```

---

### Task 7: Gemini AI Client, Circuit-Breaker Fallbacks & 3 Route Handlers *(Jam 8–12 — Role 3, `feat/role3-engine-ai`)*

**Files:**
- Create: `src/lib/ai/gemini.ts`
- Create: `src/lib/ai/fallbacks.ts`
- Create: `src/app/api/ai/dialogue/route.ts`
- Create: `src/app/api/ai/event/route.ts`
- Create: `src/app/api/ai/evaluate/route.ts`
- Test: `tests/api/ai-routes.test.ts`

**Interfaces:**
- Consumes: `src/lib/types.ts`, `src/lib/schemas.ts`, `data/minang-lore.json`
- Produces:
  - `generateStructuredJson<T>(opts: { systemPrompt: string; userPrompt: string; schema: z.ZodType<T>; timeoutMs?: number }): Promise<T>` di `src/lib/ai/gemini.ts`.
  - 3 endpoint HTTP `POST /api/ai/dialogue`, `POST /api/ai/event`, `POST /api/ai/evaluate` sesuai kontrak tepat di `docs/API_CONTRACT.md`.

- [ ] **Step 1: Tulis failing tests di `tests/api/ai-routes.test.ts` (termasuk Review Focus #3)**
  Gunakan `vi.mock('@/lib/ai/gemini')` untuk menguji:
  1. `test_dialogue_live_success_returns_isFallback_false`: saat Gemini mengembalikan JSON valid, respons HTTP `200` dengan `isFallback: false`.
  2. `test_event_clamps_out_of_bounds_deltas` *(Review Focus #3)*: saat mock Gemini mengembalikan `cashDelta: 999_999_999`, respons tetap valid dengan `cashDelta <= 2_000_000`.
  3. `test_dialogue_429_or_timeout_falls_back_cleanly` *(Review Focus #3)*: saat mock Gemini melempar error timeout / 429 / JSON rusak, respons tetap HTTP `200` lolos `dialogueResponseSchema` dengan `isFallback: true`.
  4. `test_evaluate_fallback_returns_valid_mamak_report` *(Review Focus #3)*: saat gagal, respons tetap HTTP `200` dengan `isFallback: true` dan `petatahPetitih` terisi.

- [ ] **Step 2: Jalankan test untuk verifikasi FAIL**
  Run: `npx vitest run tests/api/ai-routes.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implementasikan `src/lib/ai/gemini.ts`, `src/lib/ai/fallbacks.ts`, dan 3 Route Handlers**
  - Gunakan `@google/genai` dengan `responseMimeType: 'application/json'`, model `process.env.GEMINI_MODEL || 'gemini-2.5-flash'`, dan `AbortSignal.timeout(10_000)`.
  - Suntikkan ringkasan `data/minang-lore.json` ke *system prompt* untuk *cultural grounding*.
  - Pastikan fallback di `src/lib/ai/fallbacks.ts` kontekstual (memeriksa `chosenKatoStyle === expectedKatoStyle` untuk fallback dialog dan memilih event berbeda dari `pastEventThemes` untuk fallback event).

- [ ] **Step 4: Verifikasi seluruh test AI PASS & Commit**
  Run: `npx vitest run tests/api/ai-routes.test.ts`
  Expected: PASS.
  ```bash
  git add src/lib/ai/ src/app/api/ai/ tests/api/ai-routes.test.ts
  git commit -m "feat: add Gemini AI endpoints with Zod clamping and 10s circuit-breaker fallbacks"
  ```

---

### Task 8: Phaser 3 Hybrid World (`EventBus`, `BootScene`, `LapauScene`, `PhaserContainer`) *(Jam 2–10 — Role 1 Paralel, `feat/role1-phaser-scene`)*

**Files:**
- Create: `src/game/event-bus.ts`
- Create: `src/game/config.ts`
- Create: `src/game/scenes/BootScene.ts`
- Create: `src/game/scenes/LapauScene.ts`
- Create: `src/components/game/PhaserContainer.tsx`
- Test: `tests/game/event-bus.test.ts`

**Interfaces:**
- Consumes: `src/lib/types.ts`, `public/assets/**`
- Produces:
  - Singleton bertipe `gameEventBus` dengan `emit`, `on`, `off`, `removeAllListeners` untuk tepat 5 Command (`phase:change`, `etalase:update`, `service:start`, `npc:react`, `audio:mute`) dan 3 Signal (`scene:ready`, `customer:select`, `service:complete`).
  - Komponen React `<PhaserContainer />` (client-only via `dynamic(..., { ssr: false })`) yang merender kanvas `960×540` responsif.

- [ ] **Step 1: Tulis failing tests di `tests/game/event-bus.test.ts` (termasuk Review Focus #4)**
  Tes wajib:
  1. `test_event_bus_delivers_typed_payload_and_unsubscribes_cleanly` *(Review Focus #4)*: mendaftarkan listener `customer:select`, memicu emit 1x (terpanggil 1x), lalu memanggil unsubscribe → emit kedua terpanggil `0`x lagi (mencegah kebocoran listener pada StrictMode remount).
  2. `test_removeAllListeners_clears_all_channels`.

- [ ] **Step 2: Jalankan test untuk verifikasi FAIL**
  Run: `npx vitest run tests/game/event-bus.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implementasikan `src/game/event-bus.ts` dan `src/game/config.ts`**
  Konfigurasi Phaser: `type: Phaser.AUTO`, `width: 960`, `height: 540`, `scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }`, `pixelArt: true`.

- [ ] **Step 4: Implementasikan `BootScene.ts`, `LapauScene.ts`, dan `PhaserContainer.tsx`**
  - `BootScene`: preload seluruh aset dari `public/assets/**` dengan `loaderror` handler yang men-generate tekstur fallback berwarna (`graphics.generateTexture`) sehingga game tidak pernah *blank* meski ada 1 aset hilang.
  - `LapauScene`: tampilkan interior `lapau-interior`, tumpukan piring 5 lauk di etalase, tint overlay Pagi/Siang/Sore/Malam, animasi *bobbing walk tween* pelanggan masuk ke 3 kursi & *Palung* antar piring, ikon `!` interaktif (`setInteractive({ useHandCursor: true })`) yang memancarkan `customer:select`, reaksi emotikon + teks melayang `+Rp / +Rep`, BGM/SFX mute toggle, serta `events.once(Phaser.Scenes.Events.SHUTDOWN, ...)` untuk melepas semua listener `gameEventBus`!
  - `PhaserContainer.tsx`: `'use client'`, inisialisasi `new Phaser.Game(...)` hanya di dalam `useEffect`, dan pada fungsi cleanup wajib memanggil `game.destroy(true)` *(Review Focus #4)*.

- [ ] **Step 5: Verifikasi test & build Next.js (SSR safety check) & Commit**
  Run: `npx vitest run tests/game/event-bus.test.ts` dan `npm run build`
  Expected: Test PASS dan `npm run build` lulus tanpa error `window is not defined`.
  ```bash
  git add src/game/ src/components/game/ tests/game/event-bus.test.ts
  git commit -m "feat: build Phaser 3 LapauScene, typed EventBus, and SSR-safe container"
  ```

---

### Task 9: Layar Judul, HUD Status, Modal Fase Pagi & Modal Dialog AI *Kato Nan Ampek* *(Jam 2–10 — Role 2 Paralel, `feat/role2-ui-hud`)*

**Files:**
- Create: `src/components/phases/TitleScreen.tsx`
- Create: `src/components/hud/TopHud.tsx`
- Create: `src/components/phases/MorningModal.tsx`
- Create: `src/components/phases/DialogueModal.tsx`

**Interfaces:**
- Consumes: `useGameStore` (`src/lib/store.ts`), `calculateDishHpp` & `validateDailyPlan` (`src/lib/game-engine.ts`), `data/scenarios.json`, `POST /api/ai/dialogue`.
- Produces: 4 komponen UI responsif bergaya *Warm Modern Minang* (`#FAF8F5`, Marun `#8B1E1E`, Emas Songket `#C89B3C`, `tabular-nums`) yang siap dipasang di `src/app/page.tsx`.

- [ ] **Step 1: Bangun `TitleScreen.tsx` & `TopHud.tsx`**
  - `TitleScreen`: tombol **Mode Demo Juri (3 Babak — ~4 Menit)** (ditonjolkan), **Mode Penuh (100 Hari / 10 Babak)**, **Lanjutkan Permainan** (muncul jika ada *auto-save*), dan modal **Cara Main** 3 langkah.
  - `TopHud`: badge `Hari X / 100`, Kas (`Rp` format ID), Reputasi (`/100`), Moral Tim (`/100`), tombol **Buku Tambo (`X/12`)**, dan tombol **Mute/Unmute**.

- [ ] **Step 2: Bangun `MorningModal.tsx` (Fase Pagi — Pasar & Takar Masak)**
  Tampilkan harga 4 bahan hari ini + delta naik/turun (`▲/▼`), ramalan keramaian babak ini, slider/stepper porsi masak harian untuk 5 lauk dengan **HPP & Margin % live**, total biaya bahan 1 hari vs Kas, dan tombol **"Buka Lapau!"** (nonaktif jika `validateDailyPlan` gagal).

- [ ] **Step 3: Bangun `DialogueModal.tsx` (Fase Siang — Dialog AI *Kato Nan Ampek*)**
  Tampilkan portrait NPC (`128×128`) dengan bingkai warna berubah sesuai mood hasil penilaian, teks pembuka dari `data/scenarios.json`, 4 tombol pilih tag **Kato Nan Ampek** (`Mandaki`, `Mandata`, `Manurun`, `Malereang`), kolom input bebas + 3 tombol *quick reply* opsional, loading state, hasil penilaian (`katoGrade`, `npcReply`, `learningNote`, badge *"Mode Cadangan"* jika `isFallback: true`, dan notifikasi kartu lore baru terbuka).

- [ ] **Step 4: Verifikasi typecheck & build, lalu Commit**
  Run: `npx tsc --noEmit`
  Expected: Exit code `0`.
  ```bash
  git add src/components/phases/TitleScreen.tsx src/components/hud/TopHud.tsx src/components/phases/MorningModal.tsx src/components/phases/DialogueModal.tsx
  git commit -m "feat: add TitleScreen, TopHud, MorningModal, and Kato Nan Ampek DialogueModal"
  ```

---

### Task 10: Modal Event Sore, Papan Tutup Buku *Sistem Mato*, *Game Over* & Drawer *Buku Tambo* *(Jam 10–14 — Role 2, `feat/role2-ui-hud`)*

**Files:**
- Create: `src/components/phases/EveningEventModal.tsx`
- Create: `src/components/phases/SettlementModal.tsx`
- Create: `src/components/lore/TamboDrawer.tsx`

**Interfaces:**
- Consumes: `useGameStore`, `calculateMatoSettlement`, `data/minang-lore.json`, `POST /api/ai/event`, `POST /api/ai/evaluate`.
- Produces: 3 komponen UI penutup siklus permainan dan literasi budaya.

- [ ] **Step 1: Bangun `EveningEventModal.tsx`**
  Memanggil `POST /api/ai/event` saat Fase Sore terbuka, menampilkan narasi peristiwa + `culturalContext` + badge *"Mode Cadangan"* jika `isFallback`, 3 kartu opsi keputusan (dengan pratinjau kategori dampak & *panjar* bila ada), dan ringkasan `outcomeText` setelah dipilih sebelum lanjut ke babak berikutnya / Hari ke-100.

- [ ] **Step 2: Bangun `SettlementModal.tsx` (Tutup Buku Hari ke-100 + Mode Kalah Dini)**
  - Tampilkan rincian deterministik: Total Omzet, Belanja Bahan, Biaya Operasional, Penyesuaian Event/Tips, **Laba Kotor**, **Zakat Usaha 2,5%**, **Laba Bersih**, *toggle* simulasi rasio **Pemodal : Pengelola (`50:50` vs `55:45`)**, **Nilai 1 Mato**, dan tabel 4 karyawan lengkap dengan rincian **riwayat *panjar*** (expandable/list ringkas) & **Terima Bersih** (tampilkan label *"Sisa Panjar"* jika `hasRemainingPanjarDebt`).
  - Memanggil `POST /api/ai/evaluate` untuk menampilkan portrait *Mamak*, **Gelar Saudagar**, poin kekuatan/perbaikan, dan **Petatah-Petitih** Minang + terjemahannya, serta tombol **Main Lagi**.

- [ ] **Step 3: Bangun `TamboDrawer.tsx` (Buku Tambo Literasi — 12 Kartu)**
  Drawer/Sheet dengan tab filter (`Semua`, `Kuliner (5)`, `Kato Nan Ampek (4)`, `Sistem Mato (3)`), menampilkan kartu terbuka lengkap dengan `minangTerm`, `summary`, `culturalLesson`, `sourceRef`, dan kartu terkunci dengan petunjuk cara membukanya.

- [ ] **Step 4: Verifikasi typecheck & Commit**
  Run: `npx tsc --noEmit`
  Expected: Exit code `0`.
  ```bash
  git add src/components/phases/EveningEventModal.tsx src/components/phases/SettlementModal.tsx src/components/lore/TamboDrawer.tsx
  git commit -m "feat: add EveningEventModal, Day-100 Sistem Mato SettlementModal, and TamboDrawer"
  ```

---

### Task 11: Integrasi Penuh, Playtesting, Deploy Vercel & Berkas Submission Wajib *(Jam 14–24 — Role 4 + Seluruh Tim, `main`)*

**Files:**
- Modify: `src/app/layout.tsx`
- Modify: `src/app/page.tsx`
- Modify: `README.md`
- Create: `docs/TEST_REPORT.md`
- Create/Export: `Dokumentasi_NamaTim.pdf`, `Presentasi_NamaTim.pdf` (atau `.pptx`), `SuratKeaslian_NamaTim.pdf`, dan video demo cadangan ≤ 2 menit.

**Interfaces:**
- Consumes: Seluruh modul dari Tasks 4–10.
- Produces: Game utuh live di HTTPS Vercel + seluruh 5 deliverable wajib Tekinfo Hackathon 2026 sebelum **13 Desember 10.00 WIB**.

- [ ] **Step 1: Rakit `src/app/page.tsx` dan `src/app/layout.tsx` (font `Plus Jakarta Sans` & metadata)**
  Pasang `dynamic(() => import('@/components/game/PhaserContainer'), { ssr: false })` bersama `TopHud`, `TamboDrawer`, dan semua modal fase yang tersinkron dengan `useGameStore` serta `gameEventBus`.

- [ ] **Step 2: Jalankan seluruh unit test, typecheck, dan production build**
  Run: `npx vitest run` dan `npm run build`
  Expected: Seluruh unit test PASS (dataset, schemas, mato-calc, game-engine, store, ai-routes, event-bus) dan `npm run build` exit code `0`. Simpan ringkasan output test ke `docs/TEST_REPORT.md` sebagai bukti pengujian untuk **Pasal 18 #6**.

- [ ] **Step 3: Playtesting penuh Mode Demo Juri (3 Babak) & Mode Penuh (10 Babak) di desktop (`1280×720`) dan mobile**
  Pastikan:
  - 1 siklus **Mode Demo Juri** selesai utuh dalam **3–4 menit** (muat nyaman di slot demo 5 menit Pasal 20).
  - Ketiga endpoint AI merespons live dengan `GEMINI_API_KEY` asli (`isFallback: false`), dan tetap pulih mulus saat disimulasikan offline/key kosong (`isFallback: true`).
  - Laba Bersih Hari ke-100 pada permainan normal berada di rentang realistis (~Rp 1,5 jt – Rp 4 jt per 1 Mato).

- [ ] **Step 4: Deploy ke Vercel & uji URL publik + Rekam Video Cadangan ≤ 2 Menit**
  Konfigurasi `GEMINI_API_KEY` dan `GEMINI_MODEL` di Vercel Environment Variables, uji URL produksi langsung dari browser laptop & HP, lalu rekam video demo cadangan ≤ 2 menit *(Pasal 16)*.

- [ ] **Step 5: Finalisasi seluruh berkas wajib & Commit terakhir SEBELUM Code Freeze (13 Des 10.00 WIB)**
  - Lengkapi `README.md` (5 poin wajib Pasal 17 ayat 5) dan `docs/CREDITS.md` (Pasal 14).
  - Ekspor `Dokumentasi_NamaTim.pdf` (7 judul besar Pasal 18 ayat 2 + screenshot game + bukti test `docs/TEST_REPORT.md` + atribusi), `Presentasi_NamaTim.pdf/.pptx` (5 Pitch + 5 Demo + 5 Q&A), dan `SuratKeaslian_NamaTim.pdf`.
  - Pastikan repo GitHub **Publik**, lakukan commit terakhir sebelum `09.45 WIB`, kirim seluruh tautan & berkas di `https://hackathon.hmjtekinfo.com`, lalu **STOP commit pada 10.00 WIB** *(Pasal 19)*.
