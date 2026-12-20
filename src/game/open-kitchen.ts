/**
 * Data tata letak & koreografi Dapur Terbuka (Open Kitchen) di belakang etalase kaca.
 *
 * Murni TypeScript (tanpa import `phaser`) agar 100% SSR-safe dan mudah diuji di Vitest.
 * Koordinat mengacu pada kanvas logis `960x540` (`public/assets/bg/lapau-interior.png`).
 */
import type { DishId } from '@/lib/types';

export interface KitchenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface KitchenCookStation {
  id: 'cook-1' | 'cook-2' | 'cook-3';
  name: string;
  textureKey: 'kitchen-cook-1' | 'kitchen-cook-2' | 'kitchen-cook-3';
  /** Posisi kaki koki di depan kompor/kuali (koordinat dunia 960x540). */
  cookX: number;
  cookY: number;
  /** Posisi api & uap kompor di atas tungku (koordinat dunia). */
  stoveX: number;
  stoveY: number;
  /** Titik berhenti pengantar dapur saat mengambil masakan matang dari koki ini. */
  pickupX: number;
  /** Daftar lauk andalan yang dimasak di tungku ini. */
  dishes: readonly DishId[];
  /** Arah hadap awal (`true` = flip ke kiri). */
  flipX: boolean;
}

export interface KitchenRunnerStep {
  station: KitchenCookStation;
  dishId: DishId;
  /** Titik X di belakang rak etalase tempat masakan diletakkan. */
  dropoffX: number;
  /** Y jalur jalan pengantar di dalam dapur. */
  walkY: number;
}

/**
 * Jendela kaca panoramik dapur di dinding belakang, tepat di belakang & memanjang
 * ke kanan etalase kaca (`x: 434..878, y: 66..224`) sehingga seluruh aktivitas
 * memasak dan mengantar lauk ke etalase tampak jelas oleh pemain.
 */
export const KITCHEN_WINDOW: Readonly<KitchenRect> = {
  x: 434,
  y: 66,
  w: 444,
  h: 158,
};

/** Area bingkai etalase kaca Lv0 di `lapau-interior.png`. */
export const ETALASE_LV0_RECT: Readonly<KitchenRect> = {
  x: 468,
  y: 92,
  w: 230,
  h: 170,
};

/** Ketinggian lantai jalur pengantar masakan di dalam dapur. */
export const KITCHEN_RUNNER_Y = 204;

/** Posisi X masing-masing dari 5 slot lauk pada etalase kaca. */
export const KITCHEN_ETALASE_SLOT_X: Readonly<Record<DishId, number>> = {
  rendang: 501,
  dendeng: 543,
  tunjang: 585,
  ayam_pop: 627,
  kakap: 669,
};

/**
 * 3 stasiun koki di dalam dapur kaca:
 * - Koki 1 (Uni Rina): memasak Rendang & Tunjang tepat di belakang kaca etalase.
 * - Koki 2 (Da Fahmi): memasak Dendeng & Rendang di area kaca lebar tengah-kanan.
 * - Koki 3 (Mak Etek): memasak Ayam Pop & Kakap di kaca lebar sisi kanan.
 */
export const KITCHEN_COOK_STATIONS: readonly KitchenCookStation[] = [
  {
    id: 'cook-1',
    name: 'Uni Rina',
    textureKey: 'kitchen-cook-1',
    cookX: 548,
    cookY: 174,
    stoveX: 520,
    stoveY: 152,
    pickupX: 556,
    dishes: ['rendang', 'tunjang'],
    flipX: true,
  },
  {
    id: 'cook-2',
    name: 'Da Fahmi',
    textureKey: 'kitchen-cook-2',
    cookX: 754,
    cookY: 174,
    stoveX: 734,
    stoveY: 152,
    pickupX: 744,
    dishes: ['dendeng', 'rendang'],
    flipX: true,
  },
  {
    id: 'cook-3',
    name: 'Mak Etek',
    textureKey: 'kitchen-cook-3',
    cookX: 834,
    cookY: 174,
    stoveX: 814,
    stoveY: 152,
    pickupX: 816,
    dishes: ['ayam_pop', 'kakap'],
    flipX: true,
  },
];

/**
 * Urutan giliran pengantaran masakan dari dapur ke 5 slot etalase.
 * Bergantian di antara ketiga koki sehingga semua tungku tampak aktif menyuplai etalase.
 */
const DELIVERY_SEQUENCE: readonly { stationIndex: number; dishId: DishId }[] = [
  { stationIndex: 0, dishId: 'rendang' },
  { stationIndex: 1, dishId: 'dendeng' },
  { stationIndex: 2, dishId: 'ayam_pop' },
  { stationIndex: 0, dishId: 'tunjang' },
  { stationIndex: 2, dishId: 'kakap' },
];

/**
 * Menentukan langkah pengantaran masakan berikutnya oleh NPC pengantar dapur.
 * Bila `preferredDishes` diberikan (mis. lauk yang stoknya ada di etalase), memprioritaskan
 * lauk tersebut agar restock visual cocok dengan menu yang sedang dimasak hari ini.
 */
export function getNextKitchenDelivery(
  turnIndex: number,
  preferredDishes?: readonly DishId[],
): KitchenRunnerStep {
  const safeTurn = Math.max(0, Math.floor(turnIndex));
  const preferred = preferredDishes && preferredDishes.length > 0 ? new Set(preferredDishes) : null;

  let chosen = DELIVERY_SEQUENCE[safeTurn % DELIVERY_SEQUENCE.length];
  if (preferred && !preferred.has(chosen.dishId)) {
    const filtered = DELIVERY_SEQUENCE.filter((entry) => preferred.has(entry.dishId));
    if (filtered.length > 0) {
      chosen = filtered[safeTurn % filtered.length];
    }
  }

  const station = KITCHEN_COOK_STATIONS[chosen.stationIndex] ?? KITCHEN_COOK_STATIONS[0];
  return {
    station,
    dishId: chosen.dishId,
    dropoffX: KITCHEN_ETALASE_SLOT_X[chosen.dishId],
    walkY: KITCHEN_RUNNER_Y,
  };
}
