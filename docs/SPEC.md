# RANTAU TYCOON: Kongsi 100 Hari — Game Design & Technical Document

- **Kompetisi:** Tekinfo Hackathon 2026 (HMJ Tekinfo — Politeknik Negeri Padang)
- **Kategori:** Game Development *(Pasal 4 ayat 1)*
- **Nama Produk (≤ 60 karakter — Pasal 9 ayat 7):** `Rantau Tycoon: Kongsi 100 Hari` *(30 karakter)*
- **Deskripsi Singkat (≤ 300 karakter — Pasal 9 ayat 7):** `Web game simulasi 2D (Phaser 3 + AI) mengelola Rumah Makan Padang di perantauan dalam siklus 100 hari Sistem Mato. Dilengkapi NPC pelanggan & evaluator tutur Kato Nan Ampek berbasis AI, event dinamis, dan Buku Tambo Literasi untuk melestarikan budaya ekonomi & kuliner Minangkabau.` *(281 karakter)*
- **Durasi & Tim:** 24 Jam | 4 Orang (seluruhnya menggunakan Google Antigravity secara paralel)
- **Engine & Stack:** **Hybrid Web Game** — **Phaser 3** (HTML5 2D Game Engine) + **Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui** + **Google Gemini API (`@google/genai`)** + **Zod** + **`localStorage`** + **Vercel**

---

## 1. Intent, The Why & Kesesuaian Rubrik Tekinfo Hackathon 2026

**RANTAU TYCOON: Kongsi 100 Hari** adalah web game simulasi strategi & literasi budaya 2D. Pemain berperan sebagai anak muda Minangkabau yang merantau membuka **Rumah Makan Padang** dan mengelolanya sampai hari tutup buku **Siklus 100 Hari (*Sistem Mato*)**.

### Keselarasan terhadap Tema & Rubrik Penilaian (Pasal 2, 13 & 22)
- **Implementasi AI — Bobot 20% & *Tie-Breaker* #1:** AI menjalankan 3 fungsi nyata di inti *gameplay*:
  1. **NPC Pelanggan & Evaluator *Kato Nan Ampek*** (`POST /api/ai/dialogue`) — menilai dialog bebas pemain terhadap keempat kaidah tutur sopan santun Minang (*Mandaki, Mandata, Manurun, Malereang*) dan pengetahuan kuliner/adat secara *real-time*.
  2. **AI Dynamic Event Director** (`POST /api/ai/event`) — menghasilkan peristiwa & dilema khas perantauan yang beradaptasi terhadap kondisi kas, stok sisa, moral tim, dan riwayat keputusan pemain.
  3. **AI Mentor *Mamak*** (`POST /api/ai/evaluate`) — menganalisis keseluruhan rekam jejak keputusan 100 hari pemain untuk memberikan rapor kepemimpinan, gelar *Saudagar*, dan *petatah-petitih* penutup yang relevan.
- **Kesesuaian Tema (*Literasi & Pelestarian Budaya Minangkabau*) — Bobot 15% & *Tie-Breaker* #2:**
  - *Pelestarian:* Mengajarkan praktik nyata **Sistem Mato 100 Hari**, **Zakat Usaha 2,5%** (*Adat Basandi Syarak*), pembagian peran kongsi (*Koki Kepala, Kasir, Palung, Pencuci Piring*), serta pencatatan *panjar*.
  - *Literasi:* Pemain mempraktikkan langsung keempat **Kato Nan Ampek** (terpetakan 1-to-1 ke 4 tipe pelanggan!) dan mengoleksi **12 Kartu Pengetahuan** di **Buku Tambo Literasi**.
