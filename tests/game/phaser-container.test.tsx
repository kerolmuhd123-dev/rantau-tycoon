import { afterEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { gameEventBus, PHASER_TEARDOWN_EVENT } from '@/game/event-bus';

// Phaser asli butuh canvas/WebGL; config dimock agar yang diuji adalah siklus hidup React-nya.
const destroy = vi.fn();
const emit = vi.fn();
const createGame = vi.fn((parent: HTMLElement) => {
  const canvas = document.createElement('canvas');
  parent.appendChild(canvas);
  return { destroy, events: { emit }, canvas };
});
vi.mock('@/game/config', () => ({ createGame }));

import { PhaserCanvas } from '@/components/game/PhaserContainer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.clearAllMocks();
  gameEventBus.removeAllListeners();
  gameEventBus.clearLastPayloads();
});

describe('PhaserContainer lifecycle (Review Focus #4)', () => {
  it('creates exactly one Phaser.Game under StrictMode double-mount and destroys it on unmount', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    await act(async () => {
      root?.render(
        <StrictMode>
          <PhaserCanvas />
        </StrictMode>,
      );
      await flush();
    });

    expect(createGame).toHaveBeenCalledTimes(1);
    expect(host.querySelectorAll('canvas')).toHaveLength(1);
    expect(gameEventBus.listenerCount('scene:ready')).toBe(1);
    expect(host.textContent).toContain('Membuka Lapau');

    await act(async () => {
      gameEventBus.emit('scene:ready', {});
      await flush();
    });
    expect(host.textContent).not.toContain('Membuka Lapau');

    act(() => root?.unmount());
    root = null;

    expect(emit).toHaveBeenCalledWith(PHASER_TEARDOWN_EVENT);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledWith(true);
    expect(gameEventBus.listenerCount('scene:ready')).toBe(0);
  });

  it('does not create a game when unmounted before Phaser finishes loading', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    act(() => root?.render(<PhaserCanvas />));
    act(() => root?.unmount());
    root = null;
    await flush();

    expect(createGame).not.toHaveBeenCalled();
    expect(destroy).not.toHaveBeenCalled();
    expect(gameEventBus.listenerCount('scene:ready')).toBe(0);
  });
});
