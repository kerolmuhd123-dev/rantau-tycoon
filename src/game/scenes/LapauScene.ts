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
import { UPGRADE_CATALOG, UPGRADE_IDS } from '@/lib/upgrades';
import { getHotspotHighlights, hotspotAt, type Rect } from '@/game/renovation-logic';
import {
  getUpgradeLevelSpec,
  getVisualLayers,
  type UpgradePlacement,
  type UpgradeVisualLayer,
} from '@/game/upgrade-visuals';
import { generateUpgradeTextures } from '@/game/upgrade-textures';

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

type CustomerStatus = 'arriving' | 'seated' | 'eating' | 'reacting' | 'leaving' | 'gone';
type DialogueStatus = 'none' | 'pending' | 'selected' | 'reacted';

interface Seat extends SeatLayout {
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
  dishOnTable?: Phaser.GameObjects.Image;
  reopenTimer?: Phaser.Time.TimerEvent;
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
  private serviceActive = false;
  /** Naik setiap antrean dibersihkan; alur async lama berhenti bila token berubah. */
  private serviceToken = 0;
  private palungBusy = false;

  private palung!: CharacterRig;
  private carriedDish!: Phaser.GameObjects.Image;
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

  constructor() {
    super(SCENE_KEYS.lapau);
  }

  /** Reset state setiap kali scene (re)start — field class hanya diinisialisasi sekali per instance. */
  init(): void {
    this.unsubscribers = [];
    this.seats = SEAT_LAYOUT.map((layout) => ({ ...layout, occupant: null }));
    this.actors = new Map();
    this.queue = [];
    this.deliveryQueue = [];
    this.serviceActive = false;
    this.serviceToken += 1;
    this.palungBusy = false;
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
  }

  create(): void {
    generateUpgradeTextures(this);
    this.add.image(0, 0, BACKGROUND_TEXTURE).setOrigin(0, 0).setDepth(DEPTH.background);

    this.createEtalase();
    this.createStaff();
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
    const lighting = PHASE_LIGHTING[phase] ?? PHASE_LIGHTING.noon;

    if (!SERVICE_PHASES.has(phase)) this.clearService();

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
    if (actor.dialogue === 'pending') this.showBang(actor);

    this.deliveryQueue.push(actor);
    void this.runDeliveries();
  }

  private isStale(actor: CustomerActor, token: number): boolean {
    return token !== this.serviceToken || actor.status === 'gone';
  }

  private isDeparting(actor: CustomerActor): boolean {
    return actor.status === 'leaving' || actor.status === 'gone';
  }

  /** Palung mengantar piring satu per satu: etalase -> meja pelanggan. */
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
      if (this.isDeparting(actor)) continue;

      await this.walk(this.palung, [ETALASE_PICKUP]);
      if (token !== this.serviceToken) return;
      if (this.isDeparting(actor)) continue;
      this.carriedDish.setTexture(DISH_TEXTURE[actor.data.dishId] ?? DISH_TEXTURE.rendang).setVisible(true);
      await this.wait(220);
      if (token !== this.serviceToken) return;

      await this.walk(this.palung, [actor.seat.serve]);
      if (token !== this.serviceToken) return;
      this.carriedDish.setVisible(false);
      if (!this.isDeparting(actor)) {
        this.serveDish(actor);
      }
      await this.wait(180);
      if (token !== this.serviceToken) return;
    }

    this.palungBusy = false;
  }

  private serveDish(actor: CustomerActor): void {
    const { table } = actor.seat;
    actor.served = true;
    actor.dishOnTable = this.add
      .image(table.x, table.y, DISH_TEXTURE[actor.data.dishId] ?? DISH_TEXTURE.rendang)
      .setOrigin(0.5, 1)
      .setScale(0.2)
      .setDepth(DEPTH.actors + table.y);
    this.tweens.add({ targets: actor.dishOnTable, scale: 0.55, duration: 220, ease: 'Back.easeOut' });
    this.playSfx(AUDIO_KEYS.plate, 0.55);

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
      this.floatCoin(actor.rig.container.x, actor.rig.container.y - 70);
      void this.leave(actor);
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
    if (actor.dialogue !== 'pending' || actor.status === 'leaving' || actor.status === 'gone') return;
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
    const alive = actor !== undefined && actor.status !== 'gone' && actor.status !== 'leaving';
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
      void this.leave(actor);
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
  // Pulang, selesai layanan & pembersihan
  // -------------------------------------------------------------------------
  private async leave(actor: CustomerActor): Promise<void> {
    if (actor.status === 'leaving' || actor.status === 'gone') return;
    actor.status = 'leaving';
    actor.reopenTimer?.remove(false);
    this.hideBang(actor);
    this.deliveryQueue = this.deliveryQueue.filter((queued) => queued !== actor);

    const dish = actor.dishOnTable;
    actor.dishOnTable = undefined;
    if (dish) {
      this.tweens.add({ targets: dish, alpha: 0, duration: 400, onComplete: () => dish.destroy() });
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
    for (const actor of this.actors.values()) this.destroyActor(actor);
    this.actors.clear();
    for (const seat of this.seats) seat.occupant = null;

    if (this.palung?.container.active) {
      this.tweens.killTweensOf(this.palung.container);
      this.stopBob(this.palung);
      this.palung.container.setPosition(PALUNG_HOME.x, PALUNG_HOME.y).setDepth(DEPTH.actors + PALUNG_HOME.y);
      this.palung.body.setFlipX(false);
      this.carriedDish.setVisible(false);
    }
    this.palungBusy = false;
  }
}