- **Fungsionalitas & Kualitas Teknis — Bobot 20% & *Tie-Breaker* #3:** Menggunakan **Phaser 3** (60 FPS *game loop*, *sprite animation*, efek partikel, audio manager) yang terhubung bersih ke **Next.js + TypeScript** lewat *typed EventBus* serta engine ekonomi 100% deterministik.
- **UI/UX & Gameplay (15%) + Presentasi & Demo (15%):** Menyediakan **Mode Demo Juri (Cepat 3 Babak = 100 Hari, ~4 menit)** agar juri dapat menyaksikan satu siklus utuh hingga Tutup Buku Sistem Mato dalam slot **5 menit demonstrasi** (Pasal 20).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals (Wajib Selesai dalam 24 Jam)
1. **Layar Judul & Pilihan Mode:** Memilih **Mode Penuh (10 Babak = 100 Hari)** atau **Mode Demo Juri (3 Babak = 100 Hari)**, melihat **Cara Main** singkat, melanjutkan *auto-save* lokal, dan tombol *Mute/Unmute* audio.
2. **Kanvas 2D Interaktif (Phaser 3 — `960×540`):** Interior Rumah Makan Padang (*Lapau*), etalase kaca dengan visual tumpukan piring 5 lauk sesuai stok, perubahan pencahayaan Pagi/Siang/Sore/Malam, animasi *sprite* pelanggan masuk ke meja, *Palung* mengantar piring bertumpuk, tanda `!` yang bisa diklik pada pelanggan spesial, emotikon reaksi NPC, dan angka `+Rp / +Rep` melayang.
3. **4 Fase Siklus Permainan Utuh:**
   - **Fase Pagi (Pasar & Dapur):** Fluktuasi harga 4 bahan + ramalan keramaian + slider porsi masak harian untuk 5 lauk dengan kalkulasi biaya bahan 1 hari & estimasi margin HPP secara langsung.
   - **Fase Siang (Buka Lapau & Dialog AI *Single-Turn*):** Penjualan berjalan otomatis di kanvas Phaser + 1–2 pelanggan spesial bertanda `!`. Mengklik `!` membuka **Modal Dialog AI** berisi skenario pembuka terkurasi (`data/scenarios.json`), kolom ketik jawaban bebas (+ 3 tombol saran cepat opsional), serta pilihan tag **Kato Nan Ampek** → dinilai dalam 1 panggilan `POST /api/ai/dialogue` → reaksi langsung di Phaser + membuka kartu di **Buku Tambo Literasi**.
   - **Fase Sore (AI Dynamic Event):** `POST /api/ai/event` menghasilkan 1 kartu dilema adaptif dengan 3 opsi keputusan terukur berdampak ke kas, reputasi, moral tim, atau *panjar* karyawan.
   - **Fase Klimaks (Tutup Buku Hari ke-100):** Papan **Sistem Mato** deterministik (Laba Kotor, Zakat 2,5%, simulasi rasio Pemodal:Pengelola 50:50 vs 55:45, Nilai 1 Mato, tabel 4 karyawan lengkap dengan riwayat *panjar* & terima bersih) + rapor dari **AI Mentor *Mamak*** (`POST /api/ai/evaluate`).
4. **Buku Tambo Literasi (12 Kartu):** Dapat dibuka kapan saja dari HUD (`X / 12` terkumpul) berisi 5 filosofi lauk Minang, 4 kaidah *Kato Nan Ampek*, dan 3 pilar ekonomi adat *Sistem Mato*.
5. **Auto-Save Lokal (`localStorage`):** Menyimpan progres permainan, kartu *Buku Tambo* terbuka, dan skor tertinggi lokal tanpa butuh login atau database.

### Non-Goals (Dipangkas demi 24 Jam)
- Tidak membangun backend database/login/multiplayer leaderboard (cukup `localStorage`).
- Tidak membangun dialog AI *multi-turn* berkepanjangan pada tiap pelanggan (cukup *single-turn* tajam agar tempo game & demo 5 menit tetap cepat).
- Tidak membangun *mini-game* memasak manual *drag-and-drop* atau kontrol gerak karakter WASD.
- Tidak membangun fitur memecat/merekrut karyawan dinamis atau dekorasi toko.

### Anti-Goals (Kegagalan Fatal)
- **Melanggar Pasal 12B:** Menulis kode *core gameplay*, *Phaser scenes*, mesin *Sistem Mato*, atau integrasi AI sebelum *kick-off* 12 Desember pukul 10.00 WIB → **DILARANG KERAS (diskualifikasi Pasal 30)**.
- **AI menghitung angka uang/Mato secara bebas** atau menghasilkan efek event tak terkendali → Seluruh angka uang dihitung deterministik di TypeScript dan seluruh delta dari AI dibatasi (*clamped*) via **Zod**.
- **SSR Crash Phaser di Next.js** (`window is not defined`) atau tampilan kanvas terpotong di resolusi proyektor `1280×720` / `1366×768`.
- **AI menggantung lama saat demo 5 menit:** Wajib *timeout* `10 detik` + *graceful fallback* berlabel transparan (*"Mode Cadangan"*), 1 Gemini API Key khusus presentasi, dan video cadangan 2 menit.

