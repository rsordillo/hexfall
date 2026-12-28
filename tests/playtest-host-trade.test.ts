import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('playtest host and trade UI', () => {
  it('shows Tic-Tac-Toe marks on the host board', () => {
    const host = readFileSync(new URL('../web/src/host/TicTacToeHost.tsx', import.meta.url), 'utf8');
    const card = readFileSync(new URL('../web/src/host/HostMinigameCard.tsx', import.meta.url), 'utf8');
    const showdown = readFileSync(new URL('../web/src/host/ShowdownBoard.tsx', import.meta.url), 'utf8');
    expect(host).toContain('data-ttt-mark');
    expect(host).toContain('data-ttt-turn');
    expect(card).toContain('TicTacToeHost');
    expect(showdown).toContain('TicTacToeHost');
  });

  it('puts the 3:1 bank trade inside the expanded Trade panel', () => {
    const modal = readFileSync(new URL('../web/src/components/TradeModal.tsx', import.meta.url), 'utf8');
    const player = readFileSync(new URL('../web/src/player/PlayerApp.tsx', import.meta.url), 'utf8');
    expect(modal).toContain('data-trade-bank');
    expect(modal).toContain('BankTrade');
    expect(player).toContain('onBankTrade');
    expect(player).toContain('bankTradeAvailable');
    expect(player).not.toContain('<BankTrade');
  });

  it('keeps the host shell inside the dynamic viewport', () => {
    const host = readFileSync(new URL('../web/src/host/HostApp.tsx', import.meta.url), 'utf8');
    expect(host).toContain('h-dvh');
    expect(host).toContain('overflow-hidden');
  });
});
