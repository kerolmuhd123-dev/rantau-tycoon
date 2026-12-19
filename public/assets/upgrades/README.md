# Override PNG Perabot (Opsional)

Secara default seluruh wujud perabot level 1–3 digambar langsung dengan kode pixel-art di `src/game/upgrade-textures.ts`.

Jika ingin mengganti salah satu level dengan gambar PNG buatan sendiri, letakkan file PNG transparan di folder ini dengan nama `<id>-lv<n>.png`. `BootScene` akan mendeteksinya secara otomatis; bila file tidak ada atau gagal dimuat, game kembali ke versi kode tanpa error di console.

## Ukuran & Titik Jangkar (Kanvas Lapau 960×540)

| File | Ukuran (px) | Origin (`originX, originY`) | Posisi di Kanvas (`x, y`) | Catatan |
| :--- | :---: | :---: | :---: | :--- |
| `meja_kursi-lv1.png` | `164 × 126` | `0.5, 0.27` (`34/126`) | `(395, 318)`, `(592, 392)`, `(765, 318)` | Dipakai untuk ketiga kelompok meja (y-sorted) |
| `meja_kursi-lv2.png` | `164 × 126` | `0.5, 0.27` (`34/126`) | `(395, 318)`, `(592, 392)`, `(765, 318)` | Area piring di tengah meja (`x=82, y=38`) jaga tetap rata |
| `meja_kursi-lv3.png` | `164 × 126` | `0.5, 0.27` (`34/126`) | `(395, 318)`, `(592, 392)`, `(765, 318)` | Vas/lampu kecil diletakkan di sudut kiri-belakang meja |
| `dapur-lv1.png` | `188 × 146` | `0.5, 0.425` (`62/146`) | `(162, 260)` | Menutupi meja kiri (`76..248, 230..328`) |
| `dapur-lv2.png` | `188 × 178` | `0.5, 0.528` (`94/178`) | `(162, 260)` | Termasuk rak bumbu di dinding bawah jendela |
| `dapur-lv3.png` | `192 × 188` | `0.5, 0.553` (`104/188`) | `(162, 260)` | Termasuk rak piring & bumbu + kompor besar |
| `etalase-lv1.png` | `244 × 178` | `0.5, 0.5` | `(584, 177)` | Dirender di belakang tumpukan piring lauk (`depth 8`) |
| `etalase-lv2.png` | `248 × 182` | `0.5, 0.5` | `(584, 177)` | Bingkai emas + lampu hangat di dalam rak |
| `etalase-lv3.png` | `264 × 216` | `0.5, 0.5` | `(584, 162)` | Termasuk atap gonjong Rumah Gadang di atas etalase |
| `lampu-lv1.png` | `64 × 70` | `0.5, 0` | `(300, 50)` | Menggantung dari balok atap (`y=50`) |
| `lampu-lv2.png` | `176 × 76` | `0.5, 0` | `(300, 50)` | Tiga lampu anyaman rotan |
| `lampu-lv3.png` | `192 × 86` | `0.5, 0` | `(300, 50)` | Lampu gantung besar (tint ruangan hangat otomatis aktif) |
| `kipas-lv1.png` | `60 × 60` | `0.5, 0.5` | `(846, 142)` | Kipas dinding kanan |
| `kipas-lv2.png` | `116 × 100` | `0.5, 0.5` | `(820, 120)` | Kipas langit-langit kanan |
| `kipas-lv3.png` | `166 × 104` | `0.5, 0.5` | `(803, 120)` | Dua kipas langit-langit (tirai jendela tetap dirender) |
| `lantai-lv1.png` | `904 × 286` | `0, 0` | `(28, 224)` | Transparan di luar trapesium lantai & siluet perabot asli |
| `lantai-lv2.png` | `904 × 286` | `0, 0` | `(28, 224)` | Kayu jati gelap mengilap |
| `lantai-lv3.png` | `904 × 286` | `0, 0` | `(28, 224)` | Kayu jati + permadani songket di `(232..498, 418..496)` |
