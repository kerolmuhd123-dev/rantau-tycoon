# Sumber, Aset & Referensi Pihak Ketiga (Pasal 14 & Pasal 18 #7)

Daftar seluruh library open-source, model AI, aset visual/audio, dan referensi budaya Minangkabau yang digunakan dalam **Rantau Tycoon: Kongsi 100 Hari**.

## 1. Framework, Engine & Library Open-Source
| Nama | Versi / Kegunaan | Lisensi | Tautan |
| :--- | :--- | :--- | :--- |
| Next.js | Framework web full-stack (App Router) | MIT | https://nextjs.org |
| React & React DOM | UI library | MIT | https://react.dev |
| Phaser 3 | HTML5 2D Game Engine (`LapauScene`) | MIT | https://phaser.io |
| Tailwind CSS | Utility-first CSS framework | MIT | https://tailwindcss.com |
| shadcn/ui & `@base-ui/react` | Komponen UI aksesibel (`base-nova`) | MIT | https://ui.shadcn.com & https://base-ui.com |
| `cn` | Utility penggabung kelas Tailwind | MIT | https://www.npmjs.com/package/cn |
| Lucide React | Set ikon UI | ISC | https://lucide.dev |
| Zustand | Client state management | MIT | https://zustand.docs.pmnd.rs |
| Zod | Validasi & clamping skema runtime | MIT | https://zod.dev |
| Vitest | Unit & integration test runner | MIT | https://vitest.dev |
| Plus Jakarta Sans (`next/font/google`) | Tipografi utama UI (*Warm Modern Minang*) | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Plus+Jakarta+Sans |

## 2. Layanan & Model Kecerdasan Buatan (AI)
| Nama | Kegunaan | Provider |
| :--- | :--- | :--- |
| Google Gemini API (`@google/genai`, model `gemini-2.5-flash`) | Evaluasi dialog *Kato Nan Ampek*, *Dynamic Event Director*, dan *AI Mentor Mamak* | Google AI / Google DeepMind |

## 3. Aset Visual & Audio *(Disiapkan pada Tahap A sesuai Pasal 12A ayat 3)*
| File Aset | Pembuat / Sumber | Lisensi |
| :--- | :--- | :--- |
| `public/assets/bg/lapau-interior.png` | Aset kustom *pixel-art* dibuat tim dibantu Google Antigravity Image Generator (Nano Banana) & diolah dengan Pillow | Karya proyek tim (non-komersial / bebas pakai kompetisi) |
| `public/assets/sprites/*.png` (7 file) | Aset kustom *pixel-art* dibuat tim dibantu Google Antigravity Image Generator (Nano Banana), *chroma-key* & *sizing* 64×64 via Pillow | Karya proyek tim |
| `public/assets/portraits/*.png` (5 file) | Aset kustom *pixel-art* dibuat tim dibantu Google Antigravity Image Generator (Nano Banana), *crop* 128×128 via Pillow | Karya proyek tim |
| `public/assets/icons/*.png` (9 file) | Aset kustom *pixel-art* dibuat tim dibantu Google Antigravity Image Generator (Nano Banana), *chroma-key* & *sizing* 48×48 via Pillow | Karya proyek tim |
| `public/assets/audio/*.wav` (5 file) | Audio prosedural orisinal disintesis tim memakai Python (`wave`/`math`, melodi pentatonik terinspirasi saluang & talempong) | Original karya tim (CC0 / bebas hak cipta) |

## 4. Referensi Budaya Minangkabau (`data/minang-lore.json`)
- A.A. Navis, *Alam Terkembang Jadi Guru: Adat dan Kebudayaan Minangkabau* (konsep *Kato Nan Ampek*, *Adat Basandi Syarak*, dan budaya merantau).
- Literatur ekonomi tradisional Sumatera Barat mengenai *Sistem Mato* (pembagian laba bersih siklus 100 hari, Zakat usaha 2,5%, rasio pemodal–pengelola, dan *panjar* di Rumah Makan Padang).
- Dokumentasi kuliner tradisional Sumatera Barat (Rendang Payakumbuh/Darek, Dendeng Balado, Gulai Tunjang, Ayam Pop Bukittinggi, Gulai Kakap Pesisir).
