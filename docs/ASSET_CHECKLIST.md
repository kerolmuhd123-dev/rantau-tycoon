# Checklist Aset Visual & Audio Pra-Lomba (Legal Pasal 12A ayat 3)

Total **27 file aset** yang boleh disiapkan sebelum *kick-off* 12 Desember pukul 10.00 WIB.
Setiap aset yang digunakan dari pihak ketiga atau dibuat dengan tool generator WAJIB dicatat sumber/lisensinya di `docs/CREDITS.md` (Pasal 14).

> **Pengaman Teknis:** `BootScene` akan membuat tekstur fallback berwarna secara otomatis jika ada aset yang belum sempat dimasukkan, namun memiliki seluruh aset pixel-art/ilustrasi lengkap sangat mendongkrak skor **UI/UX & Gameplay (15%)** dan peluang ***Best Visual Art***.

---

## 1. Background Interior (`public/assets/bg/` — 1 File)
| File | Ukuran & Format | Deskripsi | Status |
| :--- | :--- | :--- | :---: |
| `lapau-interior.png` | `960×540` PNG | Interior Rumah Makan Padang bergaya *cozy pixel art*: etalase kaca piring di belakang, 3 meja makan di tengah, jendela luar (untuk efek tint Pagi/Siang/Sore/Malam), aksen kayu hangat & ornamen Minang elegan. | [ ] |

## 2. Character Sprites Kanvas (`public/assets/sprites/` — 7 File)
Format **Static PNG transparan `64×64`** (dianimasikan di Phaser memakai *bobbing walk tween*, tidak perlu spritesheet multi-frame):
| File | Karakter | Status |
| :--- | :--- | :---: |
| `koki.png` | Uda Beni (Koki Kepala di belakang etalase) | [ ] |
| `kasir.png` | Uni Sari (Kasir Kepala di meja kasir) | [ ] |
| `palung.png` | Ajo Rian (*Palung* membawa tumpukan piring khas RM Padang) | [ ] |
| `cust-datuak.png` | Pelanggan Datuak / Niniak Mamak (*Kato Mandaki*) | [ ] |
| `cust-mahasiswa.png` | Pelanggan Mahasiswa / Kawan Perantau (*Kato Mandata*) | [ ] |
| `cust-adik.png` | Pelanggan Adik Pelajar (*Kato Manurun*) | [ ] |
| `cust-sumando.png` | Pelanggan Urang Sumando / Tamu Besan (*Kato Malereang*) | [ ] |

## 3. Portraits Dialog React (`public/assets/portraits/` — 5 File)
Format **1 PNG `128×128` ekspresi netral per tokoh** (mood `happy/neutral/upset` ditampilkan lewat bingkai warna & badge emotikon di UI):
| File | Tokoh | Status |
| :--- | :--- | :---: |
| `datuak.png` | Portrait Datuak | [ ] |
| `mahasiswa.png` | Portrait Mahasiswa Perantau | [ ] |
| `adik.png` | Portrait Adik Pelajar | [ ] |
| `sumando.png` | Portrait Urang Sumando | [ ] |
| `mamak.png` | Portrait Mamak Mentor (Rapor Hari ke-100) | [ ] |

## 4. Ikon Lauk & Bahan (`public/assets/icons/` — 9 File)
Format **PNG transparan `48×48`**:
| File | Jenis | Nama | Status |
| :--- | :--- | :--- | :---: |
| `rendang.png` | Lauk | Rendang Daging | [ ] |
| `dendeng.png` | Lauk | Dendeng Balado | [ ] |
| `tunjang.png` | Lauk | Gulai Tunjang | [ ] |
| `ayam_pop.png` | Lauk | Ayam Pop | [ ] |
| `kakap.png` | Lauk | Gulai Kakap | [ ] |
| `cabai.png` | Bahan | Cabai Merah Keriting | [ ] |
| `daging.png` | Bahan | Daging Sapi | [ ] |
| `kelapa.png` | Bahan | Kelapa / Santan | [ ] |
| `ayam_ikan.png` | Bahan | Ayam & Ikan Kakap | [ ] |

## 5. Audio BGM & SFX (`public/assets/audio/` — 5 File)
Format **MP3 ringan (< 1 MB untuk BGM, < 100 KB untuk SFX)**:
| File | Kegunaan | Status |
| :--- | :--- | :---: |
| `bgm-lapau.mp3` | Loop musik latar bernuansa saluang / talempong lembut | [ ] |
| `coin.mp3` | SFX pemasukan kas / tip | [ ] |
| `plate.mp3` | SFX *Palung* menaruh piring di meja | [ ] |
| `chime.mp3` | SFX kartu *Buku Tambo* baru terbuka / *Kato* tepat | [ ] |
| `alert.mp3` | SFX pelanggan `!` muncul atau peringatan harga/kato keliru | [ ] |
