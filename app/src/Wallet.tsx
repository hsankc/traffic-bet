import { useRef, useState } from 'react';
import type { Address } from '@solana/kit';
import useSWR from 'swr';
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

/** A short, readable cause: program error code, RPC rate limit, or the wallet's message. */
function errorDetail(error: unknown): string | undefined {
  const seen = new Set<unknown>();
  const parts: string[] = [];
  let current: unknown = error;
  while (current && typeof current === 'object' && !seen.has(current) && parts.length < 3) {
    seen.add(current);
    const { message, context } = current as { message?: string; context?: { code?: number; statusCode?: number } };
    if (context?.statusCode === 429) return 'Devnet RPC is busy (429). Wait a few seconds and try again.';
    if (typeof context?.code === 'number' && context.code >= 6000) parts.push(`Program error ${context.code}`);
    else if (message) parts.push(message);
    current = (current as { cause?: unknown }).cause;
  }
  return parts.length ? parts.join(' · ').slice(0, 220) : undefined;
}

export function InlineError({ error, fallback = 'wallet.error' }: { error: unknown; fallback?: MessageKey }) {
  const t = useT();
  if (!error) return null;
  const detail = error instanceof LocalizedError ? undefined : errorDetail(error);
  return (
    <p className="notice" role="alert">
      {t(error instanceof LocalizedError ? error.messageKey : fallback)}
      {detail && <small className="error-detail">{detail}</small>}
    </p>
  );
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

/** Devnet SOL balance of the connected wallet, refreshed every 5 s. */
export function useBalance(owner: Address | undefined) {
  return useSWR(!preview && owner ? ['balance', owner] as const : null, async ([, key]) => {
    const { value } = await walletClient.rpc.getBalance(key, { commitment: 'confirmed' }).send();
    return Number(value) / 1e9;
  }, { refreshInterval: 10000, dedupingInterval: 6000 });
}

const fmtSol = (n: number) => (n >= 100 ? n.toFixed(1) : n.toFixed(3));

export function Wallet() {
  const t = useT();
  const connected = useConnectedWallet(walletClient);
  const wallets = useWallets(walletClient);
  const ready = useIsWalletReady(walletClient);
  const connect = useConnect(walletClient);
  const disconnect = useDisconnect(walletClient);
  const [expanded, setExpanded] = useState(false);
  const walletAddress = connected?.account.address;
  const balance = useBalance(walletAddress as Address | undefined);
  return (
    <div className="wallet" onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false);
        event.currentTarget.querySelector('button')?.focus();
      }
    }}>
      <button type="button" className="secondary wallet-trigger" aria-expanded={expanded}
        aria-controls="wallet-options" onClick={() => setExpanded(!expanded)}>
        {walletAddress ? (<>{balance.data !== undefined && <span className="wallet-balance">{fmtSol(balance.data)} SOL</span>}{`${walletAddress.slice(0, 4)}…${walletAddress.slice(-4)}`}</>) : t('wallet.title')}
      </button>
      <div className="panel wallet-options" id="wallet-options" hidden={!expanded}>
      {preview ? <p className="muted">{t('wallet.preview')}</p> : connected ? (
        <>
          <ShortAddress key={connected.account.address} value={connected.account.address} />
          {balance.data !== undefined && <p className="wallet-balance-row"><span>Devnet</span><strong>{fmtSol(balance.data)} SOL</strong></p>}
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
  function reset() {
    if (lock.current) return;
    setError(undefined);
    setSignature(undefined);
  }
  return { pending, error, signature, submit, reset };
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
