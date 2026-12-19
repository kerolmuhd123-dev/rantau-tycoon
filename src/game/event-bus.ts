/**
 * Typed EventBus — jembatan dua arah React (Next.js) <-> Phaser 3.
 *
 * Kontrak persis mengikuti `docs/API_CONTRACT.md` §2:
 * - 5 Command (React -> Phaser): `phase:change`, `etalase:update`, `service:start`, `npc:react`, `audio:mute`.
 * - 3 Signal (Phaser -> React): `scene:ready`, `customer:select`, `service:complete`.
 *
 * SSR-safe: file ini TIDAK BOLEH mengimpor `phaser` agar boleh diimpor statis oleh komponen React
 * (termasuk saat prerender server). Phaser hanya dimuat dinamis di `PhaserContainer`.
 */
import type { CustomerArchetype, DishId, GamePhase, MoodType } from '@/lib/types';

// ---------------------------------------------------------------------------
// Payload
// ---------------------------------------------------------------------------
/** Payload kosong `{}` untuk Signal tanpa data. */
export type EmptyPayload = Record<string, never>;

export interface EtalaseDish {
  id: DishId;
  portions: number;
}

export interface ServiceCustomer {
  id: string;
  archetype: CustomerArchetype;
  dishId: DishId;
  scenarioId: string;
  isSpecial: boolean;
}

/** Commands: React -> Phaser. */
export interface GameCommandMap {
  'phase:change': { phase: GamePhase; day: number };
  'etalase:update': { dishes: EtalaseDish[] };
  'service:start': { customers: ServiceCustomer[] };
  'npc:react': { customerId: string; mood: MoodType; cashDelta: number; repDelta: number };
  'audio:mute': { muted: boolean };
}

/** Signals: Phaser -> React. */
export interface GameSignalMap {
  'scene:ready': EmptyPayload;
  'customer:select': {
    customerId: string;
    archetype: CustomerArchetype;
    dishId: DishId;
    scenarioId: string;
  };
  'service:complete': EmptyPayload;
}

export type GameEventMap = GameCommandMap & GameSignalMap;
export type GameEventName = keyof GameEventMap;
export type GameCommandName = keyof GameCommandMap;
export type GameSignalName = keyof GameSignalMap;
export type GameEventListener<E extends GameEventName> = (payload: GameEventMap[E]) => void;

export const GAME_COMMANDS = [
  'phase:change',
  'etalase:update',
  'service:start',
  'npc:react',
  'audio:mute',
] as const satisfies readonly GameCommandName[];

export const GAME_SIGNALS = [
  'scene:ready',
  'customer:select',
  'service:complete',
] as const satisfies readonly GameSignalName[];

/**
 * Event internal Phaser (`game.events`) yang dipancarkan `PhaserContainer` tepat sebelum
 * `game.destroy(true)`. `game.destroy()` di Phaser 3 baru dieksekusi pada frame berikutnya,
 * jadi scene memakai sinyal sinkron ini untuk melepas listener `gameEventBus` seketika
 * (anti listener ganda saat React StrictMode double-mount).
 */
export const PHASER_TEARDOWN_EVENT = 'rantau:teardown';

// ---------------------------------------------------------------------------
// Implementasi
// ---------------------------------------------------------------------------
type AnyListener = (payload: never) => void;

export class TypedEventBus<M extends object> {
  private readonly listeners = new Map<keyof M, Set<AnyListener>>();
  private readonly lastPayloads = new Map<keyof M, unknown>();

  /** Daftarkan listener. Mengembalikan fungsi `unsubscribe` untuk cleanup `useEffect` / scene shutdown. */
  on<E extends keyof M>(event: E, listener: (payload: M[E]) => void): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as AnyListener);
    return () => this.off(event, listener);
  }

  /** Listener sekali jalan. */
  once<E extends keyof M>(event: E, listener: (payload: M[E]) => void): () => void {
    const wrapper = (payload: M[E]) => {
      unsubscribe();
      listener(payload);
    };
    const unsubscribe = this.on(event, wrapper);
    return unsubscribe;
  }

  off<E extends keyof M>(event: E, listener: (payload: M[E]) => void): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(listener as AnyListener);
    if (set.size === 0) this.listeners.delete(event);
  }

  emit<E extends keyof M>(event: E, payload: M[E]): void {
    this.lastPayloads.set(event, payload);
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    // Snapshot: aman bila listener melakukan unsubscribe saat emit berlangsung.
    for (const listener of [...set]) {
      try {
        (listener as (payload: M[E]) => void)(payload);
      } catch (error) {
        console.error(`[gameEventBus] Listener "${String(event)}" melempar error:`, error);
      }
    }
  }

  /** Hapus seluruh listener (semua channel), atau hanya channel `event` bila diberikan. */
  removeAllListeners(event?: keyof M): void {
    if (event === undefined) {
      this.listeners.clear();
    } else {
      this.listeners.delete(event);
    }
  }

  listenerCount(event: keyof M): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  /** Payload terakhir yang pernah di-emit (untuk replay state saat scene baru dibuat/remount). */
  getLastPayload<E extends keyof M>(event: E): M[E] | undefined {
    return this.lastPayloads.get(event) as M[E] | undefined;
  }

  clearLastPayloads(): void {
    this.lastPayloads.clear();
  }
}

/** Singleton EventBus bersama React <-> Phaser. */
export const gameEventBus = new TypedEventBus<GameEventMap>();
