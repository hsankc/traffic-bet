import { CameraStatus, type Camera } from '../../client/src/index';
import { cameraCountry, locationLabel } from './geo';
import { clipUrl, useCameraDirectory, type Clip } from './media';
import { formatSol } from './round';
import { InlineError } from './Wallet';
import type { MessageKey } from './i18n';
import { usePrefs, useT } from './prefs';

const clipTitleKeys: Partial<Record<string, MessageKey>> = {
  'highway-a': 'cameras.clip.highway-a',
  'nyc-d': 'cameras.clip.nyc-d',
  'istanbul-e': 'cameras.clip.istanbul-e',
};

export function clipTitle(clip: Clip, t: ReturnType<typeof useT>) {
  const key = clipTitleKeys[clip.id];
  return key ? t(key) : clip.title;
}

export function FairPlayNotice({ count }: { count: number }) {
  const t = useT();
  if (!count) return null;
  return <p className="notice">{t(count === 1 ? 'cameras.fairOne' : 'cameras.fairMany', { n: count })}</p>;
}

export function CameraStats({ camera }: { camera: Camera }) {
  const t = useT();
  const { lang } = usePrefs();
  return (
    <dl className="camera-stats">
      <div><dt>{t('rounds.title')}</dt><dd>{camera.rounds.toLocaleString(lang)}</dd></div>
      <div><dt>{t('cameras.earned')}</dt><dd>{formatSol(camera.earned)} SOL</dd></div>
    </dl>
  );
}

export function CameraStatusPill({ status }: { status: CameraStatus }) {
  const t = useT();
  return <span className="phase">{t(`cameras.status.${CameraStatus[status]}` as MessageKey)}</span>;
}

function CameraCard({ camera, clip, hidden }: { camera: Camera; clip?: Clip; hidden: boolean }) {
  const t = useT();
  if (hidden) return (
    <li className="panel camera-card camera-hidden">
      <div className="poster">{t('live.feedHidden')}</div>
      <div className="camera-body"><h2>{t('cameras.nearby')}</h2><p className="muted">{t('cameras.hidden')}</p></div>
    </li>
  );
  const country = cameraCountry(camera.country);
  return (
    <li className="panel camera-card">
      {clip ? <video className="camera-thumb" src={`${clipUrl(clip)}#t=0.001`} preload="metadata" muted playsInline aria-label={clipTitle(clip, t)} />
        : <div className="poster">{t('cameras.notOnboarded')}</div>}
      <div className="camera-body">
        <div className="camera-heading"><h2>{camera.name}</h2><CameraStatusPill status={camera.status} /></div>
        <p className="muted">{country === 'XX' ? t('cameras.undisclosed') : locationLabel(clip?.city, country)}</p>
        <CameraStats camera={camera} />
      </div>
    </li>
  );
}

export function Cameras() {
  const t = useT();
  const { rows, isLoading, cameraError, catalogError } = useCameraDirectory();
  return (
    <>
      <header className="page-heading"><h1>{t('nav.cameras')}</h1></header>
      <InlineError error={cameraError} fallback="wallet.rpcError" />
      <InlineError error={catalogError} />
      <FairPlayNotice count={rows.filter(row => row.hidden).length} />
      {rows.length ? <ul className="camera-grid">
        {rows.map(({ publicKey, data, clip, hidden }) => <CameraCard key={publicKey} camera={data} clip={clip} hidden={hidden} />)}
      </ul> : <p className="panel empty">{isLoading ? t('cameras.loading') : cameraError ? t('cameras.unavailable') : t('cameras.empty')}</p>}
    </>
  );
}
