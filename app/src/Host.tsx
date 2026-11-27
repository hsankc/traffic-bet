import { useMemo, useState, type FormEvent } from 'react';
import { isAddress, type Address } from '@solana/kit';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { getRegisterCameraInstructionAsync } from '../../client/src/index';
import { CameraStats, CameraStatusPill } from './Cameras';
import { useHostCameras, useRounds } from './chain';
import { preview } from './config';
import { cameraCountry, countryCodes } from './geo';
import { InlineError, LocalizedError, TransactionStatus, useTransaction } from './Wallet';
import { walletClient } from './wallet-client';

import type { MessageKey } from './i18n';
import { usePrefs, useT } from './prefs';

function validStream(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function Registration({ owner, canSign, refresh }: { owner?: Address; canSign: boolean; refresh: () => Promise<unknown> }) {
  const t = useT();
  const { lang } = usePrefs();
  const countries = useMemo(() => {
    const regionNames = new Intl.DisplayNames([lang], { type: 'region' });
    return countryCodes.map(code => ({ code, label: regionNames.of(code) ?? code }))
      .sort((a, b) => a.label.localeCompare(b.label, lang));
  }, [lang]);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  // Stream URLs stay in this form's browser state. Only the name and country go on-chain.
  const [stream, setStream] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [message, setMessage] = useState<MessageKey>();
  const tx = useTransaction();
  const nameError = !/^[a-z0-9-]{1,32}$/.test(name) ? t('host.nameError') : '';
  const countryError = !countryCodes.includes(country) ? t('host.countryError') : '';
  const streamError = !validStream(stream) ? t('host.streamError') : '';

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    setMessage(undefined);
    if (nameError || countryError || streamError) return;
    if (preview) {
      setMessage('host.validPreview');
      return;
    }
    if (!owner || !canSign) {
      setMessage('host.connectCompatible');
      return;
    }
    if (walletClient.wallet.getState().connected?.account.address !== owner) return;
    const signature = await tx.submit(async () => {
      const instruction = await getRegisterCameraInstructionAsync({
        host: walletClient.identity, name, country: new TextEncoder().encode(country),
      });
      if (walletClient.wallet.getState().connected?.account.address !== owner) {
        throw new LocalizedError('host.walletChanged');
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
      <h2>{t('host.registerTitle')}</h2>
      <fieldset disabled={tx.pending}>
        <div className="form-field">
          <label htmlFor="camera-name">{t('host.name')}</label>
          <input id="camera-name" value={name} onChange={event => setName(event.target.value)} required
            placeholder={t('host.nameExample')} autoCapitalize="none" spellCheck={false}
            aria-invalid={attempted && Boolean(nameError)} aria-describedby="name-help" />
          <p className="muted small" id="name-help">{attempted && nameError ? nameError : t('host.nameHelp')}</p>
        </div>
        <div className="form-field">
          <label htmlFor="camera-country">{t('host.country')}</label>
          <select id="camera-country" value={country} onChange={event => setCountry(event.target.value)} required
            aria-invalid={attempted && Boolean(countryError)} aria-describedby={attempted && countryError ? 'country-error' : undefined}>
            <option value="">{t('host.selectCountry')}</option>
            {countries.map(({ code, label }) => <option key={code} value={code}>{t('host.countryOption', { name: label, code })}</option>)}
          </select>
          {attempted && countryError && <p className="small" id="country-error">{countryError}</p>}
        </div>
        <div className="form-field">
          <label htmlFor="stream-url">{t('host.stream')}</label>
          <input id="stream-url" type="url" value={stream} onChange={event => setStream(event.target.value)} required
            placeholder={t('host.streamExample')} autoComplete="off" spellCheck={false}
            aria-invalid={attempted && Boolean(streamError)} aria-describedby="stream-help" />
          <p className="muted small" id="stream-help">{attempted && streamError ? streamError
            : t('host.streamHelp')}</p>
        </div>
      </fieldset>
      <button type="submit" className="primary" disabled={tx.pending}>{tx.pending ? t('slip.confirm') : preview ? t('host.checkRegistration') : t('host.register')}</button>
      {message && <p className="notice" role="status">{t(message)}</p>}
      <TransactionStatus {...tx} />
    </form>
  );
}

export function Host() {
  const t = useT();
  const wallet = useConnectedWallet(walletClient);
  const walletAddress = wallet?.account.address;
  const owner = walletAddress && isAddress(walletAddress) ? walletAddress : undefined;
  const cameras = useHostCameras(owner);
  const { data } = useRounds();
  const feeShare = (data?.config?.hostShareBps ?? 5000) / 100;
  return (
    <>
      <header className="page-heading"><h1>{t('nav.host')}</h1></header>
      <div className="host-grid">
        <section className="panel host-steps">
          <h2>{t('host.steps')}</h2>
          <ol className="steps">
            <li><h3>{t('host.step1.title')}</h3><p>{t('host.step1.text')}</p></li>
            <li><h3>{t('host.step2.title')}</h3><p>{t('host.step2.text')}</p></li>
            <li><h3>{t('host.step3.title', { n: feeShare })}</h3><p>{t('host.step3.text')}</p></li>
          </ol>
        </section>
        <Registration key={owner} owner={owner} canSign={Boolean(wallet?.supportedTransactionVersions.has(0))} refresh={cameras.mutate} />
      </div>
      <section className="your-cameras">
        <h2>{t('host.yours')}</h2>
        <InlineError error={cameras.error} fallback="wallet.rpcError" />
        {cameras.data?.length ? <ul className="camera-grid">{cameras.data.map(({ publicKey, data: camera }) => (
          <li key={publicKey} className="panel camera-body">
            <div className="camera-heading"><h3>{camera.name}</h3><CameraStatusPill status={camera.status} /></div>
            <p className="muted">{cameraCountry(camera.country) === 'XX' ? t('cameras.undisclosed') : cameraCountry(camera.country)}</p>
            <CameraStats camera={camera} />
          </li>
        ))}</ul> : <p className="panel empty">{!owner && !preview ? t('host.connect')
          : cameras.isLoading ? t('cameras.loading') : cameras.error ? t('cameras.unavailable') : t('host.empty')}</p>}
      </section>
    </>
  );
}