---

## 3. Constraints & Kepatuhan Tekinfo Hackathon 2026

- **Durasi & Jadwal:** 24 jam *on-site* (12 Des 10.00 WIB – 13 Des 10.00 WIB, *code freeze* tepat pukul 10.00 WIB; dilarang commit setelahnya).
- **Batas Persiapan Pra-Lomba (Pasal 12A vs 12B):**
  - **BOLEH disiapkan sebelum 12 Des 10.00 WIB:** Dokumen desain ini, wireframe UI, seluruh **aset visual & audio** (`public/assets/**` — Pasal 12A ayat 3), dataset terbuka (`data/minang-lore.json`, `data/scenarios.json`) + `docs/CREDITS.md`, serta **boilerplate kosong** Next.js + Phaser 3 + Tailwind + `@google/genai` + `zod` + `GEMINI.md` / `docs/`.
  - **DILARANG sebelum kick-off:** Seluruh kode di `src/game/`, `src/lib/game-engine.ts`, `src/lib/mato-calc.ts`, komponen gameplay, dan Route Handlers AI.
- **Persyaratan Git & Submission Wajib (Pasal 14, 16–19):**
  - Repo GitHub **Publik** dengan **riwayat commit bertahap selama 24 jam** dari anggota tim (dilarang memanipulasi commit).
  - **`README.md` di root repo wajib memuat 5 bagian *(Pasal 17 ayat 5)*:**
    1. Deskripsi produk.
    2. Teknologi dan *tools* yang digunakan.
    3. Petunjuk instalasi dan konfigurasi (*environment variables*).
    4. Petunjuk menjalankan produk.
    5. Penjelasan singkat implementasi AI.
  - **`Dokumentasi_NamaTim.pdf` wajib memuat 7 judul besar *(Pasal 18 ayat 2)*:**
    1. Latar belakang dan tujuan produk (keterkaitan dengan budaya Minangkabau).
    2. Deskripsi dan fitur utama produk.
    3. Teknologi dan *tools* yang digunakan.
    4. Arsitektur atau alur kerja sistem.
    5. Implementasi kecerdasan buatan.
    6. Hasil pengembangan dan pengujian.
    7. Sumber, aset, dan referensi pihak ketiga *(termasuk lisensi & atribusi sesuai Pasal 14)*.
  - **Berkas lain:** `Presentasi_NamaTim.pdf/.pptx` (untuk 5 menit Pitch + 5 menit Demo + 5 menit Q&A), `SuratKeaslian_NamaTim.pdf` (ditandatangani ketua tim tanpa materai), serta **Video Demonstrasi Cadangan ≤ 2 menit** (opsional namun sangat disarankan — Pasal 16).

---

## 4. Approaches Considered & Decisions

| Keputusan | Opsi Dipilih | Alternatif Ditolak & Alasan |
| :--- | :--- | :--- |
| **Game Engine** | **Hybrid: Phaser 3 + Next.js (TypeScript)** *(dipilih user)* | Pure React/Framer Motion (kurang terasa sebagai game engine 2D untuk kategori Game); Unity/Godot WebGL (rawan *merge conflict* scene untuk 4 orang, build WebGL lambat, butuh backend terpisah untuk API key). |
| **Penyimpanan Data** | **`localStorage` + Client Store** *(call saya)* | Supabase/Postgres — tidak dibutuhkan untuk single-player web game; menghemat 3–4 jam setup & menghilangkan titik gagal jaringan saat demo. |
| **Struktur Dialog AI** | ***Single-Turn* dengan Skenario Pembuka Terkurasi (`data/scenarios.json`)** *(call saya)* | Multi-turn chat AI per NPC — menambah endpoint, UI chat kompleks, dan risiko jeda 20–30 detik per pelanggan yang menghabiskan waktu demo 5 menit. |
| **Pemetaan *Kato Nan Ampek*** | **1-to-1 pada 4 Arketipe Pelanggan (`datuak`, `mahasiswa`, `adik_pelajar`, `sumando`)** *(call saya)* | Menggunakan `turis` + `bundo` — tidak mencakup *Kato Manurun* & *Kato Malereang* secara utuh; pemetaan 1-to-1 menjamin akurasi budaya di depan juri Padang. |
| **Format Aset Visual** | **Static PNG (`64×64` sprite + `128×128` 1 portrait netral/NPC) + animasi *tween* Phaser** *(call saya)* | Spritesheet multi-frame & 3 ekspresi portrait per NPC — melipatgandakan beban pembuatan aset pra-lomba tanpa menaikkan skor teknis secara signifikan. |
| **Kebijakan AI Demo** | **Live-first (Gemini Flash, timeout 10s) + Graceful Fallback transparan** *(mengikuti pilihan 1A user + Pasal 13 & 28)* | Strict live-only tanpa circuit-breaker — berisiko menggantung di panggung jika kuota/jaringan acara padat. Tetap disiapkan 1 API key khusus demo & video 2 menit. |

