import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import GameOver from './GameOver';

describe('GameOver', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the final score immediately when reduced motion is preferred', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<GameOver score={1234} highScore={1234} onRestart={vi.fn()} />);
    expect(screen.getAllByText('1234')).toHaveLength(2);
    expect(screen.getByText('Yato King')).toBeInTheDocument();
  });
});
