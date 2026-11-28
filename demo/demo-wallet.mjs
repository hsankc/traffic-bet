// DEMO only: a Wallet Standard wallet for the recorded video, backed by a devnet
// test keypair in keys/demo-wallet.json (gitignored). It is shown to the app as
// "Demo Wallet (devnet)" and signs real devnet transactions in Node, so the
// recorded bet is a genuine on-chain transaction paid with test SOL.
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import {
  createKeyPairFromBytes, getTransactionDecoder, getTransactionEncoder, partiallySignTransaction,
} from '@solana/kit';
import { getBase58Decoder } from '@solana/kit';

const keyFile = new URL('../keys/demo-wallet.json', import.meta.url);

export const hasDemoWallet = () => existsSync(keyFile);

export async function installDemoWallet(page) {
  const secret = Uint8Array.from(JSON.parse(readFileSync(keyFile, 'utf8')));
  const keyPair = await createKeyPairFromBytes(secret);
  const publicKey = Array.from(secret.slice(32));
  const address = getBase58Decoder().decode(secret.slice(32));
  await page.exposeFunction('crosslineDemoSign', async (bytes) => {
    const transaction = getTransactionDecoder().decode(Uint8Array.from(bytes));
    const signed = await partiallySignTransaction([keyPair], transaction);
    return Array.from(getTransactionEncoder().encode(signed));
  });
  await page.evaluateOnNewDocument((address, publicKey) => {
    const listeners = new Set();
    let connected = false;
    const icon = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#141210"/><path d="M7 21 25 11" stroke="#d9b13a" stroke-width="3" stroke-linecap="round"/></svg>')}`;
    const account = Object.freeze({
      address, publicKey: new Uint8Array(publicKey), chains: ['solana:devnet'],
      features: ['solana:signTransaction'], label: 'Demo wallet',
    });
    const wallet = {
      version: '1.0.0',
      name: 'Demo Wallet (devnet)',
      icon,
      chains: ['solana:devnet'],
      get accounts() { return connected ? [account] : []; },
      features: {
        'standard:connect': { version: '1.0.0', connect: async () => {
          connected = true;
          listeners.forEach((listener) => listener({ accounts: wallet.accounts }));
          return { accounts: wallet.accounts };
        } },
        'standard:disconnect': { version: '1.0.0', disconnect: async () => {
          connected = false;
          listeners.forEach((listener) => listener({ accounts: wallet.accounts }));
        } },
        'standard:events': { version: '1.0.0', on: (event, listener) => {
          if (event !== 'change') return () => {};
          listeners.add(listener);
          return () => listeners.delete(listener);
        } },
        'solana:signTransaction': {
          version: '1.0.0',
          supportedTransactionVersions: ['legacy', 0],
          signTransaction: (...inputs) => Promise.all(inputs.map(async ({ transaction }) =>
            ({ signedTransaction: new Uint8Array(await window.crosslineDemoSign(Array.from(transaction))) }))),
        },
      },
    };
    const callback = ({ register }) => register(wallet);
    window.addEventListener('wallet-standard:app-ready', ({ detail }) => callback(detail));
    try {
      window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: callback }));
    } catch { /* the app-ready listener covers late apps */ }
  }, address, publicKey);
  return address;
}

/** Connect the demo wallet, pick Range, stake 0.05 and place the bet. */
export async function walletBet(page) {
  const click = async (selector) => {
    const element = await page.waitForSelector(selector, { visible: true, timeout: 8000 });
    await element.click();
    await element.dispose();
  };
  await delay(900);
  await click('.wallet-trigger');
  await delay(1100);
  await page.locator('#wallet-options button').filter((button) => button.textContent.includes('Demo Wallet'))
    .setTimeout(5000).click();
  await page.waitForSelector('.wallet-trigger .wallet-balance', { timeout: 8000 })
    .catch(() => console.warn('Wallet balance did not appear'));
  await delay(1600);
  await click('.wallet-trigger');
  await delay(700);
  await click('.gs-card.gs-range:enabled');
  await delay(800);
  // 0.05 is the default stake; tapping its chip is only for the viewer.
  await page.locator('.gs-chips button:enabled').filter((button) => button.textContent === '+0.05')
    .setTimeout(3000).click().catch(() => undefined);
  await delay(1300);
  await click('.gs-bet:enabled');
  await page.waitForFunction(() => /Bet placed|Bahis alındı/.test(document.querySelector('.gs-bet')?.textContent ?? ''), { timeout: 20000 })
    .catch(() => console.warn('The bet was not confirmed during the shot'));
}