---

## 5. Game Design & Technical Architecture

### 5.1 Arsitektur Hybrid Phaser 3 ↔ Next.js

```mermaid
flowchart TB
    subgraph Browser["Browser Client (Next.js App Router)"]
        HUD["React HUD & Modals\n(Pasar, Dialog Kato AI, Event, Buku Mato, Tambo)"]
        STORE["Client Game Store + localStorage\n(game-engine.ts & mato-calc.ts — 100% Deterministik)"]
        BUS["Typed EventBus\n(src/game/event-bus.ts)"]
        PHASER["Phaser 3 Canvas 960x540\n(dynamic import, ssr: false)\nInterior Lapau, Sprites, Palung, SFX/BGM"]
        HUD <--> STORE
        HUD <--> BUS
        BUS <--> PHASER
    end

    subgraph Server["Next.js Route Handlers (Vercel)"]
        API1["POST /api/ai/dialogue\n(NPC + Kato Nan Ampek Evaluator)"]
        API2["POST /api/ai/event\n(Dynamic Event Director)"]
        API3["POST /api/ai/evaluate\n(AI Mentor Mamak Hari ke-100)"]
        LORE["data/minang-lore.json & data/scenarios.json\n(Cultural Grounding)"]
        FB["src/lib/ai/fallbacks.ts\n(Circuit-Breaker Fallback)"]
        API1 --> LORE
        API2 --> LORE
        API3 --> LORE
        API1 -.-> FB
        API2 -.-> FB
        API3 -.-> FB
    end

    GEMINI["Google Gemini API\n(@google/genai — gemini-2.5-flash)"]
    HUD -->|"JSON Request"| Server
    API1 -->|"Timeout 10s"| GEMINI
    API2 -->|"Timeout 10s"| GEMINI
    API3 -->|"Timeout 10s"| GEMINI
```

### 5.2 Pemetaan 1-to-1 *Kato Nan Ampek* ke 4 Arketipe Pelanggan

Seluruh 4 kaidah *Kato Nan Ampek* dapat dipelajari & diuji secara langsung melalui 4 karakter pelanggan yang datang ke *Lapau*:

| `CustomerArchetype` | Karakter di Game | Kaidah *Kato Nan Ampek* | Contoh Skenario Interaksi |
| :--- | :--- | :--- | :--- |
| `datuak` | **Datuak / Niniak Mamak** (lebih tua & dituakan) | **Kato Mandaki** *(hormat & halus ke yang lebih tua)* | Menyambut kedatangan Datuak & menjelaskan sajian adat (*Rendang / Gulai Tunjang*). |
| `mahasiswa` | **Mahasiswa / Kawan Perantau** (sebaya) | **Kato Mandata** *(akrab, setara & sopan ke teman sebaya)* | Mengobrol santai soal rindu kampung & rekomendasi lauk hemat (*Dendeng Balado / Ayam Pop*). |
| `adik_pelajar` | **Adik Pelajar** (lebih muda) | **Kato Manurun** *(lembut, ramah & membimbing ke yang lebih muda)* | Menjawab rasa ingin tahu pelajar soal sejarah masakan Minang & filosofi *Alam Takambang Jadi Guru*. |
| `sumando` | **Urang Sumando / Tamu Besan** (disegani / situasi sensitif) | **Kato Malereang** *(diplomatis, kiasan halus, menjaga perasaan)* | Menangani masukan halus soal rasa pedas/porsi atau perbincangan adat tanpa menyinggung perasaan. |

