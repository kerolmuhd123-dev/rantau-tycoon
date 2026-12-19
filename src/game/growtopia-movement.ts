/**
 * Fisika gerakan karakter 4 arah (WASD / Panah) & logika interaksi tombol `E`
 * (antar makanan dari etalase ke pelanggan, sapa pelanggan `!`, bereskan piring,
 * sapa staf, dan edit perabot Mode Tata & Dekor).
 *
 * Murni TypeScript (tanpa import `phaser`) agar 100% SSR-safe dan mudah diuji di Vitest.
 * Semua koordinat mengacu pada kanvas logis `960x540` (`public/assets/bg/lapau-interior.png`).
 */
import type { DishId } from '@/lib/types';

export type Facing = 1 | -1;

export interface GrowtopiaInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export interface GrowtopiaPlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Facing;
  /** Fase langkah (radian) untuk animasi jalan memantul. */
  walkCycle: number;
  /** Akumulator timer untuk partikel debu langkah. */
  dustTimer: number;
}

export interface GrowtopiaStepEvents {
  stepDust: boolean;
}

export type InteractableKind =
  | 'serve_customer'
  | 'return_dish'
  | 'talk_customer'
  | 'pickup_dish'
  | 'assist_cashier'
  | 'clear_plate'
  | 'inspect_etalase'
  | 'greet_staff'
  | 'renovate_furniture';

export interface ColliderRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface InteractableCandidate {
  id: string;
  kind: InteractableKind;
  x: number;
  y: number;
  radius: number;
  /** Angka lebih kecil = prioritas lebih tinggi saat ada beberapa objek dalam jangkauan. */
  priority: number;
  /** Label tombol di atas karakter, mis. `[E] Antar Rendang`. */
  label: string;
}

// ---------------------------------------------------------------------------
// Batas area lantai interior Lapau (kanvas 960x540)
// ---------------------------------------------------------------------------
export const GROWTOPIA_WORLD = {
  minX: 68,
  maxX: 892,
  minY: 258,
  maxY: 500,
  spawnX: 292,
  spawnY: 456,
} as const;

export const GROWTOPIA_PHYSICS = {
  maxRunSpeed: 265,
  accel: 2200,
  decel: 2100,
  stepDustInterval: 0.22,
  /** Hitbox pijakan kaki karakter relatif terhadap posisi `(x, y)`. */
  footHalfW: 12,
  footTop: 8,
  footBottom: 2,
} as const;

/**
 * Pembatas kolisi (AABB) untuk 3 kelompok meja + 3 kursinya, meja kasir, dan dasar etalase.
 * Koordinat mengikuti `FLOOR_EXCLUSION_RECTS` di `upgrade-visuals.ts` & `lapau-interior.png`
 * sehingga karakter tidak menembus meja maupun kursi, namun lorong antar meja tetap nyaman dilalui.
 */
export const LAPAU_COLLIDERS: readonly ColliderRect[] = [
  // Meja kasir / dapur kiri
  { id: 'meja-kasir', x: 77, y: 256, w: 165, h: 68 },
  // Dasar etalase kaca
  { id: 'etalase', x: 470, y: 248, w: 226, h: 16 },
  // Meja kiri + bangku samping kiri/kanan + bangku depan
  { id: 'meja-kiri', x: 324, y: 316, w: 142, h: 60 },
  { id: 'kursi-depan-kiri', x: 374, y: 368, w: 40, h: 32 },
  // Meja tengah + bangku samping kiri/kanan + bangku depan
  { id: 'meja-tengah', x: 522, y: 390, w: 141, h: 60 },
  { id: 'kursi-depan-tengah', x: 573, y: 442, w: 42, h: 32 },
  // Meja kanan + bangku samping kiri/kanan + bangku depan
  { id: 'meja-kanan', x: 693, y: 316, w: 141, h: 60 },
  { id: 'kursi-depan-kanan', x: 745, y: 368, w: 42, h: 32 },
];

export const EMPTY_GROWTOPIA_INPUT: GrowtopiaInput = {
  left: false,
  right: false,
  up: false,
  down: false,
};

