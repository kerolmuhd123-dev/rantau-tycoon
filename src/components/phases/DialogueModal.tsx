'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Coins,
  Frown,
  HelpCircle,
  Loader2,
  Meh,
  Send,
  ShieldAlert,
  Smile,
  Sparkles,
  Star,
} from 'lucide-react';
import loreData from '../../../data/minang-lore.json';
import scenariosData from '../../../data/scenarios.json';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ARCHETYPE_LABELS,
  DISHES,
  KATO_LABELS,
  KATO_STYLES,
} from '@/lib/constants';
import { dialogueResponseSchema } from '@/lib/schemas';
import type {
  CustomerArchetype,
  DialogueRequest,
  DialogueResponse,
  DishId,
  GeneratedDialogueOpening,
  KatoGrade,
  KatoStyle,
  LoreId,
  MoodType,
} from '@/lib/types';
import { cn } from '@/lib/utils';

interface ScenarioRecord {
  id: string;
  archetype: CustomerArchetype;
  expectedKatoStyle: KatoStyle;
  dishId: DishId;
  targetLoreId: LoreId;
  openingLine: string;
  contextHint: string;
  quickReplies: readonly [string, string, string];
}

interface LoreRecord {
  id: LoreId;
  category: 'kuliner' | 'kato' | 'mato';
  title: string;
  minangTerm: string;
  summary: string;
  culturalLesson: string;
  sourceRef: string;
}

const SCENARIOS = scenariosData as unknown as ScenarioRecord[];
const LORE_BY_ID = new Map<LoreId, LoreRecord>(
  (loreData as LoreRecord[]).map((item) => [item.id, item]),
);

const PORTRAIT_BY_ARCHETYPE: Record<CustomerArchetype, string> = {
  datuak: '/assets/portraits/datuak.png',
  mahasiswa: '/assets/portraits/mahasiswa.png',
  adik_pelajar: '/assets/portraits/adik.png',
  sumando: '/assets/portraits/sumando.png',
};

const KATO_SHORT_DESC: Record<KatoStyle, string> = {
  mandaki: 'Hormat ke yang lebih tua / dituakan',
  mandata: 'Akrab & setara ke teman sebaya',
  manurun: 'Lembut & membimbing ke yang lebih muda',
  malereang: 'Halus & diplomatis ke yang disegani',
};

const GRADE_STYLE: Record<
  KatoGrade,
  { label: string; className: string }
