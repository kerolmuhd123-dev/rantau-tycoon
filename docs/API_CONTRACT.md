# API & EventBus Contract — Rantau Tycoon: Kongsi 100 Hari

Dokumen ini adalah kontrak bersama antara **Role 1 (Phaser 3)**, **Role 2 (React UI)**, dan **Role 3 (Game Engine & Gemini AI)**. Perubahan field wajib disepakati seluruh tim sebelum merge.

---

## 1. Shared Domain Identifiers (`src/lib/types.ts`)

```ts
export type DishId = 'rendang' | 'dendeng' | 'tunjang' | 'ayam_pop' | 'kakap';
export type IngredientId = 'cabai' | 'daging' | 'kelapa' | 'ayam_ikan';
export type CustomerArchetype = 'datuak' | 'mahasiswa' | 'adik_pelajar' | 'sumando';
export type KatoStyle = 'mandaki' | 'mandata' | 'manurun' | 'malereang';
export type GamePhase = 'title' | 'morning' | 'noon' | 'evening' | 'settlement' | 'gameover';
export type GameMode = 'full' | 'demo';
export type EmployeeId = 'beni' | 'sari' | 'rian' | 'budi';
export type MoodType = 'happy' | 'neutral' | 'upset';
```

### Pemetaan 1-to-1 *Kato Nan Ampek*
| `CustomerArchetype` | `expectedKatoStyle` |
| :--- | :--- |
| `datuak` | `mandaki` |
| `mahasiswa` | `mandata` |
| `adik_pelajar` | `manurun` |
| `sumando` | `malereang` |

---

## 2. Typed EventBus (`src/game/event-bus.ts`)

### Commands (React → Phaser)
| Event Name | Payload | Efek di `LapauScene` |
| :--- | :--- | :--- |
| `phase:change` | `{ phase: 'title' \| 'morning' \| 'noon' \| 'evening' \| 'settlement' \| 'gameover'; day: number }` | Ubah tint pencahayaan pagi/siang/sore/malam, serta bersihkan antrean pelanggan pada `'title'` atau `'gameover'`. |
| `etalase:update` | `{ dishes: Array<{ id: DishId; portions: number }> }` | Update visual tumpukan piring 5 lauk di etalase kaca. |
| `service:start` | `{ customers: Array<{ id: string; archetype: CustomerArchetype; dishId: DishId; scenarioId: string; isSpecial: boolean }> }` | Spawn antrean pelanggan, gerakkan *Palung* antar piring, munculkan ikon `!` pada pelanggan spesial. |
| `npc:react` | `{ customerId: string; mood: MoodType; cashDelta: number; repDelta: number }` | Tampilkan emotikon reaksi, teks melayang `+Rp / +Rep`, dan SFX. |
| `audio:mute` | `{ muted: boolean }` | Mute/unmute BGM & SFX Phaser. |

### Signals (Phaser → React)
| Event Name | Payload | Efek di React UI |
| :--- | :--- | :--- |
| `scene:ready` | `{}` | Hilangkan loading overlay kanvas. |
| `customer:select` | `{ customerId: string; archetype: CustomerArchetype; dishId: DishId; scenarioId: string }` | Buka `DialogueModal` untuk skenario pelanggan yang diklik. |
| `service:complete` | `{}` | Aktifkan tombol lanjut ke **Fase Sore**. |

---

## 3. AI REST Endpoints (`src/app/api/ai/*`)

Semua endpoint menerima `Content-Type: application/json`, memvalidasi input & output memakai **Zod**, menjalankan Gemini Flash (`process.env.GEMINI_MODEL || 'gemini-2.5-flash'`) dengan **timeout `10_000 ms`**, dan pada kegagalan/429/timeout mengembalikan HTTP `200` dengan fallback valid bertanda `isFallback: true`.

