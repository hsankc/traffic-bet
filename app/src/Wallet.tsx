import { useRef, useState } from 'react';
import {
  useConnect, useConnectedWallet, useDisconnect, useIsWalletReady, useWallets,
} from '@solana/kit-plugin-wallet/react';
import { explorerLink, preview } from './config';
import { walletClient } from './wallet-client';
import type { MessageKey } from './i18n';
import { useT } from './prefs';

export class LocalizedError extends Error {
  constructor(readonly messageKey: MessageKey) {
    super(messageKey);
  }
}

export function InlineError({ error, fallback = 'wallet.error' }: { error: unknown; fallback?: MessageKey }) {
  const t = useT();
  if (!error) return null;
  return <p className="notice" role="alert">{t(error instanceof LocalizedError ? error.messageKey : fallback)}</p>;
}

export function ShortAddress({ value }: { value: string }) {
  const t = useT();
  const [status, setStatus] = useState<MessageKey>();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('wallet.copied');
    } catch {
      setStatus('wallet.copyFailed');
    }
  }
  return (
    <span className="address">
      <span title={value}>{value.slice(0, 4)}…{value.slice(-4)}</span>
      <button type="button" className="copy" aria-label={t('wallet.copyAddress', { value })} onClick={() => void copy()}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
          <rect x="5.5" y="5.5" width="8" height="8" rx="1" /><path d="M3 10V3h7" />
        </svg>
      </button>
      <span className="copy-status" role="status">{status && t(status)}</span>
    </span>
  );
}

export function Wallet() {
  const t = useT();
  const connected = useConnectedWallet(walletClient);
  const wallets = useWallets(walletClient);
  const ready = useIsWalletReady(walletClient);
  const connect = useConnect(walletClient);
  const disconnect = useDisconnect(walletClient);
  const [expanded, setExpanded] = useState(false);
  const walletAddress = connected?.account.address;
  return (
    <div className="wallet" onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false);
        event.currentTarget.querySelector('button')?.focus();
      }
    }}>
      <button type="button" className="secondary wallet-trigger" aria-expanded={expanded}
        aria-controls="wallet-options" onClick={() => setExpanded(!expanded)}>
        {walletAddress ? `${walletAddress.slice(0, 4)}…${walletAddress.slice(-4)}` : t('wallet.title')}
      </button>
      <div className="panel wallet-options" id="wallet-options" hidden={!expanded}>
      {preview ? <p className="muted">{t('wallet.preview')}</p> : connected ? (
        <>
          <ShortAddress key={connected.account.address} value={connected.account.address} />
          <button type="button" className="secondary" onClick={() => disconnect.dispatch()}>{t('wallet.disconnect')}</button>
        </>
      ) : ready ? (
        wallets.length ? wallets.map(wallet => (
          <button type="button" key={wallet.name} className="secondary"
            disabled={connect.isRunning} onClick={() => connect.dispatch(wallet)}>
            {connect.isRunning ? t('wallet.connecting') : t('wallet.connect', { name: wallet.name })}
          </button>
        )) : <p className="muted">{t('wallet.noWallets')}</p>
      ) : <p className="muted">{t('wallet.searching')}</p>}
      <InlineError error={connect.error ?? disconnect.error} fallback="wallet.connectionError" />
      {connected && !connected.supportedTransactionVersions.has(0) &&
        <p className="notice">{t('wallet.version')}</p>}
      </div>
    </div>
  );
}

export function useTransaction() {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [signature, setSignature] = useState<string>();

  async function submit(send: () => Promise<string>) {
    if (preview || lock.current) return;
    lock.current = true;
    setPending(true);
    setError(undefined);
    setSignature(undefined);
    try {
      const sent = await send();
      setSignature(sent);
      return sent;
    } catch (error) {
      setError(error);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return { pending, error, signature, submit };
}

export function TransactionStatus({ error, signature }: { error: unknown; signature?: string }) {
  const t = useT();
  return (
    <>
      <InlineError error={error} fallback="wallet.transactionError" />
      {signature && <a className="text-link" href={explorerLink('tx', signature)}
        target="_blank" rel="noreferrer">{t('wallet.transaction')}</a>}
    </>
  );
}
