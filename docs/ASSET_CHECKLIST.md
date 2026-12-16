# Checklist Aset Visual & Audio Pra-Lomba (Legal Pasal 12A ayat 3)

Total **27 file aset** yang disiapkan sebelum *kick-off* 12 Desember pukul 10.00 WIB.
Seluruh sumber/metode pembuatan telah dicatat di `docs/CREDITS.md` (Pasal 14 & Pasal 28).

> **Pengaman Teknis:** `BootScene` tetap menyediakan tekstur fallback berwarna secara otomatis jika suatu saat ada aset yang gagal dimuat.

---

## 1. Background Interior (`public/assets/bg/` — 1 File)
| File | Ukuran & Format | Deskripsi | Status |
| :--- | :--- | :--- | :---: |
| `lapau-interior.png` | `960×540` PNG | Interior Rumah Makan Padang bergaya *cozy pixel art*: etalase kaca piring di belakang, 3 meja makan di tengah, jendela luar (untuk efek tint Pagi/Siang/Sore/Malam), aksen kayu hangat & ornamen Minang elegan. | [x] |

## 2. Character Sprites Kanvas (`public/assets/sprites/` — 7 File)
Format **Static PNG transparan `64×64`** (dianimasikan di Phaser memakai *bobbing walk tween*, tidak perlu spritesheet multi-frame):
| File | Karakter | Status |
| :--- | :--- | :---: |
| `koki.png` | Uda Beni (Koki Kepala di belakang etalase) | [x] |
| `kasir.png` | Uni Sari (Kasir Kepala di meja kasir) | [x] |
| `palung.png` | Ajo Rian (*Palung* membawa tumpukan piring khas RM Padang) | [x] |
| `cust-datuak.png` | Pelanggan Datuak / Niniak Mamak (*Kato Mandaki*) | [x] |
| `cust-mahasiswa.png` | Pelanggan Mahasiswa / Kawan Perantau (*Kato Mandata*) | [x] |
| `cust-adik.png` | Pelanggan Adik Pelajar (*Kato Manurun*) | [x] |
| `cust-sumando.png` | Pelanggan Urang Sumando / Tamu Besan (*Kato Malereang*) | [x] |

## 3. Portraits Dialog React (`public/assets/portraits/` — 5 File)
Format **1 PNG `128×128` ekspresi netral per tokoh** (mood `happy/neutral/upset` ditampilkan lewat bingkai warna & badge emotikon di UI):
| File | Tokoh | Status |
| :--- | :--- | :---: |
| `datuak.png` | Portrait Datuak | [x] |
| `mahasiswa.png` | Portrait Mahasiswa Perantau | [x] |
| `adik.png` | Portrait Adik Pelajar | [x] |
| `sumando.png` | Portrait Urang Sumando | [x] |
| `mamak.png` | Portrait Mamak Mentor (Rapor Hari ke-100) | [x] |

## 4. Ikon Lauk & Bahan (`public/assets/icons/` — 9 File)
Format **PNG transparan `48×48`**:
| File | Jenis | Nama | Status |
| :--- | :--- | :--- | :---: |
| `rendang.png` | Lauk | Rendang Daging | [x] |
| `dendeng.png` | Lauk | Dendeng Balado | [x] |
| `tunjang.png` | Lauk | Gulai Tunjang | [x] |
| `ayam_pop.png` | Lauk | Ayam Pop | [x] |
| `kakap.png` | Lauk | Gulai Kakap | [x] |
| `cabai.png` | Bahan | Cabai Merah Keriting | [x] |
| `daging.png` | Bahan | Daging Sapi | [x] |
| `kelapa.png` | Bahan | Kelapa / Santan | [x] |
| `ayam_ikan.png` | Bahan | Ayam & Ikan Kakap | [x] |

## 5. Audio BGM & SFX (`public/assets/audio/` — 5 File)
Format **WAV 16-bit mono 22050 Hz ringan** (seamless loop tanpa padding gap MP3; didukung penuh Phaser 3):
| File | Kegunaan | Status |
| :--- | :--- | :---: |
| `bgm-lapau.wav` | Loop musik latar 16 detik bernuansa pentatonik saluang & talempong lembut (~689 KB) | [x] |
| `coin.wav` | SFX pemasukan kas / tip (~15 KB) | [x] |
| `plate.wav` | SFX *Palung* menaruh piring di meja (~10 KB) | [x] |
| `chime.wav` | SFX kartu *Buku Tambo* baru terbuka / *Kato* tepat (~29 KB) | [x] |
| `alert.wav` | SFX pelanggan `!` muncul atau peringatan harga/kato keliru (~18 KB) | [x] |
