import { useState, type FormEvent } from 'react';
import { isAddress, type Address } from '@solana/kit';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { getRegisterCameraInstructionAsync } from '../../client/src/index';
import { CameraStats, CameraStatusPill } from './Cameras';
import { useHostCameras, useRounds } from './chain';
import { preview } from './config';
import { cameraCountry, countryCodes, locationLabel } from './geo';
import { InlineError, TransactionStatus, useTransaction } from './Wallet';
import { walletClient } from './wallet-client';

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const countries = countryCodes.map(code => ({ code, label: regionNames.of(code) ?? code }))
  .sort((a, b) => a.label.localeCompare(b.label));

function validStream(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function Registration({ owner, canSign, refresh }: { owner?: Address; canSign: boolean; refresh: () => Promise<unknown> }) {
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  // Stream URLs stay in this form's browser state. Only the name and country go on-chain.
  const [stream, setStream] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [message, setMessage] = useState('');
  const tx = useTransaction();
  const nameError = !/^[a-z0-9-]{1,32}$/.test(name) ? 'Enter 1–32 lowercase letters, digits or hyphens.' : '';
  const countryError = !countryCodes.includes(country) ? 'Select a country.' : '';
  const streamError = !validStream(stream) ? 'Enter a full HTTP or HTTPS stream URL.' : '';

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    setMessage('');
    if (nameError || countryError || streamError) return;
    if (preview) {
      setMessage('Form is valid. Registration is disabled in preview.');
      return;
    }
    if (!owner || !canSign) {
      setMessage('Connect a compatible wallet to register.');
      return;
    }
    if (walletClient.wallet.getState().connected?.account.address !== owner) return;
    const signature = await tx.submit(async () => {
      const instruction = await getRegisterCameraInstructionAsync({
        host: walletClient.identity, name, country: new TextEncoder().encode(country),
      });
      if (walletClient.wallet.getState().connected?.account.address !== owner) {
        throw new Error('Wallet changed. Submit the registration again.');
      }
      const sent = await walletClient.sendTransaction([instruction]);
      return sent.context.signature;
    });
    if (signature) {
      setAttempted(false);
      setName('');
      setCountry('');
      setStream('');
      void refresh().catch(() => undefined);
    }
  }

  return (
    <form className="panel host-form" noValidate onSubmit={event => void register(event)}>
      <h2>Register a camera</h2>
      <fieldset disabled={tx.pending}>
        <div className="form-field">
          <label htmlFor="camera-name">Camera name</label>
          <input id="camera-name" value={name} onChange={event => setName(event.target.value)} required
            placeholder="e.g. main-street-01" autoCapitalize="none" spellCheck={false}
            aria-invalid={attempted && Boolean(nameError)} aria-describedby="name-help" />
          <p className="muted small" id="name-help">{attempted && nameError ? nameError : '1–32 lowercase letters, digits or hyphens.'}</p>
        </div>
        <div className="form-field">
          <label htmlFor="camera-country">Country</label>
          <select id="camera-country" value={country} onChange={event => setCountry(event.target.value)} required
            aria-invalid={attempted && Boolean(countryError)} aria-describedby={attempted && countryError ? 'country-error' : undefined}>
            <option value="">Select a country</option>
            {countries.map(({ code, label }) => <option key={code} value={code}>{label} ({code})</option>)}
          </select>
          {attempted && countryError && <p className="small" id="country-error">{countryError}</p>}
        </div>
        <div className="form-field">
          <label htmlFor="stream-url">Stream URL</label>
          <input id="stream-url" type="url" value={stream} onChange={event => setStream(event.target.value)} required
            placeholder="https://example.com/stream" autoComplete="off" spellCheck={false}
            aria-invalid={attempted && Boolean(streamError)} aria-describedby="stream-help" />
          <p className="muted small" id="stream-help">{attempted && streamError ? streamError
            : 'This URL stays in your browser. Stream onboarding happens off-chain after approval.'}</p>
        </div>
      </fieldset>
      <button type="submit" className="primary" disabled={tx.pending}>{tx.pending ? 'Confirm in wallet…' : preview ? 'Check registration' : 'Register camera'}</button>
      {message && <p className="notice" role="status">{message}</p>}
      <TransactionStatus {...tx} />
    </form>
  );
}

export function Host() {
  const wallet = useConnectedWallet(walletClient);
  const walletAddress = wallet?.account.address;
  const owner = walletAddress && isAddress(walletAddress) ? walletAddress : undefined;
  const cameras = useHostCameras(owner);
  const { data } = useRounds();
  const feeShare = (data?.config?.hostShareBps ?? 5000) / 100;
  return (
    <>
      <header className="page-heading"><h1>Host a camera</h1></header>
      <div className="host-grid">
        <section className="panel host-steps">
          <h2>How hosting works</h2>
          <ol className="steps">
            <li><h3>Register</h3><p>Submit your camera name and country with your wallet.</p></li>
            <li><h3>Admin review</h3><p>An admin reviews the registration before your camera can run rounds.</p></li>
            <li><h3>Earn {feeShare}% of each round’s fee</h3><p>Track earnings for each camera below.</p></li>
          </ol>
        </section>
        <Registration key={owner} owner={owner} canSign={Boolean(wallet?.supportedTransactionVersions.has(0))} refresh={cameras.mutate} />
      </div>
      <section className="your-cameras">
        <h2>Your cameras</h2>
        <InlineError error={cameras.error} prefix="RPC · " />
        {cameras.data?.length ? <ul className="camera-grid">{cameras.data.map(({ publicKey, data: camera }) => (
          <li key={publicKey} className="panel camera-body">
            <div className="camera-heading"><h3>{camera.name}</h3><CameraStatusPill status={camera.status} /></div>
            <p className="muted">{locationLabel(undefined, cameraCountry(camera.country))}</p>
            <CameraStats camera={camera} />
          </li>
        ))}</ul> : <p className="panel empty">{!owner && !preview ? 'Connect your wallet to see your cameras.'
          : cameras.isLoading ? 'Loading cameras…' : cameras.error ? 'Cameras are unavailable.' : 'No cameras registered with this wallet.'}</p>}
      </section>
    </>
  );
}