### 5.3 Kontrak `EventBus` (`src/game/event-bus.ts`)

1. **React → Phaser (`Commands`):**
   - `phase:change` → `{ phase: 'title' | 'morning' | 'noon' | 'evening' | 'settlement' | 'gameover', day: number }`
   - `etalase:update` → `{ dishes: Array<{ id: DishId; portions: number }> }`
   - `service:start` → `{ customers: Array<{ id: string; archetype: CustomerArchetype; dishId: DishId; scenarioId: string; isSpecial: boolean }> }`
   - `npc:react` → `{ customerId: string; mood: 'happy' | 'neutral' | 'upset'; cashDelta: number; repDelta: number }`
   - `audio:mute` → `{ muted: boolean }`
2. **Phaser → React (`Signals`):**
   - `scene:ready` → `{}`
   - `customer:select` → `{ customerId: string; archetype: CustomerArchetype; dishId: DishId; scenarioId: string }`
   - `service:complete` → `{}`

### 5.4 Mesin Ekonomi *Rolling Daily*, Moral & *Sistem Mato* (`src/lib/game-engine.ts` & `src/lib/mato-calc.ts`)

- **Kondisi Awal Merantau:** `cash = Rp 15.000.000`, `reputation = 50` (`0–100`), `teamMorale = 75` (`0–100`).
- **Skala 2 Mode Permainan:**
  - **Mode Penuh:** `totalRounds = 10`, `daysPerRound = 10` (Hari 10, 20, ..., 100).
  - **Mode Demo Juri:** `totalRounds = 3`, `daysPerRound = 33` (Babak 1: Hari 33, Babak 2: Hari 67, Babak 3: Hari 100 — total 100 hari; babak terakhir `34` hari).
- **Mekanisme *Rolling Daily Cashflow* (Anti-Bangkrut Babak 1 di Mode Demo!):**
  - Di **Fase Pagi**, pemain menentukan **rencana porsi masak per hari** untuk 5 lauk. Validasi modal kerja cukup memeriksa **`dailyIngredientCost <= cash`** (bukan `× 33 hari` di muka!).
  - Selama **Fase Siang**, engine menyimulasikan perputaran harian selama `daysPerRound` hari secara bergulir (*rolling*): setiap hari pemasukan harian memutar belanja bahan hari berikutnya, dikurangi biaya operasional tetap harian (`Rp 220.000/hari`: sewa, gas, listrik, uang sabun).
  - Permintaan harian tiap lauk dipengaruhi `reputation`, kondisi keramaian babak ini, dan **pengubah `teamMorale`**:
    - `teamMorale >= 70`: bonus efisiensi layanan `+5%` permintaan.
    - `teamMorale < 40`: penalti `-15%` permintaan (pelayanan melambat) & menjadi pemicu narasi di AI Event Sore.
  - Sisa porsi tak terjual dicatat sebagai `foodWastePortions` (biaya bahan sudah keluar tanpa pemasukan → langsung menurunkan laba).
- **4 Bahan Utama & 5 Lauk Andalan:**
  - Bahan: `cabai` (Rp 40rb–85rb/kg), `daging` (Rp 125rb–160rb/kg), `kelapa` (Rp 8rb–16rb/butir), `ayam_ikan` (Rp 32rb–55rb/kg).
  - Lauk: `rendang` (Rp 24.000), `dendeng` (Rp 22.000 — sangat sensitif cabai), `tunjang` (Rp 23.000), `ayam_pop` (Rp 20.000 — aman saat cabai mahal), `kakap` (Rp 28.000 — margin besar, rawan sisa).
- **4 Karyawan Kongsi *Sistem Mato* (Tetap, Total Mato Dijumlah Dinamis = `16,0`):**
  1. *Uda Beni* — Koki Kepala (`6.0` mato)
  2. *Uni Sari* — Kasir Kepala (`5.0` mato)
  3. *Ajo Rian* — *Palung* / Pelayan (`3.0` mato)
  4. *Budi* — Pencuci Piring (`2.0` mato)
