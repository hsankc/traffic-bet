import { TRAFFIC_BET_PROGRAM_ADDRESS } from '../../client/src/index';

const params = new URLSearchParams(window.location.search);
export const preview = params.get('mock') === '1';
export const cluster = params.get('cluster') === 'localnet' ? 'localnet' : 'devnet';
export const rpcUrl = cluster === 'localnet' ? 'http://127.0.0.1:8899' : 'https://api.devnet.solana.com';
export const programAddress = TRAFFIC_BET_PROGRAM_ADDRESS;

export function explorerLink(type: 'address' | 'tx', value: string) {
  const query = cluster === 'localnet'
    ? new URLSearchParams({ cluster: 'custom', customUrl: rpcUrl })
    : new URLSearchParams({ cluster });
  return `https://explorer.solana.com/${type}/${value}?${query}`;
}
