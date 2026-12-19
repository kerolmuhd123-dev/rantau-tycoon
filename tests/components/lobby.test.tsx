import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Lobby, type LobbyProps } from '@/components/lobby/Lobby';
import { useSettingsStore } from '@/lib/settings';

vi.mock('next/image', () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean; preload?: boolean }) => {
    const { unoptimized, preload, alt, ...rest } = props;
    void unoptimized;
    void preload;
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt ?? ''} {...rest} />;
  },
}));

function renderLobby(overrides: Partial<LobbyProps> = {}) {
  const props: LobbyProps = {
    onStartGame: vi.fn(),
    hasSavedGame: false,
    savedSummary: null,
    onContinueGame: vi.fn(),
    highScore: null,
    onOpenTambo: vi.fn(),
    onResetSave: vi.fn(),
    muted: false,
    onToggleMute: vi.fn(),
    ...overrides,
  };
  render(<Lobby {...props} />);
  return props;
}

describe('Lobby', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useSettingsStore.getState().resetSettings();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows the title and every main menu button', () => {
    renderLobby();
    expect(screen.getByRole('heading', { name: /Rantau Tycoon/i })).toBeTruthy();
    for (const name of [/^Main$/i, /Tata & Dekor Lapau/i, /Buku Tambo/i, /Pengaturan/i, /Cara Main/i, /Kredit/i]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: /Toko Perabot/i })).toBeNull();
  });

  it('disables Tata & Dekor Lapau without an active save and opens it when a save is active', () => {
    renderLobby({ canDecorate: false });
    const decorDisabled = screen.getByRole('button', { name: /Tata & Dekor Lapau/i }) as HTMLButtonElement;
    expect(decorDisabled.disabled).toBe(true);
    expect(decorDisabled.textContent).toMatch(/Mulai Game Dulu/i);
    cleanup();

    const onOpenDecor = vi.fn();
    renderLobby({ canDecorate: true, onOpenDecor });
    const decorEnabled = screen.getByRole('button', { name: /Tata & Dekor Lapau/i }) as HTMLButtonElement;
    expect(decorEnabled.disabled).toBe(false);
    fireEvent.click(decorEnabled);
    expect(onOpenDecor).toHaveBeenCalledTimes(1);
  });

  it('starts Mode Demo Juri within 2 clicks from the lobby', () => {
    const props = renderLobby();
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    const demo = screen.getByRole('button', { name: /Mode Demo Juri/i });
    expect(demo.textContent).toMatch(/Disarankan/i);
    fireEvent.click(demo);
    expect(props.onStartGame).toHaveBeenCalledTimes(1);
    expect(props.onStartGame).toHaveBeenCalledWith('demo');
  });

  it('starts Mode Penuh from the play sub-menu', () => {
    const props = renderLobby();
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mode Penuh/i }));
    expect(props.onStartGame).toHaveBeenCalledWith('full');
  });

  it('only shows "Lanjutkan" when there is a saved game', () => {
    renderLobby({ hasSavedGame: false });
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    expect(screen.queryByRole('button', { name: /Lanjutkan/i })).toBeNull();
    cleanup();

    const props = renderLobby({
      hasSavedGame: true,
      savedSummary: { mode: 'full', round: 2, totalRounds: 10, day: 11, cash: 18_500_000 },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    const cont = screen.getByRole('button', { name: /Lanjutkan/i });
    expect(cont.textContent).toContain('Mode Penuh');
    fireEvent.click(cont);
    expect(props.onContinueGame).toHaveBeenCalledTimes(1);
  });

  it('can go back from the play sub-menu to the main menu', () => {
    renderLobby();
    fireEvent.click(screen.getByRole('button', { name: /^Main$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Kembali/i }));
    expect(screen.getByRole('button', { name: /Pengaturan/i })).toBeTruthy();
  });

  it('opens Buku Tambo through the provided callback', () => {
    const props = renderLobby();
    fireEvent.click(screen.getByRole('button', { name: /Buku Tambo/i }));
    expect(props.onOpenTambo).toHaveBeenCalledTimes(1);
  });

  it('shows the record badge when a high score exists', () => {
    renderLobby({ highScore: 2_900_000 });
    expect(screen.getByText(/Rekor 1 Mato:/i).textContent).toContain('2.900.000');
  });

  it('opens Cara Main and Kredit dialogs', async () => {
    renderLobby();
    fireEvent.click(screen.getByRole('button', { name: /Cara Main/i }));
    expect(await screen.findByText(/Fase Pagi/i)).toBeTruthy();
    cleanup();

    renderLobby();
    fireEvent.click(screen.getByRole('button', { name: /Kredit/i }));
    expect(await screen.findByText(/Phaser 3/i)).toBeTruthy();
  });

  it('settings panel changes are stored, and deleting the save asks for confirmation first', async () => {
    const props = renderLobby({ hasSavedGame: true });
    fireEvent.click(screen.getByRole('button', { name: /Pengaturan/i }));
    await screen.findByText(/Volume Musik/i);

    fireEvent.click(screen.getByRole('button', { name: /^Cepat$/i }));
    expect(useSettingsStore.getState().animationSpeed).toBe('cepat');
    expect(screen.getByText(/Intro Masuk Lapau/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Singkat$/i }));
    expect(useSettingsStore.getState().introMode).toBe('singkat');
    fireEvent.click(screen.getByRole('button', { name: /^Mati$/i }));
    expect(useSettingsStore.getState().introMode).toBe('mati');
    expect(screen.queryByText(/Tombol Gerak/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /WASD/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Panah/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Hapus Save Game/i }));
    expect(props.onResetSave).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /Ya, Hapus/i }));
    expect(props.onResetSave).toHaveBeenCalledTimes(1);
  });

  it('disables "Hapus Save Game" when there is no save', async () => {
    renderLobby({ hasSavedGame: false });
    fireEvent.click(screen.getByRole('button', { name: /Pengaturan/i }));
    const del = (await screen.findByRole('button', { name: /Hapus Save Game/i })) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
  });
});
