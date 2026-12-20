/**
 * LapauScene — interior Rumah Makan Padang 960x540 (Role 1).
 *
 * Menerima Command dari React lewat `gameEventBus` dan memancarkan Signal balik:
 * - `phase:change`   -> tint pencahayaan Pagi/Siang/Sore/Malam (+ bersihkan antrean di luar fase layanan).
 * - `etalase:update` -> tumpukan piring 5 lauk di etalase kaca.
 * - `service:start`  -> antrean pelanggan masuk ke 3 kursi, Palung mengantar piring, ikon `!` pelanggan spesial.
 * - `npc:react`      -> emotikon reaksi, teks melayang `+Rp / +Rep`, SFX, lalu pelanggan pulang.
 * - `audio:mute`     -> mute/unmute BGM & SFX.
 * - `audio:volume` / `anim:speed` -> volume musik/SFX & kecepatan animasi dari Pengaturan lobby.
 * Signal: `scene:ready`, `customer:select` (klik `!`), `service:complete` (antrean habis).
 *
 * Catatan Anti-Goal #1: scene ini HANYA visual. Angka Rupiah/reputasi yang tampil berasal dari payload
 * `npc:react` (dihitung engine/React); scene tidak pernah menghitung atau memutasi uang.
 */
import Phaser from 'phaser';
import {
  AUDIO_KEYS,
  BACKGROUND_TEXTURE,
  CUSTOMER_TEXTURE,
  DISH_TEXTURE,
  ETALASE_ORDER,
  FX_TEXTURE_KEYS,
  SCENE_KEYS,
  STAFF_TEXTURE,
} from '@/game/assets';
import {
  gameEventBus,
  PHASER_TEARDOWN_EVENT,
  type EtalaseDish,
  type GameCommandMap,
  type ServiceCustomer,
} from '@/game/event-bus';
import type { DishId, GamePhase, MoodType, UpgradeId } from '@/lib/types';
import { DISHES } from '@/lib/constants';
import { UPGRADE_CATALOG, UPGRADE_IDS } from '@/lib/upgrades';
import { getHotspotHighlights, hotspotAt, type Rect } from '@/game/renovation-logic';
import {
  getUpgradeLevelSpec,
  getVisualLayers,
  type UpgradePlacement,
  type UpgradeVisualLayer,
} from '@/game/upgrade-visuals';
import { generateUpgradeTextures } from '@/game/upgrade-textures';
import {
  buildExitFromCashierPath,
  buildToCashierPath,
  CASHIER_QUEUE_SLOTS,
  createInitialPlayerState,
  getCashierQueueSlot,
  GROWTOPIA_WORLD,
  isEditableElement,
  pickBestInteractable,
  pickDishToPickup,
  stepGrowtopiaPlayer,
  type GrowtopiaInput,
  type GrowtopiaPlayerState,
  type InteractableCandidate,
} from '@/game/growtopia-movement';
import { generatePlayerTextures, PLAYER_TEXTURE_KEYS } from '@/game/player-texture';
import { generateKitchenTextures, KITCHEN_TEXTURE_KEYS } from '@/game/kitchen-textures';
import {
  ETALASE_LV0_RECT,
  getNextKitchenDelivery,
  KITCHEN_COOK_STATIONS,
  KITCHEN_RUNNER_Y,
  KITCHEN_WINDOW,
} from '@/game/open-kitchen';

// ---------------------------------------------------------------------------
// Tata letak (koordinat mengikuti public/assets/bg/lapau-interior.png 960x540)
// ---------------------------------------------------------------------------
interface Point {
  x: number;
  y: number;
}

const WIDTH = 960;
const HEIGHT = 540;

/** Volume dasar BGM sebelum dikali volume musik Pengaturan. */
const BGM_BASE_VOLUME = 0.35;

const DEPTH = {
  background: 0,
  etalase: 10,
  /** Karakter: `DEPTH.actors + y` (y-sorting). */
  actors: 100,
  lighting: 1000,
  glow: 1001,
  ui: 2000,
} as const;

/** [Eksperimen Renovasi] Warna sorotan perabot (kuning terang agar kontras dengan kayu). */
const RENO_GLOW_LINE = 0xffd54f;
const RENO_GLOW_FILL = 0xffe08a;

const DOOR: Point = { x: 488, y: HEIGHT + 56 };
const AISLE_Y = 494;
const ETALASE_PICKUP: Point = { x: 585, y: 278 };
const PALUNG_HOME: Point = { x: 690, y: 282 };
const KOKI_POS: Point = { x: 452, y: 262 };
const KASIR_POS: Point = { x: 276, y: 300 };

interface SeatLayout {
  /** Posisi kaki pelanggan (bangku depan meja). */
  feet: Point;
  /** Titik piring diletakkan di atas meja. */
  table: Point;
  /** Posisi kaki Palung saat menyajikan (sisi belakang meja). */
  serve: Point;
}

const SEAT_LAYOUT: readonly SeatLayout[] = [
  { feet: { x: 395, y: 398 }, table: { x: 396, y: 322 }, serve: { x: 396, y: 296 } },
  { feet: { x: 593, y: 472 }, table: { x: 592, y: 396 }, serve: { x: 592, y: 370 } },
  { feet: { x: 766, y: 398 }, table: { x: 762, y: 322 }, serve: { x: 762, y: 296 } },
];

const ETALASE_X0 = 501;
const ETALASE_GAP = 42;
const ETALASE_BASE_Y = 217;
const ETALASE_LABEL_Y = 242;
const PLATE_SCALE = 0.55;
const PLATE_STEP = 6;
const MAX_PLATE_STACK = 5;
const PORTIONS_PER_PLATE = 10;

const ETALASE_SLOT_X: Record<DishId, number> = {
  rendang: ETALASE_X0,
  dendeng: ETALASE_X0 + ETALASE_GAP,
  tunjang: ETALASE_X0 + ETALASE_GAP * 2,
  ayam_pop: ETALASE_X0 + ETALASE_GAP * 3,
  kakap: ETALASE_X0 + ETALASE_GAP * 4,
};

const DISH_SHORT_NAMES: Record<DishId, string> = {
  rendang: 'Rendang',
  dendeng: 'Dendeng',
  tunjang: 'Tunjang',
  ayam_pop: 'Ayam Pop',
  kakap: 'Kakap',
};

const DIRTY_PLATE_AUTO_CLEAR_MS = 8500;
const PALUNG_PREP_DELAY_MS = 1250;
/** Durasi transaksi otomatis di kasir (bisa dipercepat seketika bila Pemilik menekan `E`). */
const CASHIER_PAY_MS = 950;

const STAFF_GREETINGS: Record<'koki' | 'kasir' | 'palung', readonly string[]> = {
  koki: ['Randang lagi harum, Bos!', 'Kuali panas, lauk siap saji!', 'Bumbu pas, pelanggan pasti suko!'],
  kasir: ['Kas tercatat rapi, Bos!', 'Semangat kongsi 100 hari!', 'Catatan mato aman terkendali!'],
  palung: ['Siap bantu antar piring!', 'Kompak awak melayani, Bos!', 'Meja mana lagi, Bos?'],
};

// ---------------------------------------------------------------------------
// Tempo animasi
// ---------------------------------------------------------------------------
const WALK_SPEED = 150; // px/detik
const SPAWN_STAGGER_MS = 700;
const EAT_MS = 2400;
const REACT_LINGER_MS = 2200;
/** Bila modal dialog ditutup tanpa `npc:react`, ikon `!` muncul lagi agar layanan tidak macet. */
const DIALOGUE_REOPEN_MS = 30_000;
const PHASE_TWEEN_MS = 900;

const FONT_FAMILY = 'system-ui, "Segoe UI", sans-serif';

// ---------------------------------------------------------------------------
// Pencahayaan per fase
// ---------------------------------------------------------------------------
interface Lighting {
  overlay: number;
  overlayAlpha: number;
  window: number;
  windowAlpha: number;
  glowAlpha: number;
  label: string | null;
}

const PHASE_LIGHTING: Record<GamePhase, Lighting> = {
  title: { overlay: 0x1b2440, overlayAlpha: 0.32, window: 0x0b1030, windowAlpha: 0.6, glowAlpha: 0.2, label: null },
  morning: { overlay: 0xffd59e, overlayAlpha: 0.12, window: 0xfff1c1, windowAlpha: 0.2, glowAlpha: 0, label: 'PAGI' },
  noon: { overlay: 0xffffff, overlayAlpha: 0, window: 0xffffff, windowAlpha: 0, glowAlpha: 0, label: 'SIANG' },
  evening: { overlay: 0xff8a3d, overlayAlpha: 0.18, window: 0xff7a2f, windowAlpha: 0.4, glowAlpha: 0.08, label: 'SORE' },
  settlement: { overlay: 0x1b2440, overlayAlpha: 0.42, window: 0x0b1030, windowAlpha: 0.7, glowAlpha: 0.22, label: 'MALAM · TUTUP BUKU' },
  gameover: { overlay: 0x0c0c16, overlayAlpha: 0.58, window: 0x05060f, windowAlpha: 0.8, glowAlpha: 0.1, label: null },
};

/** Fase yang mempertahankan pelanggan di kanvas; fase lain membersihkan antrean. */
const SERVICE_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>(['noon', 'evening']);

const EMOTE_TEXTURE: Record<MoodType, string> = {
  happy: FX_TEXTURE_KEYS.emoteHappy,
  neutral: FX_TEXTURE_KEYS.emoteNeutral,
  upset: FX_TEXTURE_KEYS.emoteUpset,
};

const rupiahFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

// ---------------------------------------------------------------------------
// Tipe aktor
// ---------------------------------------------------------------------------
interface CharacterRig {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  bob?: Phaser.Tweens.Tween;
}

type CustomerStatus = 'arriving' | 'seated' | 'eating' | 'reacting' | 'paying' | 'leaving' | 'gone';
type DialogueStatus = 'none' | 'pending' | 'selected' | 'reacted';

interface Seat extends SeatLayout {
  seatIndex: number;
  occupant: CustomerActor | null;
}

interface CustomerActor {
  data: ServiceCustomer;
  rig: CharacterRig;
  seat: Seat;
  status: CustomerStatus;
  dialogue: DialogueStatus;
  served: boolean;
  bang?: Phaser.GameObjects.Image;
  bangTween?: Phaser.Tweens.Tween;
  orderBubble?: Phaser.GameObjects.Container;
  orderBubbleBg?: Phaser.GameObjects.Rectangle;
  orderBubbleTween?: Phaser.Tweens.Tween;
  payBubble?: Phaser.GameObjects.Container;
  payBubbleTween?: Phaser.Tweens.Tween;
  atCashierCounter?: boolean;
  dishOnTable?: Phaser.GameObjects.Image;
  reopenTimer?: Phaser.Time.TimerEvent;
}

interface DirtyPlate {
  seatIndex: number;
  table: Point;
  sprite: Phaser.GameObjects.Image;
  spark: Phaser.GameObjects.Text;
  sparkTween: Phaser.Tweens.Tween;
  timer: Phaser.Time.TimerEvent;
}

interface ResolvedInteractable extends InteractableCandidate {
  actor?: CustomerActor;
  dishId?: DishId;
  seatIndex?: number;
  staffId?: 'koki' | 'kasir' | 'palung';
  upgradeId?: UpgradeId;
}

interface PlateStack {
  plates: Phaser.GameObjects.Image[];
  ghost: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  portions: number;
}

export class LapauScene extends Phaser.Scene {
  private unsubscribers: Array<() => void> = [];
  private seats: Seat[] = [];
  private actors = new Map<string, CustomerActor>();
  private queue: ServiceCustomer[] = [];
  private deliveryQueue: CustomerActor[] = [];
  private cashierQueue: CustomerActor[] = [];
  private cashierBusy = false;
  private cashierPayingActor: CustomerActor | null = null;
  private cashierFastForward: (() => void) | null = null;
  private serviceActive = false;
  /** Naik setiap antrean dibersihkan; alur async lama berhenti bila token berubah. */
  private serviceToken = 0;
  private palungBusy = false;

  private kokiRig?: CharacterRig;
  private kasirRig?: CharacterRig;
  private palung!: CharacterRig;
  private carriedDish!: Phaser.GameObjects.Image;
  private dirtyPlates = new Map<number, DirtyPlate>();
  private plateStacks = new Map<DishId, PlateStack>();
  private lightOverlay!: Phaser.GameObjects.Rectangle;
  private windowLight!: Phaser.GameObjects.Rectangle;
  private etalaseGlow!: Phaser.GameObjects.Rectangle;
  private lightingTween?: Phaser.Tweens.Tween;
  private phaseBanner!: Phaser.GameObjects.Text;
  private bgm?: Phaser.Sound.BaseSound;
  /** Pengali volume dari Pengaturan lobby (0..1). */
  private musicGain = 1;
  private sfxGain = 1;
  /** [Eksperimen Bagian B] Lapisan visual pixel-art perabot (tampil di semua fase). */
  private upgradeLayerObjects = new Map<UpgradeId, Phaser.GameObjects.GameObject[]>();
  private upgradeAnimTweens = new Map<UpgradeId, Phaser.Tweens.Tween[]>();
  private upgradeOwnedVisual: Partial<Record<UpgradeId, number>> | null = null;
  /** [Eksperimen Renovasi] Bingkai warna & lencana Lv (tampil HANYA saat Mode Tata & Dekor). */
  private upgradeMarkers: Phaser.GameObjects.GameObject[] = [];
  private markersOwned: Partial<Record<UpgradeId, number>> | null = null;
  private markersDisplayed: Partial<Record<UpgradeId, number>> | null = null;

  // [Eksperimen Tata & Dekor] Klik/ketuk langsung perabot (tanpa karakter bergerak).
  private renovating = false;
  private renoOwned: Partial<Record<UpgradeId, number>> = {};
  private renoDisplayed: Partial<Record<UpgradeId, number>> = {};
  private renoHover: UpgradeId | null = null;
  private renoSelected: UpgradeId | null = null;
  private renoObjects: Phaser.GameObjects.GameObject[] = [];
  private renoGlow?: Phaser.GameObjects.Graphics;
  private renoLabel?: Phaser.GameObjects.Text;
  private renoCleanup: Array<() => void> = [];

