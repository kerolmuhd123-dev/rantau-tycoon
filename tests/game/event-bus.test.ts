import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  GAME_COMMANDS,
  GAME_SIGNALS,
  gameEventBus,
  type GameEventMap,
} from '@/game/event-bus';

const root = path.resolve(__dirname, '../..');

const selectPayload: GameEventMap['customer:select'] = {
  customerId: 'cust-1',
  archetype: 'datuak',
  dishId: 'rendang',
  scenarioId: 'scn-datuak-rendang',
};

afterEach(() => {
  gameEventBus.removeAllListeners();
  gameEventBus.clearLastPayloads();
});

describe('gameEventBus (typed React <-> Phaser bridge)', () => {
  it('test_event_bus_delivers_typed_payload_and_unsubscribes_cleanly', () => {
    const listener = vi.fn();
    const unsubscribe = gameEventBus.on('customer:select', listener);

    gameEventBus.emit('customer:select', selectPayload);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(selectPayload);

    // StrictMode remount: cleanup memanggil unsubscribe -> tidak boleh ada kebocoran listener.
    unsubscribe();
    gameEventBus.emit('customer:select', { ...selectPayload, customerId: 'cust-2' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(gameEventBus.listenerCount('customer:select')).toBe(0);
  });

  it('test_removeAllListeners_clears_all_channels', () => {
    const listeners = [...GAME_COMMANDS, ...GAME_SIGNALS].map((event) => {
      const fn = vi.fn();
      gameEventBus.on(event, fn);
      return { event, fn };
    });
    for (const { event } of listeners) {
      expect(gameEventBus.listenerCount(event)).toBe(1);
    }

    gameEventBus.removeAllListeners();

    gameEventBus.emit('phase:change', { phase: 'noon', day: 1 });
    gameEventBus.emit('etalase:update', { dishes: [{ id: 'rendang', portions: 20 }] });
    gameEventBus.emit('service:start', { customers: [] });
    gameEventBus.emit('npc:react', { customerId: 'c', mood: 'happy', cashDelta: 0, repDelta: 1 });
    gameEventBus.emit('audio:mute', { muted: true });
    gameEventBus.emit('audio:volume', { music: 50, sfx: 50 });
    gameEventBus.emit('anim:speed', { timeScale: 1.6 });
    gameEventBus.emit('upgrades:update', { owned: { lampu: 2 } });
    gameEventBus.emit('renovation:start', { round: 1, nextRound: 2, owned: {} });
    gameEventBus.emit('renovation:end', {});
    gameEventBus.emit('renovation:sheet', { open: true });
    gameEventBus.emit('scene:ready', {});
    gameEventBus.emit('customer:select', selectPayload);
    gameEventBus.emit('service:complete', {});
    gameEventBus.emit('renovation:focus', { upgradeId: 'etalase' });
    gameEventBus.emit('renovation:interact', { upgradeId: 'etalase' });

    for (const { event, fn } of listeners) {
      expect(fn).not.toHaveBeenCalled();
      expect(gameEventBus.listenerCount(event)).toBe(0);
    }
  });

  it('removeAllListeners(event) only clears the given channel', () => {
    const ready = vi.fn();
    const complete = vi.fn();
    gameEventBus.on('scene:ready', ready);
    gameEventBus.on('service:complete', complete);

    gameEventBus.removeAllListeners('scene:ready');
    gameEventBus.emit('scene:ready', {});
    gameEventBus.emit('service:complete', {});

    expect(ready).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('off() removes a listener and duplicate on() of the same function registers once', () => {
    const fn = vi.fn();
    gameEventBus.on('audio:mute', fn);
    gameEventBus.on('audio:mute', fn);
    expect(gameEventBus.listenerCount('audio:mute')).toBe(1);

    gameEventBus.off('audio:mute', fn);
    gameEventBus.emit('audio:mute', { muted: false });
    expect(fn).not.toHaveBeenCalled();
  });

  it('once() fires a single time', () => {
    const fn = vi.fn();
    gameEventBus.once('scene:ready', fn);
    gameEventBus.emit('scene:ready', {});
    gameEventBus.emit('scene:ready', {});
    expect(fn).toHaveBeenCalledTimes(1);
    expect(gameEventBus.listenerCount('scene:ready')).toBe(0);
  });

  it('isolates a throwing listener so other listeners still receive the event', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const healthy = vi.fn();
    gameEventBus.on('service:complete', () => {
      throw new Error('boom');
    });
    gameEventBus.on('service:complete', healthy);

    expect(() => gameEventBus.emit('service:complete', {})).not.toThrow();
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('allows unsubscribing during emit without skipping other listeners', () => {
    const second = vi.fn();
    const unsubscribeFirst = gameEventBus.on('phase:change', () => unsubscribeFirst());
    gameEventBus.on('phase:change', second);

    gameEventBus.emit('phase:change', { phase: 'morning', day: 1 });
    expect(second).toHaveBeenCalledTimes(1);
    expect(gameEventBus.listenerCount('phase:change')).toBe(1);
  });

  it('remembers the last payload per event so a freshly (re)mounted scene can replay state', () => {
    expect(gameEventBus.getLastPayload('phase:change')).toBeUndefined();
    gameEventBus.emit('phase:change', { phase: 'morning', day: 1 });
    gameEventBus.emit('phase:change', { phase: 'evening', day: 10 });
    expect(gameEventBus.getLastPayload('phase:change')).toEqual({ phase: 'evening', day: 10 });

    gameEventBus.clearLastPayloads();
    expect(gameEventBus.getLastPayload('phase:change')).toBeUndefined();
  });

  it('exposes the 5 contract Commands plus the lobby settings Commands, and 3 Signals', () => {
    expect([...GAME_COMMANDS]).toEqual([
      'phase:change',
      'etalase:update',
      'service:start',
      'npc:react',
      'audio:mute',
      'audio:volume',
      'anim:speed',
      'upgrades:update',
      'renovation:start',
      'renovation:end',
      'renovation:sheet',
    ]);
    expect([...GAME_SIGNALS]).toEqual([
      'scene:ready',
      'customer:select',
      'service:complete',
      'renovation:focus',
      'renovation:interact',
    ]);
  });

  it('stays SSR-safe: event-bus.ts never imports phaser', () => {
    const source = fs.readFileSync(path.join(root, 'src/game/event-bus.ts'), 'utf8');
    expect(source).not.toMatch(/from\s+['"]phaser['"]/);
    expect(source).not.toMatch(/import\(\s*['"]phaser['"]\s*\)/);
  });
});
