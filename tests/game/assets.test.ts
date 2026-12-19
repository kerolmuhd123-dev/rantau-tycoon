import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ASSET_BASE_PATH,
  AUDIO_ASSETS,
  CUSTOMER_TEXTURE,
  DISH_TEXTURE,
  ETALASE_ORDER,
  IMAGE_ASSETS,
} from '@/game/assets';
import { DISHES, KATO_BY_ARCHETYPE } from '@/lib/constants';

const publicDir = path.resolve(__dirname, '../../public');
const toDisk = (rel: string) => path.join(publicDir, ASSET_BASE_PATH, rel);

describe('Phaser asset manifest (public/assets/**)', () => {
  it('references all 27 pre-hackathon assets with unique keys', () => {
    expect(IMAGE_ASSETS.length + AUDIO_ASSETS.length).toBe(27);
    const keys = [...IMAGE_ASSETS, ...AUDIO_ASSETS].map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('points every manifest entry to an existing file', () => {
    for (const asset of [...IMAGE_ASSETS, ...AUDIO_ASSETS]) {
      expect(fs.existsSync(toDisk(asset.path)), asset.path).toBe(true);
    }
  });

  it('declares image dimensions matching the actual PNG headers (used for fallback textures)', () => {
    for (const asset of IMAGE_ASSETS) {
      const buf = fs.readFileSync(toDisk(asset.path));
      expect([buf.readUInt32BE(16), buf.readUInt32BE(20)], asset.path).toEqual([asset.width, asset.height]);
    }
  });

  it('uses .wav audio only', () => {
    for (const asset of AUDIO_ASSETS) {
      expect(asset.path).toMatch(/\.wav$/);
    }
  });

  it('maps every customer archetype and dish to a loaded texture', () => {
    const imageKeys = new Set(IMAGE_ASSETS.map((a) => a.key));
    for (const archetype of Object.keys(KATO_BY_ARCHETYPE) as Array<keyof typeof CUSTOMER_TEXTURE>) {
      expect(imageKeys.has(CUSTOMER_TEXTURE[archetype])).toBe(true);
    }
    for (const dishId of Object.keys(DISHES) as Array<keyof typeof DISH_TEXTURE>) {
      expect(imageKeys.has(DISH_TEXTURE[dishId])).toBe(true);
    }
    expect([...ETALASE_ORDER].sort()).toEqual(Object.keys(DISHES).sort());
  });
});
