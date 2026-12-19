import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildExitFromCashierPath,
  buildToCashierPath,
  CASHIER_QUEUE_SLOTS,
  createInitialPlayerState,
  EMPTY_GROWTOPIA_INPUT,
  getCashierQueueSlot,
  GROWTOPIA_PHYSICS,
  GROWTOPIA_WORLD,
  isEditableElement,
  LAPAU_COLLIDERS,
  overlapsCollider,
  pickBestInteractable,
  pickDishToPickup,
  stepGrowtopiaPlayer,
  type GrowtopiaInput,
  type GrowtopiaPlayerState,
  type InteractableCandidate,
} from '@/game/growtopia-movement';
import type { DishId } from '@/lib/types';

const stepFrames = (
  initial: GrowtopiaPlayerState,
  frames: number,
  inputForFrame: (frameIndex: number, state: GrowtopiaPlayerState) => Partial<GrowtopiaInput>,
  dt = 1 / 60,
) => {
  let state = initial;
  const allEvents = [];
  for (let i = 0; i < frames; i += 1) {
    const res = stepGrowtopiaPlayer(state, { ...EMPTY_GROWTOPIA_INPUT, ...inputForFrame(i, state) }, dt);
    state = res.next;
    allEvents.push(res.events);
  }
  return { state, allEvents };
};

