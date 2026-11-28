import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes } from 'react-router-dom';
import { ClientProvider } from '@solana/react';
import '@fontsource-variable/inter';
import { Bets } from './Bets';
import { Cameras } from './Cameras';
import { Host } from './Host';
import { cluster, explorerLink, preview, programAddress } from './config';
import type { MessageKey } from './i18n';
import { Intro, Landing } from './Landing';
import { Leaderboard } from './Leaderboard';
import { Live } from './Live';
import { LiveGame } from './LiveGame';
import { DemoReplay } from './DemoReplay';
import { Wordmark } from './Logo';
import { PrefControls, PrefsProvider, useT } from './prefs';
import { Proof, Rounds } from './Rounds';
import { walletClient } from './wallet-client';
import { Wallet } from './Wallet';
import { HowTech } from './HowTech';
import './styles.css';

const steps = [1, 2, 3, 4, 5] as const;

function How() {
  const t = useT();
  return (
    <>
      <header className="page-heading"><h1>{t('how.title')}</h1></header>
      <div className="proof-grid">
        <ol className="steps panel">{steps.map(n => <li key={n}><h2>{t(`how.step${n}.title`)}</h2><p>{t(`how.step${n}.text`)}</p></li>)}</ol>
        <section className="panel trust">
          <h2>{t('how.trust')}</h2>
          <p>{t('how.oracle')}</p>
          <p>{t('how.admin')}</p>
          <p>{t('how.fairPlay')}</p>
          <p className="muted">{t('how.credits')}</p>
          <Link className="text-link" to="/rounds">{t('how.rounds')}</Link>
        </section>
      </div>
      <HowTech />
    </>
  );
}

const nav: [string, MessageKey, MessageKey, string][] = [
  ['/live', 'nav.live', 'nav.short.live', 'M3 12h4l3-8 4 16 3-8h4'],
  ['/cameras', 'nav.cameras', 'nav.short.cameras', 'M3 7h13v10H3zM16 10l5-3v10l-5-3'],
  ['/bets', 'nav.bets', 'nav.short.bets', 'M4 5h16v14H4zM4 10h16M9 15h6'],
  ['/leaderboard', 'nav.leaderboard', 'nav.short.leaderboard', 'M7 21h10M12 17v4M6 4h12v5a6 6 0 0 1-12 0zM6 6H3a3 3 0 0 0 3 4M18 6h3a3 3 0 0 1-3 4'],
  ['/host', 'nav.host', 'nav.short.host', 'M12 3v18M3 12h18'],
  ['/how', 'nav.how', 'nav.short.how', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5'],
];

function Shell() {
  const t = useT();
  return (
    <HashRouter>
      <Intro />
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/" aria-label="Crossline">
            <Wordmark size={30} />
          </Link>
          <nav className="site-nav" aria-label={t('nav.label')}>
            {nav.map(([to, long, short, icon]) => (
              <NavLink key={to} to={to}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={icon} /></svg>
                <span className="nav-long">{t(long)}</span><span className="nav-short">{t(short)}</span>
              </NavLink>
            ))}
          </nav>
          <div className="header-tools">
            <span className="demo">{t('demo.badge')}</span>
            <PrefControls />
            <Wallet />
          </div>
        </div>
      </header>
      <main>
        {preview && <div className="preview">{t('preview.banner')}</div>}
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/live" element={<LiveGame />} />
          <Route path="/replays" element={<Live />} />
          <Route path="/demo-replay" element={<DemoReplay />} />
          <Route path="/cameras" element={<Cameras />} />
          <Route path="/host" element={<Host />} />
          <Route path="/bets" element={<Bets />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/rounds" element={<Rounds />} />
          <Route path="/rounds/:id" element={<Proof />} />
          <Route path="/how" element={<How />} />
          <Route path="*" element={<section className="panel empty"><h1>404</h1><Link to="/">{t('nav.home')}</Link></section>} />
        </Routes>
      </main>
      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Wordmark size={22} />
            <p className="muted small">{t('footer.disclaimer')}</p>
          </div>
          <div className="footer-links">
            <a href="https://github.com/hsankc/traffic-bet" target="_blank" rel="noreferrer">{t('footer.source')}</a>
            <a href={explorerLink('address', programAddress)} target="_blank" rel="noreferrer">{t('footer.program')}</a>
            <span className="muted">{cluster}</span>
          </div>
        </div>
      </footer>
    </HashRouter>
  );
}

function App() {
  return (
    <PrefsProvider>
      <ClientProvider client={walletClient}>
        <Shell />
      </ClientProvider>
    </PrefsProvider>
  );
}

const container = document.getElementById('root')! as HTMLElement & { __root?: ReturnType<typeof createRoot> };
container.__root ??= createRoot(container);
container.__root.render(<App />);
