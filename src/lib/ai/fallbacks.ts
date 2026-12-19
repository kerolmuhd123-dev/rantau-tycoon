/**
 * Circuit-breaker fallbacks — dipakai saat Gemini gagal (kunci kosong, 429/5xx,
 * timeout 10 detik, JSON rusak, atau keluaran di luar skema).
 *
 * Semua keluaran deterministik, kontekstual, lolos skema Zod, dan bertanda
 * `isFallback: true` (UI menampilkan badge "Mode Cadangan").
 */
import scenariosData from '../../../data/scenarios.json';
import {
  ARCHETYPE_LABELS,
  DISHES,
  INGREDIENTS,
  KATO_LABELS,
} from '@/lib/constants';
import {
  dialogueOpeningResponseSchema,
  dialogueResponseSchema,
  eventResponseSchema,
  evaluateResponseSchema,
  reputationAssessmentSchema,
} from '@/lib/schemas';
import {
  getBaselineRegularCustomerCount,
  getBaselineReputationDemandImpactPct,
  getReputationTrafficLevel,
} from '@/lib/game-engine';
import type {
  CustomerArchetype,
  DialogueOpeningCustomerInput,
  DialogueOpeningRequest,
  DialogueOpeningResponse,
  DialogueRequest,
  DialogueResponse,
  EmployeeSummary,
  EvaluateRequest,
  EvaluateResponse,
  EventChoice,
  EventRequest,
  EventResponse,
  GeneratedDialogueOpening,
  KatoStyle,
  LoreId,
  ReputationAssessment,
} from '@/lib/types';

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

// ---------------------------------------------------------------------------
// Dialogue
// ---------------------------------------------------------------------------
const KATO_LORE: Record<KatoStyle, LoreId> = {
  mandaki: 'lore-mandaki',
  mandata: 'lore-mandata',
  manurun: 'lore-manurun',
  malereang: 'lore-malereang',
};

const KATO_LESSON: Record<KatoStyle, string> = {
  mandaki: 'Kato Mandaki dipakai kepada yang lebih tua atau dituakan: tutur hormat, halus, dan memakai sapaan kehormatan.',
  mandata: 'Kato Mandata dipakai kepada teman sebaya: akrab dan setara, tetapi tetap sopan.',
  manurun: 'Kato Manurun dipakai kepada yang lebih muda: lembut, ramah, dan membimbing.',
  malereang: 'Kato Malereang dipakai kepada orang yang disegani atau dalam situasi sensitif: diplomatis dan berkias agar tidak menyinggung.',
};

const NPC_REPLY: Record<CustomerArchetype, { good: string; meh: string; upset: string }> = {
  datuak: {
    good: 'Elok bana tutur anak mudo ko. Raso randangnyo pun samo eloknyo jo budi bahasonyo.',
    meh: 'Hmm, niat baiak lah tampak, Nak. Tapi ka urang tuo, caro mangecek tu paralu labiah halus.',
    upset: 'Astagfirullah, Nak! Baa kok kasa bana caro mangecek ka urang tuo? Hilang bana raso jo pareso di lapau ko — ambo indak jadi balanjo lamo-lamo di siko!',
  },
  mahasiswa: {
    good: 'Mantap bana, Da! Raso cando di kampuang. Bisuak ambo bawo kawan-kawan ciek kos ka siko.',
    meh: 'Eh, santai se lah, Da. Kito kan sabaya, indak paralu bana kaku-kaku bitu.',
    upset: 'Onde mande, santai se lah, Da! Baa kok mangecek kasa jo ketus bana bitu? Ambo datang elok-elok nio makan, jadi hilang salero ko!',
  },
  adik_pelajar: {
    good: 'Wah, tarimo kasih banyak, Uda! Ambo jadi tau caritonyo. Tugas sakola ambo pasti rancak.',
    meh: 'Ambo agak takuik batanyo lai, Uda... tapi tarimo kasih lah manjawab.',
    upset: 'Maaf, Uda... ambo cuma batanyo elok-elok, baa kok dibantak jo diremehan bitu? Jadi sadiah jo takuik ambo makan di siko lai.',
  },
  sumando: {
    good: 'Pandai bana Uda mamiliah kato. Raso hati ko jadi sanang, indak ado nan tasingguang.',
    meh: 'Baiklah, Uda... tapi kato-kato nan langsuang bitu agak taraso di hati, yo.',
    upset: 'Sungguah tasabuik di hati mandanga kato nan kasa bitu ka tamu. Raso jo pareso lah indak tajago lai di siko — eloklah kami pamit sajo.',
  },
};