export function createInitialPlayerState(
  x: number = GROWTOPIA_WORLD.spawnX,
  y: number = GROWTOPIA_WORLD.spawnY,
): GrowtopiaPlayerState {
  return {
    x: clamp(x, GROWTOPIA_WORLD.minX, GROWTOPIA_WORLD.maxX),
    y: clamp(y, GROWTOPIA_WORLD.minY, GROWTOPIA_WORLD.maxY),
    vx: 0,
    vy: 0,
    facing: 1,
    walkCycle: 0,
    dustTimer: 0,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}

export interface WalkPoint {
  x: number;
  y: number;
}

/**
 * Titik antrean pembayaran NPC di depan meja kasir & Uni Sari (`KASIR_POS = 276, 300`).
 * Slot 0 berada tepat di depan meja kasir; slot berikutnya mengantre ke bawah di lorong kiri
 * tanpa bertabrakan dengan meja kasir maupun meja makan kiri.
 */
export const CASHIER_QUEUE_SLOTS: readonly WalkPoint[] = [
  { x: 205, y: 356 },
  { x: 205, y: 406 },
  { x: 205, y: 456 },
];

/** Posisi titik antre kasir untuk urutan ke-`slotIndex` (0 = paling depan). */
export function getCashierQueueSlot(slotIndex: number): WalkPoint {
  const clamped = Math.max(0, Math.min(Math.floor(slotIndex), CASHIER_QUEUE_SLOTS.length - 1));
  return CASHIER_QUEUE_SLOTS[clamped];
}

/** Jalur berjalan pelanggan dari kursi meja makan menuju slot antrean kasir (bebas tembus meja). */
export function buildToCashierPath(
  from: WalkPoint,
  slotIndex: number,
  aisleY: number = 494,
): WalkPoint[] {
  const slot = getCashierQueueSlot(slotIndex);
  return [
    { x: from.x, y: aisleY },
    { x: slot.x, y: aisleY },
    slot,
  ];
}

/** Jalur berjalan pelanggan dari kasir menuju pintu keluar Lapau. */
export function buildExitFromCashierPath(
  from: WalkPoint,
  door: WalkPoint,
  aisleY: number = 494,
): WalkPoint[] {
  return [
    { x: from.x, y: aisleY },
    { x: door.x, y: aisleY },
    door,
  ];
}

/** Mengembalikan `true` jika hitbox pijakan kaki karakter di `(x, y)` bertabrakan dengan `rect`. */
export function overlapsCollider(x: number, y: number, rect: ColliderRect): boolean {
  const left = x - GROWTOPIA_PHYSICS.footHalfW;
  const right = x + GROWTOPIA_PHYSICS.footHalfW;
  const top = y - GROWTOPIA_PHYSICS.footTop;
  const bottom = y + GROWTOPIA_PHYSICS.footBottom;
  return left < rect.x + rect.w && right > rect.x && top < rect.y + rect.h && bottom > rect.y;
}

/**
 * Memajukan simulasi gerak 4 arah sebesar `dtSeconds` detik (murni & deterministik)
 * dengan resolusi kolisi terpisah per sumbu (X lalu Y) agar karakter tidak menembus
 * meja/kursi dan tetap meluncur halus di tepi perabot.
 */
export function stepGrowtopiaPlayer(
  prev: GrowtopiaPlayerState,
  input: GrowtopiaInput,
  dtSeconds: number,
  colliders: readonly ColliderRect[] = LAPAU_COLLIDERS,
): { next: GrowtopiaPlayerState; events: GrowtopiaStepEvents } {
  const dt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 0, 0, 0.05);
  const events: GrowtopiaStepEvents = { stepDust: false };

  if (dt <= 0) {
    return { next: { ...prev }, events };
  }

  let { x, y, vx, vy, facing, walkCycle, dustTimer } = prev;

  let dirX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dirY = (input.down ? 1 : 0) - (input.up ? 1 : 0);

  if (dirX !== 0) {
    facing = dirX > 0 ? 1 : -1;
  }

  // Normalisasi gerak diagonal agar kecepatan tetap konsisten di semua arah
  if (dirX !== 0 && dirY !== 0) {
    const inv = 1 / Math.SQRT2;
    dirX *= inv;
    dirY *= inv;
  }

  const targetVx = dirX * GROWTOPIA_PHYSICS.maxRunSpeed;
  const targetVy = dirY * GROWTOPIA_PHYSICS.maxRunSpeed;

  vx = approach(vx, targetVx, (dirX !== 0 ? GROWTOPIA_PHYSICS.accel : GROWTOPIA_PHYSICS.decel) * dt);
  vy = approach(vy, targetVy, (dirY !== 0 ? GROWTOPIA_PHYSICS.accel : GROWTOPIA_PHYSICS.decel) * dt);

  // 1. Sumbu X + batas dinding kiri/kanan + kolisi perabot
  const prevX = x;
  x += vx * dt;
  if (x <= GROWTOPIA_WORLD.minX) {
    x = GROWTOPIA_WORLD.minX;
    if (vx < 0) vx = 0;
  } else if (x >= GROWTOPIA_WORLD.maxX) {
    x = GROWTOPIA_WORLD.maxX;
    if (vx > 0) vx = 0;
  }
  for (const rect of colliders) {
    if (!overlapsCollider(x, y, rect)) continue;
    if (x > prevX) {
      x = Math.min(x, rect.x - GROWTOPIA_PHYSICS.footHalfW);
      if (vx > 0) vx = 0;
    } else if (x < prevX) {
      x = Math.max(x, rect.x + rect.w + GROWTOPIA_PHYSICS.footHalfW);
      if (vx < 0) vx = 0;
    }
  }

  // 2. Sumbu Y + batas lantai atas/bawah + kolisi perabot
  const prevY = y;
  y += vy * dt;
  if (y <= GROWTOPIA_WORLD.minY) {
    y = GROWTOPIA_WORLD.minY;
    if (vy < 0) vy = 0;
  } else if (y >= GROWTOPIA_WORLD.maxY) {
    y = GROWTOPIA_WORLD.maxY;
    if (vy > 0) vy = 0;
  }
  for (const rect of colliders) {
    if (!overlapsCollider(x, y, rect)) continue;
    if (y > prevY) {
      y = Math.min(y, rect.y - GROWTOPIA_PHYSICS.footBottom);
      if (vy > 0) vy = 0;
    } else if (y < prevY) {
      y = Math.max(y, rect.y + rect.h + GROWTOPIA_PHYSICS.footTop);
      if (vy < 0) vy = 0;
    }
  }

  const speed = Math.hypot(vx, vy);
  if (speed > 25) {
    walkCycle = (walkCycle + dt * (speed / 22)) % (Math.PI * 2);
    dustTimer += dt;
    if (dustTimer >= GROWTOPIA_PHYSICS.stepDustInterval) {
      dustTimer = 0;
      events.stepDust = true;
    }
  } else {
    walkCycle = 0;
    dustTimer = 0;
  }

  return {
    next: { x, y, vx, vy, facing, walkCycle, dustTimer },
    events,
  };
}

