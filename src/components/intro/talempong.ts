/**
 * Bunyi "talempong" sintetis (Web Audio API, tanpa file audio): 3 nada pendek bergaung
 * dengan overtone tak-harmonis agar terdengar seperti gong kecil perunggu.
 * Aman dipanggil di lingkungan tanpa AudioContext (SSR/jsdom/diblokir) — tidak pernah throw.
 */

type AudioGlobal = { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };

const NOTES_HZ = [587.33, 783.99, 659.25]; // D5 – G5 – E5
const NOTE_GAP_S = 0.13;
const NOTE_LENGTH_S = 0.9;

export function playTalempong(volume: number): void {
  if (!(volume > 0) || typeof window === 'undefined') return;
  const w = globalThis as unknown as AudioGlobal;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return;

  try {
    const ctx = new Ctor();
    const peak = Math.min(1, volume / 100) * 0.22;
    let lastOsc: OscillatorNode | null = null;

    NOTES_HZ.forEach((freq, i) => {
      const t0 = ctx.currentTime + i * NOTE_GAP_S;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + NOTE_LENGTH_S);
      gain.connect(ctx.destination);

      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(freq, t0);
      body.connect(gain);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.value = 0.25;
      overtoneGain.connect(gain);
      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2.76, t0);
      overtone.connect(overtoneGain);

      body.start(t0);
      overtone.start(t0);
      body.stop(t0 + NOTE_LENGTH_S + 0.05);
      overtone.stop(t0 + NOTE_LENGTH_S + 0.05);
      lastOsc = body;
    });

    const finalOsc = lastOsc as OscillatorNode | null;
    if (finalOsc) {
      finalOsc.onended = () => {
        void ctx.close().catch(() => undefined);
      };
    }
  } catch {
    // AudioContext diblokir / tidak didukung: intro tetap berjalan tanpa bunyi.
  }
}
