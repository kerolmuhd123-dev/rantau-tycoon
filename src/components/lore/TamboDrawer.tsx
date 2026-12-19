'use client';

import { useMemo } from 'react';
import Image from 'next/image';
import {
  BookOpen,
  CheckCircle2,
  Lock,
  ScrollText,
  Sparkles,
} from 'lucide-react';
import loreData from '../../../data/minang-lore.json';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TOTAL_LORE_CARDS } from '@/lib/constants';
import type { DishId, LoreId } from '@/lib/types';
import { cn } from '@/lib/utils';

type LoreCategory = 'kuliner' | 'kato' | 'mato';
type LoreTabFilter = 'all' | LoreCategory;

interface LoreCardItem {
  id: LoreId;
  category: LoreCategory;
  title: string;
  minangTerm: string;
  summary: string;
  culturalLesson: string;
  sourceRef: string;
}

const ALL_LORE = loreData as LoreCardItem[];

const CATEGORY_META: Record<
  LoreCategory,
  { label: string; badgeClass: string }
> = {
  kuliner: {
    label: 'Kuliner Minang',
    badgeClass: 'border-[#8B1E1E]/30 bg-[#8B1E1E]/10 text-[#8B1E1E]',
  },
  kato: {
    label: 'Kato Nan Ampek',
    badgeClass: 'border-[#C89B3C]/60 bg-[#FDF8EC] text-[#7A5915]',
  },
  mato: {
    label: 'Sistem Mato',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
};

const KULINER_ICON_BY_LORE: Partial<Record<LoreId, DishId>> = {
  'lore-rendang': 'rendang',
  'lore-dendeng': 'dendeng',
  'lore-tunjang': 'tunjang',
  'lore-ayam-pop': 'ayam_pop',
  'lore-kakap': 'kakap',
};

const UNLOCK_HINTS: Record<LoreId, string> = {
  'lore-rendang':
    'Layani Datuak yang menanyakan makna empat unsur Rendang Daging dengan Kato Mandaki.',
  'lore-dendeng':
    'Sapa Mahasiswa perantau yang memesan Dendeng Balado dengan Kato Mandata.',
  'lore-tunjang':
    'Bimbing Adik Pelajar yang penasaran soal Gulai Tunjang dengan Kato Manurun.',
  'lore-ayam-pop':
    'Jawab pertanyaan Adik Pelajar tentang asal-usul Ayam Pop dengan Kato Manurun.',
  'lore-kakap':
    'Layani Urang Sumando yang memesan Gulai Kepala Kakap dengan Kato Malereang.',
  'lore-mandaki':
    'Tunjukkan kesantunan Kato Mandaki saat menyambut Datuak yang menunggu pesanan.',
  'lore-mandata':
    'Ajak Mahasiswa perantau berbincang hangat dan setara menggunakan Kato Mandata.',
  'lore-manurun':
    'Tenangkan Adik Pelajar dengan penuh kelembutan memakai kaidah Kato Manurun.',
  'lore-malereang':
    'Tanggapi masukan halus Urang Sumando secara diplomatis dengan Kato Malereang.',
  'lore-sistem-mato':
    'Jelaskan cara kerja Sistem Mato kepada Mahasiswa atau selesaikan siklus 100 hari.',
  'lore-zakat-abs':
    'Jawab pertanyaan Datuak tentang Zakat Usaha 2,5% atau capai Tutup Buku Hari ke-100.',
  'lore-panjar-rantau':
    'Diskusikan panjar dengan Urang Sumando atau tangani permintaan panjar di Fase Sore.',
};

export interface TamboDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unlockedLoreIds: LoreId[];
}

