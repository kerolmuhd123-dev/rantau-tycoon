import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HowToPlayTour } from '@/components/lobby/tutorial/HowToPlayTour';
import { TOUR_STEPS, checkKatoAnswer, getPortionVerdict } from '@/components/lobby/tutorial/tour-steps';

afterEach(() => cleanup());

describe('tour-steps helpers', () => {
  it('has 4 steps from Fase Pagi to Hari ke-100', () => {
    expect(TOUR_STEPS).toHaveLength(4);
    expect(TOUR_STEPS[0].phase).toMatch(/Fase Pagi/);
    expect(TOUR_STEPS[3].phase).toMatch(/Hari ke-100/);
  });

  it('getPortionVerdict: too few, just right, too many', () => {
    expect(getPortionVerdict(5)).toBe('sedikit');
    expect(getPortionVerdict(30)).toBe('pas');
    expect(getPortionVerdict(60)).toBe('banyak');
  });

  it('checkKatoAnswer: Datuak needs Kato Mandaki', () => {
    expect(checkKatoAnswer('mandaki')).toBe(true);
    expect(checkKatoAnswer('mandata')).toBe(false);
  });
});

describe('HowToPlayTour', () => {
  it('walks through the steps with next / previous and progress dots', () => {
    render(<HowToPlayTour />);
    expect(screen.getByText(/Fase Pagi/)).toBeTruthy();
    expect(screen.getAllByTestId('tour-dot')).toHaveLength(4);
    expect(screen.getByTestId('tour').getAttribute('data-step')).toBe('0');
    expect((screen.getByRole('button', { name: /Sebelumnya/i }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
    expect(screen.getByTestId('tour').getAttribute('data-step')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: /Sebelumnya/i }));
    expect(screen.getByTestId('tour').getAttribute('data-step')).toBe('0');
  });

  it('step 1: the mini portion stepper gives feedback', () => {
    render(<HowToPlayTour />);
    const plus = screen.getByRole('button', { name: /Tambah porsi latihan/i });
    for (let i = 0; i < 6; i += 1) fireEvent.click(plus);
    expect(screen.getByTestId('tour-portion').getAttribute('data-verdict')).toBe('pas');
  });

  it('step 2: the Kato quiz shows a hint when wrong and praise when right', () => {
    render(<HowToPlayTour />);
    fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Mandata/i }));
    expect(screen.getByTestId('tour-quiz').getAttribute('data-result')).toBe('salah');
    fireEvent.click(screen.getByRole('button', { name: /^Mandaki/i }));
    expect(screen.getByTestId('tour-quiz').getAttribute('data-result')).toBe('benar');
  });

  it('step 3: tapping the card flips it to reveal the exact effect', () => {
    render(<HowToPlayTour />);
    fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
    fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
    const card = screen.getByRole('button', { name: /Balik kartu latihan/i });
    expect(card.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(card);
    expect(card.getAttribute('aria-pressed')).toBe('true');
    expect(card.textContent).toContain('Rp 200.000');
  });

  it('last step shows the Mato split and has no next button', () => {
    render(<HowToPlayTour />);
    for (let i = 0; i < 3; i += 1) fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
    expect(screen.getByText(/Hari ke-100/)).toBeTruthy();
    expect(screen.getAllByTestId('tour-mato-bar')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /Berikutnya/i })).toBeNull();
  });
});