export const UPSET_NPC_REPLY: Record<CustomerArchetype, string> = {
  datuak: NPC_REPLY.datuak.upset,
  mahasiswa: NPC_REPLY.mahasiswa.upset,
  adik_pelajar: NPC_REPLY.adik_pelajar.upset,
  sumando: NPC_REPLY.sumando.upset,
};

/**
 * Deteksi deterministik untuk balasan pemain yang jelas kasar, ketus,
 * meremehkan, mengusir, atau asal-asalan (dipakai di guard & fallback).
 */
const DISRESPECTFUL_PATTERNS: readonly RegExp[] = [
  // Umpatan / makian Indonesia, Minang, dan Inggris
  /\b(bodoh|bego|goblok|goblog|gblk|bgo|tolol|idiot|sinting|gila|stres|bangsat|bgst|anjing|anjir|anjg|ajg|anjiang|asu|babi|baruak|pantek|pante|kalera|cindua|kanciang|bangke|bacot|bacod|bacotan|brengsek|kampungan|norak|sampah|sialan|jijik|tai|kontol|kontl|memek|mmk|bajingan|lonte|jancok|jancuk|cok|ngentot|ngewe|fuck|shit|bitch|stupid)\b/i,
  // Sikap meremehkan / tidak peduli / ketus
  /\b(kurang ajar|bodo amat|masa bodo|bomat|peduli amat|emang gue pikirin|gak peduli|ga peduli|nggak peduli|tidak peduli|tak peduli|gak penting|ga penting|nggak penting|tidak penting|bukan urusan|urus sendiri|urus urusan sendiri)\b/i,
  // Mengusir / membentak / menyuruh diam
  /\b(pergi sana|pergi aja|keluar sana|minggir|minggat|cabut sana|shut up|get out|diam aja|diem aja|diam lah|diem lah|diam lu|diam lo|diem lu|diem lo|tutup mulut|bacot lu|lu siapa|siapa lo|siapa lu|terserah lo|terserah lu|terserah bapak|terserah ibu|terserah kamu|terserah deh)\b/i,
  // Menolak / memotong pembicaraan pelanggan secara kasar
  /\b(jangan cerewet|cerewet|bawel|berisik|ribet|sok tau|sok tahu|sok bijak|sok pintar|sok pinter|sok suci|sok alim|jangan sok|tua bangka|jangan banyak tanya|jangan banyak omong|banyak omong|banyakan ngomong|banyak bacot|ga usah nanya|gak usah nanya|nggak usah nanya|ga usah banyak|gak usah banyak|nggak usah banyak|ga usah protes|gak usah protes|nggak usah protes|ngapain nanya|kepo|nyebelin|rese)\b/i,
  // Melayani setengah hati / menyuruh makan cepat / menghina
  /\b(males|malas layan|malas cerita|ogah|gamau|bikin repot|ceroboh banget|cepetan makan|cepat makan|makan aja|makan se lah|beli aja lah|lama banget|lama amat|lama kali|gak enak|ga enak|nggak enak|tidak enak|jelek banget|pelit|miskin|kere)\b/i,
  // Seruan kasar
  /\b(woy|woi|hoi|paja)\b/i,
];

/** Sapaan/pronomina terlalu santai/kasar bila ditujukan kepada tokoh dituakan atau disegani. */
const ELDER_DISRESPECT_PATTERNS: readonly RegExp[] = [
  /\b(lu|lo|loe|elo|gue|gua|gw|bro|bos|boss|oom|om|cuy|bray|gan|ang|waang|kau|kakek tua)\b/i,
];

