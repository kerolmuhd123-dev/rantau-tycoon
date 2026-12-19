import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { getKatoVisual, getReaction, getTypingDelayMs } from '@/components/phases/dialogue/dialogue-view';
import { TypewriterText } from '@/components/phases/dialogue/TypewriterText';
import { KatoCard } from '@/components/phases/dialogue/KatoCard';
import { ReactionBurst } from '@/components/phases/dialogue/ReactionBurst';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('dialogue-view helpers (display only)', () => {
  it('maps each Kato Nan Ampek to its speech direction', () => {
    expect(getKatoVisual('mandaki').direction).toBe('naik');
    expect(getKatoVisual('mandata').direction).toBe('datar');
    expect(getKatoVisual('manurun').direction).toBe('turun');
    expect(getKatoVisual('malereang').direction).toBe('miring');
    expect(getKatoVisual('mandaki').target.length).toBeGreaterThan(0);
  });

  it('getReaction: coins scale with the tip, none when keliru or no tip', () => {
    expect(getReaction('tepat', 150_000).coins).toBe(5);
    expect(getReaction('tepat', 30_000).coins).toBe(1);
    expect(getReaction('tepat', 0).coins).toBe(0);
    expect(getReaction('keliru', 0)).toMatchObject({ coins: 0, tone: 'bad' });
    expect(getReaction('kurang_tepat', 0).tone).toBe('mid');
    expect(getReaction('tepat', 50_000).tone).toBe('good');
  });

  it('getTypingDelayMs follows the animation speed and turns off for reduced motion', () => {
    expect(getTypingDelayMs('normal', false)).toBeGreaterThan(getTypingDelayMs('cepat', false));
    expect(getTypingDelayMs('normal', true)).toBe(0);
  });
});

describe('TypewriterText', () => {
  it('keeps the full text accessible, types it out over time, and skips on click', () => {
    vi.useFakeTimers();
    const text = 'Elok bana tutur anak mudo ko.';
    render(<TypewriterText text={text} delayMs={20} />);
    const el = screen.getByTestId('typewriter');
    expect(screen.getByText(text)).toBeTruthy(); // sr-only full text
    expect(el.getAttribute('data-done')).toBe('false');
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(el.getAttribute('data-done')).toBe('false');
    fireEvent.click(el);
    expect(el.getAttribute('data-done')).toBe('true');
    expect(screen.getByTestId('typewriter-visible').textContent).toBe(text);
  });

  it('shows everything at once when delay is 0', () => {
    render(<TypewriterText text="Salamaik datang." delayMs={0} />);
    expect(screen.getByTestId('typewriter').getAttribute('data-done')).toBe('true');
  });
});

describe('KatoCard', () => {
  it('keeps the button name "Kato Mandaki", shows direction and target, and reports selection', () => {
    const onSelect = vi.fn();
    render(
      <KatoCard
        style="mandaki"
        label="Kato Mandaki"
        description="Hormat ke yang lebih tua / dituakan"
        selected={false}
        disabled={false}
        onSelect={onSelect}
      />,
    );
    const btn = screen.getByRole('button', { name: /Kato Mandaki/i });
    expect(btn.getAttribute('data-direction')).toBe('naik');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(btn);
    expect(onSelect).toHaveBeenCalledWith('mandaki');
  });
});

describe('ReactionBurst', () => {
  it('celebrates a correct answer with coins', () => {
    render(<ReactionBurst grade="tepat" tipRp={90_000} />);
    const burst = screen.getByTestId('reaction-burst');
    expect(burst.getAttribute('data-tone')).toBe('good');
    expect(screen.getAllByTestId('reaction-coin')).toHaveLength(3);
  });

  it('shows a frown and no coins when keliru', () => {
    render(<ReactionBurst grade="keliru" tipRp={0} />);
    expect(screen.getByTestId('reaction-burst').getAttribute('data-tone')).toBe('bad');
    expect(screen.queryAllByTestId('reaction-coin')).toHaveLength(0);
  });
});