> = {
  tepat: {
    label: 'Kato Tepat',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  kurang_tepat: {
    label: 'Kurang Tepat',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  keliru: {
    label: 'Kato Keliru',
    className: 'border-red-200 bg-red-50 text-[#B91C1C]',
  },
};

const MOOD_FRAME: Record<
  MoodType,
  { ring: string; badge: string; label: string; Icon: typeof Smile }
> = {
  happy: {
    ring: 'border-emerald-500 ring-4 ring-emerald-200/80 bg-emerald-50',
    badge: 'bg-emerald-600 text-white',
    label: 'Senang',
    Icon: Smile,
  },
  neutral: {
    ring: 'border-amber-500 ring-4 ring-amber-200/80 bg-amber-50',
    badge: 'bg-amber-600 text-white',
    label: 'Netral',
    Icon: Meh,
  },
  upset: {
    ring: 'border-red-500 ring-4 ring-red-200/80 bg-red-50',
    badge: 'bg-[#B91C1C] text-white',
    label: 'Tersinggung / Marah',
    Icon: Frown,
  },
};

function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

/** Fisher-Yates shuffle agar posisi jawaban terbaik di `quickReplies` tidak selalu di urutan pertama. */
function shuffleQuickReplies(replies: readonly string[]): string[] {
  const arr = [...replies];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function defaultSubmitDialogue(
  request: DialogueRequest,
): Promise<DialogueResponse> {
  const response = await fetch('/api/ai/dialogue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error(`Server merespons status ${response.status}`);
  }
  const raw: unknown = await response.json();
  const parsed = dialogueResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error('Format balasan evaluator dialog tidak valid.');
  }
  return parsed.data;
}

export interface DialogueModalProps {
  open: boolean;
  scenarioId: string | null;
  round: number;
  day: number;
  unlockedLoreIds: LoreId[];
  /** Sapaan dinamis hasil prefetch batch AI (opsional; fallback ke `data/scenarios.json`). */
  dynamicOpening?: GeneratedDialogueOpening | null;
  /** `true` jika sapaan dinamis berasal dari fallback (`Mode Cadangan`). */
  openingIsFallback?: boolean;
  /** `true` jika prefetch batch AI masih berlangsung saat pemain mengklik `!` cepat. */
  openingLoading?: boolean;
  onComplete: (result: DialogueResponse) => void;
  onCancel?: () => void;
  /** Opsional override untuk pengujian; default memanggil `POST /api/ai/dialogue`. */
  submitDialogue?: (request: DialogueRequest) => Promise<DialogueResponse>;
}

interface DialogueModalBodyProps {
  scenario: ScenarioRecord;
  round: number;
  day: number;
  unlockedLoreIds: LoreId[];
  openingIsFallback: boolean;
  openingLoading: boolean;
  onComplete: (result: DialogueResponse) => void;
  onCancel?: () => void;
  submitDialogue: (request: DialogueRequest) => Promise<DialogueResponse>;
}

function DialogueModalBody({
  scenario,
  round,
  day,
  unlockedLoreIds,
  openingIsFallback,
  openingLoading,
  onComplete,
  onCancel,
  submitDialogue,
}: DialogueModalBodyProps) {
  const [shuffledReplies] = useState<string[]>(() =>
    shuffleQuickReplies(scenario.quickReplies),
  );
  const [chosenKatoStyle, setChosenKatoStyle] = useState<KatoStyle | null>(null);
  const [playerMessage, setPlayerMessage] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<DialogueResponse | null>(null);

  const dish = DISHES[scenario.dishId];
  const portraitSrc = PORTRAIT_BY_ARCHETYPE[scenario.archetype];
  const moodVisual = result ? MOOD_FRAME[result.mood] : null;
  const MoodIcon = moodVisual?.Icon;

  const newlyUnlockedLore =
    result?.unlockLoreId && !unlockedLoreIds.includes(result.unlockLoreId)
      ? LORE_BY_ID.get(result.unlockLoreId) ?? null
      : null;

  const canSubmit =
    !openingLoading &&
    !isSubmitting &&
    chosenKatoStyle !== null &&
    playerMessage.trim().length > 0;

  const handleSubmit = async () => {
    if (!chosenKatoStyle || !playerMessage.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const payload: DialogueRequest = {
        round,
        day,
        customerArchetype: scenario.archetype,
        dishId: scenario.dishId,
        scenarioId: scenario.id,
        openingLine: scenario.openingLine,
        expectedKatoStyle: scenario.expectedKatoStyle,
        targetLoreId: scenario.targetLoreId,
        playerMessage: playerMessage.trim(),
        chosenKatoStyle,
        unlockedLoreIds,
      };
      const evaluated = await submitDialogue(payload);
      setResult(evaluated);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungi evaluator dialog AI.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[92vh] flex-col gap-0 overflow-hidden border-[#E7E0D6] bg-[#FAF8F5] p-0 text-[#1C1917] sm:max-w-2xl"
    >
      {/* Songket accent bar */}
      <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

      {/* Header */}
      <DialogHeader className="shrink-0 border-b border-[#E7E0D6] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-[#8B1E1E] text-white">
              <Sparkles className="size-3 text-[#F7DC98]" />
              Dialog AI · Kato Nan Ampek
            </Badge>
            <Badge
              variant="outline"
              className="border-[#E7E0D6] bg-[#FAF8F5] text-xs text-[#57534E]"
            >
              <Image
                src={`/assets/icons/${scenario.dishId}.png`}
                alt={dish.name}
                width={48}
                height={48}
                unoptimized
                className="size-3.5 object-contain [image-rendering:pixelated]"
              />
              Pesanan: {dish.name}
            </Badge>
          </div>

          {(result?.isFallback || (!result && openingIsFallback)) && (
            <Badge
              variant="outline"
              className="border-amber-300 bg-amber-50 text-amber-900"
            >
              <ShieldAlert className="size-3" />
              Mode Cadangan
            </Badge>
          )}
        </div>

        <DialogTitle className="mt-1 text-base font-bold text-[#1C1917] sm:text-lg">
          {ARCHETYPE_LABELS[scenario.archetype]}
        </DialogTitle>
        <DialogDescription className="text-xs text-[#57534E]">
          Pilih kaidah tutur Minangkabau yang sesuai dan sapa pelanggan dengan bijak.
        </DialogDescription>
      </DialogHeader>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* NPC Portrait + Speech */}
        <div className="flex flex-col items-center gap-3.5 rounded-xl border border-[#E7E0D6] bg-white p-4 sm:flex-row sm:items-start">
          <div className="relative shrink-0">
            <div
              className={cn(
                'overflow-hidden rounded-2xl border-2 p-1 transition-all',
                moodVisual
                  ? moodVisual.ring
                  : 'border-[#C89B3C]/70 bg-[#FDF8EC]',
              )}
            >
              <Image
                src={portraitSrc}
                alt={ARCHETYPE_LABELS[scenario.archetype]}
                width={128}
                height={128}
                unoptimized
                className="size-24 rounded-xl object-cover sm:size-28 [image-rendering:pixelated]"
              />
            </div>

            {moodVisual && MoodIcon && (
              <span
                className={cn(
                  'absolute -bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-xs',
                  moodVisual.badge,
                )}
              >
                <MoodIcon className="size-3" />
                {moodVisual.label}
              </span>
            )}
          </div>

          <div className="flex-1 space-y-2 text-center sm:text-left">
            <p className="text-[11px] font-semibold tracking-wider text-[#9A7424] uppercase">
              {result ? 'Tanggapan Pelanggan' : 'Sapaan Pelanggan'}
            </p>
            {openingLoading && !result ? (
              <div className="flex items-center justify-center gap-2 rounded-xl bg-[#FAF8F5] px-3.5 py-4 text-xs text-[#57534E] ring-1 ring-[#E7E0D6] sm:justify-start">
                <Loader2 className="size-4 animate-spin text-[#8B1E1E]" />
                <span>Pelanggan sedang menyapa…</span>
              </div>
            ) : (
              <blockquote className="rounded-xl bg-[#FAF8F5] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] ring-1 ring-[#E7E0D6]">
                &ldquo;{result ? result.npcReply : scenario.openingLine}&rdquo;
              </blockquote>
            )}

            {!result && !openingLoading && (
              <div className="pt-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setShowHint((v) => !v)}
                  className="text-[#8B1E1E] hover:bg-[#8B1E1E]/10"
                >
                  <HelpCircle className="size-3.5" />
                  {showHint ? 'Sembunyikan Petunjuk' : 'Lihat Petunjuk Situasi'}
                </Button>
                {showHint && (
                  <p className="mt-1.5 rounded-lg border border-[#E8D49E] bg-[#FDF8EC] px-3 py-2 text-xs text-[#7A5915]">
                    {scenario.contextHint}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Input Form (before evaluation) */}
        {!result ? (
          <div className="space-y-4">
            {/* 4 Kato Nan Ampek buttons */}
            <div className="space-y-2">
              <label className="block text-xs font-bold tracking-wider text-[#57534E] uppercase">
                1. Pilih Tag Kaidah Kato Nan Ampek
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {KATO_STYLES.map((style) => {
                  const selected = chosenKatoStyle === style;
                  return (
                    <button
                      key={style}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setChosenKatoStyle(style)}
                      aria-pressed={selected}
                      className={cn(
                        'flex flex-col rounded-xl border px-3.5 py-2.5 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#C89B3C]',
                        selected
                          ? 'border-[#8B1E1E] bg-[#8B1E1E] text-white shadow-xs ring-2 ring-[#C89B3C]/60'
                          : 'border-[#E7E0D6] bg-white text-[#1C1917] hover:border-[#C89B3C] hover:bg-[#FDF8EC]',
                      )}
                    >
                      <span className="text-xs font-bold sm:text-sm">
                        {KATO_LABELS[style]}
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 text-[11px]',
                          selected ? 'text-white/85' : 'text-[#57534E]',
                        )}
                      >
                        {KATO_SHORT_DESC[style]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Free-text reply + Shuffled Quick Replies */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dialogue-player-message"
                  className="text-xs font-bold tracking-wider text-[#57534E] uppercase"
                >
                  2. Ketik Balasanmu atau Pilih Saran Cepat
                </label>
                <span className="text-[11px] text-[#57534E] tabular-nums">
                  {playerMessage.length}/500
                </span>
              </div>

              <textarea
                id="dialogue-player-message"
                rows={3}
                maxLength={500}
                disabled={isSubmitting}
                value={playerMessage}
                onChange={(e) => setPlayerMessage(e.target.value)}
                placeholder="Tulis balasan yang santun sesuai kaidah Kato Nan Ampek..."
                className="w-full resize-none rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#57534E]/70 focus:border-[#8B1E1E] focus:ring-2 focus:ring-[#C89B3C]/40 focus:outline-none disabled:opacity-60"
              />

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#57534E]">
                  Saran Cepat Opsional (urutan diacak — bisa disunting sebelum dikirim):
                </p>
                {openingLoading ? (
                  <p className="rounded-lg border border-dashed border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#57534E]">
                    Menyiapkan saran balasan yang sesuai situasi lapau…
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {shuffledReplies.map((reply, idx) => {
                      const isPicked = playerMessage.trim() === reply.trim();
                      return (
                        <button
                          key={`${scenario.id}-qr-${idx}`}
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => setPlayerMessage(reply)}
                          className={cn(
                            'rounded-lg border px-3 py-2 text-left text-xs leading-relaxed transition-colors',
                            isPicked
                              ? 'border-[#C89B3C] bg-[#FDF8EC] font-medium text-[#1C1917]'
                              : 'border-[#E7E0D6] bg-white text-[#57534E] hover:border-[#C89B3C]/70 hover:bg-[#FAF8F5] hover:text-[#1C1917]',
                          )}
                        >
                          &ldquo;{reply}&rdquo;
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {errorMessage && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        ) : (
          /* Evaluation Result */
          <div className="space-y-3">
            {/* Grade + Score + Deltas */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E7E0D6] bg-white p-3.5">
              <Badge
                variant="outline"
                className={cn(
                  'h-6 px-2.5 text-xs font-bold',
                  GRADE_STYLE[result.katoGrade].className,
                )}
              >
                <CheckCircle2 className="size-3.5" />
                {GRADE_STYLE[result.katoGrade].label}
              </Badge>

              <Badge
                variant="outline"
                className="h-6 border-[#E7E0D6] bg-[#FAF8F5] text-xs font-semibold text-[#1C1917] tabular-nums"
              >
                Skor Budaya: {result.culturalScore}/100
              </Badge>

              <Badge
                variant="outline"
                className={cn(
                  'h-6 text-xs font-bold tabular-nums',
                  result.reputationDelta >= 0
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-[#B91C1C]',
                )}
              >
                <Star className="size-3" />
                Reputasi {result.reputationDelta >= 0 ? `+${result.reputationDelta}` : result.reputationDelta}
              </Badge>

              {result.bonusTipRp > 0 && (
                <Badge
                  variant="outline"
                  className="h-6 border-[#E8D49E] bg-[#FDF8EC] text-xs font-bold text-[#7A5915] tabular-nums"
                >
                  <Coins className="size-3 text-[#C89B3C]" />
                  Tip +{formatRupiah(result.bonusTipRp)}
                </Badge>
              )}
            </div>

            {/* Learning Note */}
            <div className="rounded-xl border border-[#E8D49E] bg-[#FDF8EC] p-3.5">
              <p className="text-xs font-bold text-[#7A5915]">
                Catatan Literasi Kato Nan Ampek
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                {result.learningNote}
              </p>
            </div>

            {/* New Lore Unlocked Notification */}
            {newlyUnlockedLore && (
              <div className="flex items-start gap-3 rounded-xl border border-[#C89B3C] bg-gradient-to-r from-[#FDF8EC] to-white p-3.5 shadow-xs">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#8B1E1E] text-[#F7DC98]">
                  <BookOpen className="size-4" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold tracking-wider text-[#8B1E1E] uppercase">
                    Kartu Buku Tambo Baru Terbuka!
                  </p>
                  <p className="text-sm font-bold text-[#1C1917]">
                    {newlyUnlockedLore.title}
                  </p>
                  <p className="text-xs text-[#57534E]">
                    Istilah:{' '}
                    <span className="font-semibold text-[#7A5915]">
                      {newlyUnlockedLore.minangTerm}
                    </span>{' '}
                    — cek detail lengkapnya di tombol Buku Tambo.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[#E7E0D6] bg-white px-5 py-3">
        {!result ? (
          <>
            {onCancel ? (
              <Button
                type="button"
                variant="ghost"
                disabled={isSubmitting}
                onClick={onCancel}
                className="text-[#57534E] hover:bg-[#FAF8F5]"
              >
                Tutup
              </Button>
            ) : (
              <span className="text-[11px] text-[#57534E]">
                Penilaian single-turn oleh AI Evaluator
              </span>
            )}
            <Button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="h-9 rounded-xl bg-[#8B1E1E] px-4 text-xs font-bold text-white hover:bg-[#731818] disabled:bg-[#D6CEC2] disabled:text-[#57534E] sm:text-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Menilai Tutur...
                </>
              ) : (
                <>
                  <Send className="size-4 text-[#F7DC98]" />
                  Kirim Balasan
                </>
              )}
            </Button>
          </>
        ) : (
          <div className="flex w-full justify-end">
            <Button
              type="button"
              onClick={() => onComplete(result)}
              className="h-9 rounded-xl bg-[#8B1E1E] px-5 text-sm font-bold text-white hover:bg-[#731818]"
            >
              Lanjutkan Layanan
            </Button>
          </div>
        )}
      </footer>
    </DialogContent>
  );
}

export function DialogueModal({
  open,
  scenarioId,
  round,
  day,
  unlockedLoreIds,
  dynamicOpening = null,
  openingIsFallback = false,
  openingLoading = false,
  onComplete,
  onCancel,
  submitDialogue = defaultSubmitDialogue,
}: DialogueModalProps) {
  const baseScenario =
    (scenarioId ? SCENARIOS.find((s) => s.id === scenarioId) : null) ??
    SCENARIOS[0] ??
    null;

  const scenario: ScenarioRecord | null = baseScenario
    ? dynamicOpening
      ? {
          ...baseScenario,
          openingLine: dynamicOpening.openingLine,
          contextHint: dynamicOpening.contextHint,
          quickReplies: dynamicOpening.quickReplies,
        }
      : baseScenario
    : null;

  return (
    <Dialog open={open && scenario !== null} disablePointerDismissal>
      {open && scenario && (
        <DialogueModalBody
          key={`${scenario.id}-${round}-${day}-${dynamicOpening?.topicTag ?? 'static'}`}
          scenario={scenario}
          round={round}
          day={day}
          unlockedLoreIds={unlockedLoreIds}
          openingIsFallback={openingIsFallback}
          openingLoading={openingLoading}
          onComplete={onComplete}
          onCancel={onCancel}
          submitDialogue={submitDialogue}
        />
      )}
    </Dialog>
  );
}