const DISMISSIVE_ONLY_PATTERN = /^(gatau|ga tau|gak tau|nggak tau|ntah|entah|entahlah|terserah|bodo|males|malas|ogah|gamau|diam|diem|apalah|apaan|apa sih|hah|heh|meh|zzz|hmm+|\.+)$/i;

export function isDisrespectfulMessage(
  message: string,
  archetype?: CustomerArchetype,
): boolean {
  const normalized = message.trim().replace(/\s+/g, ' ');
  const alnumCount = normalized.replace(/[^a-z0-9]/gi, '').length;
  if (alnumCount < 3) return true;
  if (DISMISSIVE_ONLY_PATTERN.test(normalized)) return true;
  if (DISRESPECTFUL_PATTERNS.some((pattern) => pattern.test(normalized))) return true;
  if (
    (archetype === 'datuak' || archetype === 'sumando') &&
    ELDER_DISRESPECT_PATTERNS.some((pattern) => pattern.test(normalized))
  ) {
    return true;
  }
  return false;
}

export function buildDialogueFallback(req: DialogueRequest): DialogueResponse {
  const rude = isDisrespectfulMessage(req.playerMessage, req.customerArchetype);
  if (rude) {
    return dialogueResponseSchema.parse({
      isFallback: true,
      npcReply: UPSET_NPC_REPLY[req.customerArchetype],
      katoGrade: 'keliru',
      culturalScore: 15,
      mood: 'upset',
      reputationDelta: -7,
      bonusTipRp: 0,
      learningNote: `Isi balasan terdengar tidak sopan atau meremehkan pelanggan. ${KATO_LESSON[req.expectedKatoStyle]}`,
      unlockLoreId: null,
    });
  }

  const match = req.chosenKatoStyle === req.expectedKatoStyle;
  const unlocked = new Set<LoreId>(req.unlockedLoreIds);
  const katoLore = KATO_LORE[req.expectedKatoStyle];

  const unlockLoreId: LoreId | null = match
    ? unlocked.has(req.targetLoreId)
      ? null
      : req.targetLoreId
    : unlocked.has(katoLore)
      ? null
      : katoLore;

  return dialogueResponseSchema.parse({
    isFallback: true,
    npcReply: match ? NPC_REPLY[req.customerArchetype].good : NPC_REPLY[req.customerArchetype].meh,
    katoGrade: match ? 'tepat' : 'kurang_tepat',
    culturalScore: match ? 75 : 45,
    mood: match ? 'happy' : 'neutral',
    reputationDelta: match ? 6 : 0,
    bonusTipRp: match ? 50_000 : 0,
    learningNote: match
      ? `Tepat! ${KATO_LESSON[req.expectedKatoStyle]}`
      : `${ARCHETYPE_LABELS[req.customerArchetype]} sebaiknya disapa dengan ${KATO_LABELS[req.expectedKatoStyle]}. ${KATO_LESSON[req.expectedKatoStyle]}`,
    unlockLoreId,
  });
}

// ---------------------------------------------------------------------------
// Dialogue Opening (Batch Fallback dari data/scenarios.json)
// ---------------------------------------------------------------------------
export function buildSingleOpeningFallback(
  customer: DialogueOpeningCustomerInput,
): GeneratedDialogueOpening {
  const matched =
    scenariosData.find((s) => s.id === customer.fallbackScenarioId) ??
    scenariosData.find((s) => s.archetype === customer.archetype) ??
    scenariosData[0];

  return {
    customerId: customer.customerId,
    openingLine: matched.openingLine,
    contextHint: matched.contextHint,
    quickReplies: [
      matched.quickReplies[0],
      matched.quickReplies[1],
      matched.quickReplies[2],
    ],
    topicTag: matched.id,
  };
}

