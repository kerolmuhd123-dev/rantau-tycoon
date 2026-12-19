'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  BookOpen,
  ChefHat,
  Clock,
  HelpCircle,
  Info,
  MessageSquareHeart,
  Paintbrush,
  Play,
  RotateCcw,
  Scale,
  Settings,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Slider } from '@/components/ui/slider';
import { MODE_CONFIG, TOTAL_DAYS } from '@/lib/constants';
import { useSettingsStore, type AnimationSpeed, type IntroMode } from '@/lib/settings';
import type { GameMode } from '@/lib/types';

export interface SavedGamePreview {
  mode: GameMode;
  round: number;
  totalRounds: number;
  day: number;
  cash: number;
}

export interface LobbyProps {
  onStartGame: (mode: GameMode) => void;
  hasSavedGame: boolean;
  savedSummary: SavedGamePreview | null;
  onContinueGame: () => void;
  canDecorate?: boolean;
  onOpenDecor?: () => void;
  highScore: number | null;
  onOpenTambo: () => void;
  onResetSave: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

type LobbyView = 'menu' | 'play';
type LobbyDialog = 'settings' | 'howto' | 'credits' | null;

function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

function sliderValue(value: number | readonly number[]): number {
  return typeof value === 'number' ? value : (value[0] ?? 0);
}

const HOW_TO_PLAY_STEPS = [
  {
    step: '1',
    icon: ChefHat,
    title: 'Fase Pagi — Pasar & Takar Masak',
    description:
      'Pantau harga 4 bahan pokok dan ramalan keramaian. Atur porsi harian 5 lauk berdasarkan HPP & margin agar laris tanpa banyak sisa.',
  },
  {
    step: '2',
    icon: MessageSquareHeart,
    title: 'Fase Siang — Buka Lapau & Kato Nan Ampek',
    description:
      'Klik pelanggan spesial bertanda (!). Pilih kaidah tutur Kato Nan Ampek yang tepat untuk meraih tip, reputasi, dan kartu Buku Tambo.',
  },
  {
    step: '3',
    icon: Scale,
    title: 'Fase Sore & Hari ke-100 — Dilema & Sistem Mato',
    description:
      'Sikapi peristiwa perantauan dan permintaan panjar secara amanah. Di Hari ke-100, hitung Zakat 2,5% lalu bagi laba kongsi berdasarkan bobot Mato.',
  },
] as const;

const CREDIT_ITEMS = [
  { name: 'Next.js, React, Tailwind CSS', note: 'Framework web & UI (MIT)' },
  { name: 'Phaser 3', note: 'Engine game 2D untuk kanvas Lapau (MIT)' },
  { name: 'shadcn/ui & Base UI, Lucide', note: 'Komponen & ikon UI (MIT / ISC)' },
  { name: 'Zustand, Zod, Vitest', note: 'State, validasi, dan pengujian (MIT)' },
  { name: 'Google Gemini API', note: 'Dialog Kato, Event Director, dan Mentor Mamak' },
  { name: 'Aset pixel-art & audio', note: 'Karya tim (dibantu Nano Banana; audio prosedural Python)' },
  { name: 'Referensi budaya Minangkabau', note: 'Lihat docs/CREDITS.md untuk daftar lengkap' },
] as const;

const MENU_BUTTON_CLASS =
  'h-12 w-full justify-start gap-3 rounded-xl border border-white/15 bg-white/10 px-4 text-left text-base font-semibold text-white backdrop-blur-sm hover:bg-white/20 hover:text-white';

export function Lobby({
  onStartGame,
  hasSavedGame,
  savedSummary,
  onContinueGame,
  canDecorate = false,
  onOpenDecor,
  highScore,
  onOpenTambo,
  onResetSave,
  muted,
  onToggleMute,
}: LobbyProps) {
  const [view, setView] = useState<LobbyView>('menu');
  const [dialog, setDialog] = useState<LobbyDialog>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const musicVolume = useSettingsStore((s) => s.musicVolume);
  const sfxVolume = useSettingsStore((s) => s.sfxVolume);
  const animationSpeed = useSettingsStore((s) => s.animationSpeed);
  const setMusicVolume = useSettingsStore((s) => s.setMusicVolume);
  const setSfxVolume = useSettingsStore((s) => s.setSfxVolume);
  const setAnimationSpeed = useSettingsStore((s) => s.setAnimationSpeed);
  const introMode = useSettingsStore((s) => s.introMode);
  const setIntroMode = useSettingsStore((s) => s.setIntroMode);

  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#1C1917] text-white">
      {/* Latar lapau digelapkan */}
      <Image
        src="/assets/bg/lapau-interior.png"
        alt=""
        aria-hidden="true"
        fill
        unoptimized
        preload
        className="object-cover [image-rendering:pixelated]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#1C1917]/95 via-[#1C1917]/75 to-[#1C1917]/35"
      />
      <div className="relative h-1.5 w-full bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

      {/* Bilah atas */}
      <header className="relative z-10 flex w-full items-center justify-between gap-2 px-4 pt-4 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="border border-[#C89B3C]/50 bg-[#C89B3C]/15 text-xs font-medium text-[#F7DC98]">
            <Sparkles className="size-3" />
            Adat Basandi Syarak · Sistem Mato 100 Hari
          </Badge>
          {typeof highScore === 'number' && highScore > 0 && (
            <Badge className="border border-white/20 bg-white/10 text-xs font-semibold text-white tabular-nums">
              <Trophy className="size-3 text-[#C89B3C]" />
              Rekor 1 Mato: {formatRupiah(highScore)}
            </Badge>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onToggleMute}
          aria-label={muted ? 'Nyalakan audio permainan' : 'Bisukan audio permainan'}
          aria-pressed={muted}
          className="text-white hover:bg-white/15 hover:text-white"
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          <span className="hidden sm:inline">{muted ? 'Suara Mati' : 'Suara Aktif'}</span>
        </Button>
      </header>

      {/* Panel menu */}
      <main className="relative z-10 flex flex-1 items-center px-4 py-6 sm:px-8">
        <div className="flex w-full max-w-md flex-col gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wider text-[#C89B3C] uppercase">
              Simulasi Strategi &amp; Literasi Budaya Minangkabau
            </p>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              Rantau Tycoon
              <span className="block text-2xl text-[#F7DC98] sm:text-3xl">Kongsi 100 Hari</span>
            </h1>
          </div>

          {view === 'menu' ? (
            <nav aria-label="Menu utama" className="flex flex-col gap-2.5">
              <Button
                type="button"
                onClick={() => setView('play')}
                className="h-14 w-full justify-start gap-3 rounded-xl border border-[#731818] bg-[#8B1E1E] px-4 text-lg font-bold text-white shadow-lg shadow-[#8B1E1E]/30 hover:bg-[#731818]"
              >
                <Play className="size-5 fill-current text-[#F7DC98]" />
                Main
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={!canDecorate}
                onClick={onOpenDecor}
                className={MENU_BUTTON_CLASS}
              >
                <Paintbrush className="size-5 text-[#C89B3C]" />
                Tata &amp; Dekor Lapau
                {!canDecorate && (
                  <Badge className="ml-auto bg-white/15 text-[10px] text-white/80">Mulai Game Dulu</Badge>
                )}
              </Button>
              <Button type="button" variant="ghost" onClick={onOpenTambo} className={MENU_BUTTON_CLASS}>
                <BookOpen className="size-5 text-[#C89B3C]" />
                Buku Tambo
              </Button>
              <Button type="button" variant="ghost" onClick={() => setDialog('settings')} className={MENU_BUTTON_CLASS}>
                <Settings className="size-5 text-[#C89B3C]" />
                Pengaturan
              </Button>
              <div className="grid grid-cols-2 gap-2.5">
                <Button type="button" variant="ghost" onClick={() => setDialog('howto')} className={MENU_BUTTON_CLASS}>
                  <HelpCircle className="size-5 text-[#C89B3C]" />
                  Cara Main
                </Button>
                <Button type="button" variant="ghost" onClick={() => setDialog('credits')} className={MENU_BUTTON_CLASS}>
                  <Info className="size-5 text-[#C89B3C]" />
                  Kredit
                </Button>
              </div>
            </nav>
          ) : (
            <nav aria-label="Pilih permainan" className="flex flex-col gap-2.5">
              {hasSavedGame && (
                <Button
                  type="button"
                  onClick={onContinueGame}
                  className="h-auto w-full justify-start gap-3 rounded-xl border border-[#C89B3C]/60 bg-[#C89B3C]/20 px-4 py-3 text-left text-white hover:bg-[#C89B3C]/30"
                >
                  <RotateCcw className="size-5 shrink-0 text-[#F7DC98]" />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-base font-bold">Lanjutkan Permainan</span>
                    <span className="truncate text-xs font-normal text-white/80 tabular-nums">
                      {savedSummary
                        ? `${MODE_CONFIG[savedSummary.mode].label} · Hari ${savedSummary.day}/${TOTAL_DAYS} · Babak ${savedSummary.round}/${savedSummary.totalRounds} · Kas ${formatRupiah(savedSummary.cash)}`
                        : 'Progres tersimpan di perangkat ini'}
                    </span>
                  </span>
                </Button>
              )}
              <Button
                type="button"
                onClick={() => onStartGame('demo')}
                className="h-auto w-full justify-start gap-3 rounded-xl border border-[#731818] bg-[#8B1E1E] px-4 py-3 text-left text-white shadow-lg shadow-[#8B1E1E]/30 hover:bg-[#731818]"
              >
                <Play className="size-5 shrink-0 fill-current text-[#F7DC98]" />
                <span className="flex flex-col">
                  <span className="flex flex-wrap items-center gap-2 text-base font-bold">
                    Mode Demo Juri
                    <Badge className="bg-[#C89B3C] text-[#1C1917]">Disarankan</Badge>
                  </span>
                  <span className="text-xs font-normal text-white/80 tabular-nums">
                    {MODE_CONFIG.demo.totalRounds} babak (33 / 33 / 34 hari) · ~4 menit
                  </span>
                </span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onStartGame('full')}
                className="h-auto w-full justify-start gap-3 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-left text-white hover:bg-white/20 hover:text-white"
              >
                <Clock className="size-5 shrink-0 text-[#C89B3C]" />
                <span className="flex flex-col">
                  <span className="text-base font-bold">Mode Penuh</span>
                  <span className="text-xs font-normal text-white/80 tabular-nums">
                    {MODE_CONFIG.full.totalRounds} babak × 10 hari · {TOTAL_DAYS} hari strategi penuh
                  </span>
                </span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setView('menu')}
                className="w-fit text-white/80 hover:bg-white/10 hover:text-white"
              >
                <ArrowLeft className="size-4" />
                Kembali
              </Button>
            </nav>
          )}
        </div>
      </main>

      <footer className="relative z-10 px-4 pb-4 text-xs text-white/60 sm:px-8">
        &ldquo;Alam takambang jadi guru&rdquo; · Progres &amp; Buku Tambo tersimpan otomatis di browser.
      </footer>

      {/* Pengaturan */}
      <Dialog open={dialog === 'settings'} onOpenChange={closeDialog}>
        <DialogContent className="border-[#E7E0D6] bg-[#FAF8F5] text-[#1C1917] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#8B1E1E]">Pengaturan</DialogTitle>
            <DialogDescription className="text-[#57534E]">
              Tersimpan otomatis di perangkat ini.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-1">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span id="label-music">Volume Musik</span>
                <span className="tabular-nums text-[#57534E]">{musicVolume}%</span>
              </div>
              <Slider
                aria-labelledby="label-music"
                value={musicVolume}
                min={0}
                max={100}
                step={5}
                onValueChange={(value) => setMusicVolume(sliderValue(value))}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span id="label-sfx">Volume Efek Suara</span>
                <span className="tabular-nums text-[#57534E]">{sfxVolume}%</span>
              </div>
              <Slider
                aria-labelledby="label-sfx"
                value={sfxVolume}
                min={0}
                max={100}
                step={5}
                onValueChange={(value) => setSfxVolume(sliderValue(value))}
              />
            </div>

            <OptionRow<AnimationSpeed>
              label="Kecepatan Animasi"
              value={animationSpeed}
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'cepat', label: 'Cepat' },
              ]}
              onChange={setAnimationSpeed}
            />

            <OptionRow<IntroMode>
              label="Intro Masuk Lapau"
              value={introMode}
              options={[
                { value: 'penuh', label: 'Penuh' },
                { value: 'singkat', label: 'Singkat' },
                { value: 'mati', label: 'Mati' },
              ]}
              onChange={setIntroMode}
            />

            <div className="rounded-xl border border-[#8B1E1E]/25 bg-[#8B1E1E]/[0.04] p-3">
              <p className="text-sm font-semibold text-[#8B1E1E]">Zona Bahaya</p>
              <p className="mb-2 text-xs text-[#57534E]">
                Menghapus progres permainan yang sedang berjalan. Rekor dan pengaturan tidak ikut terhapus.
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={!hasSavedGame}
                onClick={() => setConfirmDeleteOpen(true)}
                className="border-[#8B1E1E]/40 text-[#8B1E1E] hover:bg-[#8B1E1E]/10"
              >
                <Trash2 className="size-4" />
                Hapus Save Game
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi hapus save */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="border-[#E7E0D6] bg-[#FAF8F5] text-[#1C1917] sm:max-w-sm" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#8B1E1E]">Hapus save game?</DialogTitle>
            <DialogDescription className="text-[#57534E]">
              Progres yang tersimpan akan hilang dan tidak bisa dikembalikan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="border-[#E7E0D6] bg-[#F5EFE6]/70">
            <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
            <Button
              type="button"
              onClick={() => {
                onResetSave();
                setConfirmDeleteOpen(false);
                setView('menu');
              }}
              className="bg-[#8B1E1E] text-white hover:bg-[#731818]"
            >
              Ya, Hapus Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cara Main */}
      <Dialog open={dialog === 'howto'} onOpenChange={closeDialog}>
        <DialogContent className="border-[#E7E0D6] bg-[#FAF8F5] text-[#1C1917] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#8B1E1E]">Cara Main</DialogTitle>
            <DialogDescription className="text-[#57534E]">
              Tiga fase berulang hingga Tutup Buku Hari ke-100. Jaga kas, reputasi, dan moral tim.
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 py-1">
            {HOW_TO_PLAY_STEPS.map((item) => {
              const StepIcon = item.icon;
              return (
                <li key={item.step} className="flex items-start gap-3 rounded-xl border border-[#E7E0D6] bg-white p-3.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#8B1E1E] text-xs font-bold text-white tabular-nums">
                    {item.step}
                  </div>
                  <div className="space-y-1">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <StepIcon className="size-4 text-[#C89B3C]" />
                      {item.title}
                    </p>
                    <p className="text-xs leading-relaxed text-[#57534E]">{item.description}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          <DialogFooter className="border-[#E7E0D6] bg-[#F5EFE6]/70">
            <DialogClose render={<Button type="button" className="bg-[#8B1E1E] text-white hover:bg-[#731818]" />}>
              Siap Merantau!
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Kredit */}
      <Dialog open={dialog === 'credits'} onOpenChange={closeDialog}>
        <DialogContent className="border-[#E7E0D6] bg-[#FAF8F5] text-[#1C1917] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#8B1E1E]">Kredit</DialogTitle>
            <DialogDescription className="text-[#57534E]">
              Tekinfo Hackathon 2026 · HMJ Tekinfo Politeknik Negeri Padang
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 py-1">
            {CREDIT_ITEMS.map((item) => (
              <li key={item.name} className="rounded-lg border border-[#E7E0D6] bg-white px-3 py-2">
                <p className="text-sm font-semibold">{item.name}</p>
                <p className="text-xs text-[#57534E]">{item.note}</p>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface OptionRowProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

function OptionRow<T extends string>({ label, value, options, onChange }: OptionRowProps<T>) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{label}</p>
      <div
        role="group"
        aria-label={label}
        className={options.length === 3 ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2'}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Button
              key={option.value}
              type="button"
              variant="outline"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={
                active
                  ? 'border-[#8B1E1E] bg-[#8B1E1E] text-white hover:bg-[#731818] hover:text-white'
                  : 'border-[#E7E0D6] bg-white text-[#1C1917] hover:bg-[#F5EFE6]'
              }
            >
              {option.label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
