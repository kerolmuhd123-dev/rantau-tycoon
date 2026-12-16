# Papan Tugas & Jadwal 24 Jam — Rantau Tycoon: Kongsi 100 Hari

> **Pengingat Kepatuhan Tekinfo Hackathon 2026:**
> - **H-1 (11 Des ≤ 23.59 WIB — Pasal 9 ayat 7):** Ketua tim isi Nama Produk (`Rantau Tycoon: Kongsi 100 Hari`) & Deskripsi Singkat di `https://hackathon.hmjtekinfo.com`.
> - **Kick-Off (12 Des 10.00 WIB — Pasal 12B):** Baru mulai menulis kode inti, *Phaser scenes*, dan integrasi AI.
> - **Code Freeze (13 Des 10.00 WIB — Pasal 19):** Semua berkas & link wajib terkumpul sebelum 10.00 WIB; **STOP commit** tepat pukul 10.00 WIB!

---

## Tahap A — Pra-Lomba (100% Legal Pasal 12A)
- [x] Boilerplate kosong Next.js + Phaser 3 + Gemini SDK + shadcn/ui + Vitest
- [x] File koordinasi 4 Antigravity (`GEMINI.md`, `docs/*`, `README.md` template)
- [x] Dataset budaya (`data/minang-lore.json`) & skenario NPC (`data/scenarios.json`) + tes integritas
- [x] Aset visual & audio (27 file di `docs/ASSET_CHECKLIST.md`) + catat sumber di `docs/CREDITS.md`
- [ ] Buat repo GitHub **Publik**, push Tahap A, dan pastikan keempat anggota sudah `git clone` + tes `npm.cmd run build`
- [ ] Siapkan Gemini API Key (rekomendasi: 1 key untuk pengembangan, 1 key cadangan khusus demo panggung) + koneksi proyek Vercel

---

## Tahap B — Eksekusi 24 Jam (12 Des 10.00 – 13 Des 10.00 WIB)

### Jam 0–2: Pondasi Bersama di `main` (Dipimpin Rafi — Semua Role)
- [ ] **Rafi (Role 3):** Kunci `src/lib/types.ts`, `src/lib/constants.ts`, `src/lib/schemas.ts` + test `tests/lib/schemas.test.ts` (Task 4)
- [ ] Push ke `main`, keempat anggota `git pull` & buat branch masing-masing, **Khairul** cek deploy Vercel

### Jam 2–12: Pembangunan Paralel 4 Branch
- **Role 1 — Adit (`feat/role1-phaser-scene`):**
  - [ ] Task 8: `src/game/event-bus.ts`, `config.ts`, `BootScene.ts`, `LapauScene.ts`, `PhaserContainer.tsx` + `tests/game/event-bus.test.ts`
- **Role 2 — Rutje (`feat/role2-ui-hud`):**
  - [ ] Task 9: `TitleScreen.tsx`, `TopHud.tsx`, `MorningModal.tsx`, `DialogueModal.tsx`
  - [ ] Task 10: `EveningEventModal.tsx`, `SettlementModal.tsx`, `TamboDrawer.tsx`
- **Role 3 — Rafi (`feat/role3-engine-ai`):**
  - [ ] Task 5: `mato-calc.ts` + `game-engine.ts` + unit test (Review Focus #1 & #2)
  - [ ] Task 6: `store.ts` (`zustand` + `localStorage`) + unit test (Review Focus #5)
  - [ ] Task 7: `gemini.ts`, `fallbacks.ts`, 3 Route Handlers `/api/ai/*` + unit test (Review Focus #3)
- **Role 4 — Khairul (`feat/role4-qa-docs` + `main`):**
  - [ ] Merge rutin antar branch setiap 2–3 jam & uji `npm.cmd test` + `npm.cmd run build`
  - [ ] Mulai susun kerangka `Dokumentasi_NamaTim.pdf` (7 bab Pasal 18) & `Presentasi_NamaTim`

### Jam 12–18: Integrasi Penuh & Playtesting (Task 11)
- [ ] Rakit `src/app/page.tsx` menghubungkan Phaser, EventBus, Store, dan semua Modal Fase
- [ ] Playtest penuh **Mode Demo Juri (3 Babak)** — pastikan selesai dalam 3–4 menit dengan angka Mato realistis
- [ ] Uji live Gemini API (`isFallback: false`) + uji mode fallback saat key dicabut (`isFallback: true`)
- [ ] Simpan hasil `npx.cmd vitest run` ke `docs/TEST_REPORT.md`

### Jam 18–24: Polish, Video Cadangan & Submission
- [ ] Polish visual/audio, cek layar proyektor `1280×720` & mobile
- [ ] Deploy final ke Vercel & verifikasi URL publik
- [ ] Rekam **Video Demo Cadangan ≤ 2 menit** (Pasal 16)
- [ ] Finalisasi `README.md` (5 poin Pasal 17), `Dokumentasi_NamaTim.pdf` (7 bab Pasal 18 + `docs/CREDITS.md`), `Presentasi_NamaTim.pdf/.pptx`, `SuratKeaslian_NamaTim.pdf`
- [ ] Submit di `https://hackathon.hmjtekinfo.com` sebelum **09.45 WIB** → **STOP commit tepat pukul 10.00 WIB!**
- [ ] Latihan presentasi **15 menit**: 5 menit Pitch + 5 menit Demo Mode Cepat + 5 menit Q&A teknis AI