export function buildReputationAssessmentFallback(
  req: Pick<DialogueOpeningRequest, 'reputation' | 'teamMorale' | 'crowdMultiplier'>,
): ReputationAssessment {
  const trafficLevel = getReputationTrafficLevel(req.reputation);
  const regularCustomerCount = getBaselineRegularCustomerCount(req.reputation);
  const demandImpactPct = getBaselineReputationDemandImpactPct(req.reputation);

  if (trafficLevel === 'sepi') {
    return reputationAssessmentSchema.parse({
      trafficLevel,
      demandImpactPct,
      regularCustomerCount,
      wordOfMouth:
        req.reputation < 20
          ? 'Kaba buruak lah taseba di pasa; banyak urang ragu singgah sahinggo lapau makin langang.'
          : 'Mulai tadanga kaba kurang elok dari pelanggan; lapau agak langang hari ko.',
      reason:
        'Reputasi lapau sedang rendah (< 35), sehingga pelanggan yang datang berkurang dan permintaan turun.',
    });
  }

  if (trafficLevel === 'ramai') {
    return reputationAssessmentSchema.parse({
      trafficLevel,
      demandImpactPct,
      regularCustomerCount,
      wordOfMouth:
        req.reputation >= 85
          ? 'Namo lapau ko jadi buah bibia di pasa! Urang rantau babondong-bondong datang mancari randang.'
          : 'Kaba elok soal raso jo budi bahaso di lapau ko lah taseba; makin rami urang singgah.',
      reason:
        'Reputasi lapau sangat bagus (≥ 70), menarik lebih banyak pelanggan datang dan menaikkan permintaan.',
    });
  }

  return reputationAssessmentSchema.parse({
    trafficLevel,
    demandImpactPct,
    regularCustomerCount,
    wordOfMouth: 'Lapau bajalan wajar, pelanggan tetap masih rami sacukuiknyo makan siang di siko.',
    reason: 'Reputasi lapau stabil; arus pelanggan yang datang berada pada tingkat normal.',
  });
}

export function buildDialogueOpeningFallback(
  req: DialogueOpeningRequest,
): DialogueOpeningResponse {
  return dialogueOpeningResponseSchema.parse({
    isFallback: true,
    reputationAssessment: buildReputationAssessmentFallback(req),
    openings: req.customers.map(buildSingleOpeningFallback),
  });
}

// ---------------------------------------------------------------------------
// Event
// ---------------------------------------------------------------------------
type EventDraft = Omit<EventResponse, 'isFallback' | 'choices'> & {
  choices: [EventChoice, EventChoice, EventChoice];
};

const choice = (
  id: string,
  label: string,
  katoHint: string,
  effects: EventChoice['effects'],
  outcomeText: string,
): EventChoice => ({ id, label, katoHint, effects, outcomeText });

const fx = (
  cashDelta: number,
  reputationDelta: number,
  moraleDelta: number,
  extra: Partial<EventChoice['effects']> = {},
): EventChoice['effects'] => ({ cashDelta, reputationDelta, moraleDelta, ...extra });

const pickPanjarEmployee = (employees: EmployeeSummary[]): EmployeeSummary =>
  employees.find((e) => e.id === 'rian') ?? employees[employees.length - 1];

