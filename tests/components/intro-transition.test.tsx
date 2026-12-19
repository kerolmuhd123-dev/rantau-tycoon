import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntroTransition } from '@/components/intro/IntroTransition';

describe('IntroTransition', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders an accessible dialog with the Rumah Gadang and the proverb (full version)', () => {
    render(<IntroTransition variant="penuh" onDone={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: /Intro Pulang ka Lapau/i })).toBeTruthy();
    expect(screen.getAllByTestId('rumah-gadang-svg').length).toBeGreaterThan(0);
    const live = document.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain('Karatau madang di hulu');
  });

  it('does not show the proverb in the short version', () => {
    render(<IntroTransition variant="singkat" onDone={vi.fn()} />);
    expect(document.body.textContent).not.toContain('Karatau madang di hulu');
  });

  it('focuses the "Lewati" button automatically', () => {
    render(<IntroTransition variant="penuh" onDone={vi.fn()} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Lewati/i }));
  });

  it('calls onDone exactly once after the timeline ends (full = 2.5 s)', () => {
    const onDone = vi.fn();
    render(<IntroTransition variant="penuh" onDone={onDone} />);
    act(() => {
      vi.advanceTimersByTime(2499);
    });
    expect(onDone).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('"cepat" halves the duration', () => {
    const onDone = vi.fn();
    render(<IntroTransition variant="penuh" animationSpeed="cepat" onDone={onDone} />);
    act(() => {
      vi.advanceTimersByTime(1250);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('moves through draw → motif → open phases', () => {
    render(<IntroTransition variant="penuh" onDone={vi.fn()} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('data-phase')).toBe('draw');
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(dialog.getAttribute('data-phase')).toBe('motif');
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(dialog.getAttribute('data-phase')).toBe('open');
  });

  it.each([
    ['the Lewati button', () => fireEvent.click(screen.getByRole('button', { name: /Lewati/i }))],
    ['a click anywhere', () => fireEvent.click(screen.getByRole('dialog'))],
    ['Enter', () => fireEvent.keyDown(window, { key: 'Enter' })],
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['Space', () => fireEvent.keyDown(window, { key: ' ' })],
  ])('skips immediately with %s, still calling onDone once', (_label, skip) => {
    const onDone = vi.fn();
    render(<IntroTransition variant="penuh" onDone={onDone} />);
    skip();
    expect(onDone).toHaveBeenCalledTimes(1);
    skip();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('clears its timers on unmount', () => {
    const onDone = vi.fn();
    const { unmount } = render(<IntroTransition variant="penuh" onDone={onDone} />);
    unmount();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not crash when Web Audio is unavailable and sound is requested', () => {
    expect(() =>
      render(<IntroTransition variant="penuh" soundVolume={80} onDone={vi.fn()} />),
    ).not.toThrow();
  });
});