- **Aturan Akuntansi P&L & *Panjar* yang Akurat:**
  - **`bonusTipRp`** (dari Dialog AI) dan **`event.cashDelta`** (dari Event Sore, tetap *flat* per peristiwa besar agar jelas dipahami pemain) masuk ke `totalOtherNetRp` sehingga **ikut memengaruhi `cash` DAN `grossProfit`** (Zakat 2,5% & Sistem Mato).
  - **`panjarAmount`** (ketika pemain menyetujui *panjar* karyawan di Event Sore): di schema AI, `cashDelta` **hanya** berisi dampak kas non-panjar; `game-engine.ts` memotong `panjarAmount` dari `cash` secara terpisah dan menambahkannya ke `employee.panjarHistory`. Karena *panjar* adalah **uang muka hak bagi hasil (bukan biaya operasional)**, ia **tidak** mengurangi `grossProfit` maupun Zakat 2,5%, melainkan dipotong langsung dari jatah terima bersih karyawan tersebut di Hari ke-100!
- **Rumus Tutup Buku Hari ke-100 (`calculateMatoSettlement`):**
  - `grossProfit = totalSalesRevenue - totalIngredientCost - totalFixedOpsCost + totalOtherNetRp`
  - `zakatAmount = grossProfit > 0 ? Math.round(grossProfit * 0.025) : 0`
  - `netProfit = grossProfit - zakatAmount`
  - `ownerShare = netProfit > 0 ? Math.round(netProfit * (ownerSharePct / 100)) : 0` *(default 50%; layar Tutup Buku menyediakan toggle simulasi `50:50` vs `55:45` untuk edukasi juri/pemain)*
  - `employeePool = netProfit > 0 ? netProfit - ownerShare : 0`
  - `totalMatoPoints = employees.reduce((sum, e) => sum + e.mato, 0)`
  - `valuePerMato = totalMatoPoints > 0 ? Math.floor(employeePool / totalMatoPoints) : 0`
  - Per karyawan: `totalPanjar = sum(panjarHistory)`, `grossEntitlement = Math.round(emp.mato * valuePerMato)`, `netTakeHome = grossEntitlement - totalPanjar`.
- **Kondisi Kalah Dini (*Bangkrut / Kongsi Bubar*):** Terjadi jika di akhir babak `cash < 0`, `reputation <= 0`, atau `teamMorale <= 0` → menampilkan layar evaluasi *AI Mentor Mamak* + tombol *Coba Merantau Lagi*.

### 5.5 Kontrak 3 Endpoint AI (`src/app/api/ai/*`)

Semua endpoint memakai `@google/genai` (`process.env.GEMINI_MODEL || 'gemini-2.5-flash'`), *Structured JSON Output*, validasi & *clamping* **Zod**, *timeout* `10 detik`, dan fallback terstruktur (`src/lib/ai/fallbacks.ts`) dengan `isFallback: boolean`.

| Endpoint | Input | Output Tervalidasi & Clamped |
| :--- | :--- | :--- |
| **`POST /api/ai/dialogue`** | `{ round, day, customerArchetype, dishId, scenarioId, openingLine, expectedKatoStyle, targetLoreId, playerMessage, chosenKatoStyle, unlockedLoreIds }` | `{ isFallback, npcReply, katoGrade: 'tepat' \| 'kurang_tepat' \| 'keliru', culturalScore: 0..100, mood: 'happy' \| 'neutral' \| 'upset', reputationDelta: -10..15, bonusTipRp: 0..150000, learningNote, unlockLoreId: string \| null }` |
| **`POST /api/ai/event`** | `{ round, day, cash, reputation, teamMorale, highestPriceIngredient, highestWasteDish, pastEventThemes, employees }` | `{ isFallback, title, narrative, culturalContext, category: 'pasar' \| 'karyawan' \| 'budaya' \| 'pelanggan', choices: [3 opsi] }` — tiap opsi punya `{ id, label, katoHint, effects: { cashDelta (-2jt..+2jt, non-panjar), reputationDelta (-15..+15), moraleDelta (-15..+15), panjarEmployeeId?, panjarAmount? (0..1jt), panjarReason?, unlockLoreId? }, outcomeText }` |
| **`POST /api/ai/evaluate`** | `{ mode, isGameOver, gameOverReason, finalDay, settlementSummary, teamMorale, totalFoodWastePortions, katoCorrectCount, katoTotalCount, unlockedLoreCount, decisionLog }` | `{ isFallback, titleRank, mamakSpeech, strengths: string[2..3], improvements: string[2], petatahPetitih: { minang, arti } }` |