const EVENT_BUILDERS = {
  pasar: (req: EventRequest): EventDraft => {
    const ing = INGREDIENTS[req.highestPriceIngredient];
    return {
      title: `Harga ${ing.name} Melonjak di Pasar Raya`,
      narrative: `Pagi ini harga ${ing.name.toLowerCase()} naik tajam karena pasokan dari darek tersendat. Uda Beni bertanya apakah resep perlu disesuaikan.`,
      culturalContext: 'Pedagang Minang dikenal lihai membaca pasar: "Alam takambang jadi guru" — menyesuaikan diri dengan keadaan tanpa mengorbankan kepercayaan pelanggan.',
      category: 'pasar',
      choices: [
        choice('opt-1', 'Tonjolkan lauk yang hemat bahan ini', 'Kato Mandata — jelaskan jujur ke pelanggan', fx(150_000, -1, 0, { unlockLoreId: req.highestPriceIngredient === 'cabai' ? 'lore-ayam-pop' : null }), 'Pelanggan memaklumi, belanja lebih hemat.'),
        choice('opt-2', 'Tetap beli bahan terbaik demi rasa', 'Kato Mandaki — jaga marwah resep warisan', fx(-400_000, 4, 2), 'Rasa terjaga, pelanggan setia makin percaya.'),
        choice('opt-3', 'Naikkan harga diam-diam', 'Bertentangan dengan Kato Malereang', fx(300_000, -6, -2), 'Untung sesaat, tetapi bisik-bisik pelanggan mulai terdengar.'),
      ],
    };
  },
  panjar: (req: EventRequest): EventDraft => {
    const emp = pickPanjarEmployee(req.employees);
    return {
      title: `${emp.name} Minta Panjar`,
      narrative: `Selepas layanan siang, ${emp.name} menghampiri dengan sungkan. Ada keperluan mendesak di kampung dan ia meminta uang muka bagi hasil.`,
      culturalContext: 'Dalam Sistem Mato, panjar adalah uang muka hak bagi hasil yang dicatat terbuka dan dipotong saat tutup buku Hari ke-100 — bukan biaya usaha.',
      category: 'karyawan',
      choices: [
        choice('opt-1', `Berikan panjar ${rp(500_000)} dengan catatan terbuka`, 'Kato Manurun — lembut & mendukung', fx(0, 2, 10, { panjarEmployeeId: emp.id, panjarAmount: 500_000, panjarReason: 'Keperluan mendesak di kampung', unlockLoreId: 'lore-panjar-rantau' }), `${emp.name} lega dan makin bersemangat bekerja.`),
        choice('opt-2', `Berikan separuh, ${rp(250_000)}`, 'Kato Mandata — tawarkan jalan tengah', fx(0, 0, 4, { panjarEmployeeId: emp.id, panjarAmount: 250_000, panjarReason: 'Panjar sebagian' }), 'Diterima dengan senyum tipis.'),
        choice('opt-3', 'Tolak dengan halus, kas sedang ketat', 'Kato Malereang — menolak tanpa menyinggung', fx(0, 0, -8), 'Suasana dapur menjadi agak dingin.'),
      ],
    };
  },
  lelah: (): EventDraft => ({
    title: 'Tim Kelelahan Setelah Siang Ramai',
    narrative: 'Antrean panjang membuat Uni Sari dan Ajo Rian kewalahan. Budi terlihat menguap sambil mencuci piring yang menumpuk.',
    culturalContext: 'Kongsi Sistem Mato berdiri di atas rasa memiliki bersama; "barek samo dipikua, ringan samo dijinjiang".',
    category: 'karyawan',
    choices: [
      choice('opt-1', 'Makan bersama & bonus kecil', 'Kato Manurun — perhatikan yang lebih muda', fx(-600_000, 1, 12), 'Semangat tim pulih, tawa kembali terdengar di dapur.'),
      choice('opt-2', 'Tutup setengah hari untuk istirahat', 'Kato Mandata — musyawarah bersama', fx(-300_000, -1, 7), 'Tim kembali segar walau omzet sedikit turun.'),
      choice('opt-3', 'Minta tim bertahan sampai babak berikutnya', 'Kurang sesuai Kato Manurun', fx(0, 0, -6), 'Tim menurut, tetapi raut lelah makin jelas.'),
    ],
  }),
  baralek: (): EventDraft => ({
    title: 'Pesanan Nasi Bungkus untuk Baralek',
    narrative: 'Keluarga perantau dari Pariaman memesan 150 bungkus nasi rendang untuk baralek (pesta pernikahan) akhir pekan ini.',
    culturalContext: 'Baralek adalah hajat adat yang mempererat silaturahmi urang awak di rantau; lapau yang dipercaya mengisi hidangan ikut terangkat namanya.',
    category: 'budaya',
    choices: [
      choice('opt-1', 'Terima dengan harga kawan', 'Kato Mandata — akrab sesama perantau', fx(900_000, 5, -4), 'Nama lapau harum di kalangan perantau.'),
      choice('opt-2', 'Terima dengan harga penuh', 'Kato Mandaki — hormati keluarga pemesan', fx(1_300_000, 1, -6), 'Untung besar, tim lembur sampai larut.'),
      choice('opt-3', 'Tolak halus karena dapur penuh', 'Kato Malereang — menolak dengan kias', fx(0, -2, 3), 'Keluarga pemesan memaklumi dengan sedikit kecewa.'),
    ],
  }),
  pedas: (): EventDraft => ({
    title: 'Tamu Sumando Mengeluh Gulai Terlalu Pedas',
    narrative: 'Seorang urang sumando yang datang bersama keluarga besan menyampaikan, dengan halus, bahwa gulainya terlalu pedas untuk anak-anak mereka.',
    culturalContext: 'Kato Malereang mengajarkan menjawab masukan dengan kias dan rendah hati agar hubungan kekerabatan tetap terjaga.',
    category: 'pelanggan',
    choices: [
      choice('opt-1', 'Minta maaf berkias & suguhkan teh talua', 'Kato Malereang — menjaga perasaan', fx(-50_000, 6, 0, { unlockLoreId: 'lore-malereang' }), 'Tamu tersenyum dan berjanji kembali.'),
      choice('opt-2', 'Ganti dengan Ayam Pop tanpa biaya', 'Kato Mandaki — utamakan tamu', fx(-100_000, 4, 0), 'Anak-anak makan dengan lahap.'),
      choice('opt-3', 'Jelaskan bahwa pedas itu ciri khas', 'Terlalu langsung untuk tamu sumando', fx(0, -6, 0), 'Suasana meja menjadi canggung.'),
    ],
  }),
  sisa: (req: EventRequest): EventDraft => {
    const dish = req.highestWasteDish ? DISHES[req.highestWasteDish].name : 'lauk';
    return {
      title: `Sisa ${dish} Menumpuk di Etalase`,
      narrative: `Menjelang tutup, masih banyak ${dish} yang belum terjual. Uni Sari bertanya akan diapakan.`,
      culturalContext: 'Adat Basandi Syarak, Syarak Basandi Kitabullah: rezeki yang berlebih lebih baik dibagi daripada terbuang.',
      category: 'budaya',
      choices: [
        choice('opt-1', 'Sedekahkan ke surau & anak yatim', 'Kato Manurun — berbagi dengan lembut', fx(0, 6, 3, { unlockLoreId: 'lore-zakat-abs' }), 'Doa jamaah surau mengiringi lapau.'),
        choice('opt-2', 'Jual murah ke pelanggan malam', 'Kato Mandata — tawarkan ke sesama perantau', fx(200_000, 1, 0), 'Sebagian modal kembali.'),
        choice('opt-3', 'Simpan untuk dijual besok', 'Mengabaikan mutu demi untung', fx(100_000, -5, -1), 'Pelanggan besok merasa rasanya kurang segar.'),
      ],
    };
  },
} satisfies Record<string, (req: EventRequest) => EventDraft>;

