# Dynamic NPC Dialogue Openings & Content-First Evaluation — Implementation Plan

**Goal:** Menambahkan dialog pembuka dinamis berbasis AI (prefetch batch 1 panggilan/babak untuk 4 karakter + konteks lapau terkini) dan memperbaiki evaluasi dialog agar berbasis isi & kesopanan pesan secara tegas (Live AI, guard, dan Mode Cadangan) di workspace terpisah `rantau-tycoon-ai-dialog`.

**Architecture:** Menambah endpoint `POST /api/ai/dialogue-opening` menggunakan klien `@google/genai` (`gemini-2.5-flash`, `thinkingBudget: 0`, timeout 10s) dengan validasi Zod v4 dan fallback `data/scenarios.json`. `src/app/page.tsx` mem-prefetch pembuka secara batch saat masuk Fase Siang dan meneruskannya ke `DialogueModal`, sementara `prompts.ts`, `guards.ts`, dan `fallbacks.ts` menegakkan evaluasi *content-first* dan konsistensi `keliru` ↔ `upset`.

**Spec:** `docs/superpowers/specs/2026-12-19-dynamic-npc-dialogue-design.md`

## Review Focus
1. Balasan kasar/tidak sopan dengan tombol Kato salah **atau** tombol Kato benar → wajib `katoGrade: 'keliru'`, `mood: 'upset'`, `reputationDelta <= -4`, `bonusTipRp: 0`, `unlockLoreId: null` (baik Live AI lewat guard maupun Mode Cadangan).
2. Gemini gagal/timeout/429 atau mengembalikan daftar pelanggan tidak lengkap pada `POST /api/ai/dialogue-opening` → HTTP `200` dengan fallback lengkap dari `data/scenarios.json` (`isFallback: true`) untuk semua `customerId`.
3. Pemain klik `!` sebelum prefetch selesai → `DialogueModal` menampilkan loading singkat lalu mengisi sapaan AI begitu siap tanpa crash/flicker, dan otomatis pakai `scenarios.json` bila request gagal.
4. `openingLine` dinamis diteruskan ke `POST /api/ai/dialogue` agar evaluasi nyambung dengan pertanyaan baru AI.
5. Branch `main` & folder `rantau-tycoon` tetap 100% bersih (nol perubahan).

## Tasks
- **Task 1 (TDD):** Perbaiki evaluasi dialog *content-first* di `src/lib/ai/prompts.ts`, `src/lib/ai/guards.ts`, dan `src/lib/ai/fallbacks.ts` + tests di `tests/api/ai-routes.test.ts`.
- **Task 2 (TDD):** Tambah kontrak tipe/skema (`src/lib/types.ts`, `src/lib/schemas.ts`), prompt/guard/fallback, dan Route Handler `src/app/api/ai/dialogue-opening/route.ts` + tests di `tests/lib/schemas.test.ts` & `tests/api/ai-routes.test.ts`.
- **Task 3 (TDD):** Hubungkan prefetch batch di `src/app/page.tsx`, dukung `dynamicScenario` & loading/mood *"Tersinggung / Marah"* di `src/components/phases/DialogueModal.tsx` + tests di `tests/setup/integration.test.tsx`.
- **Task 4:** Verifikasi `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` di `rantau-tycoon-ai-dialog`, commit di branch lokal `exp/dynamic-npc-dialogue`, dan konfirmasi `main` tetap bersih.