/**
 * Memilih kandidat interaksi tombol `E` terbaik yang berada dalam jangkauan pemain.
 * Memprioritaskan `priority` terkecil terlebih dahulu, lalu jarak terdekat (dengan bonus
 * ringan untuk objek di sisi arah hadap `facing`).
 */
export function pickBestInteractable<T extends InteractableCandidate>(
  player: Pick<GrowtopiaPlayerState, 'x' | 'y' | 'facing'>,
  candidates: readonly T[],
): T | null {
  const px = player.x;
  const py = player.y - 24;

  let best: T | null = null;
  let bestPriority = Number.POSITIVE_INFINITY;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const dx = candidate.x - px;
    const dy = candidate.y - py;
    const dist = Math.hypot(dx, dy);
    if (dist > candidate.radius) continue;

    const inFront = dx * player.facing >= -12;
    const score = dist - (inFront ? 12 : 0);

    if (
      candidate.priority < bestPriority ||
      (candidate.priority === bestPriority && score < bestScore)
    ) {
      best = candidate;
      bestPriority = candidate.priority;
      bestScore = score;
    }
  }

  return best;
}

/**
 * Memilih lauk yang paling relevan untuk diambil pemain di etalase:
 * jika ada pelanggan yang sedang menunggu pesanan, pilih lauk pesanan yang slot etalasenya
 * terdekat dari posisi `playerX` (atau pesanan paling awal jika sama jauh).
 */
export function pickDishToPickup(
  playerX: number,
  waitingDishes: readonly DishId[],
  etalaseSlotX: Readonly<Record<DishId, number>>,
): DishId | null {
  if (waitingDishes.length === 0) return null;

  let bestDish: DishId = waitingDishes[0];
  let bestDist = Math.abs((etalaseSlotX[bestDish] ?? playerX) - playerX);

  for (let i = 1; i < waitingDishes.length; i += 1) {
    const dish = waitingDishes[i];
    const dist = Math.abs((etalaseSlotX[dish] ?? playerX) - playerX);
    if (dist < bestDist - 8) {
      bestDish = dish;
      bestDist = dist;
    }
  }

  return bestDish;
}

/**
 * Mengembalikan `true` jika elemen fokus/target adalah input teks atau area editable,
 * sehingga tombol `WASD` / panah / `E` TIDAK dibajak saat pemain mengetik di Dialog AI.
 */
export function isEditableElement(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = el.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