type EventKey = keyof typeof EVENT_BUILDERS;

export function buildEventFallback(req: EventRequest): EventResponse {
  const order: EventKey[] = [];
  if (req.teamMorale < 40) order.push('lelah', 'panjar');
  order.push('pasar', 'panjar', 'baralek', 'pedas');
  if (req.highestWasteDish) order.push('sisa');
  order.push('lelah');

  const unique = [...new Set(order)];
  const drafts = unique.map((key) => EVENT_BUILDERS[key](req));
  const past = new Set(req.pastEventThemes);
  const draft =
    drafts.find((d) => !past.has(d.title)) ?? drafts[Math.max(0, req.round - 1) % drafts.length];

  return eventResponseSchema.parse({ ...draft, isFallback: true });
}

// ---------------------------------------------------------------------------
// Evaluate
// ---------------------------------------------------------------------------
const PETATAH = {
  gigih: {
    minang: 'Indak ado rotan, aka pun jadi.',
    arti: 'Bila jalan utama tertutup, selalu ada cara lain asal mau berusaha.',
  },
  rantau: {
    minang: 'Dima bumi dipijak, di sinan langik dijunjuang.',
    arti: 'Di mana pun merantau, junjung tinggi adat dan kearifan setempat.',
  },
  hemat: {
    minang: 'Sadikik-sadikik, lamo-lamo manjadi bukik.',
    arti: 'Sedikit demi sedikit, lama-lama menjadi bukit; ketekunan dan hemat membuahkan hasil.',
  },
  kongsi: {
    minang: 'Barek samo dipikua, ringan samo dijinjiang.',
    arti: 'Berat sama dipikul, ringan sama dijinjing; keberhasilan kongsi milik bersama.',
  },
} as const;

