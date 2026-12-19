'use client';

import Image from 'next/image';
import {
  BookOpen,
  ChefHat,
  Clock,
  HelpCircle,
  MessageSquareHeart,
  Play,
  RotateCcw,
  Scale,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { MODE_CONFIG, TOTAL_DAYS } from '@/lib/constants';
import type { GameMode } from '@/lib/types';

export interface SavedGamePreview {
  mode: GameMode;
  round: number;
  totalRounds: number;
  day: number;
  cash: number;
}

export interface TitleScreenProps {
  onStartGame: (mode: GameMode) => void;
  hasSavedGame?: boolean;
  savedSummary?: SavedGamePreview | null;
  onContinueGame?: () => void;
  muted?: boolean;
  onToggleMute?: () => void;
  highScore?: number | null;
}

function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

const HOW_TO_PLAY_STEPS = [
  {
    step: '1',
    icon: ChefHat,
    title: 'Fase Pagi — Pasar & Takar Masak',
    description:
      'Pantau fluktuasi harga 4 bahan pokok dan ramalan keramaian. Atur porsi harian 5 lauk khas Minang berdasarkan HPP & margin agar dagangan laris tanpa banyak sisa.',
  },
  {
    step: '2',
    icon: MessageSquareHeart,
    title: 'Fase Siang — Buka Lapau & Kato Nan Ampek',
    description:
      'Klik pelanggan spesial bertanda (!) di kanvas Lapau. Pilih kaidah tutur Kato Nan Ampek (Mandaki, Mandata, Manurun, Malereang) dan balas ramah untuk meraih tip, reputasi, serta kartu Buku Tambo.',
  },
  {
    step: '3',
    icon: Scale,
    title: 'Fase Sore & Hari ke-100 — Dilema & Sistem Mato',
    description:
      'Sikapi peristiwa perantauan dan permintaan panjar secara amanah. Di Hari ke-100, hitung Zakat Usaha 2,5% lalu bagikan laba kongsi berdasarkan bobot poin Mato!',
  },
] as const;

export function TitleScreen({
  onStartGame,
  hasSavedGame = false,
  savedSummary = null,
  onContinueGame,
  muted = false,
  onToggleMute,
  highScore = null,
}: TitleScreenProps) {
  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#FAF8F5] text-[#1C1917]">
      {/* Songket top accent strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

      {/* Soft ambient cultural backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-[#C89B3C]/10 via-[#8B1E1E]/[0.04] to-transparent"
      />

      {/* Top utility bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="border-[#C89B3C]/60 bg-[#FDF8EC] px-2.5 py-0.5 text-xs font-medium text-[#7A5915]"
          >
            <Sparkles className="size-3 text-[#C89B3C]" />
            Adat Basandi Syarak · Sistem Mato 100 Hari
          </Badge>
          {typeof highScore === 'number' && highScore > 0 && (
            <Badge
              variant="outline"
              className="border-[#E7E0D6] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#1C1917] tabular-nums"
            >
              <Trophy className="size-3 text-[#C89B3C]" />
              Rekor 1 Mato: {formatRupiah(highScore)}
            </Badge>
          )}
        </div>

        {onToggleMute && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan audio permainan' : 'Bisukan audio permainan'}
            aria-pressed={muted}
            className="border-[#E7E0D6] bg-white text-[#1C1917] hover:bg-[#F5EFE6]"
          >
            {muted ? <VolumeX className="size-4 text-[#8B1E1E]" /> : <Volume2 className="size-4 text-[#8B1E1E]" />}
            <span className="hidden sm:inline">{muted ? 'Suara Mati' : 'Suara Aktif'}</span>
          </Button>
        )}
      </header>

      {/* Main hero content */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-6 sm:px-6 lg:py-8">
        <div className="grid w-full items-center gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left column: Title & CTAs */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold tracking-wider text-[#8B1E1E] uppercase">
                Simulasi Strategi &amp; Literasi Budaya Minangkabau
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight text-[#1C1917] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
                Rantau Tycoon:{' '}
                <span className="text-[#8B1E1E]">Kongsi 100 Hari</span>
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#57534E] sm:text-base">
                Buka Rumah Makan Padang di tanah rantau bersama 4 rekan kongsi.
                Kelola belanja pasar, sapa pelanggan dengan kaidah{' '}
                <span className="font-semibold text-[#1C1917]">Kato Nan Ampek</span>,
                dan raih bagi hasil{' '}
                <span className="font-semibold text-[#1C1917]">Sistem Mato</span>{' '}
                yang adil di Hari ke-100.
              </p>
            </div>

            {/* Mode buttons */}
            <div className="flex flex-col gap-3">
              {/* Highlighted Demo Juri CTA */}
              <Button
                type="button"
                onClick={() => onStartGame('demo')}
                className="group h-auto w-full justify-between rounded-xl border border-[#731818] bg-[#8B1E1E] px-4 py-3.5 text-left text-white shadow-md shadow-[#8B1E1E]/15 transition-all hover:bg-[#731818]"
              >
                <span className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#C89B3C]/25 text-[#F7DC98]">
                    <Play className="size-4 fill-current" />
                  </span>
                  <span className="flex flex-col">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-bold sm:text-base">
                      Mode Demo Juri (3 Babak — ~4 Menit)
                      <Badge className="bg-[#C89B3C] text-[#1C1917] hover:bg-[#C89B3C]">
                        Disarankan
                      </Badge>
                    </span>
                    <span className="mt-0.5 text-xs font-normal text-white/85 tabular-nums">
                      {MODE_CONFIG.demo.totalRounds} babak cepat (33 / 33 / 34 hari = {TOTAL_DAYS} hari utuh) hingga Tutup Buku Mato
                    </span>
                  </span>
                </span>
              </Button>

              {/* Full Mode CTA */}
              <Button
                type="button"
                variant="outline"
                onClick={() => onStartGame('full')}
                className="h-auto w-full justify-between rounded-xl border-[#C89B3C]/70 bg-white px-4 py-3 text-left text-[#1C1917] shadow-xs hover:border-[#C89B3C] hover:bg-[#FDF8EC]"
              >
                <span className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#FDF8EC] text-[#9A7424] ring-1 ring-[#E8D49E]">
                    <Clock className="size-4" />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-sm font-bold text-[#1C1917] sm:text-base">
                      Mode Penuh (100 Hari / 10 Babak)
                    </span>
                    <span className="mt-0.5 text-xs font-normal text-[#57534E] tabular-nums">
                      {MODE_CONFIG.full.totalRounds} babak × 10 hari · strategi dapur &amp; keuangan penuh
                    </span>
                  </span>
                </span>
              </Button>

              {/* Continue auto-save CTA */}
              {hasSavedGame && onContinueGame && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onContinueGame}
                  className="h-auto w-full justify-between rounded-xl border-[#8B1E1E]/35 bg-[#8B1E1E]/[0.05] px-4 py-3 text-left text-[#8B1E1E] hover:bg-[#8B1E1E]/10"
                >
                  <span className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#8B1E1E]/10 text-[#8B1E1E]">
                      <RotateCcw className="size-4" />
                    </span>
                    <span className="flex flex-col">
                      <span className="text-sm font-bold sm:text-base">
                        Lanjutkan Permainan
                      </span>
                      <span className="mt-0.5 text-xs font-normal text-[#57534E] tabular-nums">
                        {savedSummary
                          ? `${MODE_CONFIG[savedSummary.mode].label} · Hari ${savedSummary.day}/${TOTAL_DAYS} (Babak ${savedSummary.round}/${savedSummary.totalRounds}) · Kas ${formatRupiah(savedSummary.cash)}`
                          : 'Lanjutkan progres tersimpan di perangkat ini'}
                      </span>
                    </span>
                  </span>
                </Button>
              )}
            </div>

            {/* How to play Dialog Trigger (Base UI render prop — NO asChild) */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Dialog>
                <DialogTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-[#8B1E1E] hover:bg-[#8B1E1E]/10 hover:text-[#731818]"
                    />
                  }
                >
                  <HelpCircle className="size-4" />
                  Cara Main (3 Langkah Singkat)
                </DialogTrigger>
                <DialogContent className="border-[#E7E0D6] bg-[#FAF8F5] text-[#1C1917] sm:max-w-lg">
                  <DialogHeader>
                    <Badge className="w-fit bg-[#FDF8EC] text-[#7A5915] ring-1 ring-[#E8D49E]">
                      Panduan Saudagar Muda
                    </Badge>
                    <DialogTitle className="text-lg font-bold text-[#8B1E1E]">
                      Cara Main Rantau Tycoon: Kongsi 100 Hari
                    </DialogTitle>
                    <DialogDescription className="text-[#57534E]">
                      Tiga fase berulang hingga Tutup Buku Hari ke-100. Jaga kas,
                      reputasi, dan moral tim agar kongsi tetap kokoh!
                    </DialogDescription>
                  </DialogHeader>

                  <ol className="space-y-3 py-1">
                    {HOW_TO_PLAY_STEPS.map((item) => {
                      const StepIcon = item.icon;
                      return (
                        <li
                          key={item.step}
                          className="flex items-start gap-3 rounded-xl border border-[#E7E0D6] bg-white p-3.5"
                        >
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#8B1E1E] text-xs font-bold text-white tabular-nums">
                            {item.step}
                          </div>
                          <div className="space-y-1">
                            <p className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1917]">
                              <StepIcon className="size-4 text-[#C89B3C]" />
                              {item.title}
                            </p>
                            <p className="text-xs leading-relaxed text-[#57534E]">
                              {item.description}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>

                  <DialogFooter className="border-[#E7E0D6] bg-[#F5EFE6]/70">
                    <DialogClose
                      render={
                        <Button
                          type="button"
                          className="bg-[#8B1E1E] text-white hover:bg-[#731818]"
                        />
                      }
                    >
                      Siap Merantau!
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <span className="text-xs text-[#57534E]">
                Progres &amp; Buku Tambo tersimpan otomatis di browser.
              </span>
            </div>
          </div>

          {/* Right column: Cozy Lapau visual preview card */}
          <div className="lg:col-span-5">
            <Card className="overflow-hidden border-[#E7E0D6] bg-white shadow-lg shadow-[#1C1917]/5 ring-1 ring-[#E7E0D6]">
              <div className="relative aspect-video w-full overflow-hidden bg-[#2C1A12]">
                <Image
                  src="/assets/bg/lapau-interior.png"
                  alt="Interior Lapau Rumah Makan Padang Rantau Tycoon"
                  width={960}
                  height={540}
                  unoptimized
                  preload
                  className="h-full w-full object-cover [image-rendering:pixelated]"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1C1917]/85 via-[#1C1917]/40 to-transparent p-3.5 text-white">
                  <p className="text-xs font-semibold tracking-wide text-[#F7DC98] uppercase">
                    Lapau Rantau · 5 Lauk Andalan
                  </p>
                  <p className="text-xs text-white/90">
                    Rendang, Dendeng Balado, Gulai Tunjang, Ayam Pop &amp; Gulai Kakap
                  </p>
                </div>
              </div>
              <CardContent className="grid grid-cols-3 gap-2 pt-3 pb-4 text-center">
                <div className="rounded-lg bg-[#FAF8F5] p-2 ring-1 ring-[#E7E0D6]">
                  <p className="text-base font-bold text-[#8B1E1E] tabular-nums">16,0</p>
                  <p className="text-[11px] text-[#57534E]">Total Mato</p>
                </div>
                <div className="rounded-lg bg-[#FAF8F5] p-2 ring-1 ring-[#E7E0D6]">
                  <p className="text-base font-bold text-[#9A7424] tabular-nums">2,5%</p>
                  <p className="text-[11px] text-[#57534E]">Zakat Usaha</p>
                </div>
                <div className="rounded-lg bg-[#FAF8F5] p-2 ring-1 ring-[#E7E0D6]">
                  <p className="text-base font-bold text-[#1C1917] tabular-nums">12</p>
                  <p className="text-[11px] text-[#57534E]">Kartu Tambo</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Subtle cultural footer */}
      <footer className="relative z-10 border-t border-[#E7E0D6] bg-white/70 px-4 py-3">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
          <span className="flex items-center gap-1.5 font-medium text-[#1C1917]">
            <BookOpen className="size-3.5 text-[#C89B3C]" />
            Kato Mandaki · Mandata · Manurun · Malereang
          </span>
          <span>
            &ldquo;Alam takambang jadi guru&rdquo; — Pelestarian Budaya Ekonomi &amp; Kuliner Minangkabau
          </span>
        </div>
      </footer>
    </div>
  );
}