  // Karakter Pemilik Lapau — gerakan 4 arah (WASD / Panah) & interaksi tombol E (tanpa Space)
  private currentPhase: GamePhase = 'title';
  private playerState: GrowtopiaPlayerState = createInitialPlayerState();
  private playerContainer?: Phaser.GameObjects.Container;
  private playerBody?: Phaser.GameObjects.Image;
  private playerShadow?: Phaser.GameObjects.Image;
  private playerCarriedDishId: DishId | null = null;
  private playerCarriedDish?: Phaser.GameObjects.Image;
  private playerCarryBadge?: Phaser.GameObjects.Text;
  private playerPrompt?: Phaser.GameObjects.Text;
  private playerHint?: Phaser.GameObjects.Text;
  private playerHasMoved = false;
  private playerHeldKeys = new Set<string>();
  private playerInteractQueued = false;
  private playerInputCleanup: Array<() => void> = [];
  private activeInteractable: ResolvedInteractable | null = null;
  private staffGreetIndex = new Map<'koki' | 'kasir' | 'palung', number>();
  private staffGreetCooldown = new Map<'koki' | 'kasir' | 'palung', number>();
  private etalaseTidyCooldownUntil = 0;
  private touchPad = {
    open: false,
    left: false,
    right: false,
    up: false,
    down: false,
  };
  private touchPadContainers: Phaser.GameObjects.GameObject[] = [];
  private touchPadBounds: Rect[] = [];
  private touchToggleBtn?: Phaser.GameObjects.Container;
  private touchToggleLabel?: Phaser.GameObjects.Text;

  // Dapur Terbuka (Open Kitchen) berkaca besar di belakang etalase
  private kitchenToken = 0;
  private kitchenMaskShape?: Phaser.GameObjects.Graphics;
  private kitchenMask?: Phaser.Display.Masks.GeometryMask;
  private kitchenCookBodies = new Map<string, Phaser.GameObjects.Image>();
  private kitchenRunner?: CharacterRig;
  private kitchenRunnerDish?: Phaser.GameObjects.Image;
  private etalaseLv0Front?: Phaser.GameObjects.Image;

  constructor() {
    super(SCENE_KEYS.lapau);
  }

  /** Reset state setiap kali scene (re)start — field class hanya diinisialisasi sekali per instance. */
  init(): void {
    this.unsubscribers = [];
    this.seats = SEAT_LAYOUT.map((layout, seatIndex) => ({ ...layout, seatIndex, occupant: null }));
    this.actors = new Map();
    this.queue = [];
    this.deliveryQueue = [];
    this.cashierQueue = [];
    this.cashierBusy = false;
    this.cashierPayingActor = null;
    this.cashierFastForward = null;
    this.dirtyPlates = new Map();
    this.serviceActive = false;
    this.serviceToken += 1;
    this.palungBusy = false;
    this.kokiRig = undefined;
    this.kasirRig = undefined;
    this.plateStacks = new Map();
    this.lightingTween = undefined;
    this.bgm = undefined;
    this.upgradeLayerObjects = new Map();
    this.upgradeAnimTweens = new Map();
    this.upgradeOwnedVisual = null;
    this.upgradeMarkers = [];
    this.markersOwned = null;
    this.markersDisplayed = null;
    this.renovating = false;
    this.renoOwned = {};
    this.renoDisplayed = {};
    this.renoHover = null;
    this.renoSelected = null;
    this.renoObjects = [];
    this.renoGlow = undefined;
    this.renoLabel = undefined;
    this.renoCleanup = [];
    this.currentPhase = 'title';
    this.playerState = createInitialPlayerState();
    this.playerContainer = undefined;
    this.playerBody = undefined;
    this.playerShadow = undefined;
    this.playerCarriedDishId = null;
    this.playerCarriedDish = undefined;
    this.playerCarryBadge = undefined;
    this.playerPrompt = undefined;
    this.playerHint = undefined;
    this.playerHasMoved = false;
    this.playerHeldKeys = new Set();
    this.playerInteractQueued = false;
    this.playerInputCleanup = [];
    this.activeInteractable = null;
    this.staffGreetIndex = new Map();
    this.staffGreetCooldown = new Map();
    this.etalaseTidyCooldownUntil = 0;
    this.touchPad = { open: false, left: false, right: false, up: false, down: false };
    this.touchPadContainers = [];
    this.touchPadBounds = [];
    this.touchToggleBtn = undefined;
    this.touchToggleLabel = undefined;
    this.kitchenToken += 1;
    this.kitchenMaskShape = undefined;
    this.kitchenMask = undefined;
    this.kitchenCookBodies = new Map();
    this.kitchenRunner = undefined;
    this.kitchenRunnerDish = undefined;
    this.etalaseLv0Front = undefined;
  }

  create(): void {
    generateUpgradeTextures(this);
    generatePlayerTextures(this);
    generateKitchenTextures(this);
    this.add.image(0, 0, BACKGROUND_TEXTURE).setOrigin(0, 0).setDepth(DEPTH.background);

    this.createOpenKitchen();
    this.createEtalase();
    this.createStaff();
    this.createGrowtopiaPlayer();
    this.createLighting();

    this.phaseBanner = this.add
      .text(WIDTH / 2, 30, '', {
        fontFamily: FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#FAF8F5',
        stroke: '#8B1E1E',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(DEPTH.ui)
      .setAlpha(0);

    // Terapkan Pengaturan lobby terakhir sebelum BGM mulai.
    const lastVolume = gameEventBus.getLastPayload('audio:volume');
    if (lastVolume) this.applyVolume(lastVolume);
    const lastUpgrades = gameEventBus.getLastPayload('upgrades:update');
    this.applyUpgrades(lastUpgrades ?? { owned: {} });
    const lastSpeed = gameEventBus.getLastPayload('anim:speed');
    if (lastSpeed) this.applyTimeScale(lastSpeed.timeScale);

    this.startBgm();
    this.attachBus();
    this.attachPlayerInput();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.handleShutdown, this);
    this.game.events.once(PHASER_TEARDOWN_EVENT, this.handleShutdown, this);

    // Replay state terakhir dari React (scene bisa dibuat setelah Command pertama dikirim / saat remount).
    const lastMute = gameEventBus.getLastPayload('audio:mute');
    if (lastMute) this.sound.mute = lastMute.muted;
    const lastPhase = gameEventBus.getLastPayload('phase:change');
    this.applyPhase(lastPhase?.phase ?? 'title', lastPhase?.day ?? 1, true);
    const lastEtalase = gameEventBus.getLastPayload('etalase:update');
    this.updateEtalase(lastEtalase?.dishes ?? null, true);

    gameEventBus.emit('scene:ready', {});
  }

  // -------------------------------------------------------------------------
  // EventBus
  // -------------------------------------------------------------------------
  private attachBus(): void {
    this.detachBus();
    this.unsubscribers.push(
      gameEventBus.on('phase:change', ({ phase, day }) => this.applyPhase(phase, day, false)),
      gameEventBus.on('etalase:update', ({ dishes }) => this.updateEtalase(dishes, false)),
      gameEventBus.on('service:start', (payload) => this.startService(payload)),
      gameEventBus.on('npc:react', (payload) => this.handleNpcReact(payload)),
      gameEventBus.on('audio:mute', ({ muted }) => {
        this.sound.mute = muted;
      }),
      gameEventBus.on('audio:volume', (payload) => this.applyVolume(payload)),
      gameEventBus.on('anim:speed', ({ timeScale }) => this.applyTimeScale(timeScale)),
      gameEventBus.on('upgrades:update', (payload) => this.applyUpgrades(payload)),
      gameEventBus.on('renovation:start', (payload) => this.startRenovation(payload)),
      gameEventBus.on('renovation:end', () => this.endRenovation()),
      gameEventBus.on('renovation:sheet', ({ open }) => {
        if (!open) {
          this.renoSelected = null;
          if (this.renovating) this.drawFocus();
        }
      }),
    );
  }

  private detachBus(): void {
    while (this.unsubscribers.length > 0) {
      this.unsubscribers.pop()?.();
    }
  }

  /**
   * Dipanggil sekali pada SHUTDOWN / DESTROY scene atau teardown sinkron dari `PhaserContainer`.
   * Hanya melepas listener & state non-Phaser: objek/tween/timer dibereskan oleh plugin Phaser sendiri.
   */
  private handleShutdown(): void {
    this.detachBus();
    this.detachRenovationInput();
    this.detachPlayerInput();
    this.clearUpgradeAnimations();
    this.upgradeLayerObjects.clear();
    this.upgradeOwnedVisual = null;
    this.renovating = false;
    this.renoHover = null;
    this.renoSelected = null;
    this.serviceToken += 1;
    this.serviceActive = false;
    this.queue = [];
    this.deliveryQueue = [];
    this.cashierQueue = [];
    this.cashierBusy = false;
    this.cashierPayingActor = null;
    this.cashierFastForward = null;
    this.dirtyPlates.clear();
    this.staffGreetCooldown.clear();
    this.activeInteractable = null;
    this.playerCarriedDishId = null;
    this.kitchenToken += 1;
    this.kitchenCookBodies.clear();
    this.kitchenRunner = undefined;
    this.kitchenRunnerDish = undefined;
    this.etalaseLv0Front = undefined;
    if (this.kitchenMask) {
      this.kitchenMask.destroy();
      this.kitchenMask = undefined;
    }
    if (this.kitchenMaskShape) {
      this.kitchenMaskShape.destroy();
      this.kitchenMaskShape = undefined;
    }
    this.actors.clear();
    this.palungBusy = false;
    this.events?.off(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
    this.events?.off(Phaser.Scenes.Events.DESTROY, this.handleShutdown, this);
    this.game?.events?.off(PHASER_TEARDOWN_EVENT, this.handleShutdown, this);
    this.sound?.off(Phaser.Sound.Events.UNLOCKED, this.playBgm, this);
    if (this.bgm) {
      this.bgm.stop();
      this.bgm.destroy();
      this.bgm = undefined;
    }
  }

  // -------------------------------------------------------------------------
  // Audio
  // -------------------------------------------------------------------------
  private startBgm(): void {
    if (!this.cache.audio.exists(AUDIO_KEYS.bgm)) return;
    this.bgm = this.sound.add(AUDIO_KEYS.bgm, { loop: true, volume: BGM_BASE_VOLUME * this.musicGain });
    if (this.sound.locked) {
      // Browser memblokir autoplay sampai ada interaksi pengguna.
      this.sound.once(Phaser.Sound.Events.UNLOCKED, this.playBgm, this);
    } else {
      this.playBgm();
    }
  }

  private playBgm(): void {
    if (this.bgm && !this.bgm.isPlaying) this.bgm.play();
  }

  private playSfx(key: string, volume = 0.6): void {
    const finalVolume = volume * this.sfxGain;
    if (finalVolume <= 0) return;
    if (this.cache.audio.exists(key)) this.sound.play(key, { volume: finalVolume });
  }

  /** Volume 0..100 dari Pengaturan → pengali BGM (langsung) & SFX (untuk suara berikutnya). */
  private applyVolume({ music, sfx }: GameCommandMap['audio:volume']): void {
    this.musicGain = Phaser.Math.Clamp(music, 0, 100) / 100;
    this.sfxGain = Phaser.Math.Clamp(sfx, 0, 100) / 100;
    const bgm = this.bgm as (Phaser.Sound.BaseSound & { setVolume?: (value: number) => unknown }) | undefined;
    bgm?.setVolume?.(BGM_BASE_VOLUME * this.musicGain);
  }

  // -------------------------------------------------------------------------
  // [Eksperimen Bagian B] Overlay visual perabot per level (tampil di SEMUA fase)
  // -------------------------------------------------------------------------
  private applyUpgrades(payload: GameCommandMap['upgrades:update']): void {
    const displayed = payload.displayed ?? payload.owned;
    this.renderUpgradeVisuals(displayed, Boolean(payload.silent));
    this.renderUpgradeMarkers(payload.owned, displayed);
  }

  private resolveUpgradeDepth(placement: UpgradePlacement): number {
    switch (placement.depthMode) {
      case 'background':
        return DEPTH.background + (placement.depthOffset ?? 1);
      case 'ysort':
        return DEPTH.actors + placement.y + (placement.depthOffset ?? 0);
      case 'ceiling':
        return DEPTH.lighting - 5 + (placement.depthOffset ?? 0);
    }
  }

  private clearUpgradeAnimations(id?: UpgradeId): void {
    if (id) {
      const list = this.upgradeAnimTweens.get(id);
      if (list) {
        for (const tw of list) tw.stop();
        this.upgradeAnimTweens.delete(id);
      }
      return;
    }
    for (const list of this.upgradeAnimTweens.values()) {
      for (const tw of list) tw.stop();
    }
    this.upgradeAnimTweens.clear();
  }

  private getOverriddenTextureKeys(): ReadonlySet<string> {
    const val = this.registry?.get('upgradeOverrideKeys');
    return val instanceof Set ? (val as ReadonlySet<string>) : new Set<string>();
  }

  private renderUpgradeVisuals(
    displayed: Partial<Record<UpgradeId, number>>,
    silent: boolean = false,
  ): void {
    if (this.etalaseLv0Front?.active) {
      this.etalaseLv0Front.setVisible((displayed.etalase ?? 0) <= 0);
    }
    const previous = this.upgradeOwnedVisual;
    const isInitial = previous === null;
    const overriddenKeys = this.getOverriddenTextureKeys();

    for (const id of UPGRADE_IDS) {
      const nextLevel = displayed[id] ?? 0;
      const prevLevel = previous?.[id] ?? 0;
      if (!isInitial && nextLevel === prevLevel) continue;

      const changed = !isInitial && nextLevel !== prevLevel;
      const celebratePurchase = !isInitial && !silent && nextLevel > prevLevel;
      this.clearUpgradeAnimations(id);

      // Bersihkan wujud lama (memudar halus saat ganti tampilan / naik level)
      const oldObjs = this.upgradeLayerObjects.get(id) ?? [];
      this.upgradeLayerObjects.delete(id);
      for (const obj of oldObjs) {
        this.tweens.killTweensOf(obj);
        if (changed && 'alpha' in obj) {
          this.tweens.add({
            targets: obj,
            alpha: 0,
            duration: 240,
            ease: 'Quad.easeOut',
            onComplete: () => {
              if (obj.active) obj.destroy();
            },
          });
        } else {
          obj.destroy();
        }
      }

      if (nextLevel <= 0) continue;

      const spec = getUpgradeLevelSpec(id, nextLevel);
      if (!spec) continue;
      const isOverridden = overriddenKeys.has(spec.textureKey);
      const layers = getVisualLayers({ [id]: nextLevel });
      const created: Phaser.GameObjects.GameObject[] = [];
      const animTweens: Phaser.Tweens.Tween[] = [];

      for (const layer of layers) {
        if (layer.skipWhenOverridden && isOverridden) continue;
        if (!this.textures.exists(layer.textureKey)) continue;

        const img = this.add
          .image(layer.placement.x, layer.placement.y, layer.textureKey)
          .setOrigin(layer.placement.originX, layer.placement.originY)
          .setDepth(this.resolveUpgradeDepth(layer.placement));
        created.push(img);

        if (changed) {
          if (id === 'lantai') {
            img.setAlpha(0);
            this.tweens.add({ targets: img, alpha: 1, duration: 480, ease: 'Sine.easeOut' });
          } else {
            img.setAlpha(0).setScale(0.72);
            this.tweens.add({
              targets: img,
              alpha: 1,
              scale: 1,
              duration: 540,
              ease: 'Back.easeOut',
            });
          }
        }

        this.attachLayerAnimation(layer, img, created, animTweens);
      }

      // Lampu Lv3: sedikit menghangatkan tint pencahayaan seluruh ruangan Lapau
      if (spec.roomTint) {
        const tintRect = this.add
          .rectangle(0, 0, WIDTH, HEIGHT, spec.roomTint.color, changed ? 0 : spec.roomTint.alpha)
          .setOrigin(0, 0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(DEPTH.lighting - 2);
        created.push(tintRect);
        if (changed) {
          this.tweens.add({
            targets: tintRect,
            fillAlpha: spec.roomTint.alpha,
            duration: 550,
            ease: 'Sine.easeOut',
          });
        }
      }

      this.upgradeLayerObjects.set(id, created);
      if (animTweens.length > 0) this.upgradeAnimTweens.set(id, animTweens);

      // Efek kilau + koin saat beli upgrade baru (tidak saat reload atau sekadar ganti gaya)
      if (celebratePurchase) {
        const highlights = getHotspotHighlights(id, nextLevel);
        highlights.forEach((rect, idx) => this.sparkleAt(rect, idx === 0));
      }
    }

    this.upgradeOwnedVisual = { ...displayed };
  }

  private attachLayerAnimation(
    layer: UpgradeVisualLayer,
    sprite: Phaser.GameObjects.Image,
    created: Phaser.GameObjects.GameObject[],
    animTweens: Phaser.Tweens.Tween[],
  ): void {
    switch (layer.animation) {
      case 'spin': {
        const duration = layer.level === 1 ? 1050 : layer.level === 2 ? 1500 : 1250;
        animTweens.push(
          this.tweens.add({
            targets: sprite,
            angle: 360,
            duration,
            repeat: -1,
            ease: 'Linear',
          }),
        );
        break;
      }
      case 'sway': {
        const dir = layer.animationVariant === 'right' ? -1 : 1;
        animTweens.push(
          this.tweens.add({
            targets: sprite,
            angle: { from: -2.2 * dir, to: 3.4 * dir },
            scaleX: { from: 0.96, to: 1.04 },
            duration: 2200,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          }),
        );
        break;
      }
      case 'shine': {
        // Kilau putih bergerak pelan melintasi kaca etalase (di atas piring, di bawah angka porsi).
        const shine = this.add.graphics().setDepth(DEPTH.etalase + 8).setPosition(486, 126).setAlpha(0);
        shine.fillStyle(0xffffff, 0.34);
        shine.fillPoints(
          [
            { x: 16, y: 0 },
            { x: 34, y: 0 },
            { x: 18, y: 84 },
            { x: 0, y: 84 },
          ],
          true,
        );
        created.push(shine);
        animTweens.push(
          this.tweens.add({
            targets: shine,
            x: { from: 486, to: 646 },
            duration: 2600,
            repeat: -1,
            repeatDelay: 1200,
            ease: 'Sine.easeInOut',
            onUpdate: (tween) => {
              const p = tween.progress;
              const fade = Math.sin(p * Math.PI);
              shine.setAlpha(fade * 0.85);
            },
          }),
        );
        break;
      }
      case 'steam': {
        // Uap tipis naik dari panci/kuali (Lv2: 2 titik, Lv3: 3 titik + api kecil berkedip).
        const steamPoints: readonly Point[] =
          layer.animationVariant === 'high'
            ? [
                { x: 104, y: 222 },
                { x: 158, y: 215 },
                { x: 212, y: 216 },
              ]
            : [
                { x: 112, y: 222 },
                { x: 166, y: 216 },
              ];
        steamPoints.forEach((pt, idx) => {
          for (let wave = 0; wave < 2; wave += 1) {
            const puff = this.add
              .circle(pt.x, pt.y, 7, 0xffffff, 0.65)
              .setStrokeStyle(1, 0xcbd5e1, 0.45)
              .setDepth(DEPTH.actors + 261);
            created.push(puff);
            animTweens.push(
              this.tweens.add({
                targets: puff,
                y: { from: pt.y, to: pt.y - 30 },
                x: { from: pt.x - 3, to: pt.x + 6 },
                scale: { from: 0.7, to: 1.7 },
                alpha: { from: 0.68, to: 0 },
                duration: 1400 + idx * 160,
                delay: idx * 240 + wave * 700,
                repeat: -1,
                ease: 'Sine.easeOut',
              }),
            );
          }
        });

        if (layer.animationVariant === 'high') {
          const flameXs = [104, 158, 212];
          flameXs.forEach((fx, idx) => {
            const flame = this.add
              .ellipse(fx, 236, 18, 7, 0xf97316, 0.92)
              .setDepth(DEPTH.actors + 261);
            const core = this.add
              .ellipse(fx, 236, 10, 4, 0xfef08a, 0.95)
              .setDepth(DEPTH.actors + 262);
            created.push(flame, core);
            animTweens.push(
              this.tweens.add({
                targets: [flame, core],
                scaleX: { from: 0.82, to: 1.25 },
                scaleY: { from: 0.75, to: 1.35 },
                alpha: { from: 0.7, to: 1 },
                duration: 240 + idx * 45,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut',
              }),
            );
          });
        }
        break;
      }
      default:
        break;
    }
  }

  /**
   * [Eksperimen Tata & Dekor] Bingkai warna & lencana "LvN" HANYA tampil saat Mode Tata & Dekor.
   * Di luar Mode Tata & Dekor (Pagi/Siang/Sore), hanya wujud perabot asli/overlay yang tampil.
   */
  private renderUpgradeMarkers(
    owned: Partial<Record<UpgradeId, number>>,
    displayed: Partial<Record<UpgradeId, number>> = owned,
  ): void {
    this.markersOwned = { ...owned };
    this.markersDisplayed = { ...displayed };
    if (this.renovating) {
      this.renoOwned = { ...owned };
      this.renoDisplayed = { ...displayed };
    }
    for (const marker of this.upgradeMarkers) marker.destroy();
    this.upgradeMarkers = [];

    if (!this.renovating) return;

    for (const id of UPGRADE_IDS) {
      const ownedLevel = owned[id] ?? 0;
      const dispLevel = displayed[id] ?? 0;
      const rects = getHotspotHighlights(id, dispLevel);
      if (rects.length === 0) continue;

      if (dispLevel <= 0) {
        // Petunjuk titik klik halus untuk slot kosong (atau perabot yang sedang disetel ke tampilan Asli).
        if (ownedLevel > 0 || id === 'lampu' || id === 'kipas' || id === 'lantai') {
          const r = rects[0];
          const guide = this.add.graphics().setDepth(DEPTH.lighting - 1);
          guide.fillStyle(0xffe08a, 0.14).fillRoundedRect(r.x, r.y, r.w, r.h, 8);
          guide.lineStyle(2, RENO_GLOW_LINE, 0.8).strokeRoundedRect(r.x, r.y, r.w, r.h, 8);
          this.upgradeMarkers.push(guide);
          const tagLabel = ownedLevel > 0 ? `Asli (Lv${ownedLevel})` : `+ ${UPGRADE_CATALOG[id].name.split(' ')[0]}`;
          const tag = this.add
            .text(r.x + r.w / 2, r.y + r.h / 2, tagLabel, {
              fontFamily: FONT_FAMILY,
              fontSize: '11px',
              fontStyle: 'bold',
              color: '#FAF8F5',
              backgroundColor: 'rgba(28,25,23,0.72)',
              padding: { x: 5, y: 2 },
            })
            .setOrigin(0.5)
            .setResolution(2)
            .setDepth(DEPTH.glow + 1);
          this.upgradeMarkers.push(tag);
        }
        continue;
      }

      const color = Phaser.Display.Color.HexStringToColor(UPGRADE_CATALOG[id].placeholderColor).color;
      const frame = this.add.graphics().setDepth(DEPTH.lighting - 1);
      frame.lineStyle(3, color, 0.95);
      for (const r of rects) frame.strokeRoundedRect(r.x, r.y, r.w, r.h, 8);
      this.upgradeMarkers.push(frame);

      for (const r of rects) {
        const badgeBg = this.add.rectangle(0, 0, 34, 18, color, 1).setStrokeStyle(2, 0xfaf8f5, 1);
        const badgeText = this.add
          .text(0, 0, `Lv${dispLevel}`, { fontFamily: FONT_FAMILY, fontSize: '11px', fontStyle: 'bold', color: '#FAF8F5' })
          .setOrigin(0.5)
          .setResolution(2);
        const badgeY = r.y < 60 ? r.y + r.h - 14 : r.y + 16;
        const badge = this.add
          .container(r.x + r.w - 14, badgeY, [badgeBg, badgeText])
          .setDepth(DEPTH.glow + 1);
        this.upgradeMarkers.push(badge);
      }
    }
    this.drawFocus();
  }

  private sparkleAt(r: Rect, withCoin: boolean = true): void {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const star = this.add.circle(cx, cy, 3, 0xffe08a, 1).setDepth(DEPTH.ui).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: star,
        x: cx + Math.cos(a) * 56,
        y: cy + Math.sin(a) * 40,
        alpha: 0,
        scale: 0.4,
        duration: 600,
        ease: 'Cubic.easeOut',
        onComplete: () => star.destroy(),
      });
    }
    if (withCoin) this.floatCoin(cx, cy - 10);
  }

