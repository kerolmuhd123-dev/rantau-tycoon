import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { useEffect } from 'react';
import {
  gameEventBus,
  type GameCommandMap,
  type ServiceCustomer,
} from '@/game/event-bus';
import { STORAGE_KEY, useGameStore } from '@/lib/store';
import { useSettingsStore } from '@/lib/settings';
import type {
  DialogueOpeningRequest,
  DialogueOpeningResponse,
  DialogueResponse,
  EvaluateResponse,
  EventResponse,
} from '@/lib/types';

// Mock next/image agar ringan di jsdom
vi.mock('next/image', () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean; preload?: boolean }) => {
    const { unoptimized, preload, alt, ...rest } = props;
    void unoptimized;
    void preload;
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt ?? ''} {...rest} />;
  },
}));

// Mock next/dynamic untuk memuat PhaserCanvas palsu secara sinkron di jsdom tanpa WebGL
vi.mock('next/dynamic', () => ({
  default: () => {
    return function MockPhaserCanvas({ className }: { className?: string }) {
      useEffect(() => {
        gameEventBus.emit('scene:ready', {});
      }, []);
      return (
        <div data-testid="mock-phaser-canvas" className={className}>
          Mock Lapau Canvas
        </div>
      );
    };
  },
}));

import HomePage from '@/app/page';

const MOCK_DIALOGUE_LIVE: DialogueResponse = {
  isFallback: false,
  npcReply: 'Elok bana tutur anak mudo ko, santan jo rempah memang jadi kuncinyo.',
  katoGrade: 'tepat',
  culturalScore: 94,
  mood: 'happy',
  reputationDelta: 8,
  bonusTipRp: 100_000,
  learningNote: 'Kato Mandaki digunakan kepada Datuak atau yang lebih tua.',
  unlockLoreId: 'lore-rendang',
};

const MOCK_EVENT_FALLBACK: EventResponse = {
  isFallback: true,
  title: 'Ajo Rian Memohon Panjar Kuliah Adik',
  narrative: 'Usai layanan siang, Ajo Rian meminta uang muka panjar untuk biaya kuliah adiknya.',
  culturalContext: 'Dalam Sistem Mato, panjar dicatat transparan dan dipotong di Hari ke-100.',
  category: 'karyawan',
  choices: [
    {
      id: 'opt-panjar',
      label: 'Setujui panjar Rp 500.000 dengan catatan terbuka',
      katoHint: 'Kato Manurun — lembut dan mendukung',
      effects: {
        cashDelta: 0,
        reputationDelta: 4,
        moraleDelta: 8,
        panjarEmployeeId: 'rian',
        panjarAmount: 500_000,
        panjarReason: 'Biaya kuliah adik',
        unlockLoreId: 'lore-panjar-rantau',
      },
      outcomeText: 'Ajo Rian sangat bersyukur dan makin bersemangat melayani tamu.',
    },
    {
      id: 'opt-half',
      label: 'Berikan setengahnya dulu Rp 250.000',
      katoHint: 'Kato Mandata — musyawarah',
      effects: {
        cashDelta: 0,
        reputationDelta: 0,
        moraleDelta: 2,
        panjarEmployeeId: 'rian',
        panjarAmount: 250_000,
        panjarReason: 'Sebagian biaya kuliah adik',
        unlockLoreId: null,
      },
      outcomeText: 'Ajo Rian memahami kondisi kas dan tetap bekerja baik.',
    },
    {
      id: 'opt-decline',
      label: 'Tunda panjar sampai tutup buku',
      katoHint: 'Kato Malereang — menolak halus',
      effects: {
        cashDelta: 0,
        reputationDelta: 0,
        moraleDelta: -6,
        panjarEmployeeId: null,
        panjarAmount: 0,
        panjarReason: null,
        unlockLoreId: null,
      },
      outcomeText: 'Ajo Rian mengerti namun tampak sedikit lesu.',
    },
  ],
};