describe('growtopia-movement (4-directional movement & E interactions)', () => {
  it('stays SSR-safe with zero phaser imports', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/game/growtopia-movement.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]phaser['"]/);
    expect(src).not.toMatch(/import\(\s*['"]phaser['"]\s*\)/);
  });

  it('moves up (W / ArrowUp) and down (S / ArrowDown) within vertical floor bounds', () => {
    // x=290 berada di koridor bebas (tidak terhalang meja maupun etalase)
    const start = createInitialPlayerState(290, 420);

    const movedUp = stepFrames(start, 20, () => ({ up: true })).state;
    expect(movedUp.y).toBeLessThan(start.y);
    expect(movedUp.vy).toBeLessThan(0);

    const movedDown = stepFrames(start, 20, () => ({ down: true })).state;
    expect(movedDown.y).toBeGreaterThan(start.y);
    expect(movedDown.vy).toBeGreaterThan(0);

    const hitTop = stepFrames(createInitialPlayerState(290, GROWTOPIA_WORLD.minY + 10), 60, () => ({
      up: true,
    })).state;
    expect(hitTop.y).toBe(GROWTOPIA_WORLD.minY);
    expect(hitTop.vy).toBe(0);

    const hitBottom = stepFrames(createInitialPlayerState(290, GROWTOPIA_WORLD.maxY - 10), 60, () => ({
      down: true,
    })).state;
    expect(hitBottom.y).toBe(GROWTOPIA_WORLD.maxY);
    expect(hitBottom.vy).toBe(0);
  });

  it('moves left/right with facing flip, smooth deceleration, and horizontal wall clamping', () => {
    // y=490 berada di lorong bawah bebas rintangan
    const start = createInitialPlayerState(400, 490);

    const movedRight = stepFrames(start, 20, () => ({ right: true })).state;
    expect(movedRight.x).toBeGreaterThan(start.x);
    expect(movedRight.vx).toBeGreaterThan(0);
    expect(movedRight.facing).toBe(1);

    const stopped = stepFrames(movedRight, 30, () => ({})).state;
    expect(stopped.vx).toBe(0);
    expect(stopped.vy).toBe(0);

    const hitLeftWall = stepFrames(createInitialPlayerState(80, 490), 60, () => ({
      left: true,
    })).state;
    expect(hitLeftWall.x).toBe(GROWTOPIA_WORLD.minX);
    expect(hitLeftWall.facing).toBe(-1);

    const hitRightWall = stepFrames(createInitialPlayerState(880, 490), 60, () => ({
      right: true,
    })).state;
    expect(hitRightWall.x).toBe(GROWTOPIA_WORLD.maxX);
  });

  it('normalizes diagonal speed so moving up+right never exceeds maxRunSpeed', () => {
    const start = createInitialPlayerState(270, 460);
    const diag = stepFrames(start, 20, () => ({ up: true, right: true })).state;
    const speed = Math.hypot(diag.vx, diag.vy);
    expect(speed).toBeLessThanOrEqual(GROWTOPIA_PHYSICS.maxRunSpeed + 0.01);
    expect(diag.x).toBeGreaterThan(start.x);
    expect(diag.y).toBeLessThan(start.y);
  });

  it('blocks walking through tables, chairs, cashier desk, and etalase while sliding smoothly', () => {
    // Spawn awal tidak boleh tumpang tindih dengan pembatas mana pun
    const spawn = createInitialPlayerState();
    for (const c of LAPAU_COLLIDERS) {
      expect(overlapsCollider(spawn.x, spawn.y, c), `spawn overlaps ${c.id}`).toBe(false);
    }

    // Jalan ke kanan menabrak sisi kiri meja-kiri (x=324) -> berhenti di 324 - footHalfW
    const mejaKiri = LAPAU_COLLIDERS.find((c) => c.id === 'meja-kiri')!;
    const hitLeftSide = stepFrames(createInitialPlayerState(290, 345), 60, () => ({ right: true })).state;
    expect(hitLeftSide.x).toBe(mejaKiri.x - GROWTOPIA_PHYSICS.footHalfW);
    expect(overlapsCollider(hitLeftSide.x, hitLeftSide.y, mejaKiri)).toBe(false);

    // Jalan ke atas menabrak kursi-depan-tengah (y=442..474) -> berhenti di 474 + footTop
    const kursiTengah = LAPAU_COLLIDERS.find((c) => c.id === 'kursi-depan-tengah')!;
    const hitChairBottom = stepFrames(createInitialPlayerState(592, 496), 60, () => ({ up: true })).state;
    expect(hitChairBottom.y).toBe(kursiTengah.y + kursiTengah.h + GROWTOPIA_PHYSICS.footTop);
    expect(overlapsCollider(hitChairBottom.x, hitChairBottom.y, kursiTengah)).toBe(false);

    // Jalan ke bawah menabrak bagian belakang meja-kanan (y=316) -> berhenti di 316 - footBottom
    const mejaKanan = LAPAU_COLLIDERS.find((c) => c.id === 'meja-kanan')!;
    const hitTableTop = stepFrames(createInitialPlayerState(760, 285), 60, () => ({ down: true })).state;
    expect(hitTableTop.y).toBe(mejaKanan.y - GROWTOPIA_PHYSICS.footBottom);
    expect(overlapsCollider(hitTableTop.x, hitTableTop.y, mejaKanan)).toBe(false);

    // Gerak diagonal ke atas+kanan sambil menempel sisi kiri meja-kiri -> tetap meluncur ke atas
    const slid = stepFrames(hitLeftSide, 20, () => ({ right: true, up: true })).state;
    expect(slid.y).toBeLessThan(hitLeftSide.y);
    for (const c of LAPAU_COLLIDERS) {
      expect(overlapsCollider(slid.x, slid.y, c)).toBe(false);
    }

    // Lorong antara meja-kiri & meja-tengah (x=492) dan lorong depan meja-tengah (y=492) bisa dilalui penuh
    const passAisle = stepFrames(createInitialPlayerState(492, 492), 60, () => ({ up: true })).state;
    expect(passAisle.y).toBeLessThan(310);
  });

  it('emits periodic footstep dust while running', () => {
    const start = createInitialPlayerState(480, 420);
    const { allEvents } = stepFrames(start, 30, () => ({ up: true }));
    expect(allEvents.some((e) => e.stepDust)).toBe(true);
  });

  it('picks the highest-priority interactable in range, breaking ties by proximity and facing', () => {
    const player = { x: 400, y: 380, facing: 1 as const };
    const candidates: InteractableCandidate[] = [
      { id: 'staff', kind: 'greet_staff', x: 405, y: 356, radius: 100, priority: 3, label: '[E] Sapa' },
      { id: 'serve', kind: 'serve_customer', x: 440, y: 356, radius: 130, priority: 1, label: '[E] Antar' },
      { id: 'far', kind: 'serve_customer', x: 800, y: 356, radius: 130, priority: 1, label: '[E] Jauh' },
    ];

    expect(pickBestInteractable(player, candidates)?.id).toBe('serve');

    // Same priority: facing right prefers the candidate to the right
    const tie: InteractableCandidate[] = [
      { id: 'left', kind: 'clear_plate', x: 350, y: 356, radius: 120, priority: 2, label: '[E] Kiri' },
      { id: 'right', kind: 'clear_plate', x: 450, y: 356, radius: 120, priority: 2, label: '[E] Kanan' },
    ];
    expect(pickBestInteractable(player, tie)?.id).toBe('right');
    expect(pickBestInteractable({ ...player, facing: -1 }, tie)?.id).toBe('left');
    expect(pickBestInteractable({ x: 100, y: 380, facing: 1 }, tie)).toBeNull();
  });

  it('picks the waiting dish closest to player X at the etalase', () => {
    const slots: Record<DishId, number> = {
      rendang: 501,
      dendeng: 543,
      tunjang: 585,
      ayam_pop: 627,
      kakap: 669,
    };

    expect(pickDishToPickup(510, [], slots)).toBeNull();
    expect(pickDishToPickup(505, ['kakap', 'rendang'], slots)).toBe('rendang');
    expect(pickDishToPickup(660, ['rendang', 'kakap'], slots)).toBe('kakap');
  });

  it('keeps cashier queue slots clear of furniture colliders and builds valid payment routes', () => {
    for (const slot of CASHIER_QUEUE_SLOTS) {
      expect(slot.x).toBeGreaterThanOrEqual(GROWTOPIA_WORLD.minX);
      expect(slot.x).toBeLessThanOrEqual(GROWTOPIA_WORLD.maxX);
      expect(slot.y).toBeGreaterThanOrEqual(GROWTOPIA_WORLD.minY);
      expect(slot.y).toBeLessThanOrEqual(GROWTOPIA_WORLD.maxY);
      for (const collider of LAPAU_COLLIDERS) {
        expect(overlapsCollider(slot.x, slot.y, collider), `slot (${slot.x},${slot.y}) overlaps ${collider.id}`).toBe(
          false,
        );
      }
    }

    expect(getCashierQueueSlot(-2)).toEqual(CASHIER_QUEUE_SLOTS[0]);
    expect(getCashierQueueSlot(99)).toEqual(CASHIER_QUEUE_SLOTS[CASHIER_QUEUE_SLOTS.length - 1]);

    const toCashier = buildToCashierPath({ x: 395, y: 398 }, 0, 494);
    expect(toCashier).toEqual([
      { x: 395, y: 494 },
      { x: CASHIER_QUEUE_SLOTS[0].x, y: 494 },
      CASHIER_QUEUE_SLOTS[0],
    ]);

    const toDoor = buildExitFromCashierPath(CASHIER_QUEUE_SLOTS[0], { x: 488, y: 596 }, 494);
    expect(toDoor).toEqual([
      { x: CASHIER_QUEUE_SLOTS[0].x, y: 494 },
      { x: 488, y: 494 },
      { x: 488, y: 596 },
    ]);

    // Prioritas interaksi: bantu bayar kasir (priority 1) mengalahkan sapa staf (priority 3)
    const nearCashier = { x: 245, y: 345, facing: -1 as const };
    const picked = pickBestInteractable(nearCashier, [
      { id: 'staff:kasir', kind: 'greet_staff', x: 276, y: 286, radius: 100, priority: 3, label: '[E] Sapa Uni Sari' },
      { id: 'cashier:assist', kind: 'assist_cashier', x: 235, y: 335, radius: 120, priority: 1, label: '[E] Layani Kasir' },
    ]);
    expect(picked?.kind).toBe('assist_cashier');
  });

  it('binds E for interaction and keeps Space disabled in LapauScene', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/game/scenes/LapauScene.ts'), 'utf8');
    expect(src).toMatch(/['"]KeyE['"]/);
    expect(src).not.toMatch(/['"]Space['"]/);
  });

  it('recognizes editable DOM targets so keyboard input never hijacks text fields', () => {
    expect(isEditableElement({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(
      true,
    );
    expect(isEditableElement({ tagName: 'BODY' } as unknown as EventTarget)).toBe(false);
    expect(isEditableElement(null)).toBe(false);
  });
});