### 3.1 `POST /api/ai/dialogue`
Menilai dialog bebas pemain terhadap *Kato Nan Ampek* & literasi kuliner/adat Minang (single-turn, **evaluasi berbasis isi pesan / *content-first***).

**Request JSON (`openingLine` berasal dari prefetch dinamis `/api/ai/dialogue-opening` atau fallback `data/scenarios.json`):**
```json
{
  "round": 1,
  "day": 33,
  "customerArchetype": "datuak",
  "dishId": "rendang",
  "scenarioId": "scn-datuak-rendang",
  "openingLine": "Salamaik siang, Nak. Harum bana randang di lapau ko. Kalau anak mudo tahu, apo makna ampek unsur bahan randang dalam adat kito?",
  "expectedKatoStyle": "mandaki",
  "targetLoreId": "lore-rendang",
  "playerMessage": "Salamaik siang Datuak, rendang dimasak lamo jo santan karambia sampai kariang jadi awet untuak bekal marantau.",
  "chosenKatoStyle": "mandaki",
  "unlockedLoreIds": []
}
```

**Response JSON (HTTP 200 — Zod clamped):**
```json
{
  "isFallback": false,
  "npcReply": "Elok bana tutur anak mudo ko, santan jo rempah memang jadi kuncinyo...",
  "katoGrade": "tepat",
  "culturalScore": 92,
  "mood": "happy",
  "reputationDelta": 10,
  "bonusTipRp": 100000,
  "learningNote": "Kato Mandaki digunakan saat berbicara kepada orang yang lebih tua/dituakan seperti Datuak.",
  "unlockLoreId": "lore-rendang"
}
```
**Bounds & Aturan Evaluasi *Content-First*:** `katoGrade`: `'tepat' | 'kurang_tepat' | 'keliru'`, `culturalScore`: `0..100`, `reputationDelta`: `-10..15`, `bonusTipRp`: `0..150_000`.
- `npcReply` menggunakan **Bahasa Minangkabau** yang alami sesuai karakter & emosi; `learningNote` menggunakan **Bahasa Indonesia** yang jelas dan edukatif.
- Skema internal model menilai `playerTone` (`sopan | datar | kasar_atau_tidak_sopan`) & `toneReason` sebelum menulis `npcReply` (kedua field internal ini tidak dikembalikan ke klien).
- Isi teks pemain menjadi penentu utama: pesan kasar, ketus, meremehkan, atau sapaan tidak pantas kepada tokoh dituakan (`datuak`/`sumando`) wajib terkunci konsisten menjadi `katoGrade: 'keliru'`, `mood: 'upset'`, `reputationDelta <= -6`, `bonusTipRp: 0`, dan `unlockLoreId: null` — baik pada live AI maupun *Mode Cadangan* — **meskipun tombol label Kato yang dipilih benar**.
- Jika `katoGrade !== 'keliru'`, `unlockLoreId` divalidasi harus berada dalam daftar 12 ID valid `data/minang-lore.json` (default ke `targetLoreId` bila belum terbuka).

### 3.1b `POST /api/ai/dialogue-opening`
Menghasilkan **penilaian reputasi babak (`reputationAssessment`)** sekaligus **batch sapaan pembuka dinamis berbahasa Minangkabau** (dipanggil sekali per babak saat pemain menekan **"Buka Lapau!"**) untuk 1–2 pelanggan spesial agar jumlah tamu visual di Phaser, permintaan harian, dan dialog keempat karakter selaras dengan reputasi & kondisi lapau terkini.

**Request JSON:**
```json
{
  "round": 1,
  "day": 0,
  "cash": 15000000,
  "reputation": 58,
  "teamMorale": 80,
  "crowdMultiplier": 1.18,
  "highestPriceIngredient": "cabai",
  "highestWasteDish": "kakap",
  "unlockedLoreIds": [],
  "pastOpeningTopics": ["datuak-rendang-empat-unsur"],
  "recentDecisions": ["Melayani Datuak (Rendang Daging) — tutur tepat"],
  "customers": [
    {
      "customerId": "r1-sp-1-scn-datuak-rendang",
      "archetype": "datuak",
      "expectedKatoStyle": "mandaki",
      "dishId": "rendang",
      "targetLoreId": "lore-rendang",
      "fallbackScenarioId": "scn-datuak-rendang"
    }
  ]
}
```

