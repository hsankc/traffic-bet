import { useRef, useState } from 'react';
import {
  useConnect, useConnectedWallet, useDisconnect, useIsWalletReady, useWallets,
} from '@solana/kit-plugin-wallet/react';
import { explorerLink, preview } from './config';
import { walletClient } from './wallet-client';

export function InlineError({ error, prefix }: { error: unknown; prefix?: string }) {
  if (!error) return null;
  return <p className="notice" role="alert">{prefix}{error instanceof Error ? error.message : String(error)}</p>;
}

export function ShortAddress({ value }: { value: string }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copied');
    } catch {
      setStatus('Copy failed');
    }
  }
  return (
    <span className="address">
      <span title={value}>{value.slice(0, 4)}…{value.slice(-4)}</span>
      <button type="button" className="copy" aria-label={`Copy address ${value}`} onClick={() => void copy()}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
          <rect x="5.5" y="5.5" width="8" height="8" rx="1" /><path d="M3 10V3h7" />
        </svg>
      </button>
      <span className="copy-status" role="status">{status}</span>
    </span>
  );
}

export function Wallet() {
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
        {walletAddress ? `${walletAddress.slice(0, 4)}…${walletAddress.slice(-4)}` : 'Wallet'}
      </button>
      <div className="panel wallet-options" id="wallet-options" hidden={!expanded}>
      {preview ? <p className="muted">Wallet actions are disabled in preview.</p> : connected ? (
        <>
          <ShortAddress key={connected.account.address} value={connected.account.address} />
          <button type="button" className="secondary" onClick={() => disconnect.dispatch()}>Disconnect</button>
        </>
      ) : ready ? (
        wallets.length ? wallets.map(wallet => (
          <button type="button" key={wallet.name} className="secondary"
            disabled={connect.isRunning} onClick={() => connect.dispatch(wallet)}>
            {connect.isRunning ? 'Connecting…' : `Connect ${wallet.name}`}
          </button>
        )) : <p className="muted">Open this page in a Wallet Standard wallet browser to connect.</p>
      ) : <p className="muted">Looking for wallets…</p>}
      <InlineError error={connect.error ?? disconnect.error} />
      {connected && !connected.supportedTransactionVersions.has(0) &&
        <p className="notice">Connect a wallet that supports version 0 transactions.</p>}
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
  return (
    <>
      <InlineError error={error} />
      {signature && <a className="text-link" href={explorerLink('tx', signature)}
        target="_blank" rel="noreferrer">View transaction ↗</a>}
    </>
  );
}
