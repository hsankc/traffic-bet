import useSWR from 'swr';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { EVIDENCE_BASE } from './media';
import { ShortAddress } from './Wallet';
import { walletClient } from './wallet-client';
import { usePrefs, useT } from './prefs';
import './pages.css';

interface Player { wallet: string; bot: boolean; bets: number; wins: number; staked: number; won: number; net: number }
interface Board { version: 1; updatedAt: number; players: Player[] }

/** Totals the oracle publishes after every settled round (live/leaderboard.json on the evidence branch). */
function useBoard() {
  return useSWR('leaderboard', async () => {
    const response = await fetch(`${EVIDENCE_BASE}live/leaderboard.json?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const board = await response.json() as Board;
    return board.version === 1 && Array.isArray(board.players) ? board : null;
  }, { refreshInterval: 60_000, revalidateOnFocus: false });
}

export function Leaderboard() {
  const t = useT();
  const { lang } = usePrefs();
  const { data, isLoading } = useBoard();
  const me = useConnectedWallet(walletClient)?.account.address;
  const sol = (value: number) => value.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const players = data?.players ?? [];
  return (
    <>
      <header className="page-heading">
        <h1>{t('leaderboard.title')}</h1>
        <p className="muted">{t('leaderboard.sub')}</p>
      </header>
      {players.length ? (
        <ol className="board-table panel">
          <li className="board-row board-head-row" aria-hidden="true">
            <span>#</span><span>{t('leaderboard.wallet')}</span><span>{t('leaderboard.bets')}</span>
            <span>{t('leaderboard.wins')}</span><span>{t('leaderboard.staked')}</span><span>{t('leaderboard.net')}</span>
          </li>
          {players.map((p, i) => (
            <li key={p.wallet} className={p.wallet === me ? 'board-row me' : 'board-row'}>
              <span className={i < 3 ? `rank top${i + 1}` : 'rank'}>{i + 1}</span>
              <span className="who">
                <ShortAddress value={p.wallet} />
                {p.bot && <span className="tag">{t('leaderboard.bot')}</span>}
                {p.wallet === me && <span className="tag over">{t('leaderboard.you')}</span>}
              </span>
              <span>{p.bets}</span>
              <span>{p.bets ? Math.round((p.wins / p.bets) * 100) : 0}%</span>
              <span className="muted">{sol(p.staked)}</span>
              <b className={p.net >= 0 ? 'net up' : 'net down'}>{p.net >= 0 ? '+' : ''}{sol(p.net)} SOL</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="panel empty">{isLoading ? t('live.loading') : t('leaderboard.empty')}</p>
      )}
      {data && <p className="muted small board-note">{t('leaderboard.note', { time: new Date(data.updatedAt * 1000).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }) })}</p>}
    </>
  );
}
