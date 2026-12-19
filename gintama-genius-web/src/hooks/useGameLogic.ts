import { useState, useCallback, useEffect, useRef } from 'react';
import { useAudio } from './game/useAudio';
import { useGameScore } from './game/useGameScore';
import { useGameTimer } from './game/useGameTimer';
import { useGameSequence } from './game/useGameSequence';
import { useDebugActions } from './game/useDebugActions';
import { useGameEngine } from './game/useGameEngine';
import { useScoreHistory } from './useScoreHistory';
import { useAchievements } from './useAchievements';
import {
  type Difficulty,
  type TimeMode,
  type GameState
} from '../constants';

export interface Feedback {
  message: string;
  type: 'success' | 'error' | 'warning' | 'info' | 'combo';
}

export const useGameLogic = () => {
  const { isMuted, toggleMute, playSound } = useAudio();
  const { score, streak, highScore, resetScore, addScore, incrementStreak, resetStreak } = useGameScore();
  const {
    sequence,
    userInputIndex,
    activeColor,
    isInputLocked,
    playbackIndex,
    addToSequence,
    resetSequence,
    playSequence,
    validateInput,
    setIsInputLocked
  } = useGameSequence(playSound);

  const [gameState, setGameState] = useState<GameState>('IDLE');
  const [settings, setSettings] = useState<{ difficulty: Difficulty; timeMode: TimeMode }>({
    difficulty: 'NORMAL',
    timeMode: '60s',
  });

  const { history, addEntry, clearHistory } = useScoreHistory();
  const { recentlyUnlocked, checkAndUnlock: checkAchievements, unlockFirstGame } = useAchievements();

  const gameStateRef = useRef<GameState>('IDLE');
  const prevGameStateRef = useRef<GameState>('IDLE');
  const peakStreakRef = useRef(0);
  const errorCountRef = useRef(0);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const onTimeUp = useCallback(() => {
    if (gameStateRef.current !== 'IDLE' && gameStateRef.current !== 'GAME_OVER' && gameStateRef.current !== 'PAUSED') {
        setGameState('GAME_OVER');
        playSound('gameOver');
        setIsInputLocked(true);
    }
  }, [playSound, setIsInputLocked]);

  const {
    timeLeft,
    countdownValue,
    startTimer,
    resetTimer,
    clearTimer,
    startCountdown,
    setTimeLeft,
    pauseTimer,
    resumeTimer
  } = useGameTimer(settings.timeMode, onTimeUp);

  const {
    level,
    setLevel,
    kaguraActive,
    setKaguraActive,
    feedback,
    showFeedback,
    startGame,
    handleColorClick,
    resetGame,
    isNextRoundPending
  } = useGameEngine(
    playSound, resetScore, addScore, incrementStreak, resetStreak, streak,
    resetSequence, addToSequence, playSequence, validateInput, setIsInputLocked,
    clearTimer, startCountdown, setTimeLeft,
    settings, setSettings, gameState, setGameState, errorCountRef
  );

  const togglePause = useCallback(() => {
    if (gameState === 'WAITING_FOR_INPUT' && !isNextRoundPending()) {
      setGameState('PAUSED');
      pauseTimer();
      setIsInputLocked(true);
    } else if (gameState === 'PAUSED') {
      setGameState('WAITING_FOR_INPUT');
      resumeTimer();
      setIsInputLocked(false);
    }
  }, [gameState, isNextRoundPending, pauseTimer, resumeTimer, setIsInputLocked]);

  const debugActions = useDebugActions({
    gameState, addScore, setKaguraActive, playSound, setGameState, clearTimer,
    setTimeLeft, setLevel, setIsInputLocked, addToSequence, playSequence
  });

  // COUNTDOWN too: startGame changes settings and state in one batch, so the timer must reset there.
  useEffect(() => {
    if (gameState === 'IDLE' || gameState === 'COUNTDOWN') {
      resetTimer();
      errorCountRef.current = 0;
    }
  }, [settings.timeMode, resetTimer, gameState]);

  useEffect(() => {
    if (gameState === 'PLAYING_SEQUENCE' && !isInputLocked && sequence.length > 0 && playbackIndex === -1) {
      const timer = setTimeout(() => setGameState('WAITING_FOR_INPUT'), 0);
      return () => clearTimeout(timer);
    }
  }, [gameState, isInputLocked, sequence.length, playbackIndex]);

  useEffect(() => {
    if (gameState === 'COUNTDOWN' && countdownValue === 0) {
      const timer = setTimeout(() => {
        setGameState('PLAYING_SEQUENCE');
        showFeedback({ message: 'NOVA RODADA!', type: 'info' }, 1500);
        startTimer();
        playSequence();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [gameState, countdownValue, startTimer, playSequence, showFeedback]);

  // A wrong click resets streak before GAME_OVER renders, so keep the run's best streak for achievements.
  useEffect(() => {
    if (gameState === 'IDLE' || gameState === 'COUNTDOWN') {
      peakStreakRef.current = streak;
    } else if (streak > peakStreakRef.current) {
      peakStreakRef.current = streak;
    }
  }, [gameState, streak]);

  // Single place that records a finished run (time-out, wrong click or debug), exactly once per run.
  useEffect(() => {
    const previous = prevGameStateRef.current;
    prevGameStateRef.current = gameState;
    if (gameState !== 'GAME_OVER' || previous === 'GAME_OVER') return;

    checkAchievements({
      score,
      streak: Math.max(streak, peakStreakRef.current),
      level,
      isHardcore: settings.difficulty === 'HARDCORE',
      errors: errorCountRef.current,
    });
    unlockFirstGame();
    addEntry({ score, difficulty: settings.difficulty, timeMode: settings.timeMode, level });
  }, [gameState, score, streak, level, settings, addEntry, checkAchievements, unlockFirstGame]);

  return {
    gameState, score, level, timeLeft, activeColor, sequence, userInputIndex,
    settings, kaguraActive, streak, highScore, feedback, countdownValue, isMuted,
    toggleMute, startGame, handleColorClick, resetGame, debugActions,
    togglePause, recentlyUnlocked, history, clearHistory,
  };
};
