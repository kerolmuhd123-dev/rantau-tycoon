/**
 * BootScene — memuat seluruh aset `public/assets/**` dengan progress bar,
 * memuat PNG override perabot opsional (bila ada di `public/assets/upgrades/`),
 * lalu men-generate tekstur cadangan & tekstur pixel-art perabot (`generateUpgradeTextures`)
 * sehingga kanvas tidak pernah blank dan tanpa error console.
 */
import Phaser from 'phaser';
import {
  ASSET_BASE_PATH,
  AUDIO_ASSETS,
  FX_TEXTURE_KEYS,
  IMAGE_ASSETS,
  SCENE_KEYS,
  type ImageAssetDef,
} from '@/game/assets';
import { ALL_UPGRADE_SPECS } from '@/game/upgrade-visuals';
import { generateUpgradeTextures } from '@/game/upgrade-textures';

const MAROON = 0x8b1e1e;
const GOLD = 0xc89b3c;
const INK = 0x1c1917;
const OVERRIDE_MANIFEST_KEY = '__upgrade-override-manifest';
const OVERRIDE_REGISTRY_KEY = 'upgradeOverrideKeys';

export class BootScene extends Phaser.Scene {
  private readonly failedKeys = new Set<string>();
  private readonly optionalKeys = new Set<string>();

  constructor() {
    super(SCENE_KEYS.boot);
  }

  init(): void {
    this.failedKeys.clear();
    this.optionalKeys.clear();
  }

