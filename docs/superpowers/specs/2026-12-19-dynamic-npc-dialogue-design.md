# Dynamic NPC Dialogue Openings & Content-First Evaluation — Design Doc

- **Workspace:** `C:\Users\asus\.gemini\antigravity\scratch\rantau-tycoon-ai-dialog` (isolated git worktree, branch `exp/dynamic-npc-dialogue`, unpushed — `main` & Vercel untouched)
- **Date:** 2026-12-19
- **Status:** Approved by user

## 1. Intent & Why
1. **Variasi Dialog Semua 4 Karakter + Konteks Lapau:** Saat ini hanya ada 3 sapaan pembuka statis per karakter di `data/scenarios.json`. Bermain berulang membuat dialog cepat terasa monoton. Dengan prefetch AI per babak, semua 4 karakter (*Datuak/Niniak Mamak, Mahasiswa, Adik Pelajar, Urang Sumando*) menyapa secara bervariasi dan bereaksi terhadap kondisi lapau terkini (harga bahan termahal, keramaian, reputasi, moral tim, sisa lauk, serta lauk yang dipesan).
2. **Evaluasi Tegas Berbasis Isi Pesan (*Content-First*):** Saat ini evaluasi dialog terlalu bergantung pada tombol label *Kato Nan Ampek*, prompt belum tegas mengatur `mood`, guard tidak mengunci konsistensi `keliru` ↔ `upset`, dan *Mode Cadangan* (`fallbacks.ts`) tidak membaca isi teks sehingga balasan kasar/tidak sopan tetap mendapat reaksi `neutral`. Perbaikan menjadikan **isi & kesopanan `playerMessage` sebagai penentu utama**, sehingga balasan kasar/ketus/meremehkan/asal-asalan selalu memicu reaksi marah/tersinggung (`katoGrade: 'keliru'`, `mood: 'upset'`, penalti reputasi tegas, tip `0`, tanpa kartu Tambo) di Live AI maupun Mode Cadangan.

## 2. Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Endpoint batch baru `POST /api/ai/dialogue-opening` dipanggil di latar belakang saat masuk Fase Siang (*Opsi A — Prefetch Batch*), 1 panggilan Gemini/babak untuk 1–2 pelanggan spesial.
  - Menghasilkan `{ customerId, openingLine, contextHint, quickReplies: [3 opsi], topicTag }` tervalidasi Zod v4, grounded `data/minang-lore.json`, anti-pengulangan (`pastOpeningTopics`), dengan fallback instan ke `data/scenarios.json` (`isFallback: true`).
  - Evaluasi `/api/ai/dialogue` (prompt, guard deterministik, dan fallback heuristik) menilai isi & kesopanan pesan sebagai penentu utama, dengan konsistensi ketat `keliru` ↔ `upset` dan penalti reputasi negatif tegas (`<= -4`).
  - `DialogueModal` mendukung sapaan dinamis + loading shimmer singkat jika diklik super cepat sebelum prefetch selesai + badge *"Tersinggung / Marah"* saat `upset`.
- **Non-Goals:** Multi-turn chat, perubahan rumus uang/Sistem Mato, perubahan pada branch `main` atau deploy Vercel.
- **Anti-Goals:** Menunggu loading setiap kali klik `!`; membiarkan AI mengubah `expectedKatoStyle`/`targetLoreId`; membiarkan balasan kasar dibalas `neutral` atau `happy`.

## 3. Approaches Considered
- **Opsi A (Dipilih): Prefetch Batch per Babak (`POST /api/ai/dialogue-opening`)** — +1 panggilan AI/babak di latar belakang saat klik *"Buka Lapau!"*; instan saat klik `!`, hemat kuota, fallback aman ke `scenarios.json`.
- **Opsi B (Ditolak): On-Demand saat Klik `!`** — Menimbulkan loading 1–2 detik di tiap klik dan 2× konsumsi kuota API.
- **Opsi C (Ditolak): Perluas Template Statis + Parafrase Ringan** — Tetap terasa berulang pada permainan berulang.

## 4. Key Calls & Contract
- Kontrak `POST /api/ai/dialogue` tetap kompatibel ke belakang (`openingLine` dinamis langsung diteruskan lewat field `openingLine` yang sudah ada).
- `quickReplies` dinamis tetap diacak (*Fisher-Yates*) di `DialogueModal`.
- Deteksi pesan kasar/tidak sopan/asal-asalan di `fallbacks.ts` menggunakan pola terkurasi + respons `upset` khusus per arketipe (`datuak`, `mahasiswa`, `adik_pelajar`, `sumando`).
