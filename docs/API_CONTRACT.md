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
Menilai dialog bebas pemain terhadap *Kato Nan Ampek* & literasi kuliner/adat Minang (single-turn).

**Request JSON (`openingLine`, `scenarioId`, dan `targetLoreId` diambil langsung dari `data/scenarios.json`):**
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
**Bounds:** `katoGrade`: `'tepat' | 'kurang_tepat' | 'keliru'`, `culturalScore`: `0..100`, `reputationDelta`: `-10..15`, `bonusTipRp`: `0..150_000`. Jika `katoGrade !== 'keliru'`, `unlockLoreId` divalidasi harus berada dalam daftar 12 ID valid `data/minang-lore.json` (default ke `targetLoreId` bila belum terbuka).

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