const MOCK_EVALUATE_LIVE: EvaluateResponse = {
  isFallback: false,
  titleRank: 'Saudagar Tangguh',
  mamakSpeech: 'Alhamdulillah, kongsi 100 hari berjalan rukun, jujur, dan menguntungkan.',
  strengths: [
    'Tata krama Kato Nan Ampek terjaga dengan baik',
    'Transparansi catatan panjar menjaga moral tim',
  ],
  improvements: [
    'Optimalkan porsi harian agar sisa lauk makin minim',
    'Kumpulkan seluruh 12 kartu Buku Tambo Literasi',
  ],
  petatahPetitih: {
    minang: 'Dima bumi dipijak, di sinan langik dijunjuang.',
    arti: 'Di mana pun merantau, junjung tinggi adat dan kearifan setempat.',
  },
};

const MOCK_DIALOGUE_UPSET: DialogueResponse = {
  isFallback: false,
  npcReply: 'Astagfirullah, Nak! Baa kok kasa bana caro mangecek ka urang tuo?',
  katoGrade: 'keliru',
  culturalScore: 15,
  mood: 'upset',
  reputationDelta: -7,
  bonusTipRp: 0,
  learningNote: 'Isi balasan kasar terhadap Datuak tidak sesuai Kato Mandaki.',
  unlockLoreId: null,
};