**Response JSON (HTTP 200 — Zod validated & tier-clamped):**
```json
{
  "isFallback": false,
  "reputationAssessment": {
    "trafficLevel": "normal",
    "demandImpactPct": 3,
    "regularCustomerCount": 4,
    "wordOfMouth": "Lapau ko mulai dikenal di pasa, pelanggan tetap mulai baliak makan siang.",
    "reason": "Reputasi stabil cenderung naik menjaga arus pelanggan tetap sehat."
  },
  "openings": [
    {
      "customerId": "r1-sp-1-scn-datuak-rendang",
      "openingLine": "Salamaik siang, Nak. Rami bana lapau ko hari gajian, padahal harago lado sadang malonjak. Baa caro anak mudo manjago marwah randang?",
      "contextHint": "Datuak menanyakan keteguhan menjaga mutu rendang saat harga cabai melonjak (Kato Mandaki).",
      "quickReplies": [
        "Salamaik siang, Datuak. Walau lado maha, kami tatap manjago takaran rempah jo santan supayo raso randang indak barubah.",
        "Siang Pak, kami usahakan bumbunya tetap pas meski cabai mahal.",
        "Ribet amat Pak, yang penting laku aja lah."
      ],
      "topicTag": "datuak-cabai-mahal-mutu-randang"
    }
  ]
}
```
**Bounds, Tier-Clamping & Fallback:**
- `reputationAssessment` dinilai AI sebelum `openings` dan dikunci ketat per tingkat reputasi agar tidak pernah bertolak belakang:
  - Reputasi `< 35` (`sepi`): `regularCustomerCount` `0..1`, `demandImpactPct` `-20..-5` (%).
  - Reputasi `35..69` (`normal`): `regularCustomerCount` `2..4`, `demandImpactPct` `-5..5` (%).
  - Reputasi `>= 70` (`ramai`): `regularCustomerCount` `5..7`, `demandImpactPct` `5..20` (%).
- `demandImpactPct` hanya menjadi modifier ter-clamp di dalam `simulateRollingRound` (`src/lib/game-engine.ts`); seluruh angka Rupiah, HPP, Zakat 2,5%, dan Sistem Mato tetap **100% deterministik**.
- `customers.length`: `1..4`, `quickReplies.length === 3` (indeks 0 santun/tepat, indeks 1 netral, indeks 2 keliru/ketus; diacak *Fisher-Yates* di UI), `openingLine` & `wordOfMouth` dalam Bahasa Minangkabau alami, `contextHint` & `reason` dalam Bahasa Indonesia, `pastOpeningTopics` dibatasi 12 tema terakhir, `recentDecisions` opsional maks. 6 entri terakhir. Jika Gemini gagal/429/timeout `10_000 ms`, endpoint tetap mengembalikan HTTP `200` dengan `isFallback: true` memakai `reputationAssessment` deterministik dan skenario cadangan dari `data/scenarios.json`.

### 3.2 `POST /api/ai/event`
Menghasilkan 1 peristiwa dinamis & dilema khas perantauan/kongsi di Fase Sore.

**Request JSON:**
```json
{
  "round": 1,
  "day": 33,
  "cash": 18500000,
  "reputation": 60,
  "teamMorale": 75,
  "highestPriceIngredient": "cabai",
  "highestWasteDish": "kakap",
  "pastEventThemes": [],
  "employees": [
    { "id": "beni", "name": "Uda Beni", "role": "Koki Kepala", "mato": 6 },
    { "id": "sari", "name": "Uni Sari", "role": "Kasir Kepala", "mato": 5 },
    { "id": "rian", "name": "Ajo Rian", "role": "Palung", "mato": 3 },
    { "id": "budi", "name": "Budi", "role": "Pencuci Piring", "mato": 2 }
  ]
}
```

