/**
 * Manifest aset & kunci scene Phaser — Rantau Tycoon (Role 1).
 *
 * Murni data (tanpa import `phaser`) agar bisa diuji di Vitest/jsdom.
 * Seluruh file berada di `public/assets/**` (lihat `docs/ASSET_CHECKLIST.md`).
 */
import type { CustomerArchetype, DishId } from '@/lib/types';

export const SCENE_KEYS = {
  boot: 'BootScene',
  lapau: 'LapauScene',
} as const;

/** Next.js menyajikan `public/` dari root URL. */
export const ASSET_BASE_PATH = '/assets/';

export type ImageAssetKind = 'background' | 'sprite' | 'portrait' | 'icon';

export interface ImageAssetDef {
  key: string;
  /** Relatif terhadap `ASSET_BASE_PATH`. */
  path: string;
  kind: ImageAssetKind;
  width: number;
  height: number;
  /** Warna dasar tekstur cadangan bila file gagal dimuat. */
  fallbackColor: number;
}

export interface AudioAssetDef {
  key: string;
  path: string;
}

export const IMAGE_ASSETS: readonly ImageAssetDef[] = [
  // Background 960x540
  { key: 'lapau-interior', path: 'bg/lapau-interior.png', kind: 'background', width: 960, height: 540, fallbackColor: 0xb7814a },

  // Sprites kanvas 64x64
  { key: 'koki', path: 'sprites/koki.png', kind: 'sprite', width: 64, height: 64, fallbackColor: 0xf5f5f4 },
  { key: 'kasir', path: 'sprites/kasir.png', kind: 'sprite', width: 64, height: 64, fallbackColor: 0x8b1e1e },
  { key: 'palung', path: 'sprites/palung.png', kind: 'sprite', width: 64, height: 64, fallbackColor: 0xc89b3c },
  { key: 'cust-datuak', path: 'sprites/cust-datuak.png', kind: 'sprite', width: 64, height: 64, fallbackColor: 0x292524 },
  { key: 'cust-mahasiswa', path: 'sprites/cust-mahasiswa.png', kind: 'sprite', width: 64, height: 64, fallbackColor: 0x2563eb },
  { key: 'cust-adik', path: 'sprites/cust-adik.png', kind: 'sprite', width: 64, height: 64, fallbackColor: 0x16a34a },
  { key: 'cust-sumando', path: 'sprites/cust-sumando.png', kind: 'sprite', width: 64, height: 64, fallbackColor: 0x7c3aed },

  // Portraits 128x128 (dipakai React; tetap di-preload agar cache browser hangat)
  { key: 'portrait-datuak', path: 'portraits/datuak.png', kind: 'portrait', width: 128, height: 128, fallbackColor: 0x292524 },
  { key: 'portrait-mahasiswa', path: 'portraits/mahasiswa.png', kind: 'portrait', width: 128, height: 128, fallbackColor: 0x2563eb },
  { key: 'portrait-adik', path: 'portraits/adik.png', kind: 'portrait', width: 128, height: 128, fallbackColor: 0x16a34a },
  { key: 'portrait-sumando', path: 'portraits/sumando.png', kind: 'portrait', width: 128, height: 128, fallbackColor: 0x7c3aed },
  { key: 'portrait-mamak', path: 'portraits/mamak.png', kind: 'portrait', width: 128, height: 128, fallbackColor: 0x8b1e1e },

  // Ikon lauk & bahan 48x48
  { key: 'icon-rendang', path: 'icons/rendang.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0x5b2c0f },
  { key: 'icon-dendeng', path: 'icons/dendeng.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0xb91c1c },
  { key: 'icon-tunjang', path: 'icons/tunjang.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0xd97706 },
  { key: 'icon-ayam_pop', path: 'icons/ayam_pop.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0xfde68a },
  { key: 'icon-kakap', path: 'icons/kakap.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0xea580c },
  { key: 'icon-cabai', path: 'icons/cabai.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0xdc2626 },
  { key: 'icon-daging', path: 'icons/daging.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0x9f1239 },
  { key: 'icon-kelapa', path: 'icons/kelapa.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0x78350f },
  { key: 'icon-ayam_ikan', path: 'icons/ayam_ikan.png', kind: 'icon', width: 48, height: 48, fallbackColor: 0xf59e0b },
];

/** Audio WAV (BGM loop + 4 SFX). */
export const AUDIO_KEYS = {
  bgm: 'bgm-lapau',
  coin: 'sfx-coin',
  plate: 'sfx-plate',
  chime: 'sfx-chime',
  alert: 'sfx-alert',
} as const;

export const AUDIO_ASSETS: readonly AudioAssetDef[] = [
  { key: AUDIO_KEYS.bgm, path: 'audio/bgm-lapau.wav' },
  { key: AUDIO_KEYS.coin, path: 'audio/coin.wav' },
  { key: AUDIO_KEYS.plate, path: 'audio/plate.wav' },
  { key: AUDIO_KEYS.chime, path: 'audio/chime.wav' },
  { key: AUDIO_KEYS.alert, path: 'audio/alert.wav' },
];

/** Tekstur efek yang selalu di-generate `BootScene` via `graphics.generateTexture`. */
export const FX_TEXTURE_KEYS = {
  bang: 'fx-bang',
  coin: 'fx-coin',
  shadow: 'fx-shadow',
  emoteHappy: 'fx-emote-happy',
  emoteNeutral: 'fx-emote-neutral',
  emoteUpset: 'fx-emote-upset',
} as const;

export const STAFF_TEXTURE = {
  koki: 'koki',
  kasir: 'kasir',
  palung: 'palung',
} as const;

export const BACKGROUND_TEXTURE = 'lapau-interior';

export const CUSTOMER_TEXTURE: Record<CustomerArchetype, string> = {
  datuak: 'cust-datuak',
  mahasiswa: 'cust-mahasiswa',
  adik_pelajar: 'cust-adik',
  sumando: 'cust-sumando',
};

export const DISH_TEXTURE: Record<DishId, string> = {
  rendang: 'icon-rendang',
  dendeng: 'icon-dendeng',
  tunjang: 'icon-tunjang',
  ayam_pop: 'icon-ayam_pop',
  kakap: 'icon-kakap',
};

/** Urutan tampil 5 lauk di etalase kaca (kiri -> kanan). */
export const ETALASE_ORDER: readonly DishId[] = ['rendang', 'dendeng', 'tunjang', 'ayam_pop', 'kakap'];
