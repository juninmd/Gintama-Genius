import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameLogic } from '../useGameLogic';

vi.mock('../game/useAudio', () => {
  const audio = { isMuted: true, toggleMute: () => {}, playSound: () => {} };
  return { useAudio: () => audio };
});

const advanceUntil = (done: () => boolean, maxMs = 10000) => {
  for (let t = 0; t < maxMs && !done(); t += 100) act(() => { vi.advanceTimersByTime(100); });
  expect(done()).toBe(true);
};

const storedAchievements = (): string[] =>
  JSON.parse(localStorage.getItem('gintama_genius_achievements') || '[]');

describe('useGameLogic game over recording', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('records one history entry with the real level and unlocks achievements on time-up', () => {
    const { result } = renderHook(() => useGameLogic());
    act(() => result.current.startGame('NORMAL', '30s'));
    advanceUntil(() => result.current.gameState === 'WAITING_FOR_INPUT');

    act(() => result.current.handleColorClick(result.current.sequence[0]));
    expect(result.current.level).toBe(1);
    expect(result.current.score).toBe(1);

    advanceUntil(() => result.current.gameState === 'GAME_OVER', 40000);
    expect(result.current.history).toHaveLength(1);
    expect(result.current.history[0]).toMatchObject({ score: 1, level: 1, difficulty: 'NORMAL', timeMode: '30s' });
    expect(storedAchievements()).toEqual(expect.arrayContaining(['first_game', 'perfect_game']));

    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current.history).toHaveLength(1);
  });

  it('records the run and keeps the peak streak when a wrong click ends the game', () => {
    const { result } = renderHook(() => useGameLogic());
    act(() => result.current.startGame('NORMAL', '60s'));
    advanceUntil(() => result.current.gameState === 'WAITING_FOR_INPUT');

    const completeRound = () => {
      const sequence = [...result.current.sequence];
      for (const color of sequence) {
        act(() => result.current.handleColorClick(color));
        act(() => { vi.advanceTimersByTime(500); });
      }
    };

    completeRound();
    advanceUntil(() => result.current.gameState === 'WAITING_FOR_INPUT' && result.current.sequence.length === 2, 30000);
    completeRound();
    advanceUntil(() => result.current.gameState === 'WAITING_FOR_INPUT' && result.current.sequence.length === 3, 30000);

    act(() => result.current.handleColorClick(result.current.sequence[0]));
    act(() => { vi.advanceTimersByTime(500); });
    act(() => result.current.handleColorClick(result.current.sequence[1]));
    act(() => { vi.advanceTimersByTime(500); });
    expect(result.current.streak).toBe(5);

    const wrongColor = (result.current.sequence[2] % 4) + 1;
    act(() => result.current.handleColorClick(wrongColor));

    expect(result.current.gameState).toBe('GAME_OVER');
    expect(result.current.history).toHaveLength(1);
    expect(result.current.history[0]).toMatchObject({ score: 5, level: 2 });
    expect(storedAchievements()).toEqual(expect.arrayContaining(['first_game', 'streak_5']));
    expect(storedAchievements()).not.toContain('level_5');
  });
});