function installMockFetch(options: { upsetDialogue?: boolean } = {}) {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/api/ai/dialogue-opening')) {
      const reqBody = JSON.parse(String(init?.body ?? '{}')) as DialogueOpeningRequest;
      const reputationAssessment: DialogueOpeningResponse['reputationAssessment'] =
        reqBody.reputation < 35
          ? {
              trafficLevel: 'sepi',
              demandImpactPct: -18,
              regularCustomerCount: 1,
              wordOfMouth: 'Kaba buruak taseba di pasa, lapau makin langang hari ko.',
              reason: 'Reputasi buruk membuat banyak pelanggan enggan singgah.',
            }
          : reqBody.reputation >= 70
            ? {
                trafficLevel: 'ramai',
                demandImpactPct: 18,
                regularCustomerCount: 6,
                wordOfMouth: 'Namo lapau ko harum bana! Urang rantau babondong-bondong datang.',
                reason: 'Reputasi tinggi menarik banyak pelanggan datang ke lapau.',
              }
            : {
                trafficLevel: 'normal',
                demandImpactPct: 0,
                regularCustomerCount: 3,
                wordOfMouth: 'Lapau bajalan wajar, pelanggan tetap masih singgah makan siang.',
                reason: 'Reputasi stabil menjaga arus pelanggan tetap normal.',
              };
      const resp: DialogueOpeningResponse = {
        isFallback: false,
        reputationAssessment,
        openings: reqBody.customers.map((c, idx) => ({
          customerId: c.customerId,
          openingLine: `[AI Dinamis Babak ${reqBody.round}] Halo dari ${c.archetype} soal ${c.dishId} saat ${reqBody.highestPriceIngredient} mahal #${idx + 1}`,
          contextHint: `Petunjuk AI dinamis untuk ${c.archetype}`,
          quickReplies: [
            `Balasan santun AI #${idx + 1} untuk ${c.archetype}`,
            `Balasan netral AI #${idx + 1}`,
            `Balasan kasar AI #${idx + 1}`,
          ],
          topicTag: `topic-r${reqBody.round}-${c.archetype}-${idx + 1}`,
        })),
      };
      return new Response(JSON.stringify(resp), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/ai/dialogue')) {
      return new Response(
        JSON.stringify(options.upsetDialogue ? MOCK_DIALOGUE_UPSET : MOCK_DIALOGUE_LIVE),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }
    if (url.includes('/api/ai/event')) {
      return new Response(JSON.stringify(MOCK_EVENT_FALLBACK), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/ai/evaluate')) {
      return new Response(JSON.stringify(MOCK_EVALUATE_LIVE), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('{}', { status: 404 });
  });
  return fetchSpy;
}

describe('Task 11 Integration — Warm Modern Minang Theme, Layout & Full Demo Loop', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    // Alur utama dites tanpa intro; intro punya test sendiri di bawah.
    useSettingsStore.getState().setIntroMode('mati');
    gameEventBus.removeAllListeners();
    gameEventBus.clearLastPayloads();
    useGameStore.getState().resetGame();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    gameEventBus.removeAllListeners();
    gameEventBus.clearLastPayloads();
  });

  it('applies Warm Modern Minang palette in globals.css and Plus Jakarta Sans in layout.tsx', () => {
    const root = path.resolve(__dirname, '../..');
    const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8');
    const layout = fs.readFileSync(path.join(root, 'src/app/layout.tsx'), 'utf8');
    const page = fs.readFileSync(path.join(root, 'src/app/page.tsx'), 'utf8');

    expect(css).toContain('#FAF8F5');
    expect(css).toContain('#FFFFFF');
    expect(css).toContain('#1C1917');
    expect(css).toContain('#57534E');
    expect(css).toContain('#8B1E1E');
    expect(css).toContain('#C89B3C');
    expect(css).toContain('--font-plus-jakarta-sans');

    expect(layout).toContain('Plus_Jakarta_Sans');
    expect(layout).toContain('Rantau Tycoon: Kongsi 100 Hari');

    expect(page).toContain('ssr: false');
    expect(page).toContain('PhaserContainer');
  });

  it('runs a full 3-round Mode Demo Juri cycle from Lobby to Day-100 Sistem Mato Settlement', async () => {
    const fetchSpy = installMockFetch();

    const serviceWaves: ServiceCustomer[][] = [];
    const npcReactions: GameCommandMap['npc:react'][] = [];
    const phaseChanges: GameCommandMap['phase:change'][] = [];
    const etalaseUpdates: GameCommandMap['etalase:update'][] = [];

    const offStart = gameEventBus.on('service:start', ({ customers }) => {
      serviceWaves.push(customers);
    });
    const offReact = gameEventBus.on('npc:react', (payload) => {
      npcReactions.push(payload);
    });
    const offPhase = gameEventBus.on('phase:change', (payload) => {
      phaseChanges.push(payload);
    });
    const offEtalase = gameEventBus.on('etalase:update', (payload) => {
      etalaseUpdates.push(payload);
    });
    const renovationStarts: GameCommandMap['renovation:start'][] = [];
    let renovationEnds = 0;
    const sheetStates: boolean[] = [];
    const offRenoStart = gameEventBus.on('renovation:start', (payload) => {
      renovationStarts.push(payload);
    });
    const offRenoEnd = gameEventBus.on('renovation:end', () => {
      renovationEnds += 1;
    });
    const offRenoSheet = gameEventBus.on('renovation:sheet', ({ open }) => {
      sheetStates.push(open);
    });

    render(<HomePage />);

    // 1. Lobby -> Main -> pilih Mode Demo Juri (3 Babak), maksimal 2 klik
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    expect(screen.getByText(/Mode Demo Juri/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Mode Demo Juri/i }));

    // Jalankan 3 babak penuh hingga Hari ke-100 (jeda babak langsung ke Fase Pagi; dekor lewat Lobby)
    let decorVisits = 0;
    for (let roundNum = 1; roundNum <= 3; roundNum += 1) {
      expect(screen.queryByRole('region', { name: /Tata & Dekor Lapau/i })).toBeNull();

      // Fase Pagi terbuka langsung
      await screen.findByText(/Pasar Pagi & Takar Masak Harian/i);
      const openLapauBtn = screen.getByRole('button', { name: /Buka Lapau!/i });
      expect((openLapauBtn as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(openLapauBtn);

      // Phaser menerima service:start untuk babak ini
      await waitFor(() => {
        expect(serviceWaves.length).toBeGreaterThanOrEqual(roundNum);
      });

      // Pada Babak 2, uji buka "Tata & Dekor Lapau" lewat Lobby
      if (roundNum === 2) {
        fireEvent.click(screen.getByRole('button', { name: /Kembali ke layar judul/i }));
        const decorBtn = await screen.findByRole('button', { name: /Tata & Dekor Lapau/i });
        expect((decorBtn as HTMLButtonElement).disabled).toBe(false);
        fireEvent.click(decorBtn);

        await screen.findByRole('region', { name: /Tata & Dekor Lapau/i });
        decorVisits += 1;
        expect(renovationStarts.at(-1)).toMatchObject({ title: 'TATA & DEKOR LAPAU' });

        const cashBefore = useGameStore.getState().cash;
        act(() => gameEventBus.emit('renovation:interact', { upgradeId: 'meja_kursi' }));
        const sheet = await screen.findByRole('dialog', { name: /Meja & Kursi Tambahan/i });
        expect(sheetStates.at(-1)).toBe(true);
        fireEvent.click(within(sheet).getByRole('button', { name: /^Beli/i }));
        expect(useGameStore.getState().cash).toBe(cashBefore - 4_000_000);
        expect(useGameStore.getState().ownedUpgrades).toEqual({ meja_kursi: 1 });
        expect(sheet.textContent).toContain('Lv 1/3');

        // Ganti tampilan ke Asli (Lv 0) lalu kembali ke Lv 1 — bonus tetap Lv 1
        fireEvent.click(within(sheet).getByRole('button', { name: /^Asli$/i }));
        expect(useGameStore.getState().equippedUpgrades.meja_kursi).toBe(0);
        expect(useGameStore.getState().ownedUpgrades.meja_kursi).toBe(1);
        fireEvent.click(within(sheet).getByRole('button', { name: /^Lv 1$/i }));
        expect(useGameStore.getState().equippedUpgrades.meja_kursi).toBe(1);

        // Lanjut Main langsung kembali ke Fase Siang Babak 2
        fireEvent.click(screen.getByRole('button', { name: /Lanjut Main/i }));
        expect(renovationEnds).toBe(1);
        expect(screen.queryByRole('region', { name: /Tata & Dekor Lapau/i })).toBeNull();
      }

      const wave = serviceWaves[serviceWaves.length - 1];
      const specials = wave.filter((c) => c.isSpecial);
      expect(specials.length).toBe(2);

      // Sebelum service:complete, tombol lanjut ke Fase Sore masih nonaktif
      const nextEveningBtn = screen.getByRole('button', { name: /Melayani Pelanggan/i });
      expect((nextEveningBtn as HTMLButtonElement).disabled).toBe(true);

      // Pada Babak 1, uji dialog AI Kato Nan Ampek melalui Signal customer:select
      if (roundNum === 1) {
        const firstSpecial = specials[0];
        act(() => {
          gameEventBus.emit('customer:select', {
            customerId: firstSpecial.id,
            archetype: firstSpecial.archetype,
            dishId: firstSpecial.dishId,
            scenarioId: firstSpecial.scenarioId,
          });
        });

        await screen.findByText(/Dialog AI · Kato Nan Ampek/i);
        fireEvent.click(screen.getByRole('button', { name: /Kato Mandaki/i }));
        fireEvent.change(screen.getByLabelText(/Ketik Balasanmu/i), {
          target: {
            value:
              'Salamaik siang, Datuak. Rendang malambangkan ampek unsur adat Minangkabau.',
          },
        });
        fireEvent.click(screen.getByRole('button', { name: /Kirim Balasan/i }));

        await screen.findByText(/Kato Tepat/i);
        expect(screen.getByText(/Kartu Buku Tambo Baru Terbuka!/i)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Lanjutkan Layanan/i }));

        await waitFor(() => {
          expect(npcReactions.length).toBe(1);
        });
        expect(npcReactions[0]).toMatchObject({
          customerId: firstSpecial.id,
          mood: 'happy',
          cashDelta: 100_000,
          repDelta: 8,
        });
      }

      // Phaser selesai melayani antrean -> aktifkan tombol Lanjut ke Fase Sore
      act(() => {
        gameEventBus.emit('service:complete', {});
      });
      const proceedBtn = await screen.findByRole('button', {
        name: /Lanjut ke Fase Sore/i,
      });
      expect((proceedBtn as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(proceedBtn);

      // Fase Sore: Event AI (uji badge Mode Cadangan karena isFallback: true)
      await screen.findByText(/Ajo Rian Memohon Panjar Kuliah Adik/i);
      expect(screen.getByText(/Mode Cadangan/i)).toBeTruthy();

      fireEvent.click(
        screen.getByRole('button', { name: /Setujui panjar Rp 500\.000/i }),
      );
      const confirmLabel =
        roundNum === 3
          ? /Menuju Tutup Buku Hari ke-100/i
          : /Lanjut ke Babak Berikutnya/i;
      fireEvent.click(await screen.findByRole('button', { name: confirmLabel }));
    }

    // Klimaks: Papan Tutup Buku Hari ke-100 & AI Mentor Mamak
    await screen.findByText(/Papan Tutup Buku 100 Hari & Bagi Hasil Sistem Mato/i);
    await screen.findByText(/Saudagar Tangguh/i);
    expect(
      screen.getByText(/Dima bumi dipijak, di sinan langik dijunjuang/i),
    ).toBeTruthy();

    // Verifikasi Hari ke-100 tepat & rentang Nilai 1 Mato realistis
    const finalState = useGameStore.getState();
    expect(finalState.day).toBe(100);
    expect(finalState.phase).toBe('settlement');
    expect(finalState.settlement).not.toBeNull();
    expect(finalState.settlement!.valuePerMato).toBeGreaterThanOrEqual(1_000_000);
    expect(finalState.settlement!.valuePerMato).toBeLessThanOrEqual(5_000_000);

    // Pembelian lewat Tata & Dekor Lapau tercermin di Tutup Buku
    expect(decorVisits).toBe(1);
    expect(renovationStarts).toHaveLength(1);
    expect(finalState.settlement!.totalUpgradeCost).toBe(4_000_000);
    expect(finalState.settlement!.grossProfit).toBe(
      finalState.totalSalesRevenue -
        finalState.totalIngredientCost -
        finalState.totalFixedOpsCost +
        finalState.totalOtherNetRp -
        4_000_000,
    );
    expect(screen.getByText(/Biaya Investasi Usaha/i).parentElement?.textContent).toContain('Rp 4.000.000');

    // Cek seluruh 4 arketipe Kato Nan Ampek muncul di Mode Demo 3 babak
    const seenArchetypes = new Set(
      serviceWaves.flat().filter((c) => c.isSpecial).map((c) => c.archetype),
    );
    expect(seenArchetypes.has('datuak')).toBe(true);
    expect(seenArchetypes.has('mahasiswa')).toBe(true);
    expect(seenArchetypes.has('adik_pelajar')).toBe(true);
    expect(seenArchetypes.has('sumando')).toBe(true);

    // Uji toggle rasio 50:50 -> 55:45
    fireEvent.click(screen.getByRole('button', { name: '55:45' }));
    expect(useGameStore.getState().ownerSharePct).toBe(55);

    // Uji buka Buku Tambo dari SettlementModal & tampilkan kartu terbuka
    fireEvent.click(screen.getByRole('button', { name: /Buku Tambo \(/i }));
    await screen.findByRole('heading', { name: 'Buku Tambo Literasi' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    // Uji tombol Main Lagi kembali ke Lobby dengan Rekor 1 Mato tersimpan
    fireEvent.click(screen.getByRole('button', { name: /Main Lagi/i }));
    await screen.findByText(/Rekor 1 Mato:/i);

    // Verifikasi EventBus & endpoint AI benar-benar dipanggil
    expect(etalaseUpdates.length).toBeGreaterThanOrEqual(3);
    expect(phaseChanges.some((p) => p.phase === 'noon')).toBe(true);
    expect(phaseChanges.some((p) => p.phase === 'evening')).toBe(true);
    expect(phaseChanges.some((p) => p.phase === 'settlement')).toBe(true);
    expect(fetchSpy).toHaveBeenCalled();

    offStart();
    offReact();
    offPhase();
    offEtalase();
    offRenoStart();
    offRenoEnd();
    offRenoSheet();
  });

  it('recovers cleanly from corrupted localStorage and supports Return to Title + Continue Game mid-noon', async () => {
    window.localStorage.setItem(STORAGE_KEY, '{corrupted json');

    const serviceWaves: ServiceCustomer[][] = [];
    const offStart = gameEventBus.on('service:start', ({ customers }) => {
      serviceWaves.push(customers);
    });

    render(<HomePage />);

    // Tidak crash, tombol Lanjutkan Permainan belum muncul di sub-menu Main
    fireEvent.click(await screen.findByRole('button', { name: /^Main$/i }));
    await screen.findByText(/Mode Demo Juri/i);
    expect(screen.queryByRole('button', { name: /Lanjutkan Permainan/i })).toBeNull();

    // Mulai Mode Penuh -> masuk Fase Siang agar TopHud interaktif tanpa modal menutupi
    fireEvent.click(screen.getByRole('button', { name: /Mode Penuh/i }));
    await screen.findByText(/Pasar Pagi & Takar Masak Harian/i);
    fireEvent.click(screen.getByRole('button', { name: /Buka Lapau!/i }));
    await waitFor(() => {
      expect(serviceWaves.length).toBe(1);
    });

    // Klik Home di TopHud (saat Fase Siang) -> kembali ke Lobby tanpa hapus save
    const homeBtn = screen.getByRole('button', { name: /Kembali ke layar judul/i });
    fireEvent.click(homeBtn);
    fireEvent.click(await screen.findByRole('button', { name: /^Main$/i }));

    // Tombol Lanjutkan Permainan muncul dan memuat ulang progres Mode Penuh di Fase Siang
    const continueBtn = await screen.findByRole('button', {
      name: /Lanjutkan Permainan/i,
    });
    expect(continueBtn.textContent).toContain('Mode Penuh');
    fireEvent.click(continueBtn);

    // Saat resume langsung ke Fase Siang, service:start dipancarkan ulang setelah scene:ready
    await waitFor(() => {
      expect(serviceWaves.length).toBe(2);
    });
    expect(screen.getByText(/Dialog Spesial:/i)).toBeTruthy();

    offStart();
  });

  it('prefetches dynamic AI dialogue openings on Buka Lapau, forwards dynamic openingLine, and shows Tersinggung / Marah on upset mood', async () => {
    const fetchSpy = installMockFetch({ upsetDialogue: true });
    const serviceWaves: ServiceCustomer[][] = [];
    const offStart = gameEventBus.on('service:start', ({ customers }) => {
      serviceWaves.push(customers);
    });

    render(<HomePage />);

    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mode Demo Juri/i }));
    await screen.findByText(/Pasar Pagi & Takar Masak Harian/i);
    fireEvent.click(screen.getByRole('button', { name: /Buka Lapau!/i }));

    await waitFor(() => {
      expect(serviceWaves.length).toBe(1);
    });

    // Prefetch batch POST /api/ai/dialogue-opening otomatis dipanggil begitu masuk Fase Siang
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([url]) => String(url).includes('/api/ai/dialogue-opening')),
      ).toBe(true);
    });

    const firstSpecial = serviceWaves[0].find((c) => c.isSpecial)!;
    act(() => {
      gameEventBus.emit('customer:select', {
        customerId: firstSpecial.id,
        archetype: firstSpecial.archetype,
        dishId: firstSpecial.dishId,
        scenarioId: firstSpecial.scenarioId,
      });
    });

    // Modal menampilkan sapaan AI dinamis (bukan statis) dan quickReplies dinamis
    await screen.findByText(/\[AI Dinamis Babak 1\]/i);
    expect(screen.getByText(/Balasan santun AI #1/i)).toBeTruthy();

    // Ketik balasan kasar dengan tombol Mandata -> terima evaluasi upset & tampil badge Tersinggung / Marah
    fireEvent.click(screen.getByRole('button', { name: /Kato Mandata/i }));
    fireEvent.change(screen.getByLabelText(/Ketik Balasanmu/i), {
      target: { value: 'Ah ribet amat pak, bodo amat!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Kirim Balasan/i }));

    await screen.findByText(/Tersinggung \/ Marah/i);
    expect(screen.getByText(/Kato Keliru/i)).toBeTruthy();

    // Pastikan openingLine dinamis diteruskan ke POST /api/ai/dialogue
    const dialogueCall = fetchSpy.mock.calls.find(
      ([url]) => String(url).endsWith('/api/ai/dialogue'),
    );
    expect(dialogueCall).toBeDefined();
    const sentPayload = JSON.parse(String(dialogueCall?.[1]?.body ?? '{}'));
    expect(sentPayload.openingLine).toContain('[AI Dinamis Babak 1]');

    offStart();
  });

  it('plays the Pulang ka Lapau intro when entering from the lobby (full first, then short) and can be skipped', async () => {
    useSettingsStore.getState().setIntroMode('penuh');
    render(<HomePage />);

    fireEvent.click(await screen.findByRole('button', { name: /^Main$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mode Demo Juri/i }));

    const intro = await screen.findByRole('dialog', { name: /Intro Pulang ka Lapau/i });
    expect(intro.getAttribute('data-variant')).toBe('penuh');
    expect(window.sessionStorage.getItem('rantau-intro-seen')).toBe('1');
    // Game (kanvas Lapau) sudah dirender di belakang intro; modal Fase Pagi menunggu intro selesai
    expect(screen.getByLabelText(/Kanvas Lapau Rumah Makan Padang/i)).toBeTruthy();
    expect(screen.queryByText(/Pasar Pagi & Takar Masak Harian/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Lewati/i }));
    expect(screen.queryByRole('dialog', { name: /Intro Pulang ka Lapau/i })).toBeNull();
    expect(await screen.findByText(/Pasar Pagi & Takar Masak Harian/i)).toBeTruthy();

    // Buka ulang game (save & sesi browser sama) lalu Lanjutkan -> versi singkat
    cleanup();
    render(<HomePage />);
    fireEvent.click(await screen.findByRole('button', { name: /^Main$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Lanjutkan Permainan/i }));
    const shortIntro = await screen.findByRole('dialog', { name: /Intro Pulang ka Lapau/i });
    expect(shortIntro.getAttribute('data-variant')).toBe('singkat');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Intro Pulang ka Lapau/i })).toBeNull();
  });

  it('scales Phaser customer wave and Buah Bibir UI from AI reputationAssessment (sepi on low rep vs ramai on high rep)', async () => {
    installMockFetch();
    const serviceWaves: ServiceCustomer[][] = [];
    const offStart = gameEventBus.on('service:start', ({ customers }) => {
      serviceWaves.push(customers);
    });

    // 1. Skenario reputasi buruk (20) -> sepi (1 pelanggan biasa)
    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mode Demo Juri/i }));
    await screen.findByText(/Pasar Pagi & Takar Masak Harian/i);
    act(() => {
      useGameStore.setState({ reputation: 20, crowdMultiplier: 1 });
    });
    fireEvent.click(screen.getByRole('button', { name: /Buka Lapau!/i }));

    await waitFor(() => {
      expect(serviceWaves.length).toBe(1);
    });
    const lowRegulars = serviceWaves[0].filter((c) => !c.isSpecial);
    expect(lowRegulars).toHaveLength(1);
    expect(screen.getByTestId('reputation-traffic-banner').textContent).toMatch(/Sepi/i);
    expect(screen.getByTestId('reputation-traffic-banner').textContent).toContain('-18%');

    act(() => {
      gameEventBus.emit('service:complete', {});
    });
    const lowProceed = await screen.findByRole('button', { name: /Lanjut ke Fase Sore/i });
    fireEvent.click(lowProceed);
    await screen.findByText(/Ajo Rian Memohon Panjar Kuliah Adik/i);
    const lowSales = useGameStore.getState().roundHistory[0].totalSalesRevenue;

    cleanup();
    serviceWaves.length = 0;
    useGameStore.getState().resetGame();
    gameEventBus.clearLastPayloads();

    // 2. Skenario reputasi bagus (85) -> ramai (6 pelanggan biasa) & omzet jauh lebih tinggi
    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mode Demo Juri/i }));
    await screen.findByText(/Pasar Pagi & Takar Masak Harian/i);
    act(() => {
      useGameStore.setState({ reputation: 85, crowdMultiplier: 1 });
    });
    fireEvent.click(screen.getByRole('button', { name: /Buka Lapau!/i }));

    await waitFor(() => {
      expect(serviceWaves.length).toBe(1);
    });
    const highRegulars = serviceWaves[0].filter((c) => !c.isSpecial);
    expect(highRegulars).toHaveLength(6);
    expect(screen.getByTestId('reputation-traffic-banner').textContent).toMatch(/Ramai/i);
    expect(screen.getByTestId('reputation-traffic-banner').textContent).toContain('+18%');

    act(() => {
      gameEventBus.emit('service:complete', {});
    });
    const highProceed = await screen.findByRole('button', { name: /Lanjut ke Fase Sore/i });
    fireEvent.click(highProceed);
    await screen.findByText(/Ajo Rian Memohon Panjar Kuliah Adik/i);
    const highSales = useGameStore.getState().roundHistory[0].totalSalesRevenue;

    expect(highSales).toBeGreaterThan(lowSales);
    offStart();
  });
});
