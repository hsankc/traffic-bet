// Recorded-clip showcase for the demo video (#/demo-replay): the game screen
// playing a recorded daytime clip with its published evidence overlay, so the
// counting is visible even when it is night at the live cameras. Labeled as a
// recorded replay; it is not a live round.
import { useEffect, useState } from 'react';
import { GameScreen, type GameRound } from './GameScreen';
import { useClipCatalog, useEvidence } from './media';
import { Replay } from './Replay';

export function DemoReplay() {
  const catalog = useClipCatalog();
  const clip = catalog.data?.find((c) => c.id === 'nyc-d') ?? catalog.data?.[0];
  const evidence = useEvidence(clip, true);
  const [startsAt] = useState(() => Date.now() / 1000 + 1);
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() / 1000), 250);
    return () => window.clearInterval(id);
  }, []);
  const crossings = evidence.data?.result.crossings ?? [];
  const elapsed = now - startsAt;
  const count = crossings.filter((c) => c.t <= elapsed).length;
  const final = evidence.data?.result.count ?? 0;
  const done = elapsed > 20.5;
  const round: GameRound = {
    id: 'replay',
    lo: 4,
    hi: 6,
    phase: done ? 'result' : 'counting',
    endsAt: startsAt + 20.5,
    startedAt: startsAt,
    pools: { under: 0.42, range: 0.95, over: 0.61 },
    bettors: 14,
    liveCount: count,
    result: done ? { count: final, outcome: final < 4 ? 'under' : final > 6 ? 'over' : 'range' } : undefined,
  };
  if (!clip) return null;
  return (
    <GameScreen
      camera={{ name: clip.title, city: 'Recorded replay', country: clip.city, attribution: 'Recorded clip · Pexels (free license)' }}
      round={round}
      feeBps={200}
      bets={[
        { owner: '7xKpQ2vBn9fR3mZ8aLc4', outcome: 'range', amount: 0.1 },
        { owner: 'Bu1NfCgpr2LH4qhxGomd', outcome: 'over', amount: 0.05 },
        { owner: '9aKdLmP0qWe7rTy5uI3o', outcome: 'under', amount: 0.25 },
      ]}
      history={[3, 5, 6, 4, 7, 5, 5, 6]}
      canBet={false}
      betLabel="Recorded replay — betting closed"
      badge="Replay"
      onBet={() => {}}
    >
      <Replay clip={clip} overlay={evidence.data} startsAt={startsAt} />
    </GameScreen>
  );
}
