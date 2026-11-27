import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes } from 'react-router-dom';
import { ClientProvider } from '@solana/react';
import { Bets } from './Bets';
import { Cameras } from './Cameras';
import { Host } from './Host';
import { cluster, preview } from './config';
import { Live } from './Live';
import { Proof, Rounds } from './Rounds';
import { walletClient } from './wallet-client';
import { Wallet } from './Wallet';
import './styles.css';

const steps = [
  ['Commit the clip', 'The oracle posts the clip’s SHA-256 hash before betting opens.'],
  ['Pick a side', 'Stake test SOL on Over or Under. Over wins when the vehicle count exceeds the posted line.'],
  ['Watch the count', 'The clip airs as betting closes. Vehicles count when their tracks cross the line.'],
  ['Settle with evidence', 'The oracle posts the final count and the evidence hash. Replay the clip and compare the published files on the proof page.'],
  ['Claim after the challenge window', 'When payouts open, visit My bets. Winners share the pool after fees. Void rounds and rounds with no winning bets refund stakes.'],
];

const nav = [
  ['/', 'Live', 'Live', 'M3 12h4l3-8 4 16 3-8h4'],
  ['/cameras', 'Cameras', 'Cameras', 'M3 7h13v10H3zM16 10l5-3v10l-5-3'],
  ['/bets', 'My bets', 'Bets', 'M4 5h16v14H4zM4 10h16M9 15h6'],
  ['/host', 'Host a camera', 'Host', 'M12 3v18M3 12h18'],
  ['/how', 'How it works', 'About', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5'],
] as const;

function How() {
  return (
    <>
      <header className="page-heading"><h1>How it works</h1></header>
      <div className="proof-grid">
        <ol className="steps panel">{steps.map(([title, detail]) => <li key={title}><h2>{title}</h2><p>{detail}</p></li>)}</ol>
        <section className="panel trust">
          <h2>Who does what</h2>
          <p>The oracle chooses the clip and posts the count and evidence. You can check the file hashes and recompute the count from the boxes. Use the replay to check whether those boxes follow the vehicles.</p>
          <p>The admin can void a round during the challenge window. Anyone can expire an unsettled round once its settlement deadline passes, opening refunds.</p>
          <p>Your browser’s time zone sets the fair-play filter. Camera hosts cannot bet on their own rounds.</p>
          <p className="muted">Demo clips: Pexels, free license</p>
          <Link className="text-link" to="/rounds">Browse rounds</Link>
        </section>
      </div>
    </>
  );
}

function App() {
  return (
    <ClientProvider client={walletClient}>
      <HashRouter>
        <header className="site-header">
          <div className="header-inner">
            <Link className="brand" to="/">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M2 12h20M8 20 16 4" />
              </svg>
              Crossline
            </Link>
            <nav className="site-nav" aria-label="Main navigation">
              {nav.map(([to, long, short, icon]) => (
                <NavLink key={to} to={to} end={to === '/'}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={icon} /></svg>
                  <span className="nav-long">{long}</span><span className="nav-short">{short}</span>
                </NavLink>
              ))}
            </nav>
            <span className="demo">DEMO · devnet test SOL</span>
            <Wallet />
          </div>
        </header>
        <main>
          {preview && <div className="preview">Sample round and account data · Preview</div>}
          <Routes>
            <Route path="/" element={<Live />} />
            <Route path="/cameras" element={<Cameras />} />
            <Route path="/host" element={<Host />} />
            <Route path="/bets" element={<Bets />} />
            <Route path="/rounds" element={<Rounds />} />
            <Route path="/rounds/:id" element={<Proof />} />
            <Route path="/how" element={<How />} />
            <Route path="*" element={<section className="panel empty"><h1>Page not found</h1><Link to="/">Back to Live</Link></section>} />
          </Routes>
        </main>
        <footer><span>Bet on the world’s traffic.</span><span>{cluster}</span></footer>
      </HashRouter>
    </ClientProvider>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