  // -------------------------------------------------------------------------
  // [Eksperimen] Mode Renovasi: hover & klik/ketuk langsung perabot
  // -------------------------------------------------------------------------
  private startRenovation(payload: GameCommandMap['renovation:start']): void {
    const displayed = payload.displayed ?? payload.owned;
    this.renoOwned = { ...payload.owned };
    this.renoDisplayed = { ...displayed };
    if (this.renovating) {
      this.setRenoBanner(payload);
      this.drawFocus();
      return;
    }
    this.renovating = true;
    this.renoHover = null;
    this.renoSelected = null;
    this.clearService();
    this.tweens.killTweensOf(this.phaseBanner);
    this.phaseBanner.setAlpha(0);

    this.renoGlow = this.add.graphics().setDepth(DEPTH.glow + 2);
    // Tween berdenyut ikut hilang saat graphics dihancurkan (Phaser membersihkan target yang mati).
    this.tweens.add({ targets: this.renoGlow, alpha: { from: 1, to: 0.45 }, duration: 650, yoyo: true, repeat: -1 });
    this.renoObjects.push(this.renoGlow);
    this.renoLabel = this.add
      .text(0, 0, '', {
        fontFamily: FONT_FAMILY,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#FAF8F5',
        backgroundColor: '#8B1E1E',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setResolution(2)
      .setDepth(DEPTH.ui + 1)
      .setVisible(false);
    this.renoObjects.push(this.renoLabel);
    this.setRenoBanner(payload);
    this.applyUpgrades({ owned: payload.owned, displayed, silent: true });
    this.attachRenovationInput();
  }

  private setRenoBanner({ round, nextRound, title }: GameCommandMap['renovation:start']): void {
    for (const obj of this.renoObjects) {
      if (obj.name === 'reno-banner' || obj.name === 'reno-hint') obj.destroy();
    }
    this.renoObjects = this.renoObjects.filter((o) => o.active);
    const heading = title ?? `RENOVASI · Jeda Babak ${round} → ${nextRound}`;
    const banner = this.add
      .text(WIDTH / 2, 28, heading, {
        fontFamily: FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#FAF8F5',
        stroke: '#8B1E1E',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(DEPTH.ui)
      .setName('reno-banner');
    const hint = this.add
      .text(WIDTH / 2, 54, 'Klik/ketuk perabot untuk upgrade atau ganti tampilan', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        color: '#FAF8F5',
        backgroundColor: 'rgba(28,25,23,0.6)',
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(DEPTH.ui)
      .setName('reno-hint');
    this.renoObjects.push(banner, hint);
  }

  private endRenovation(): void {
    if (!this.renovating) return;
    this.renovating = false;
    this.renoHover = null;
    this.renoSelected = null;
    this.detachRenovationInput();
    if (this.renoGlow) this.tweens.killTweensOf(this.renoGlow);
    for (const obj of this.renoObjects) obj.destroy();
    this.renoObjects = [];
    this.renoGlow = undefined;
    this.renoLabel = undefined;
    this.renderUpgradeMarkers(this.markersOwned ?? {}, this.markersDisplayed ?? this.markersOwned ?? {});
  }

  private attachRenovationInput(): void {
    this.detachRenovationInput();
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onRenoPointerMove, this);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onRenoPointerDown, this);
    this.input.on(Phaser.Input.Events.GAME_OUT, this.onRenoPointerOut, this);
    this.renoCleanup.push(() => {
      this.input?.off(Phaser.Input.Events.POINTER_MOVE, this.onRenoPointerMove, this);
      this.input?.off(Phaser.Input.Events.POINTER_DOWN, this.onRenoPointerDown, this);
      this.input?.off(Phaser.Input.Events.GAME_OUT, this.onRenoPointerOut, this);
      this.input?.setDefaultCursor('default');
    });
  }

  private detachRenovationInput(): void {
    while (this.renoCleanup.length > 0) this.renoCleanup.pop()?.();
  }

  private onRenoPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.renovating) return;
    if (pointer.wasTouch) return;
    const hit = hotspotAt({ x: pointer.worldX, y: pointer.worldY }, this.renoDisplayed);
    this.setRenoHover(hit);
  }

  private onRenoPointerOut(): void {
    if (!this.renovating) return;
    this.setRenoHover(null);
  }

  private onRenoPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.renovating) return;
    if (this.isPointerOnTouchControls(pointer)) return;
    const hit = hotspotAt({ x: pointer.worldX, y: pointer.worldY }, this.renoDisplayed);
    if (!hit) return;
    this.renoSelected = hit;
    this.drawFocus();
    gameEventBus.emit('renovation:interact', { upgradeId: hit });
  }

  private setRenoHover(upgradeId: UpgradeId | null): void {
    if (upgradeId === this.renoHover) return;
    this.renoHover = upgradeId;
    this.input?.setDefaultCursor(upgradeId ? 'pointer' : 'default');
    this.drawFocus();
    gameEventBus.emit('renovation:focus', { upgradeId });
  }

  private drawFocus(): void {
    const glow = this.renoGlow;
    const label = this.renoLabel;
    if (!glow || !label) return;
    glow.clear();

    const targets: UpgradeId[] = [];
    if (this.renoSelected) targets.push(this.renoSelected);
    if (this.renoHover && this.renoHover !== this.renoSelected) targets.push(this.renoHover);

    if (targets.length === 0) {
      label.setVisible(false);
      return;
    }

    // Kuning terang + garis putih: emas tua saja tersamar dengan bingkai kayu di gambar Lapau.
    for (const id of targets) {
      const rects = getHotspotHighlights(id, this.renoDisplayed[id] ?? 0);
      for (const r of rects) {
        const pad = 8;
        glow.fillStyle(RENO_GLOW_FILL, 0.2).fillRoundedRect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2, 12);
        glow.lineStyle(5, RENO_GLOW_LINE, 1).strokeRoundedRect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2, 12);
        glow.lineStyle(2, 0xffffff, 0.9).strokeRoundedRect(r.x - pad + 3, r.y - pad + 3, r.w + pad * 2 - 6, r.h + pad * 2 - 6, 10);
      }
    }

    const labelTarget = this.renoHover ?? this.renoSelected;
    if (!labelTarget) {
      label.setVisible(false);
      return;
    }
    const ownedLv = this.renoOwned[labelTarget] ?? 0;
    const dispLv = this.renoDisplayed[labelTarget] ?? 0;
    const rects = getHotspotHighlights(labelTarget, dispLv);
    if (rects.length === 0) {
      label.setVisible(false);
      return;
    }
    const name = UPGRADE_CATALOG[labelTarget].name;
    let text: string;
    if (ownedLv >= 3) {
      text =
        dispLv === 3
          ? `${name} · Lv 3/3 · klik ganti tampilan`
          : `${name} · Tampil ${dispLv === 0 ? 'Asli' : `Lv ${dispLv}`} (Milik Lv 3/3)`;
    } else if (ownedLv > 0 && dispLv !== ownedLv) {
      text = `${name} · Tampil ${dispLv === 0 ? 'Asli' : `Lv ${dispLv}`} (Milik Lv ${ownedLv}/3) · klik edit`;
    } else {
      text = `${name} · Lv ${ownedLv}/3 · klik untuk upgrade`;
    }
    const anchor = rects[0];
    label.setText(text);
    const halfW = Math.ceil(label.width / 2) + 10;
    const x = Phaser.Math.Clamp(anchor.x + anchor.w / 2, halfW, WIDTH - halfW);
    const y = Math.max(anchor.y - 8, 92);
    label.setPosition(x, y).setVisible(true);
  }

  /** Mempercepat seluruh tween & timer scene (jalan pelanggan, antar piring, antrean). */
  private applyTimeScale(timeScale: number): void {
    const scale = Phaser.Math.Clamp(Number.isFinite(timeScale) ? timeScale : 1, 0.5, 3);
    this.tweens.timeScale = scale;
    this.time.timeScale = scale;
  }

  // -------------------------------------------------------------------------
  // Pencahayaan Pagi / Siang / Sore / Malam
  // -------------------------------------------------------------------------
  private createLighting(): void {
    this.windowLight = this.add
      .rectangle(262, 136, 222, 94, 0xffffff, 0)
      .setDepth(DEPTH.lighting - 1);
    this.lightOverlay = this.add
      .rectangle(0, 0, WIDTH, HEIGHT, 0xffffff, 0)
      .setOrigin(0, 0)
      .setDepth(DEPTH.lighting);
    this.etalaseGlow = this.add
      .rectangle(584, 170, 207, 96, 0xffd27a, 0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH.glow);
  }

  private applyPhase(phase: GamePhase, day: number, instant: boolean): void {
    this.currentPhase = phase;
    const lighting = PHASE_LIGHTING[phase] ?? PHASE_LIGHTING.noon;

    if (!SERVICE_PHASES.has(phase)) this.clearService();
    if (phase === 'title' || phase === 'gameover') {
      this.resetPlayerHeldInput();
    }

    this.lightingTween?.stop();
    this.lightingTween = undefined;

    const layers: Array<{ rect: Phaser.GameObjects.Rectangle; color: number; alpha: number }> = [
      { rect: this.lightOverlay, color: lighting.overlay, alpha: lighting.overlayAlpha },
      { rect: this.windowLight, color: lighting.window, alpha: lighting.windowAlpha },
      { rect: this.etalaseGlow, color: 0xffd27a, alpha: lighting.glowAlpha },
    ];

    if (instant) {
      for (const { rect, color, alpha } of layers) rect.setFillStyle(color, alpha);
    } else {
      const from = layers.map(({ rect }) => ({
        color: Phaser.Display.Color.ValueToColor(rect.fillColor),
        alpha: rect.fillAlpha,
      }));
      this.lightingTween = this.tweens.addCounter({
        from: 0,
        to: 100,
        duration: PHASE_TWEEN_MS,
        ease: 'Sine.easeInOut',
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 100;
          layers.forEach(({ rect, color, alpha }, i) => {
            const mixed = Phaser.Display.Color.Interpolate.ColorWithColor(
              from[i].color,
              Phaser.Display.Color.ValueToColor(color),
              100,
              t,
            );
            rect.setFillStyle(
              Phaser.Display.Color.GetColor(mixed.r, mixed.g, mixed.b),
              Phaser.Math.Linear(from[i].alpha, alpha, t / 100),
            );
          });
        },
      });
      this.showPhaseBanner(lighting.label, day);
    }
  }

  private showPhaseBanner(label: string | null, day: number): void {
    this.tweens.killTweensOf(this.phaseBanner);
    if (!label) {
      this.phaseBanner.setAlpha(0);
      return;
    }
    this.phaseBanner.setText(`${label} · HARI KE-${Math.max(1, Math.floor(day))}`).setAlpha(0).setY(18);
    this.tweens.chain({
      targets: this.phaseBanner,
      tweens: [
        { alpha: 1, y: 30, duration: 350, ease: 'Back.easeOut' },
        { alpha: 0, y: 22, duration: 400, delay: 1500, ease: 'Sine.easeIn' },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // Etalase kaca: tumpukan piring 5 lauk
  // -------------------------------------------------------------------------
  private createEtalase(): void {
    ETALASE_ORDER.forEach((dishId, i) => {
      const x = ETALASE_X0 + i * ETALASE_GAP;
      const texture = DISH_TEXTURE[dishId];
      const ghost = this.add
        .image(x, ETALASE_BASE_Y, texture)
        .setOrigin(0.5, 1)
        .setScale(PLATE_SCALE)
        .setAlpha(0.25)
        .setDepth(DEPTH.etalase);
      const plates = Array.from({ length: MAX_PLATE_STACK }, (_, level) =>
        this.add
          .image(x, ETALASE_BASE_Y - level * PLATE_STEP, texture)
          .setOrigin(0.5, 1)
          .setScale(PLATE_SCALE)
          .setDepth(DEPTH.etalase + 1 + level)
          .setVisible(false),
      );
      const label = this.add
        .text(x, ETALASE_LABEL_Y, '', {
          fontFamily: FONT_FAMILY,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#FAF8F5',
          stroke: '#1C1917',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(DEPTH.etalase + 10);
      this.plateStacks.set(dishId, { plates, ghost, label, portions: -1 });
    });
  }

  /** `dishes === null` -> tampilan dekoratif awal (tanpa angka) sebelum data engine pertama tiba. */
  private updateEtalase(dishes: EtalaseDish[] | null, instant: boolean): void {
    const portionsById = new Map<DishId, number>();
    for (const dish of dishes ?? []) {
      const portions = Number.isFinite(dish.portions) ? Math.max(0, Math.floor(dish.portions)) : 0;
      portionsById.set(dish.id, portions);
    }

    for (const dishId of ETALASE_ORDER) {
      const stack = this.plateStacks.get(dishId);
      if (!stack) continue;
      const portions = dishes === null ? 3 * PORTIONS_PER_PLATE : (portionsById.get(dishId) ?? 0);
      const level =
        portions <= 0 ? 0 : Math.min(MAX_PLATE_STACK, Math.ceil(portions / PORTIONS_PER_PLATE));
      const changed = stack.portions !== portions;

      stack.plates.forEach((plate, i) => plate.setVisible(i < level));
      stack.ghost.setVisible(level === 0);
      stack.label.setText(dishes === null ? '' : String(portions));
      stack.label.setColor(portions <= 0 ? '#FCA5A5' : '#FAF8F5');
      stack.portions = portions;

      if (changed && !instant && level > 0) {
        const visible = stack.plates.slice(0, level);
        this.tweens.killTweensOf(visible);
        for (const plate of visible) plate.setScale(PLATE_SCALE);
        this.tweens.add({
          targets: visible,
          scale: PLATE_SCALE * 1.18,
          duration: 140,
          yoyo: true,
          ease: 'Quad.easeOut',
          delay: this.tweens.stagger(40, {}),
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Staf: Koki, Kasir, Palung
  // -------------------------------------------------------------------------
  private createStaff(): void {
    const koki = this.createCharacter(STAFF_TEXTURE.koki, KOKI_POS);
    const kasir = this.createCharacter(STAFF_TEXTURE.kasir, KASIR_POS);
    this.kokiRig = koki;
    this.kasirRig = kasir;
    for (const [rig, delay] of [
      [koki, 0],
      [kasir, 600],
    ] as const) {
      this.tweens.add({
        targets: rig.body,
        scaleY: 1.03,
        duration: 1100,
        yoyo: true,
        repeat: -1,
        delay,
        ease: 'Sine.easeInOut',
      });
    }

    this.palung = this.createCharacter(STAFF_TEXTURE.palung, PALUNG_HOME);
    this.carriedDish = this.add
      .image(16, -40, DISH_TEXTURE.rendang)
      .setScale(0.45)
      .setVisible(false);
    this.palung.container.add(this.carriedDish);
  }

  private createCharacter(texture: string, at: Point): CharacterRig {
    const shadow = this.add.image(0, -2, FX_TEXTURE_KEYS.shadow);
    const body = this.add.image(0, 0, texture).setOrigin(0.5, 1);
    const container = this.add.container(at.x, at.y, [shadow, body]);
    container.setDepth(DEPTH.actors + at.y);
    return { container, body };
  }

  private startBob(rig: CharacterRig): void {
    if (rig.bob) return;
    rig.bob = this.tweens.add({
      targets: rig.body,
      y: -4,
      angle: { from: -3, to: 3 },
      duration: 150,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopBob(rig: CharacterRig): void {
    rig.bob?.stop();
    rig.bob = undefined;
    if (rig.body.active) rig.body.setY(0).setAngle(0);
  }

  /** Jalan melewati titik-titik `path` dengan bobbing walk tween; resolve saat tiba. */
  private walk(rig: CharacterRig, path: readonly Point[]): Promise<void> {
    return new Promise((resolve) => {
      this.startBob(rig);
      const step = (index: number) => {
        if (!rig.container.active) return;
        if (index >= path.length) {
          this.stopBob(rig);
          resolve();
          return;
        }
        const target = path[index];
        const { x, y } = rig.container;
        const distance = Phaser.Math.Distance.Between(x, y, target.x, target.y);
        if (Math.abs(target.x - x) > 2) rig.body.setFlipX(target.x < x);
        this.tweens.add({
          targets: rig.container,
          x: target.x,
          y: target.y,
          duration: Math.max(60, (distance / WALK_SPEED) * 1000),
          ease: 'Linear',
          onUpdate: () => rig.container.setDepth(DEPTH.actors + rig.container.y),
          onComplete: () => step(index + 1),
        });
      };
      step(0);
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.time.delayedCall(ms, () => resolve());
    });
  }

  // -------------------------------------------------------------------------
  // Layanan Siang: antrean pelanggan
  // -------------------------------------------------------------------------
  private startService({ customers }: GameCommandMap['service:start']): void {
    this.clearService();

    const seen = new Set<string>();
    this.queue = (customers ?? []).filter((customer) => {
      if (!customer || typeof customer.id !== 'string' || seen.has(customer.id)) return false;
      seen.add(customer.id);
      return true;
    });
    this.serviceActive = true;

    if (this.queue.length === 0) {
      const token = this.serviceToken;
      this.time.delayedCall(400, () => {
        if (token === this.serviceToken) this.checkServiceComplete();
      });
      return;
    }
    this.fillSeats();
  }

  private fillSeats(): void {
    if (!this.serviceActive) return;
    let stagger = 0;
    for (const seat of this.seats) {
      if (seat.occupant || this.queue.length === 0) continue;
      const data = this.queue.shift();
      if (!data) break;
      this.spawnCustomer(data, seat, stagger * SPAWN_STAGGER_MS);
      stagger += 1;
    }
    this.checkServiceComplete();
  }

  private spawnCustomer(data: ServiceCustomer, seat: Seat, delay: number): void {
    const texture = CUSTOMER_TEXTURE[data.archetype] ?? CUSTOMER_TEXTURE.mahasiswa;
    const rig = this.createCharacter(texture, DOOR);
    const actor: CustomerActor = {
      data,
      rig,
      seat,
      status: 'arriving',
      dialogue: data.isSpecial ? 'pending' : 'none',
      served: false,
    };
    seat.occupant = actor;
    this.actors.set(data.id, actor);

    const token = this.serviceToken;
    this.time.delayedCall(delay, () => {
      if (this.isStale(actor, token)) return;
      void this.runArrival(actor, token);
    });
  }

  private async runArrival(actor: CustomerActor, token: number): Promise<void> {
    const { feet } = actor.seat;
    await this.walk(actor.rig, [
      { x: DOOR.x, y: AISLE_Y },
      { x: feet.x, y: AISLE_Y },
      feet,
    ]);
    if (this.isStale(actor, token)) return;

    actor.status = 'seated';
    actor.rig.body.setFlipX(false);
    this.clearDirtyPlate(actor.seat.seatIndex);
    if (actor.dialogue === 'pending') this.showBang(actor);
    this.showOrderBubble(actor);

    this.deliveryQueue.push(actor);
    void this.runDeliveries();
  }

  private isStale(actor: CustomerActor, token: number): boolean {
    return token !== this.serviceToken || actor.status === 'gone';
  }

  private isDeparting(actor: CustomerActor): boolean {
    return actor.status === 'paying' || actor.status === 'leaving' || actor.status === 'gone';
  }

  /** Palung membantu mengantar piring satu per satu bila belum keburu diantar oleh Pemilik. */
  private async runDeliveries(): Promise<void> {
    if (this.palungBusy) return;
    this.palungBusy = true;
    const token = this.serviceToken;

    for (;;) {
      const actor = this.deliveryQueue.shift();
      if (!actor) {
        await this.walk(this.palung, [PALUNG_HOME]);
        if (token !== this.serviceToken) return;
        this.palung.body.setFlipX(false);
        if (this.deliveryQueue.length === 0) break;
        continue;
      }
      if (actor.served || this.isDeparting(actor)) continue;

      await this.walk(this.palung, [ETALASE_PICKUP]);
      if (token !== this.serviceToken) return;
      // Jeda persiapan singkat agar Pemilik punya ruang nyaman untuk ikut mengantar sendiri dengan E.
      await this.wait(PALUNG_PREP_DELAY_MS);
      if (token !== this.serviceToken) return;
      if (actor.served || this.isDeparting(actor)) continue;
      this.carriedDish.setTexture(DISH_TEXTURE[actor.data.dishId] ?? DISH_TEXTURE.rendang).setVisible(true);
      await this.wait(220);
      if (token !== this.serviceToken) return;
      if (actor.served || this.isDeparting(actor)) {
        this.carriedDish.setVisible(false);
        continue;
      }

      await this.walk(this.palung, [actor.seat.serve]);
      if (token !== this.serviceToken) return;
      this.carriedDish.setVisible(false);
      if (!actor.served && !this.isDeparting(actor)) {
        this.serveDish(actor, false);
      }
      await this.wait(180);
      if (token !== this.serviceToken) return;
    }

    this.palungBusy = false;
  }

  private serveDish(actor: CustomerActor, servedByPlayer = false): void {
    if (actor.served || this.isDeparting(actor)) return;
    const { table, seatIndex } = actor.seat;
    actor.served = true;
    this.hideOrderBubble(actor);
    this.clearDirtyPlate(seatIndex);
    this.deliveryQueue = this.deliveryQueue.filter((queued) => queued !== actor);

    actor.dishOnTable = this.add
      .image(table.x, table.y, DISH_TEXTURE[actor.data.dishId] ?? DISH_TEXTURE.rendang)
      .setOrigin(0.5, 1)
      .setScale(0.2)
      .setDepth(DEPTH.actors + table.y);
    this.tweens.add({ targets: actor.dishOnTable, scale: 0.55, duration: 220, ease: 'Back.easeOut' });
    this.playSfx(AUDIO_KEYS.plate, 0.55);

    if (servedByPlayer) {
      this.playSfx(AUDIO_KEYS.chime, 0.45);
      this.showEmote({ x: actor.rig.container.x, y: actor.rig.container.y - 72 }, 'happy');
      this.showToast(table.x, table.y - 26, 'Antar Cepat! ✨', '#FDE68A');
    }

    // Pelanggan spesial menunggu dialog (`npc:react`); pelanggan biasa makan lalu pulang.
    if (actor.data.isSpecial && actor.dialogue !== 'reacted') return;
    if (actor.status === 'seated') this.startEating(actor);
  }

  private startEating(actor: CustomerActor): void {
    actor.status = 'eating';
    const token = this.serviceToken;
    const chew = this.tweens.add({
      targets: actor.rig.body,
      scaleY: 0.95,
      duration: 260,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.time.delayedCall(EAT_MS, () => {
      chew.stop();
      if (this.isStale(actor, token)) return;
      actor.rig.body.setScale(1);
      // Setelah makan selesai, pelanggan berjalan ke kasir untuk membayar ke Uni Sari.
      void this.goPayAndLeave(actor);
    });
  }

  private showBang(actor: CustomerActor): void {
    const { x, y } = actor.rig.container;
    if (!actor.bang) {
      actor.bang = this.add
        .image(x, y - 76, FX_TEXTURE_KEYS.bang)
        .setDepth(DEPTH.ui)
        .setInteractive({ useHandCursor: true });
      actor.bang.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectCustomer(actor));
      actor.rig.body.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectCustomer(actor));
    }
    actor.bang.setVisible(true).setScale(0).setY(y - 76);
    actor.bang.setInteractive({ useHandCursor: true });
    actor.rig.body.setInteractive({ useHandCursor: true });

    actor.bangTween?.stop();
    this.tweens.add({ targets: actor.bang, scale: 1, duration: 260, ease: 'Back.easeOut' });
    actor.bangTween = this.tweens.add({
      targets: actor.bang,
      y: y - 84,
      duration: 480,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.playSfx(AUDIO_KEYS.alert, 0.45);
  }

  private hideBang(actor: CustomerActor): void {
    actor.bangTween?.stop();
    actor.bangTween = undefined;
    if (actor.bang?.active) actor.bang.disableInteractive().setVisible(false);
    if (actor.rig.body.active) actor.rig.body.disableInteractive();
  }

  private selectCustomer(actor: CustomerActor): void {
    if (actor.dialogue !== 'pending' || this.isDeparting(actor)) return;
    actor.dialogue = 'selected';
    this.hideBang(actor);

    const { id, archetype, dishId, scenarioId } = actor.data;
    gameEventBus.emit('customer:select', { customerId: id, archetype, dishId, scenarioId });

    const token = this.serviceToken;
    actor.reopenTimer?.remove(false);
    actor.reopenTimer = this.time.delayedCall(DIALOGUE_REOPEN_MS, () => {
      if (this.isStale(actor, token) || actor.dialogue !== 'selected') return;
      actor.dialogue = 'pending';
      this.showBang(actor);
    });
  }

  // -------------------------------------------------------------------------
  // Reaksi NPC (hasil dialog AI)
  // -------------------------------------------------------------------------
  private handleNpcReact({ customerId, mood, cashDelta, repDelta }: GameCommandMap['npc:react']): void {
    const actor = this.actors.get(customerId);
    const alive = actor !== undefined && !this.isDeparting(actor);
    const anchor: Point = alive
      ? { x: actor.rig.container.x, y: actor.rig.container.y - 72 }
      : { x: WIDTH / 2, y: 230 };

    this.showEmote(anchor, mood);
    this.showFloatingDeltas(anchor, cashDelta, repDelta);

    if (mood === 'happy') this.playSfx(AUDIO_KEYS.chime, 0.6);
    else if (mood === 'upset') this.playSfx(AUDIO_KEYS.alert, 0.6);
    if (Number.isFinite(cashDelta) && cashDelta > 0) {
      this.time.delayedCall(180, () => this.playSfx(AUDIO_KEYS.coin, 0.55));
    }

    if (!alive) return;
    actor.dialogue = 'reacted';
    actor.reopenTimer?.remove(false);
    actor.reopenTimer = undefined;
    this.hideBang(actor);
    this.hideOrderBubble(actor);
    this.deliveryQueue = this.deliveryQueue.filter((queued) => queued !== actor);
    actor.status = 'reacting';

    if (mood === 'happy') {
      this.tweens.add({ targets: actor.rig.body, y: -10, duration: 160, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
    } else if (mood === 'upset') {
      this.tweens.add({ targets: actor.rig.body, x: { from: -3, to: 3 }, duration: 60, yoyo: true, repeat: 4, onComplete: () => actor.rig.body.setX(0) });
    }

    const token = this.serviceToken;
    this.time.delayedCall(REACT_LINGER_MS, () => {
      if (this.isStale(actor, token)) return;
      // Jika pelanggan kecewa & belum sempat makan, langsung keluar; selain itu bayar dulu di kasir.
      if (mood === 'upset' && !actor.served) {
        void this.leave(actor);
      } else {
        void this.goPayAndLeave(actor);
      }
    });
  }

  private showEmote(at: Point, mood: MoodType): void {
    const emote = this.add
      .image(at.x, at.y, EMOTE_TEXTURE[mood] ?? FX_TEXTURE_KEYS.emoteNeutral)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.ui + 1)
      .setScale(0);
    this.tweens.chain({
      targets: emote,
      tweens: [
        { scale: 1, duration: 240, ease: 'Back.easeOut' },
        { y: at.y - 10, alpha: 0, duration: 450, delay: 1500, ease: 'Sine.easeIn' },
      ],
      onComplete: () => emote.destroy(),
    });
  }

  private showFloatingDeltas(at: Point, cashDelta: number, repDelta: number): void {
    const lines: Array<{ text: string; color: string }> = [];
    if (Number.isFinite(cashDelta) && cashDelta !== 0) {
      const sign = cashDelta > 0 ? '+' : '−';
      lines.push({
        text: `${sign}Rp ${rupiahFormatter.format(Math.abs(Math.round(cashDelta)))}`,
        color: cashDelta > 0 ? '#FDE68A' : '#FCA5A5',
      });
    }
    if (Number.isFinite(repDelta) && repDelta !== 0) {
      const sign = repDelta > 0 ? '+' : '−';
      lines.push({
        text: `${sign}${Math.abs(Math.round(repDelta))} Rep`,
        color: repDelta > 0 ? '#BBF7D0' : '#FCA5A5',
      });
    }

    lines.forEach(({ text, color }, i) => {
      const label = this.add
        .text(at.x + 30, at.y - 6 + i * 20, text, {
          fontFamily: FONT_FAMILY,
          fontSize: '16px',
          fontStyle: 'bold',
          color,
          stroke: '#1C1917',
          strokeThickness: 4,
        })
        .setOrigin(0, 0.5)
        .setResolution(2)
        .setDepth(DEPTH.ui + 2)
        .setAlpha(0);
      this.tweens.chain({
        targets: label,
        tweens: [
          { alpha: 1, duration: 160, delay: i * 200 },
          { y: label.y - 42, alpha: 0, duration: 1500, ease: 'Sine.easeOut' },
        ],
        onComplete: () => label.destroy(),
      });
    });
  }

  private floatCoin(x: number, y: number): void {
    const coin = this.add.image(x, y, FX_TEXTURE_KEYS.coin).setDepth(DEPTH.ui).setScale(1.4);
    this.tweens.add({
      targets: coin,
      y: y - 34,
      alpha: 0,
      duration: 900,
      ease: 'Sine.easeOut',
      onComplete: () => coin.destroy(),
    });
    this.playSfx(AUDIO_KEYS.coin, 0.3);
  }

  // -------------------------------------------------------------------------
  // Pembayaran di Kasir (Uni Sari) & Pulang ke Pintu Keluar
  // -------------------------------------------------------------------------
  private showPayBubble(actor: CustomerActor): void {
    this.hidePayBubble(actor);
    const bg = this.add.rectangle(0, 0, 32, 26, 0xfdf8ec, 0.96).setStrokeStyle(2, 0xc89b3c, 1);
    const coin = this.add.image(0, 0, FX_TEXTURE_KEYS.coin).setScale(1.1);
    const bubble = this.add.container(0, -76, [bg, coin]).setScale(0);
    actor.rig.container.add(bubble);

    this.tweens.add({ targets: bubble, scale: 1, duration: 200, ease: 'Back.easeOut' });
    const bob = this.tweens.add({
      targets: bubble,
      y: -81,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    actor.payBubble = bubble;
    actor.payBubbleTween = bob;
  }

  private hidePayBubble(actor: CustomerActor): void {
    actor.payBubbleTween?.stop();
    actor.payBubbleTween = undefined;
    if (actor.payBubble) {
      this.tweens.killTweensOf(actor.payBubble);
      actor.payBubble.destroy();
      actor.payBubble = undefined;
    }
  }

  /** Pelanggan beranjak dari meja menuju antrean kasir untuk membayar sebelum pulang. */
  private async goPayAndLeave(actor: CustomerActor): Promise<void> {
    if (this.isDeparting(actor)) return;
    actor.status = 'paying';
    actor.atCashierCounter = false;
    actor.reopenTimer?.remove(false);
    this.hideBang(actor);
    this.hideOrderBubble(actor);
    this.deliveryQueue = this.deliveryQueue.filter((queued) => queued !== actor);

    const dish = actor.dishOnTable;
    actor.dishOnTable = undefined;
    if (dish) {
      this.placeDirtyPlate(actor.seat, dish);
    }

    // Bebaskan kursi segera agar pelanggan berikutnya dapat masuk selagi yang ini mengantre bayar.
    if (actor.seat.occupant === actor) actor.seat.occupant = null;
    this.fillSeats();

    this.showPayBubble(actor);
    this.cashierQueue.push(actor);
    const slotIndex = this.cashierQueue.indexOf(actor);

    const token = this.serviceToken;
    const path = buildToCashierPath(actor.seat.feet, slotIndex, AISLE_Y);
    await this.walk(actor.rig, path);
    if (this.isStale(actor, token)) return;

    actor.rig.body.setFlipX(false);
    actor.atCashierCounter = true;
    void this.processCashierQueue();
  }

  /** Memproses antrean pembayaran NPC di meja kasir (Uni Sari) satu per satu. */
  private async processCashierQueue(): Promise<void> {
    if (this.cashierBusy) return;
    const head = this.cashierQueue[0];
    if (!head || !head.atCashierCounter) return;

    this.cashierBusy = true;
    const token = this.serviceToken;

    for (;;) {
      const actor = this.cashierQueue[0];
      if (!actor) break;
      if (actor.status === 'gone') {
        this.cashierQueue.shift();
        continue;
      }
      if (!actor.atCashierCounter) break;

      // Pastikan pelanggan paling depan melangkah tepat ke posisi depan kasir (Slot 0).
      const paySpot = CASHIER_QUEUE_SLOTS[0];
      const dist = Phaser.Math.Distance.Between(
        actor.rig.container.x,
        actor.rig.container.y,
        paySpot.x,
        paySpot.y,
      );
      if (dist > 4) {
        await this.walk(actor.rig, [paySpot]);
        if (this.isStale(actor, token)) {
          if (token !== this.serviceToken) return;
          this.cashierQueue.shift();
          continue;
        }
      }

      // Pelanggan & Uni Sari saling berhadapan saat transaksi di kasir.
      actor.rig.body.setFlipX(false);
      this.kasirRig?.body.setFlipX(true);
      this.cashierPayingActor = actor;

      // Animasi koin diserahkan pelanggan ke meja kasir Uni Sari.
      this.animateCoinToCashier(actor.rig.container.x + 14, actor.rig.container.y - 34);

      const assisted = await this.waitForCashierCheckout(CASHIER_PAY_MS);
      if (token !== this.serviceToken) return;

      this.cashierPayingActor = null;
      this.cashierFastForward = null;
      this.hidePayBubble(actor);

      // Reaksi Uni Sari mencatat & menerima bayaran + teks nominal menu (visual dari konstanta DISHES).
      if (this.kasirRig?.body.active) {
        this.tweens.add({
          targets: this.kasirRig.body,
          y: -7,
          duration: 120,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      }

      const menuPrice = DISHES[actor.data.dishId]?.price ?? 22_000;
      const cashierX = KASIR_POS.x - 28;
      const cashierY = KASIR_POS.y - 62;
      this.floatCoin(cashierX, cashierY);
      this.showToast(
        cashierX,
        cashierY - 14,
        `Bayar Rp ${rupiahFormatter.format(menuPrice)}`,
        '#FDE68A',
      );
      if (assisted) {
        this.showToast(cashierX, cashierY - 34, 'Lunas Cepat! ✨', '#BBF7D0');
      }
      this.showEmote({ x: actor.rig.container.x, y: actor.rig.container.y - 72 }, 'happy');

      this.cashierQueue.shift();
      this.nudgeRemainingCashierQueue(token);
      void this.exitFromCashier(actor, token);

      await this.wait(260);
      if (token !== this.serviceToken) return;
    }

    if (this.kasirRig?.body.active) this.kasirRig.body.setFlipX(false);
    this.cashierPayingActor = null;
    this.cashierFastForward = null;
    this.cashierBusy = false;
  }

  private waitForCashierCheckout(ms: number): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (assisted: boolean) => {
        if (settled) return;
        settled = true;
        timer.remove(false);
        this.cashierFastForward = null;
        resolve(assisted);
      };
      const timer = this.time.delayedCall(ms, () => finish(false));
      this.cashierFastForward = () => finish(true);
    });
  }

  private animateCoinToCashier(fromX: number, fromY: number): void {
    const coin = this.add
      .image(fromX, fromY, FX_TEXTURE_KEYS.coin)
      .setDepth(DEPTH.ui + 1)
      .setScale(1.25);
    this.tweens.add({
      targets: coin,
      x: KASIR_POS.x - 22,
      y: KASIR_POS.y - 34,
      scale: 0.9,
      duration: 340,
      ease: 'Quad.easeInOut',
      onComplete: () => coin.destroy(),
    });
  }

  /** Maju perlahan untuk pelanggan di antrean kasir urutan ke-2 dst. */
  private nudgeRemainingCashierQueue(token: number): void {
    for (let i = 1; i < this.cashierQueue.length; i += 1) {
      const queued = this.cashierQueue[i];
      if (!queued || !queued.atCashierCounter || queued.status === 'gone') continue;
      const targetSlot = getCashierQueueSlot(i);
      const dist = Phaser.Math.Distance.Between(
        queued.rig.container.x,
        queued.rig.container.y,
        targetSlot.x,
        targetSlot.y,
      );
      if (dist <= 4) continue;
      queued.atCashierCounter = false;
      void this.walk(queued.rig, [targetSlot]).then(() => {
        if (this.isStale(queued, token)) return;
        queued.rig.body.setFlipX(false);
        queued.atCashierCounter = true;
        void this.processCashierQueue();
      });
    }
  }

  private async exitFromCashier(actor: CustomerActor, token: number): Promise<void> {
    if (actor.status === 'leaving' || actor.status === 'gone') return;
    actor.status = 'leaving';
    const start: Point = { x: actor.rig.container.x, y: actor.rig.container.y };
    await this.walk(actor.rig, buildExitFromCashierPath(start, DOOR, AISLE_Y));
    if (token !== this.serviceToken) return;

    this.destroyActor(actor);
    this.actors.delete(actor.data.id);
    this.checkServiceComplete();
  }

  private async leave(actor: CustomerActor): Promise<void> {
    if (actor.status === 'leaving' || actor.status === 'gone') return;
    actor.status = 'leaving';
    actor.reopenTimer?.remove(false);
    this.hideBang(actor);
    this.hideOrderBubble(actor);
    this.hidePayBubble(actor);
    this.deliveryQueue = this.deliveryQueue.filter((queued) => queued !== actor);
    this.cashierQueue = this.cashierQueue.filter((queued) => queued !== actor);

    const dish = actor.dishOnTable;
    actor.dishOnTable = undefined;
    if (dish) {
      // Tinggalkan piring bekas makan di meja agar pemain bisa membereskannya dengan `E`
      // (tetap otomatis bersih sendiri bila tidak sempat dibereskan).
      this.placeDirtyPlate(actor.seat, dish);
    }

    if (actor.seat.occupant === actor) actor.seat.occupant = null;
    this.fillSeats();

    const token = this.serviceToken;
    const { feet } = actor.seat;
    await this.walk(actor.rig, [
      { x: feet.x, y: AISLE_Y },
      { x: DOOR.x, y: AISLE_Y },
      DOOR,
    ]);
    if (token !== this.serviceToken) return;

    this.destroyActor(actor);
    this.actors.delete(actor.data.id);
    this.checkServiceComplete();
  }

  private checkServiceComplete(): void {
    if (!this.serviceActive || this.queue.length > 0 || this.actors.size > 0) return;
    this.serviceActive = false;
    gameEventBus.emit('service:complete', {});
  }

  private destroyActor(actor: CustomerActor): void {
    actor.status = 'gone';
    actor.reopenTimer?.remove(false);
    actor.bangTween?.stop();
    this.hideOrderBubble(actor);
    this.hidePayBubble(actor);
    if (actor.bang) {
      this.tweens.killTweensOf(actor.bang);
      actor.bang.destroy();
    }
    if (actor.dishOnTable) {
      this.tweens.killTweensOf(actor.dishOnTable);
      actor.dishOnTable.destroy();
    }
    this.stopBob(actor.rig);
    this.tweens.killTweensOf(actor.rig.body);
    this.tweens.killTweensOf(actor.rig.container);
    actor.rig.container.destroy();
  }

  /** Bersihkan antrean & semua pelanggan (dipakai `service:start` baru dan fase non-layanan). */
  private clearService(): void {
    this.serviceToken += 1;
    this.serviceActive = false;
    this.queue = [];
    this.deliveryQueue = [];
    this.cashierQueue = [];
    this.cashierBusy = false;
    this.cashierPayingActor = null;
    this.cashierFastForward = null;
    for (const actor of this.actors.values()) this.destroyActor(actor);
    this.actors.clear();
    for (const seat of this.seats) seat.occupant = null;
    this.clearAllDirtyPlates();
    this.setPlayerCarriedDish(null);
    if (this.kasirRig?.body.active) this.kasirRig.body.setFlipX(false);

    if (this.palung?.container.active) {
      this.tweens.killTweensOf(this.palung.container);
      this.stopBob(this.palung);
      this.palung.container.setPosition(PALUNG_HOME.x, PALUNG_HOME.y).setDepth(DEPTH.actors + PALUNG_HOME.y);
      this.palung.body.setFlipX(false);
      this.carriedDish.setVisible(false);
    }
    this.palungBusy = false;
  }

  // -------------------------------------------------------------------------
  // Gelembung pesanan pelanggan & piring kotor di meja
  // -------------------------------------------------------------------------
  private showOrderBubble(actor: CustomerActor): void {
    this.hideOrderBubble(actor);
    if (actor.served || this.isDeparting(actor)) return;

    const { x, y } = actor.rig.container;
    const bx = actor.data.isSpecial ? x + 28 : x;
    const by = actor.data.isSpecial ? y - 58 : y - 74;

    const bg = this.add.rectangle(0, 0, 34, 30, 0xfaf8f5, 0.94).setStrokeStyle(2, 0xc89b3c, 1);
    const icon = this.add
      .image(0, 1, DISH_TEXTURE[actor.data.dishId] ?? DISH_TEXTURE.rendang)
      .setScale(0.46);
    const bubble = this.add.container(bx, by, [bg, icon]).setDepth(DEPTH.ui - 1).setScale(0);

    this.tweens.add({ targets: bubble, scale: 1, duration: 220, ease: 'Back.easeOut' });
    const bob = this.tweens.add({
      targets: bubble,
      y: by - 5,
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    actor.orderBubble = bubble;
    actor.orderBubbleBg = bg;
    actor.orderBubbleTween = bob;
  }

  private hideOrderBubble(actor: CustomerActor): void {
    actor.orderBubbleTween?.stop();
    actor.orderBubbleTween = undefined;
    if (actor.orderBubble) {
      this.tweens.killTweensOf(actor.orderBubble);
      actor.orderBubble.destroy();
      actor.orderBubble = undefined;
    }
    actor.orderBubbleBg = undefined;
  }

  private syncOrderBubbleHighlights(): void {
    for (const actor of this.actors.values()) {
      if (!actor.orderBubbleBg?.active) continue;
      const matchesCarried =
        this.playerCarriedDishId !== null &&
        !actor.served &&
        actor.data.dishId === this.playerCarriedDishId;
      actor.orderBubbleBg.setStrokeStyle(matchesCarried ? 3 : 2, matchesCarried ? 0x10b981 : 0xc89b3c, 1);
      actor.orderBubbleBg.setFillStyle(matchesCarried ? 0xecfdf5 : 0xfaf8f5, 0.96);
    }
  }

  private placeDirtyPlate(seat: Seat, sprite: Phaser.GameObjects.Image): void {
    this.clearDirtyPlate(seat.seatIndex);
    sprite.setTint(0xcbd5e1).setAlpha(0.88);

    const spark = this.add
      .text(seat.table.x + 14, seat.table.y - 22, '✦', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        color: '#FDE68A',
        stroke: '#1C1917',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(DEPTH.actors + seat.table.y + 4);
    const sparkTween = this.tweens.add({
      targets: spark,
      y: seat.table.y - 27,
      alpha: { from: 0.45, to: 1 },
      duration: 550,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const timer = this.time.delayedCall(DIRTY_PLATE_AUTO_CLEAR_MS, () => {
      this.clearDirtyPlate(seat.seatIndex);
    });

    this.dirtyPlates.set(seat.seatIndex, {
      seatIndex: seat.seatIndex,
      table: seat.table,
      sprite,
      spark,
      sparkTween,
      timer,
    });
  }

  private clearDirtyPlate(seatIndex: number, clearedByPlayer = false): void {
    const dirty = this.dirtyPlates.get(seatIndex);
    if (!dirty) return;
    this.dirtyPlates.delete(seatIndex);

    dirty.timer.remove(false);
    dirty.sparkTween.stop();
    if (dirty.spark.active) dirty.spark.destroy();
    if (dirty.sprite.active) {
      this.tweens.killTweensOf(dirty.sprite);
      dirty.sprite.destroy();
    }

    if (clearedByPlayer) {
      this.spawnPuff(dirty.table.x, dirty.table.y - 8, 2, 0.85);
      this.playSfx(AUDIO_KEYS.plate, 0.45);
      this.showToast(dirty.table.x, dirty.table.y - 24, 'Meja Bersih! ✨', '#BBF7D0');
    }
  }

  private clearAllDirtyPlates(): void {
    for (const seatIndex of [...this.dirtyPlates.keys()]) {
      this.clearDirtyPlate(seatIndex, false);
    }
  }

  private showToast(x: number, y: number, message: string, color = '#FAF8F5'): void {
    const toast = this.add
      .text(Phaser.Math.Clamp(x, 86, WIDTH - 86), Math.max(y, 56), message, {
        fontFamily: FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color,
        stroke: '#1C1917',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(DEPTH.ui + 3)
      .setAlpha(0);
    this.tweens.chain({
      targets: toast,
      tweens: [
        { alpha: 1, y: toast.y - 8, duration: 180, ease: 'Quad.easeOut' },
        { alpha: 0, y: toast.y - 32, duration: 950, delay: 450, ease: 'Sine.easeIn' },
      ],
      onComplete: () => toast.destroy(),
    });
  }

  // -------------------------------------------------------------------------
  // Karakter Pemilik Lapau — Gerakan 4 arah (WASD / Panah) & Interaksi `E`
  // -------------------------------------------------------------------------
  update(_time: number, delta: number): void {
    if (!this.playerContainer?.active || !this.playerBody?.active) return;

    const dt = Math.min(Math.max(delta, 0), 50) / 1000;
    const blocked = this.isUiBlockingPlayerInput();
    if (blocked) {
      this.resetPlayerHeldInput();
    }

    const input: GrowtopiaInput = blocked
      ? { left: false, right: false, up: false, down: false }
      : {
          left:
            this.playerHeldKeys.has('KeyA') ||
            this.playerHeldKeys.has('ArrowLeft') ||
            this.touchPad.left,
          right:
            this.playerHeldKeys.has('KeyD') ||
            this.playerHeldKeys.has('ArrowRight') ||
            this.touchPad.right,
          up:
            this.playerHeldKeys.has('KeyW') ||
            this.playerHeldKeys.has('ArrowUp') ||
            this.touchPad.up,
          down:
            this.playerHeldKeys.has('KeyS') ||
            this.playerHeldKeys.has('ArrowDown') ||
            this.touchPad.down,
        };

    const interactNow = !blocked && this.playerInteractQueued;
    this.playerInteractQueued = false;

    const movedNow = input.left || input.right || input.up || input.down;
    if ((movedNow || interactNow) && !this.playerHasMoved) {
      this.playerHasMoved = true;
      if (this.playerHint?.active) {
        this.tweens.add({ targets: this.playerHint, alpha: 0.42, duration: 800, ease: 'Sine.easeOut' });
      }
    }

    const { next, events } = stepGrowtopiaPlayer(this.playerState, input, dt);
    this.playerState = next;

    // Posisi & depth y-sorting karakter
    this.playerContainer.setPosition(next.x, next.y).setDepth(DEPTH.actors + next.y + 2);
    this.playerBody.setFlipX(next.facing < 0);

    const speed = Math.hypot(next.vx, next.vy);
    const hop = speed > 20 ? Math.abs(Math.sin(next.walkCycle)) * 5 : 0;
    if (speed > 20) {
      const lean = next.facing * Math.min(4.5, Math.abs(next.vx) / 65);
      this.playerBody.setY(-hop).setAngle(lean);
    } else {
      this.playerBody.setY(0).setAngle(0);
    }

    // Piring di tangan ikut arah hadap dan goyangan langkah karakter
    if (this.playerCarriedDish?.active) {
      this.playerCarriedDish.setPosition(next.facing * 20, -24 - hop * 0.7);
    }

    if (this.playerShadow?.active) {
      this.playerShadow
        .setPosition(next.x, next.y - 2)
        .setDepth(DEPTH.actors + next.y + 1);
    }

    if (events.stepDust) {
      this.spawnPuff(next.x - next.facing * 8, next.y - 2, 1, 0.65);
    }

    this.syncOrderBubbleHighlights();
    this.refreshInteractable(blocked, movedNow);

    if (interactNow) {
      this.executePlayerInteract();
    }
  }

  private createGrowtopiaPlayer(): void {
    this.playerState = createInitialPlayerState(GROWTOPIA_WORLD.spawnX, GROWTOPIA_WORLD.spawnY);

    this.playerShadow = this.add
      .image(this.playerState.x, this.playerState.y - 2, FX_TEXTURE_KEYS.shadow)
      .setDepth(DEPTH.actors + this.playerState.y + 1);

    this.playerBody = this.add
      .image(0, 0, PLAYER_TEXTURE_KEYS.owner)
      .setOrigin(0.5, 1);

    this.playerCarriedDish = this.add
      .image(20, -24, DISH_TEXTURE.rendang)
      .setScale(0.48)
      .setVisible(false);

    // Name tag di atas kepala karakter
    const tag = this.add
      .text(0, -68, 'Pemilik', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#F5D67B',
        backgroundColor: 'rgba(28,25,23,0.72)',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setResolution(2);

    this.playerCarryBadge = this.add
      .text(0, -86, '', {
        fontFamily: FONT_FAMILY,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#FAF8F5',
        backgroundColor: '#8B1E1E',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setResolution(2)
      .setVisible(false);

    this.playerContainer = this.add
      .container(this.playerState.x, this.playerState.y, [
        this.playerBody,
        this.playerCarriedDish,
        tag,
        this.playerCarryBadge,
      ])
      .setDepth(DEPTH.actors + this.playerState.y + 2);

    this.playerPrompt = this.add
      .text(0, 0, '', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#1C1917',
        backgroundColor: '#F5D67B',
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setResolution(2)
      .setDepth(DEPTH.ui + 3)
      .setVisible(false);

    this.playerHint = this.add
      .text(12, HEIGHT - 10, 'WASD / Panah · Gerak  |  E · Interaksi & Antar Lauk', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#FAF8F5',
        backgroundColor: 'rgba(28,25,23,0.68)',
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0, 1)
      .setResolution(2)
      .setDepth(DEPTH.ui + 3)
      .setAlpha(0.88);

    this.createTouchControls();
  }

  private setPlayerCarriedDish(dishId: DishId | null): void {
    this.playerCarriedDishId = dishId;
    if (this.playerCarriedDish?.active) {
      if (dishId) {
        this.playerCarriedDish
          .setTexture(DISH_TEXTURE[dishId] ?? DISH_TEXTURE.rendang)
          .setVisible(true);
      } else {
        this.playerCarriedDish.setVisible(false);
      }
    }
    if (this.playerCarryBadge?.active) {
      if (dishId) {
        this.playerCarryBadge.setText(`Bawa ${DISH_SHORT_NAMES[dishId]}`).setVisible(true);
      } else {
        this.playerCarryBadge.setVisible(false);
      }
    }
    this.syncOrderBubbleHighlights();
  }

  /** Tombol sentuh/klik 4 arah + E opsional (bisa buka/tutup dari sudut kanan bawah kanvas). */
  private createTouchControls(): void {
    const isTouchDevice = Boolean(this.sys.game.device.input.touch);
    this.touchPad.open = isTouchDevice;

    const toggleW = 86;
    const toggleH = 26;
    const toggleX = WIDTH - 12 - toggleW / 2;
    const toggleY = HEIGHT - 10 - toggleH / 2;
    const toggleBg = this.add
      .rectangle(0, 0, toggleW, toggleH, 0x1c1917, 0.78)
      .setStrokeStyle(1.5, 0xc89b3c, 0.9);
    this.touchToggleLabel = this.add
      .text(0, 0, isTouchDevice ? '✕ Pad' : 'Pad Gerak', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#F5D67B',
      })
      .setOrigin(0.5)
      .setResolution(2);
    this.touchToggleBtn = this.add
      .container(toggleX, toggleY, [toggleBg, this.touchToggleLabel])
      .setSize(toggleW, toggleH)
      .setDepth(DEPTH.ui + 5)
      .setInteractive({ useHandCursor: true });

    this.touchToggleBtn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.touchPad.open = !this.touchPad.open;
      this.syncTouchPadVisibility();
    });

    const addPadButton = (
      x: number,
      y: number,
      size: number,
      glyph: string,
      accent: number,
      onDown: () => void,
      onUp: () => void,
    ) => {
      const bg = this.add
        .rectangle(0, 0, size, size, 0x1c1917, 0.72)
        .setStrokeStyle(2, accent, 0.92);
      const txt = this.add
        .text(0, 0, glyph, {
          fontFamily: FONT_FAMILY,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#FAF8F5',
        })
        .setOrigin(0.5)
        .setResolution(2);
      const btn = this.add
        .container(x, y, [bg, txt])
        .setSize(size, size)
        .setDepth(DEPTH.ui + 4)
        .setInteractive({ useHandCursor: true });

      const release = () => {
        bg.setFillStyle(0x1c1917, 0.72);
        onUp();
      };
      btn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        bg.setFillStyle(accent, 0.85);
        onDown();
      });
      btn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, release);
      btn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, release);

      this.touchPadContainers.push(btn);
      this.touchPadBounds.push({ x: x - size / 2, y: y - size / 2, w: size, h: size });
    };

    const padY = HEIGHT - 58;
    // Kiri bawah: kiri & kanan
    addPadButton(
      44,
      padY,
      44,
      '◀',
      0xc89b3c,
      () => {
        this.touchPad.left = true;
      },
      () => {
        this.touchPad.left = false;
      },
    );
    addPadButton(
      98,
      padY,
      44,
      '▶',
      0xc89b3c,
      () => {
        this.touchPad.right = true;
      },
      () => {
        this.touchPad.right = false;
      },
    );
    // Kanan bawah: atas, bawah, dan interaksi E
    addPadButton(
      WIDTH - 152,
      padY,
      44,
      '▲',
      0xc89b3c,
      () => {
        this.touchPad.up = true;
      },
      () => {
        this.touchPad.up = false;
      },
    );
    addPadButton(
      WIDTH - 98,
      padY,
      44,
      '▼',
      0xc89b3c,
      () => {
        this.touchPad.down = true;
      },
      () => {
        this.touchPad.down = false;
      },
    );
    addPadButton(
      WIDTH - 44,
      padY,
      44,
      'E',
      0x8b1e1e,
      () => {
        this.playerInteractQueued = true;
      },
      () => {},
    );

    this.syncTouchPadVisibility();
  }

  private syncTouchPadVisibility(): void {
    const visible = this.touchPad.open;
    for (const obj of this.touchPadContainers) {
      if ('setVisible' in obj && typeof obj.setVisible === 'function') {
        obj.setVisible(visible);
      }
    }
    this.touchToggleLabel?.setText(visible ? '✕ Pad' : 'Pad Gerak');
    if (!visible) {
      this.touchPad.left = false;
      this.touchPad.right = false;
      this.touchPad.up = false;
      this.touchPad.down = false;
    }
  }

  private isPointerOnTouchControls(pointer: Phaser.Input.Pointer): boolean {
    const px = pointer.worldX;
    const py = pointer.worldY;
    if (this.touchToggleBtn?.active) {
      const b = this.touchToggleBtn.getBounds();
      if (px >= b.x && px <= b.right && py >= b.y && py <= b.bottom) return true;
    }
    if (!this.touchPad.open) return false;
    return this.touchPadBounds.some(
      (r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h,
    );
  }

  private attachPlayerInput(): void {
    this.detachPlayerInput();
    if (typeof window === 'undefined') return;

    const CONTROL_CODES = new Set([
      'KeyA',
      'KeyD',
      'KeyW',
      'KeyS',
      'KeyE',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
    ]);
    const PREVENT_SCROLL_CODES = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (!CONTROL_CODES.has(event.code)) return;

      if (this.isUiBlockingPlayerInput(event.target)) {
        this.resetPlayerHeldInput();
        return;
      }

      if (PREVENT_SCROLL_CODES.has(event.code)) {
        event.preventDefault();
      }

      this.playerHeldKeys.add(event.code);
      if (!event.repeat && event.code === 'KeyE') {
        this.playerInteractQueued = true;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      this.playerHeldKeys.delete(event.code);
    };

    const onBlur = () => {
      this.resetPlayerHeldInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.playerInputCleanup.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    });
  }

  private detachPlayerInput(): void {
    while (this.playerInputCleanup.length > 0) this.playerInputCleanup.pop()?.();
    this.resetPlayerHeldInput();
  }

  private resetPlayerHeldInput(): void {
    this.playerHeldKeys.clear();
    this.playerInteractQueued = false;
    this.touchPad.left = false;
    this.touchPad.right = false;
    this.touchPad.up = false;
    this.touchPad.down = false;
  }

  /**
   * Mencegah tombol WASD/Panah/E mengganggu ketikan di DialogueModal atau modal React lain.
   */
  private isUiBlockingPlayerInput(target?: EventTarget | null): boolean {
    if (this.currentPhase === 'gameover' || this.currentPhase === 'settlement') return true;
    if (isEditableElement(target)) return true;
    if (typeof document === 'undefined') return false;
    if (isEditableElement(document.activeElement)) return true;
    return (
      document.querySelector(
        '[role="dialog"], [role="alertdialog"], [data-slot="dialog-content"], [data-slot="sheet-content"]',
      ) !== null
    );
  }

  private collectInteractables(): ResolvedInteractable[] {
    const list: ResolvedInteractable[] = [];

    // 1. Mode Tata & Dekor: edit perabot terdekat
    if (this.renovating) {
      for (const id of UPGRADE_IDS) {
        const rects = getHotspotHighlights(id, this.renoDisplayed[id] ?? 0);
        for (const r of rects) {
          list.push({
            id: `reno:${id}:${r.x},${r.y}`,
            kind: 'renovate_furniture',
            upgradeId: id,
            x: r.x + r.w / 2,
            y: r.y + r.h / 2,
            radius: Math.max(96, Math.hypot(r.w, r.h) * 0.62),
            priority: 1,
            label: `[E] Edit ${UPGRADE_CATALOG[id].name}`,
          });
        }
      }
      return list;
    }

    // 2. Saat tangan sedang membawa lauk -> antar ke pelanggan cocok atau taruh kembali di etalase
    if (this.playerCarriedDishId !== null) {
      const carried = this.playerCarriedDishId;
      for (const actor of this.actors.values()) {
        if (actor.served || actor.status === 'arriving' || this.isDeparting(actor)) continue;
        if (actor.data.dishId !== carried) continue;
        list.push({
          id: `serve:${actor.data.id}`,
          kind: 'serve_customer',
          actor,
          dishId: carried,
          x: actor.seat.table.x,
          y: actor.seat.table.y + 18,
          radius: 135,
          priority: 1,
          label: `[E] Antar ${DISH_SHORT_NAMES[carried]}`,
        });
      }

      list.push({
        id: 'etalase:return',
        kind: 'return_dish',
        dishId: carried,
        x: ETALASE_PICKUP.x,
        y: ETALASE_PICKUP.y,
        radius: 135,
        priority: 2,
        label: `[E] Taruh Kembali ${DISH_SHORT_NAMES[carried]}`,
      });
      return list;
    }

    // 3. Tangan kosong: pelanggan spesial (!) untuk dialog Kato Nan Ampek
    for (const actor of this.actors.values()) {
      if (actor.dialogue !== 'pending' || actor.status === 'arriving' || this.isDeparting(actor)) {
        continue;
      }
      list.push({
        id: `talk:${actor.data.id}`,
        kind: 'talk_customer',
        actor,
        x: actor.rig.container.x,
        y: actor.rig.container.y - 22,
        radius: 135,
        priority: 1,
        label: '[E] Sapa Pelanggan',
      });
    }

    // 3b. Bantu proses pembayaran pelanggan yang sedang di depan meja kasir
    if (this.cashierPayingActor !== null && this.cashierFastForward !== null) {
      list.push({
        id: 'cashier:assist',
        kind: 'assist_cashier',
        x: 235,
        y: 335,
        radius: 120,
        priority: 1,
        label: '[E] Layani Kasir',
      });
    }

    // 4. Etalase kaca: ambil lauk pesanan yang menunggu, atau rapikan etalase saat senggang
    const waitingDishes: DishId[] = [];
    for (const actor of this.actors.values()) {
      if (actor.served || this.isDeparting(actor)) continue;
      waitingDishes.push(actor.data.dishId);
    }
    const nextDish = pickDishToPickup(this.playerState.x, waitingDishes, ETALASE_SLOT_X);
    if (nextDish) {
      list.push({
        id: `etalase:pickup:${nextDish}`,
        kind: 'pickup_dish',
        dishId: nextDish,
        x: ETALASE_PICKUP.x,
        y: ETALASE_PICKUP.y,
        radius: 135,
        priority: 1,
        label: `[E] Ambil ${DISH_SHORT_NAMES[nextDish]}`,
      });
    } else {
      list.push({
        id: 'etalase:inspect',
        kind: 'inspect_etalase',
        x: ETALASE_PICKUP.x,
        y: ETALASE_PICKUP.y,
        radius: 120,
        priority: 2,
        label: '[E] Rapikan Etalase',
      });
    }

    // 5. Piring bekas makan di meja -> bereskan
    for (const dirty of this.dirtyPlates.values()) {
      list.push({
        id: `plate:${dirty.seatIndex}`,
        kind: 'clear_plate',
        seatIndex: dirty.seatIndex,
        x: dirty.table.x,
        y: dirty.table.y + 18,
        radius: 125,
        priority: 2,
        label: '[E] Bereskan Piring',
      });
    }

    // 6. Sapa staf kongsi (Uda Beni, Uni Sari, Ajo Rian)
    const staffList: Array<{ id: 'koki' | 'kasir' | 'palung'; name: string; pos: Point }> = [
      { id: 'koki', name: 'Uda Beni', pos: KOKI_POS },
      { id: 'kasir', name: 'Uni Sari', pos: KASIR_POS },
      {
        id: 'palung',
        name: 'Ajo Rian',
        pos: this.palung?.container.active
          ? { x: this.palung.container.x, y: this.palung.container.y }
          : PALUNG_HOME,
      },
    ];
    for (const s of staffList) {
      list.push({
        id: `staff:${s.id}`,
        kind: 'greet_staff',
        staffId: s.id,
        x: s.pos.x,
        y: s.pos.y - 14,
        radius: 100,
        priority: 3,
        label: `[E] Sapa ${s.name}`,
      });
    }

    return list;
  }

  private refreshInteractable(blocked: boolean, movedNow: boolean): void {
    const prompt = this.playerPrompt;
    if (!prompt?.active) return;

    if (blocked) {
      this.activeInteractable = null;
      prompt.setVisible(false);
      return;
    }

    const best = pickBestInteractable(this.playerState, this.collectInteractables());
    this.activeInteractable = best;

    if (!best) {
      prompt.setVisible(false);
      return;
    }

    if (best.kind === 'renovate_furniture' && best.upgradeId && movedNow) {
      this.setRenoHover(best.upgradeId);
    }

    const promptY = this.playerCarriedDishId ? this.playerState.y - 108 : this.playerState.y - 90;
    prompt
      .setText(best.label)
      .setPosition(Phaser.Math.Clamp(this.playerState.x, 96, WIDTH - 96), Math.max(promptY, 72))
      .setVisible(true);
  }

  private executePlayerInteract(): void {
    const target = this.activeInteractable;
    if (!target) return;

    switch (target.kind) {
      case 'renovate_furniture':
        if (target.upgradeId) {
          this.renoSelected = target.upgradeId;
          this.drawFocus();
          gameEventBus.emit('renovation:interact', { upgradeId: target.upgradeId });
          this.playSfx(AUDIO_KEYS.chime, 0.35);
        }
        break;

      case 'pickup_dish':
        if (target.dishId) {
          this.setPlayerCarriedDish(target.dishId);
          this.playSfx(AUDIO_KEYS.plate, 0.5);
          this.showToast(
            this.playerState.x,
            this.playerState.y - 76,
            `Bawa ${DISH_SHORT_NAMES[target.dishId]}!`,
            '#FDE68A',
          );
        }
        break;

      case 'serve_customer':
        if (target.actor && !target.actor.served && !this.isDeparting(target.actor)) {
          this.setPlayerCarriedDish(null);
          this.serveDish(target.actor, true);
        }
        break;

      case 'return_dish':
        this.setPlayerCarriedDish(null);
        this.playSfx(AUDIO_KEYS.plate, 0.4);
        this.showToast(ETALASE_PICKUP.x, ETALASE_PICKUP.y - 54, 'Dikembalikan ke etalase', '#FAF8F5');
        break;

      case 'talk_customer':
        if (target.actor) {
          this.selectCustomer(target.actor);
        }
        break;

      case 'assist_cashier':
        if (this.cashierFastForward) {
          this.playSfx(AUDIO_KEYS.chime, 0.4);
          this.cashierFastForward();
        }
        break;

      case 'clear_plate':
        if (target.seatIndex !== undefined) {
          this.clearDirtyPlate(target.seatIndex, true);
        }
        break;

      case 'inspect_etalase': {
        const now = this.time.now;
        if (now < this.etalaseTidyCooldownUntil) break;
        this.etalaseTidyCooldownUntil = now + 2600;
        for (const stack of this.plateStacks.values()) {
          const visible = stack.plates.filter((p) => p.visible);
          if (visible.length === 0) continue;
          this.tweens.add({
            targets: visible,
            scale: PLATE_SCALE * 1.15,
            duration: 130,
            yoyo: true,
            ease: 'Quad.easeOut',
            delay: this.tweens.stagger(35, {}),
          });
        }
        this.playSfx(AUDIO_KEYS.chime, 0.3);
        this.showToast(ETALASE_PICKUP.x, ETALASE_PICKUP.y - 58, 'Etalase Rapi! ✨', '#FDE68A');
        break;
      }

      case 'greet_staff': {
        if (!target.staffId) break;
        const now = this.time.now;
        const nextAllowed = this.staffGreetCooldown.get(target.staffId) ?? 0;
        if (now < nextAllowed) break;
        this.staffGreetCooldown.set(target.staffId, now + 2400);

        const lines = STAFF_GREETINGS[target.staffId];
        const idx = this.staffGreetIndex.get(target.staffId) ?? 0;
        const line = lines[idx % lines.length];
        this.staffGreetIndex.set(target.staffId, idx + 1);

        const rig =
          target.staffId === 'koki'
            ? this.kokiRig
            : target.staffId === 'kasir'
              ? this.kasirRig
              : this.palung;
        if (rig?.body.active) {
          this.tweens.add({
            targets: rig.body,
            y: -8,
            duration: 130,
            yoyo: true,
            ease: 'Quad.easeOut',
          });
        }
        const sx = rig?.container.active ? rig.container.x : target.x;
        const sy = rig?.container.active ? rig.container.y - 72 : target.y - 48;
        this.playSfx(AUDIO_KEYS.chime, 0.28);
        this.showToast(sx, sy, line, '#FAF8F5');
        break;
      }
    }
  }

  private spawnPuff(x: number, y: number, count: number, baseScale = 1): void {
    if (!this.textures.exists(PLAYER_TEXTURE_KEYS.puffFx)) return;
    for (let i = 0; i < count; i += 1) {
      const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 14;
      const puff = this.add
        .image(x + spread * 0.4, y, PLAYER_TEXTURE_KEYS.puffFx)
        .setDepth(DEPTH.actors + y + 1)
        .setScale(0.55 * baseScale)
        .setAlpha(0.88);
      this.tweens.add({
        targets: puff,
        x: x + spread,
        y: y - 8,
        scale: 1.15 * baseScale,
        alpha: 0,
        duration: 280,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  // -------------------------------------------------------------------------
  // Dapur Terbuka (Open Kitchen) berkaca besar di belakang etalase
  // -------------------------------------------------------------------------
  private createOpenKitchen(): void {
    // 1. Interior dapur di balik jendela kaca besar
    this.add
      .image(KITCHEN_WINDOW.x, KITCHEN_WINDOW.y, KITCHEN_TEXTURE_KEYS.backdrop)
      .setOrigin(0, 0)
      .setDepth(DEPTH.background + 2);

    // Masker geometri agar NPC, api, dan uap dapur tidak keluar dari bingkai jendela kaca
    this.kitchenMaskShape = this.make.graphics({ x: 0, y: 0 }, false);
    this.kitchenMaskShape
      .fillStyle(0xffffff, 1)
      .fillRect(
        KITCHEN_WINDOW.x + 5,
        KITCHEN_WINDOW.y + 5,
        KITCHEN_WINDOW.w - 10,
        KITCHEN_WINDOW.h - 9,
      );
    this.kitchenMask = this.kitchenMaskShape.createGeometryMask();

    const actorLayer = this.add.container(0, 0).setDepth(DEPTH.background + 4);
    actorLayer.setMask(this.kitchenMask);

    // 2. Tiga kompor menyala (api + uap) & 3 NPC koki yang aktif memasak
    KITCHEN_COOK_STATIONS.forEach((station, idx) => {
      // Api tungku berkedip hangat
      const flameOuter = this.add.ellipse(station.stoveX, station.stoveY + 1, 22, 7, 0xf97316, 0.85);
      const flameCore = this.add.ellipse(station.stoveX, station.stoveY + 1, 12, 4, 0xfef08a, 0.95);
      actorLayer.add([flameOuter, flameCore]);
      this.tweens.add({
        targets: [flameOuter, flameCore],
        scaleX: { from: 0.82, to: 1.2 },
        scaleY: { from: 0.78, to: 1.3 },
        alpha: { from: 0.68, to: 1 },
        duration: 250 + idx * 55,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      // Uap masakan mengepul kontinu dari kuali/wajan/panci
      for (let wave = 0; wave < 2; wave += 1) {
        const steam = this.add
          .circle(station.stoveX, station.stoveY - 12, 5.5, 0xffffff, 0.62)
          .setStrokeStyle(1, 0xe2e8f0, 0.4);
        actorLayer.add(steam);
        this.tweens.add({
          targets: steam,
          y: { from: station.stoveY - 12, to: station.stoveY - 40 },
          x: { from: station.stoveX - 3, to: station.stoveX + 6 },
          scale: { from: 0.65, to: 1.55 },
          alpha: { from: 0.65, to: 0 },
          duration: 1450 + idx * 140,
          delay: idx * 280 + wave * 720,
          repeat: -1,
          ease: 'Sine.easeOut',
        });
      }

      // NPC koki mengaduk masakan di depan tungkunya
      const shadow = this.add.image(station.cookX, station.cookY - 1, FX_TEXTURE_KEYS.shadow).setScale(0.76);
      const body = this.add
        .image(station.cookX, station.cookY, station.textureKey)
        .setOrigin(0.5, 1)
        .setFlipX(station.flipX);
      actorLayer.add([shadow, body]);
      this.kitchenCookBodies.set(station.id, body);

      // Animasi memasak: goyang halus + gerakan mengaduk
      this.tweens.add({
        targets: body,
        y: station.cookY - 2.5,
        angle: { from: -4, to: 4 },
        scaleY: { from: 0.98, to: 1.03 },
        duration: 460 + idx * 75,
        yoyo: true,
        repeat: -1,
        delay: idx * 170,
        ease: 'Sine.easeInOut',
      });
    });

    // 3. NPC pengantar masakan di dalam dapur (mengambil dari koki -> antar ke etalase)
    const runnerShadow = this.add.image(0, -1, FX_TEXTURE_KEYS.shadow).setScale(0.76);
    const runnerBody = this.add.image(0, 0, KITCHEN_TEXTURE_KEYS.runner).setOrigin(0.5, 1);
    this.kitchenRunnerDish = this.add
      .image(14, -22, DISH_TEXTURE.rendang)
      .setScale(0.42)
      .setVisible(false);
    const runnerContainer = this.add.container(704, KITCHEN_RUNNER_Y, [
      runnerShadow,
      runnerBody,
      this.kitchenRunnerDish,
    ]);
    actorLayer.add(runnerContainer);
    this.kitchenRunner = { container: runnerContainer, body: runnerBody };

    // 4. Lapisan kaca besar panoramik + bingkai kayu + tulisan "DAPUR" di atas jendela
    this.add
      .image(KITCHEN_WINDOW.x, KITCHEN_WINDOW.y, KITCHEN_TEXTURE_KEYS.glassOverlay)
      .setOrigin(0, 0)
      .setDepth(DEPTH.background + 6);
    this.add
      .text(KITCHEN_WINDOW.x + 371, KITCHEN_WINDOW.y + 10, 'DAPUR', {
        fontFamily: FONT_FAMILY,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#F5D67B',
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(DEPTH.background + 6.5);

    // 5. Muka etalase Lv0 berkaca transparan (otomatis tersembunyi bila etalase di-upgrade Lv1..3)
    this.etalaseLv0Front = this.add
      .image(ETALASE_LV0_RECT.x, ETALASE_LV0_RECT.y, KITCHEN_TEXTURE_KEYS.etalaseLv0Front)
      .setOrigin(0, 0)
      .setDepth(DEPTH.background + 7);

    // Jalankan koreografi pengantar masakan dapur -> etalase secara kontinu
    this.kitchenToken += 1;
    void this.runKitchenRunnerLoop(this.kitchenToken);
  }

  private async runKitchenRunnerLoop(token: number): Promise<void> {
    let turn = 0;
    await this.wait(600);
    while (token === this.kitchenToken && this.kitchenRunner?.container.active) {
      // Prioritaskan lauk yang sedang tersedia stoknya di etalase agar tampak sinkron
      const activeDishes: DishId[] = [];
      for (const dishId of ETALASE_ORDER) {
        const stack = this.plateStacks.get(dishId);
        if (stack && stack.portions > 0) activeDishes.push(dishId);
      }

      const step = getNextKitchenDelivery(turn, activeDishes);
      turn += 1;

      // 1. Jalan menuju koki di tungku tujuan
      await this.walkKitchenRunner(step.station.pickupX, token);
      if (token !== this.kitchenToken) return;

      // 2. Koki menyerahkan masakan matang (loncat kecil + uap segar di tungku)
      const cookBody = this.kitchenCookBodies.get(step.station.id);
      if (cookBody?.active) {
        this.tweens.add({
          targets: cookBody,
          scaleX: 1.08,
          duration: 150,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      }
      this.spawnKitchenPuff(step.station.stoveX, step.station.stoveY - 14);
      await this.wait(480);
      if (token !== this.kitchenToken) return;

      // 3. Tampilkan lauk yang dibawa pengantar lalu jalan ke belakang slot etalase
      if (this.kitchenRunnerDish?.active) {
        this.kitchenRunnerDish
          .setTexture(DISH_TEXTURE[step.dishId] ?? DISH_TEXTURE.rendang)
          .setVisible(true);
      }
      await this.walkKitchenRunner(step.dropoffX, token);
      if (token !== this.kitchenToken) return;

      // 4. Letakkan masakan ke rak etalase -> piring etalase memantul lembut + uap harum
      await this.wait(360);
      if (token !== this.kitchenToken) return;
      if (this.kitchenRunnerDish?.active) {
        this.kitchenRunnerDish.setVisible(false);
      }
      this.animateEtalaseRestock(step.dishId);

      await this.wait(650);
    }
  }

  private walkKitchenRunner(targetX: number, token: number): Promise<void> {
    const runner = this.kitchenRunner;
    if (!runner || !runner.container.active) return Promise.resolve();

    const startX = runner.container.x;
    const distance = Math.abs(targetX - startX);
    if (distance < 3) return Promise.resolve();

    const facingLeft = targetX < startX;
    runner.body.setFlipX(facingLeft);
    if (this.kitchenRunnerDish?.active) {
      this.kitchenRunnerDish.setPosition(facingLeft ? -14 : 14, -22);
    }

    this.startBob(runner);
    return new Promise((resolve) => {
      this.tweens.add({
        targets: runner.container,
        x: targetX,
        duration: Math.max(180, (distance / 82) * 1000),
        ease: 'Linear',
        onComplete: () => {
          this.stopBob(runner);
          if (token === this.kitchenToken) resolve();
        },
      });
    });
  }

  private animateEtalaseRestock(dishId: DishId): void {
    const stack = this.plateStacks.get(dishId);
    if (stack) {
      const visible = stack.plates.filter((p) => p.visible);
      if (visible.length > 0) {
        const topPlate = visible[visible.length - 1];
        this.tweens.killTweensOf(topPlate);
        topPlate.setScale(PLATE_SCALE);
        this.tweens.add({
          targets: topPlate,
          scale: PLATE_SCALE * 1.18,
          duration: 160,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      }
    }
    const slotX = ETALASE_SLOT_X[dishId];
    this.spawnKitchenPuff(slotX, ETALASE_BASE_Y - 26);
  }

  private spawnKitchenPuff(x: number, y: number): void {
    if (!this.textures.exists(PLAYER_TEXTURE_KEYS.puffFx)) return;
    const puff = this.add
      .image(x, y, PLAYER_TEXTURE_KEYS.puffFx)
      .setDepth(DEPTH.etalase + 9)
      .setScale(0.45)
      .setAlpha(0.75);
    this.tweens.add({
      targets: puff,
      y: y - 16,
      scale: 0.9,
      alpha: 0,
      duration: 520,
      ease: 'Sine.easeOut',
      onComplete: () => puff.destroy(),
    });
  }
}