const GAME_OVER_TEXT: Record<NonNullable<EvaluateRequest['gameOverReason']>, string> = {
  cash: 'kas lapau habis',
  reputation: 'kepercayaan pelanggan hilang',
  morale: 'semangat kongsi patah',
};

export function buildEvaluateFallback(req: EvaluateRequest): EvaluateResponse {
  const s = req.settlementSummary;
  const katoRatio = req.katoTotalCount > 0 ? req.katoCorrectCount / req.katoTotalCount : 0;

  const titleRank = req.isGameOver
    ? 'Perantau Pemula'
    : s.valuePerMato >= 2_000_000
      ? 'Saudagar Gadang'
      : s.valuePerMato >= 1_000_000
        ? 'Saudagar Tangguh'
        : s.netProfit > 0
          ? 'Saudagar Muda'
          : 'Perantau Pemula';

  const strengths: string[] = [];
  if (katoRatio >= 0.6 && req.katoTotalCount > 0) strengths.push(`Tutur Kato Nan Ampek terjaga (${req.katoCorrectCount}/${req.katoTotalCount} tepat)`);
  if (req.teamMorale >= 70) strengths.push(`Moral tim kongsi tetap tinggi (${req.teamMorale})`);
  if (s.netProfit > 0) strengths.push(`Lapau ditutup dengan laba bersih ${rp(s.netProfit)} setelah zakat ${rp(s.zakatAmount)}`);
  if (req.unlockedLoreCount >= 6) strengths.push(`Rajin belajar adat: ${req.unlockedLoreCount}/12 kartu Tambo terkumpul`);
  const fillerStrengths = ['Berani merantau dan membuka usaha sendiri', 'Mencatat setiap keputusan kongsi dengan terbuka'];
  while (strengths.length < 2) strengths.push(fillerStrengths[strengths.length]);

  const improvements: string[] = [];
  if (req.isGameOver && req.gameOverReason) improvements.push(`Jaga agar ${GAME_OVER_TEXT[req.gameOverReason]} tidak terulang: rencanakan porsi dan kas per babak`);
  if (req.totalFoodWastePortions > 30) improvements.push(`Tekan sisa lauk (${req.totalFoodWastePortions} porsi terbuang) dengan membaca ramalan keramaian`);
  if (katoRatio < 0.6) improvements.push('Latih lagi Kato Nan Ampek: sesuaikan tutur dengan siapa lawan bicara');
  if (req.unlockedLoreCount < 12) improvements.push(`Kumpulkan ${12 - req.unlockedLoreCount} kartu Tambo yang tersisa`);
  improvements.push('Jaga moral tim dengan musyawarah dan panjar yang transparan');

  const petatah = req.isGameOver
    ? PETATAH.gigih
    : req.totalFoodWastePortions > 30
      ? PETATAH.hemat
      : req.teamMorale >= 70
        ? PETATAH.kongsi
        : PETATAH.rantau;

  const mamakSpeech = req.isGameOver
    ? `Kongsi kito tahenti di hari ke-${req.finalDay} karena ${GAME_OVER_TEXT[req.gameOverReason ?? 'cash']}. Indak baa, Nak — urang rantau jatuah untuak tagak baliak. Pelajari catatan ko, lalu cubo marantau sakali lai.`
    : `Alhamdulillah, Nak, kongsi 100 hari ditutup jo laba kotor ${rp(s.grossProfit)}, zakat ${rp(s.zakatAmount)} lah ditunaikan, dan nilai 1 mato ${rp(s.valuePerMato)}. Jago tarus tutur jo kajujuran, karano itulah modal urang rantau nan sabananyo.`;

  return evaluateResponseSchema.parse({
    isFallback: true,
    titleRank,
    mamakSpeech,
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 2),
    petatahPetitih: petatah,
  });
}