**Response JSON (HTTP 200 — Zod clamped):**
```json
{
  "isFallback": false,
  "title": "Ajo Rian Minta Panjar Kuliah Adik",
  "narrative": "Setelah layanan siang ramai, Ajo Rian menghampiri dengan sungkan...",
  "culturalContext": "Dalam Sistem Mato, karyawan boleh mengambil panjar yang dipotong di hari ke-100.",
  "category": "karyawan",
  "choices": [
    {
      "id": "opt-1",
      "label": "Berikan panjar Rp 500.000 dengan pencatatan transparan",
      "katoHint": "Kato Manurun — lembut & mendukung",
      "effects": {
        "cashDelta": 0,
        "reputationDelta": 3,
        "moraleDelta": 10,
        "panjarEmployeeId": "rian",
        "panjarAmount": 500000,
        "panjarReason": "Biaya kuliah adik di kampung",
        "unlockLoreId": "lore-panjar-rantau"
      },
      "outcomeText": "Ajo Rian lega dan semakin bersemangat melayani pelanggan."
    }
  ]
}
```
**Bounds & Invarian *Panjar*:** `choices.length === 3`, `cashDelta`: `-2_000_000..2_000_000` (HANYA non-panjar!), `reputationDelta`: `-15..15`, `moraleDelta`: `-15..15`, `panjarAmount`: `0..1_000_000`. **Aturan `panjarEmployeeId`:** Jika `panjarAmount > 0`, `panjarEmployeeId` WAJIB valid (`'beni' | 'sari' | 'rian' | 'budi'`); jika `panjarEmployeeId` `null`/kosong/tidak valid atau `panjarAmount <= 0`, `clampEventEffects()` menormalkan `panjarAmount = 0` dan `panjarEmployeeId = null`.

### 3.3 `POST /api/ai/evaluate`
Menghasilkan rapor kepemimpinan *AI Mentor Mamak*, gelar Saudagar, dan *petatah-petitih* di Hari ke-100 (atau saat *Game Over*).

**Request JSON (`decisionLog` bertipe `DecisionLogEntry[]`):**
```json
{
  "mode": "demo",
  "isGameOver": false,
  "gameOverReason": null,
  "finalDay": 100,
  "settlementSummary": {
    "grossProfit": 61538462,
    "zakatAmount": 1538462,
    "netProfit": 60000000,
    "valuePerMato": 1875000
  },
  "teamMorale": 82,
  "totalFoodWastePortions": 45,
  "katoCorrectCount": 4,
  "katoTotalCount": 5,
  "unlockedLoreCount": 8,
  "decisionLog": [
    { "round": 1, "day": 33, "phase": "evening", "summary": "Memberi panjar Ajo Rian Rp 500.000 secara transparan" }
  ]
}
```
*(Saat kalah dini: `isGameOver: true`, `gameOverReason: 'cash' | 'reputation' | 'morale'`, `finalDay < 100`.)*

**Response JSON (HTTP 200):**
```json
{
  "isFallback": false,
  "titleRank": "Saudagar Tangguh",
  "mamakSpeech": "Alhamdulillah, kongsi 100 hari berjalan rukun dan jujur...",
  "strengths": ["Tata krama Kato Nan Ampek sangat baik", "Transparansi panjar menjaga moral tim"],
  "improvements": ["Kurangi porsi Gulai Kakap saat hari hujan untuk menekan sisa lauk", "Kumpulkan 4 kartu Tambo tersisa"],
  "petatahPetitih": {
    "minang": "Dima bumi dipijak, di sinan langik dijunjuang.",
    "arti": "Di mana pun kita merantau, junjung tinggi adat dan kearifan setempat."
  }
}
```