  preload(): void {
    this.createLoadingBar();

    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      this.failedKeys.add(file.key);
      if (!this.optionalKeys.has(file.key)) {
        console.warn(`[BootScene] Gagal memuat aset "${file.key}" — memakai cadangan.`);
      }
    });

    // Cek daftar PNG override yang benar-benar ada (200 OK; mencegah 404 di console).
    this.optionalKeys.add(OVERRIDE_MANIFEST_KEY);
    this.load.json(OVERRIDE_MANIFEST_KEY, '/api/upgrades/overrides');

    this.load.setPath(ASSET_BASE_PATH);
    for (const asset of IMAGE_ASSETS) {
      this.load.image(asset.key, asset.path);
    }
    for (const asset of AUDIO_ASSETS) {
      this.load.audio(asset.key, asset.path);
    }
  }

  create(): void {
    for (const asset of IMAGE_ASSETS) {
      if (this.failedKeys.has(asset.key) || !this.textures.exists(asset.key)) {
        if (this.textures.exists(asset.key)) this.textures.remove(asset.key);
        this.generateFallbackTexture(asset);
      }
    }
    this.generateFxTextures();

    const manifest = this.cache.json.get(OVERRIDE_MANIFEST_KEY) as { files?: unknown } | undefined;
    const availableFiles = new Set<string>(
      Array.isArray(manifest?.files)
        ? manifest.files.filter((f): f is string => typeof f === 'string')
        : [],
    );
    const overridesToLoad = ALL_UPGRADE_SPECS.filter((spec) => availableFiles.has(spec.overrideFile));

    const finishBoot = () => {
      const overridden = new Set<string>();
      for (const spec of overridesToLoad) {
        if (this.failedKeys.has(spec.textureKey)) {
          if (this.textures.exists(spec.textureKey)) this.textures.remove(spec.textureKey);
        } else if (this.textures.exists(spec.textureKey)) {
          overridden.add(spec.textureKey);
        }
      }
      this.registry.set(OVERRIDE_REGISTRY_KEY, overridden);
      generateUpgradeTextures(this);
      this.scene.start(SCENE_KEYS.lapau);
    };

    if (overridesToLoad.length === 0) {
      finishBoot();
      return;
    }

    this.load.setPath(ASSET_BASE_PATH);
    for (const spec of overridesToLoad) {
      this.optionalKeys.add(spec.textureKey);
      this.load.image(spec.textureKey, `upgrades/${spec.overrideFile}`);
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, finishBoot);
    this.load.start();
  }

  // -------------------------------------------------------------------------
  // Loading UI
  // -------------------------------------------------------------------------
  private createLoadingBar(): void {
    const { width, height } = this.scale;
    const barWidth = 360;
    const barHeight = 14;
    const x = (width - barWidth) / 2;
    const y = height / 2 + 12;

    const title = this.add
      .text(width / 2, height / 2 - 24, 'Membuka Lapau…', {
        fontFamily: 'system-ui, "Segoe UI", sans-serif',
        fontSize: '22px',
        color: '#C89B3C',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setResolution(2);

    const frame = this.add.graphics();
    frame.lineStyle(2, GOLD, 1).strokeRoundedRect(x - 4, y - 4, barWidth + 8, barHeight + 8, 6);
    const bar = this.add.graphics();

    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      bar.clear();
      bar.fillStyle(MAROON, 1).fillRoundedRect(x, y, Math.max(barHeight, barWidth * value), barHeight, 4);
      title.setText(`Membuka Lapau… ${Math.round(value * 100)}%`);
    });
  }

  // -------------------------------------------------------------------------
  // Tekstur cadangan (aset gagal dimuat)
  // -------------------------------------------------------------------------
  private generateFallbackTexture(asset: ImageAssetDef): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const { width: w, height: h, fallbackColor: color } = asset;

    switch (asset.kind) {
      case 'background':
        this.drawFallbackBackground(g, w, h);
        break;
      case 'sprite':
        g.fillStyle(0x000000, 0.25).fillEllipse(w / 2, h - 5, w * 0.55, 8);
        g.fillStyle(color, 1).fillRoundedRect(w * 0.28, h * 0.42, w * 0.44, h * 0.5, 8);
        g.lineStyle(2, INK, 1).strokeRoundedRect(w * 0.28, h * 0.42, w * 0.44, h * 0.5, 8);
        g.fillStyle(0xf1c27d, 1).fillCircle(w / 2, h * 0.3, h * 0.16);
        g.lineStyle(2, INK, 1).strokeCircle(w / 2, h * 0.3, h * 0.16);
        break;
      case 'portrait':
        g.fillStyle(0xfaf8f5, 1).fillRoundedRect(0, 0, w, h, 16);
        g.fillStyle(color, 1).fillCircle(w / 2, h * 0.95, w * 0.38);
        g.fillStyle(0xf1c27d, 1).fillCircle(w / 2, h * 0.42, w * 0.2);
        g.lineStyle(4, GOLD, 1).strokeRoundedRect(2, 2, w - 4, h - 4, 14);
        break;
      case 'icon':
        g.fillStyle(0xffffff, 1).fillEllipse(w / 2, h * 0.62, w * 0.9, h * 0.45);
        g.lineStyle(2, 0xd6d3d1, 1).strokeEllipse(w / 2, h * 0.62, w * 0.9, h * 0.45);
        g.fillStyle(color, 1).fillEllipse(w / 2, h * 0.55, w * 0.55, h * 0.3);
        break;
    }

    g.generateTexture(asset.key, w, h);
    g.destroy();
  }

  private drawFallbackBackground(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
    g.fillStyle(0x2a1d14, 1).fillRect(0, 0, w, h);
    g.fillStyle(0xf3e3c3, 1).fillRect(20, 20, w - 40, 210);
    g.fillStyle(0xb7814a, 1).fillRect(20, 225, w - 40, h - 245);
    g.fillStyle(0x9a6b3f, 1);
    for (let y = 245; y < h - 20; y += 22) g.fillRect(20, y, w - 40, 2);
    // Jendela
    g.fillStyle(0x93c5fd, 1).fillRect(145, 82, 235, 108);
    g.lineStyle(6, 0x7c4a21, 1).strokeRect(145, 82, 235, 108);
    // Etalase kaca
    g.fillStyle(0x7c4a21, 1).fillRect(470, 95, 227, 165);
    g.fillStyle(0xdbeafe, 1).fillRect(480, 122, 207, 98);
    g.fillStyle(0x7c4a21, 1).fillRect(480, 160, 207, 3).fillRect(480, 190, 207, 3);
    // Meja kasir
    g.fillStyle(0x8a5a2b, 1).fillRect(80, 235, 165, 90);
    // 3 meja makan
    g.fillStyle(0x8a5a2b, 1);
    g.fillRect(356, 292, 80, 50).fillRect(552, 366, 80, 50).fillRect(722, 292, 80, 50);
    // Pintu
    g.fillStyle(0x1c1917, 1).fillRect(418, h - 30, 124, 30);
  }

  // -------------------------------------------------------------------------
  // Tekstur efek (selalu di-generate)
  // -------------------------------------------------------------------------
  private generateFxTextures(): void {
    const make = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      draw(g);
      g.generateTexture(key, w, h);
      g.destroy();
    };

    // Ikon "!" pelanggan spesial
    make(FX_TEXTURE_KEYS.bang, 30, 30, (g) => {
      g.fillStyle(GOLD, 1).fillCircle(15, 15, 13);
      g.lineStyle(3, MAROON, 1).strokeCircle(15, 15, 13);
      g.fillStyle(MAROON, 1).fillRect(13, 6, 4, 12).fillRect(13, 20, 4, 4);
    });

    // Koin
    make(FX_TEXTURE_KEYS.coin, 16, 16, (g) => {
      g.fillStyle(0xfacc15, 1).fillCircle(8, 8, 7);
      g.lineStyle(2, GOLD, 1).strokeCircle(8, 8, 6);
      g.fillStyle(0xfff7c2, 1).fillRect(6, 4, 2, 4);
    });

    // Bayangan kaki
    make(FX_TEXTURE_KEYS.shadow, 40, 12, (g) => {
      g.fillStyle(0x000000, 0.28).fillEllipse(20, 6, 38, 10);
    });

    // Emotikon reaksi dalam gelembung
    const emote = (key: string, face: number, mouth: (g: Phaser.GameObjects.Graphics) => void) =>
      make(key, 34, 38, (g) => {
        g.fillStyle(0xffffff, 1).fillRoundedRect(1, 1, 32, 30, 8);
        g.fillTriangle(12, 30, 22, 30, 17, 37);
        g.lineStyle(2, INK, 0.6).strokeRoundedRect(1, 1, 32, 30, 8);
        g.fillStyle(face, 1).fillCircle(17, 16, 11);
        g.lineStyle(2, INK, 1).strokeCircle(17, 16, 11);
        g.fillStyle(INK, 1).fillRect(12, 11, 3, 4).fillRect(19, 11, 3, 4);
        mouth(g);
      });

    emote(FX_TEXTURE_KEYS.emoteHappy, 0xfacc15, (g) => {
      g.lineStyle(2, INK, 1);
      g.beginPath();
      g.arc(17, 17, 6, Phaser.Math.DegToRad(20), Phaser.Math.DegToRad(160), false);
      g.strokePath();
    });
    emote(FX_TEXTURE_KEYS.emoteNeutral, 0xfde68a, (g) => {
      g.fillStyle(INK, 1).fillRect(12, 20, 10, 2);
    });
    emote(FX_TEXTURE_KEYS.emoteUpset, 0xf87171, (g) => {
      g.lineStyle(2, INK, 1);
      g.beginPath();
      g.arc(17, 26, 6, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340), false);
      g.strokePath();
      g.fillStyle(INK, 1).fillRect(10, 8, 6, 2).fillRect(18, 8, 6, 2);
    });
  }
}