### 5.6 Paket Persiapan Pra-Lomba *(Wajib Siap Sebelum Jam ke-0 — Legal Pasal 12A)*

Seluruh file berikut disiapkan **sebelum 12 Desember pukul 10.00 WIB** agar 24 jam kompetisi 100% fokus ke coding gameplay & AI (catat seluruh sumber di `docs/CREDITS.md` untuk Pasal 14):
1. **Background (`public/assets/bg/`):** 1 file `lapau-interior.png` (`960×540`, *cozy pixel art* interior RM Padang: etalase kaca, 3 meja makan, jendela untuk efek tint waktu).
2. **Sprites Kanvas (`public/assets/sprites/` — Static PNG `64×64` transparan, dianimasikan via *bobbing walk tween* di Phaser):** 7 file: `koki.png`, `kasir.png`, `palung.png`, `cust-datuak.png`, `cust-mahasiswa.png`, `cust-adik.png`, `cust-sumando.png`. *(Staf *Budi* tampil di UI Buku Mato; `BootScene` juga menyediakan fallback bentuk/warna otomatis bila file gambar gagal dimuat.)*
3. **Portraits Dialog (`public/assets/portraits/` — 1 PNG `128×128` ekspresi netral per tokoh; mood ditampilkan lewat bingkai warna & badge emotikon):** 5 file: `datuak.png`, `mahasiswa.png`, `adik.png`, `sumando.png`, `mamak.png`.
4. **Ikon (`public/assets/icons/` — PNG `48×48`):** 5 lauk (`rendang`, `dendeng`, `tunjang`, `ayam_pop`, `kakap`) + 4 bahan (`cabai`, `daging`, `kelapa`, `ayam_ikan`).
5. **Audio (`public/assets/audio/`):** 1 BGM *loop* saluang/talempong lembut (`bgm-lapau.mp3`) + 4 SFX (`coin.mp3`, `plate.mp3`, `chime.mp3`, `alert.mp3`).
6. **Dataset Budaya & Skenario Pembuka (`data/`):**
   - `data/minang-lore.json` — **12 Kartu Tambo Literasi** (5 filosofi lauk, 4 kaidah *Kato Nan Ampek*, 3 pilar *Sistem Mato*) + sumber referensi.
   - `data/scenarios.json` — **12–16 Skenario Pembuka NPC** (3–4 skenario per `CustomerArchetype`, masing-masing berisi `openingLine`, `contextHint`, `expectedKatoStyle`, `dishId`, `targetLoreId`, dan `quickReplies: string[3]` sebagai bantuan cepat selain ketik bebas).
7. **Boilerplate Kosong:** Repo GitHub publik berisi `create-next-app` + Tailwind + shadcn/ui + install `phaser`, `@google/genai`, `zod` + `GEMINI.md` & `docs/` (tanpa satu baris pun kode gameplay/Phaser Scene/AI!).

---

## 6. Pembagian Kerja 4 Orang & Sinkronisasi Antigravity (24 Jam)

Semua anggota bekerja di **1 repository GitHub Publik** dengan kontrak bersama `src/lib/types.ts`, `src/lib/constants.ts`, `src/lib/schemas.ts`, dan `tests/lib/schemas.test.ts` (dikunci pada Jam 0–2 di branch `main` setelah *kick-off*) dan **commit bertahap dari 4 akun GitHub** (Pasal 17 ayat 4).