export function TamboDrawer({
  open,
  onOpenChange,
  unlockedLoreIds,
}: TamboDrawerProps) {
  const unlockedSet = useMemo(() => new Set<LoreId>(unlockedLoreIds), [unlockedLoreIds]);
  const unlockedCount = useMemo(
    () => ALL_LORE.filter((card) => unlockedSet.has(card.id)).length,
    [unlockedSet],
  );
  const progressPct = Math.round((unlockedCount / TOTAL_LORE_CARDS) * 100);

  const counts = useMemo(
    () => ({
      all: ALL_LORE.length,
      kuliner: ALL_LORE.filter((c) => c.category === 'kuliner').length,
      kato: ALL_LORE.filter((c) => c.category === 'kato').length,
      mato: ALL_LORE.filter((c) => c.category === 'mato').length,
    }),
    [],
  );

  const renderCardList = (filter: LoreTabFilter) => {
    const items =
      filter === 'all'
        ? ALL_LORE
        : ALL_LORE.filter((card) => card.category === filter);

    return (
      <div className="space-y-3 pb-4">
        {items.map((card) => {
          const isUnlocked = unlockedSet.has(card.id);
          const catMeta = CATEGORY_META[card.category];
          const dishIcon = KULINER_ICON_BY_LORE[card.id];

          if (!isUnlocked) {
            return (
              <article
                key={card.id}
                className="rounded-xl border border-dashed border-[#D6CEC2] bg-[#F5EFE6]/70 p-4"
              >
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#57534E] ring-1 ring-[#E7E0D6]">
                    <Lock className="size-4" />
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={cn('text-[10px] font-semibold', catMeta.badgeClass)}
                      >
                        {catMeta.label}
                      </Badge>
                      <span className="text-[11px] font-medium text-[#57534E]">
                        Terkunci
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#57534E]">
                      Kartu Tambo Belum Terbuka
                    </h4>
                    <p className="rounded-lg bg-white/80 px-2.5 py-2 text-xs leading-relaxed text-[#57534E] ring-1 ring-[#E7E0D6]">
                      <span className="font-semibold text-[#8B1E1E]">
                        Petunjuk:{' '}
                      </span>
                      {UNLOCK_HINTS[card.id]}
                    </p>
                  </div>
                </div>
              </article>
            );
          }

          return (
            <article
              key={card.id}
              className="overflow-hidden rounded-xl border border-[#E7E0D6] bg-white shadow-xs"
            >
              <div className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn('text-[10px] font-semibold', catMeta.badgeClass)}
                    >
                      {catMeta.label}
                    </Badge>
                    <Badge className="bg-[#C89B3C]/20 text-[10px] font-bold text-[#7A5915] hover:bg-[#C89B3C]/20">
                      {card.minangTerm}
                    </Badge>
                  </div>

                  {dishIcon ? (
                    <Image
                      src={`/assets/icons/${dishIcon}.png`}
                      alt={card.title}
                      width={48}
                      height={48}
                      unoptimized
                      className="size-8 shrink-0 rounded-md bg-[#FAF8F5] object-contain p-0.5 ring-1 ring-[#E7E0D6] [image-rendering:pixelated]"
                    />
                  ) : (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  )}
                </div>

                <h4 className="text-sm font-bold text-[#1C1917] sm:text-base">
                  {card.title}
                </h4>

                <p className="text-xs leading-relaxed text-[#57534E]">
                  {card.summary}
                </p>

                <div className="rounded-lg border border-[#E8D49E] bg-[#FDF8EC] p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#7A5915]">
                    <Sparkles className="size-3.5 text-[#C89B3C]" />
                    Nilai &amp; Pelajaran Budaya
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                    {card.culturalLesson}
                  </p>
                </div>
              </div>

              <footer className="flex items-center gap-1.5 border-t border-[#E7E0D6] bg-[#FAF8F5] px-4 py-2 text-[11px] text-[#57534E]">
                <ScrollText className="size-3 shrink-0 text-[#9A7424]" />
                <span>Sumber: {card.sourceRef}</span>
              </footer>
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 border-l border-[#E7E0D6] bg-[#FAF8F5] p-0 text-[#1C1917] data-[side=right]:sm:max-w-lg"
      >
        {/* Songket top bar */}
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

        {/* Header */}
        <SheetHeader className="shrink-0 space-y-2 border-b border-[#E7E0D6] bg-white px-5 py-4 pr-12">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-[#8B1E1E] text-[#F7DC98]">
              <BookOpen className="size-4" />
            </div>
            <div>
              <SheetTitle className="text-base font-extrabold text-[#1C1917]">
                Buku Tambo Literasi
              </SheetTitle>
              <SheetDescription className="text-xs text-[#57534E]">
                Ensiklopedia kuliner, Kato Nan Ampek &amp; Sistem Mato
              </SheetDescription>
            </div>
          </div>

          {/* Progress */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-semibold text-[#1C1917]">
                Progres Koleksi Kartu
              </span>
              <span className="font-bold text-[#8B1E1E]">
                {unlockedCount} / {TOTAL_LORE_CARDS} ({progressPct}%)
              </span>
            </div>
            <Progress
              value={progressPct}
              aria-label="Progres koleksi Buku Tambo"
              className="gap-0 [&_[data-slot=progress-indicator]]:bg-[#8B1E1E] [&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:bg-[#E7E0D6]"
            />
          </div>
        </SheetHeader>

        {/* Filter Tabs + Scrollable Cards */}
        <Tabs
          defaultValue="all"
          className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden"
        >
          <div className="shrink-0 border-b border-[#E7E0D6] bg-white px-4 py-2.5">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-[#FAF8F5] p-1 ring-1 ring-[#E7E0D6] sm:grid-cols-4">
              <TabsTrigger
                value="all"
                className="h-7 px-2 text-xs tabular-nums data-active:bg-[#8B1E1E] data-active:text-white"
              >
                Semua ({counts.all})
              </TabsTrigger>
              <TabsTrigger
                value="kuliner"
                className="h-7 px-2 text-xs tabular-nums data-active:bg-[#8B1E1E] data-active:text-white"
              >
                Kuliner ({counts.kuliner})
              </TabsTrigger>
              <TabsTrigger
                value="kato"
                className="h-7 px-2 text-xs tabular-nums data-active:bg-[#8B1E1E] data-active:text-white"
              >
                Kato ({counts.kato})
              </TabsTrigger>
              <TabsTrigger
                value="mato"
                className="h-7 px-2 text-xs tabular-nums data-active:bg-[#8B1E1E] data-active:text-white"
              >
                Mato ({counts.mato})
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pt-4">
            <TabsContent value="all">{renderCardList('all')}</TabsContent>
            <TabsContent value="kuliner">{renderCardList('kuliner')}</TabsContent>
            <TabsContent value="kato">{renderCardList('kato')}</TabsContent>
            <TabsContent value="mato">{renderCardList('mato')}</TabsContent>
          </div>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
