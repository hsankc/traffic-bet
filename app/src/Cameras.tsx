import { CameraStatus, type Camera } from '../../client/src/index';
import { cameraCountry, locationLabel } from './geo';
import { clipUrl, useCameraDirectory, type Clip } from './media';
import { formatSol } from './round';
import { InlineError } from './Wallet';

export function FairPlayNotice({ count }: { count: number }) {
  if (!count) return null;
  return <p className="notice">{count} {count === 1 ? 'camera in your country is' : 'cameras in your country are'} hidden for fair play</p>;
}

export function CameraStats({ camera }: { camera: Camera }) {
  return (
    <dl className="camera-stats">
      <div><dt>Rounds</dt><dd>{camera.rounds.toLocaleString('en-US')}</dd></div>
      <div><dt>Host earned</dt><dd>{formatSol(camera.earned)} SOL</dd></div>
    </dl>
  );
}

export function CameraStatusPill({ status }: { status: CameraStatus }) {
  return <span className="phase">{CameraStatus[status]}</span>;
}

function CameraCard({ camera, clip, hidden }: { camera: Camera; clip?: Clip; hidden: boolean }) {
  if (hidden) return (
    <li className="panel camera-card camera-hidden">
      <div className="poster">Feed hidden</div>
      <div className="camera-body"><h2>Nearby camera</h2><p className="muted">Hidden for fair play</p></div>
    </li>
  );
  return (
    <li className="panel camera-card">
      {clip ? <video className="camera-thumb" src={`${clipUrl(clip)}#t=0.001`} preload="metadata" muted playsInline aria-label={clip.title} />
        : <div className="poster">Stream not onboarded yet</div>}
      <div className="camera-body">
        <div className="camera-heading"><h2>{camera.name}</h2><CameraStatusPill status={camera.status} /></div>
        <p className="muted">{locationLabel(clip?.city, cameraCountry(camera.country))}</p>
        <CameraStats camera={camera} />
      </div>
    </li>
  );
}

export function Cameras() {
  const { rows, isLoading, cameraError, catalogError } = useCameraDirectory();
  return (
    <>
      <header className="page-heading"><h1>Cameras</h1></header>
      <InlineError error={cameraError} prefix="RPC · " />
      <InlineError error={catalogError} />
      <FairPlayNotice count={rows.filter(row => row.hidden).length} />
      {rows.length ? <ul className="camera-grid">
        {rows.map(({ publicKey, data, clip, hidden }) => <CameraCard key={publicKey} camera={data} clip={clip} hidden={hidden} />)}
      </ul> : <p className="panel empty">{isLoading ? 'Loading cameras…' : cameraError ? 'Cameras are unavailable.' : 'No registered cameras yet.'}</p>}
    </>
  );
}