| Role | Branch Git | Batas Folder Milik Sendiri | Tanggung Jawab 24 Jam |
| :--- | :--- | :--- | :--- |
| **Role 1 — Phaser 3 Scene & Audio** | `feat/role1-phaser-scene` | `src/game/**`, `src/components/game/PhaserContainer.tsx`, `tests/game/**` | *BootScene* (loader + fallback grafis) & *LapauScene* (`960×540`), etalase piring dinamis, animasi *tween* pelanggan & *Palung*, tint waktu Pagi–Malam, klik NPC `!`, emotikon reaksi + teks koin melayang, dan audio BGM/SFX lewat `EventBus`. |
| **Role 2 — React HUD, UI Fase & Buku Literasi** | `feat/role2-ui-hud` | `src/components/hud/**`, `src/components/phases/**`, `src/components/lore/**` | Layar Judul (Mode Penuh & Mode Demo Juri), HUD status, modal **Fase Pagi** (Pasar & slider porsi harian), modal **Dialog AI *Kato Nan Ampek*** (ketik bebas + 3 bantuan cepat + tag Kato), modal **Event Sore**, papan **Tutup Buku Sistem Mato** (termasuk toggle simulasi 50:50 / 55:45 & riwayat panjar), dan drawer **Buku Tambo Literasi (12 kartu)**. |
| **Role 3 — Game Engine & AI Engineer** | `feat/role3-engine-ai` | `src/lib/game-engine.ts`, `src/lib/mato-calc.ts`, `src/lib/store.ts`, `src/lib/ai/**`, `src/app/api/ai/**`, `tests/lib/**` *(selain `schemas.test.ts`)*, `tests/api/**` | State store + `localStorage` auto-save, kalkulasi deterministik *rolling daily* + *Sistem Mato* (+ unit test untuk bukti pengujian Pasal 18!), serta 3 endpoint Gemini AI (`dialogue`, `event`, `evaluate`) dengan grounding `minang-lore.json`, Zod clamping, dan timeout+fallback 10s. |
| **Role 4 — Integrasi, Balancing, QA & Berkas Wajib** | `feat/role4-qa-docs` + `main` | `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/components/ui/**`, `data/**`, `docs/**`, `GEMINI.md`, `README.md`, `tests/data/**`, `tests/setup/**` | Perakitan `src/app/page.tsx`, koordinasi *merge* tiap 2–3 jam, balancing ekonomi Mode Penuh & Mode Demo 3 Babak, playtest 100 hari berulang & dokumentasi hasil pengujian (Pasal 18 #6), deploy Vercel, rekam **Video Demo Cadangan ≤ 2 menit**, serta finalisasi `README.md`, `Dokumentasi_NamaTim.pdf`, `Presentasi_NamaTim`, dan `SuratKeaslian_NamaTim.pdf`. |

---

## 7. Checklist Kepatuhan Submission (Pasal 9, 16–20)

- [ ] **H-1 (11 Des ≤ 23.59 WIB):** Submit Nama Produk (`Rantau Tycoon: Kongsi 100 Hari`) & Deskripsi Singkat di `https://hackathon.hmjtekinfo.com`.
- [ ] **Kick-Off (12 Des 10.00 WIB):** Baru mulai menulis kode inti, *Phaser scenes*, dan API AI dengan riwayat commit bertahap selama 24 jam.
- [ ] **Sebelum Code Freeze (13 Des 10.00 WIB):**
  - [ ] Link live Vercel berjalan lancar (Mode Demo Juri 3 Babak selesai dalam ~4 menit).
  - [ ] Repo GitHub **Publik** + `README.md` memuat lengkap **5 poin wajib Pasal 17 ayat 5**.
  - [ ] `Dokumentasi_NamaTim.pdf` memuat lengkap **7 judul besar Pasal 18 ayat 2** + seluruh atribusi Pasal 14 + bukti pengujian/unit test.
  - [ ] `Presentasi_NamaTim.pdf/.pptx` untuk alokasi **5 menit Pitch + 5 menit Demo + 5 menit Q&A**.
  - [ ] `SuratKeaslian_NamaTim.pdf` (ditandatangani ketua tim tanpa materai).
  - [ ] Video demonstrasi cadangan ≤ 2 menit.
- [ ] **Pukul 10.00 WIB (13 Des):** **STOP commit** (dilarang ubah source code setelah *code freeze*).

---

## 8. What's Left to the Builder

Diserahkan kepada tim saat eksekusi 24 jam tanpa perlu mengubah dokumen desain ini:
- Kecepatan jalan & gaya *tween* animasi karakter/partikel di Phaser 3.
- Pilihan implementasi client store (`zustand` atau React Context + `useReducer`).
- Variasi *microcopy* tutorial, warna badge halus Tailwind, dan detail tata letak responsif di layar proyektor vs HP.
