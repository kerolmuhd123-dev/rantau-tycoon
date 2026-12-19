# CLAUDE.md — Aturan Proyek Rantau Tycoon: Kongsi 100 Hari

File ini menyinkronkan **Claude Code** dengan seluruh aturan tim di `GEMINI.md` (yang dibaca otomatis oleh Google Antigravity).

@GEMINI.md

---

## Ringkasan Cepat untuk Claude Code
1. **Baca sumber kebenaran utama** sebelum mulai bekerja: `GEMINI.md`, `docs/SPEC.md`, `docs/API_CONTRACT.md`, `docs/TASKS.md`, dan `docs/superpowers/plans/2026-12-16-rantau-tycoon.md`.
2. **Patuhi Pasal 12B Tekinfo Hackathon 2026:** Jangan menulis kode *core gameplay*, `src/game/**`, `src/lib/*`, atau `src/app/api/ai/**` sebelum *kick-off* 12 Desember pukul 10.00 WIB.
3. **Patuhi batas folder 4 Role** (Adit = Role 1, Rutje = Role 2, Rafi = Role 3, Khairul = Role 4) dan branch Git masing-masing seperti tertulis di `GEMINI.md`.
4. **Hati-hati perbedaan library terpasang:**
   - `shadcn/ui` memakai **`@base-ui/react`** (`render={...}`, **bukan** Radix `asChild`).
   - **Phaser `^3.90.0`** (API Phaser 3 standar, bukan Phaser 4) + wajib `next/dynamic(..., { ssr: false })`.
   - **Zod v4** (`z.record(z.string(), schema)`, `err.issues`).
   - Next.js 16 (cek `AGENTS.md` & `node_modules/next/dist/docs/`).
5. **Verifikasi wajib sebelum commit:** `npm test` (`npm.cmd test`), `npx tsc --noEmit`, dan `npm run build`.
