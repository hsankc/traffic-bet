import { createClient } from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import { cluster, rpcUrl } from './config';

// The public devnet RPC answers 429 (Too Many Requests) when an IP sends too much, e.g. a shared
// library or campus network. Retry those calls a few times with backoff instead of failing the action.
if (typeof window !== 'undefined' && !(window as { rpcRetry?: boolean }).rpcRetry) {
  (window as { rpcRetry?: boolean }).rpcRetry = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(rpcUrl)) return nativeFetch(input, init);
    for (let attempt = 0; ; attempt++) {
      const response = await nativeFetch(input, init);
      if (response.status !== 429 || attempt >= 4) return response;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt + Math.random() * 300));
    }
  };
}

// DEMO only. The connected wallet signs and pays all transaction fees.
export const walletClient = createClient()
  .use(walletSigner({ chain: `solana:${cluster}` }))
  .use(solanaRpc({ rpcUrl, transactionConfig: { version: 0 } }));
