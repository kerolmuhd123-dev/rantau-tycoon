import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const UPGRADES_DIR = path.join(process.cwd(), 'public', 'assets', 'upgrades');

/**
 * Mengembalikan daftar file `.png` override yang benar-benar ada di `public/assets/upgrades/`.
 * Memungkinkan BootScene memuat override opsional tanpa menimbulkan error 404 di console browser.
 */
export async function GET() {
  try {
    if (!fs.existsSync(UPGRADES_DIR)) {
      return NextResponse.json({ files: [] });
    }
    const entries = fs.readdirSync(UPGRADES_DIR, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && /^[a-z0-9_-]+-lv[123]\.png$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort();
    return NextResponse.json({ files });
  } catch {
    return NextResponse.json({ files: [] });
  }
}
