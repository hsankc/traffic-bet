import { createClient } from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import { cluster, rpcUrl } from './config';

// DEMO only. The connected wallet signs and pays all transaction fees.
export const walletClient = createClient()
  .use(walletSigner({ chain: `solana:${cluster}` }))
  .use(solanaRpc({ rpcUrl, transactionConfig: { version: 0 } }));
