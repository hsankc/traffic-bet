// Operator-side chain access (lead-owned). DEMO: devnet test SOL only.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, createKeyPairSignerFromBytes, type KeyPairSigner } from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { signerFromFile } from '@solana/kit-plugin-signer';
import { sha256Hex, type Evidence } from '@traffic-bet/client';

export const RPC_URLS: Record<string, string> = {
  devnet: 'https://api.devnet.solana.com',
  localnet: 'http://127.0.0.1:8899',
};

export const ROOT = new URL('../../', import.meta.url);
export const PUBLIC_DIR = new URL('app/public/', ROOT);
export const rpcUrl = () => process.env.RPC_URL ?? RPC_URLS[process.env.CLUSTER ?? 'devnet'];

export function keypairPath(): string {
  return process.env.KEYPAIR ?? join(homedir(), '.config', 'solana', 'id.json');
}

/** A Kit client that signs and pays with the keypair file at `path`. */
export function clientFor(path: string) {
  const url = rpcUrl();
  if (!url) throw new Error(`unknown cluster ${process.env.CLUSTER}`);
  return createClient()
    .use(signerFromFile(path))
    .use(solanaRpc({ rpcUrl: url, transactionConfig: { version: 0 } }));
}

export const connect = () => clientFor(keypairPath());
export type OperatorClient = Awaited<ReturnType<typeof connect>>;

/**
 * Returns the path of a demo keypair under keys/ (gitignored), creating it in
 * the Solana CLI format ([32-byte seed, 32-byte public key]) if missing.
 */
export async function demoKeypair(group: string, name: string): Promise<string> {
  const dir = new URL(`keys/${group}/`, ROOT);
  mkdirSync(dir, { recursive: true });
  const file = new URL(`${name}.json`, dir);
  if (!existsSync(file)) {
    const kp = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair;
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    writeFileSync(file, JSON.stringify([...pkcs8.slice(-32), ...raw]));
  }
  return fileURLToPath(file);
}

export async function signerAt(path: string): Promise<KeyPairSigner> {
  return createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(readFileSync(path, 'utf8'))));
}

export interface ClipConfig {
  id: string;
  file: string;
  /** On-chain camera name (PDA seed with the host key). */
  name: string;
  title: string;
  city: string;
  /** ISO 3166-1 alpha-2; XX = undisclosed. */
  country: string;
  duration: number;
  line: number;
  sha256?: string;
  count: { axis: 'x' | 'y'; pos: number; roi: [number, number, number, number] };
}

export function loadClips(): ClipConfig[] {
  return JSON.parse(readFileSync(new URL('clips/clips.json', PUBLIC_DIR), 'utf8'));
}

/** Each demo camera has its own host wallet. */
export const hostKeypair = (clip: ClipConfig) => demoKeypair('hosts', clip.name);

/** Reads a clip and its published evidence and checks they belong together. */
export async function loadRoundMaterial(clip: ClipConfig) {
  const clipBytes = readFileSync(new URL(`clips/${clip.file}`, PUBLIC_DIR));
  const clipSha = await sha256Hex(clipBytes);
  if (clip.sha256 && clip.sha256 !== clipSha) {
    throw new Error(`${clip.id}: clips.json sha256 does not match the file`);
  }
  const evidenceBytes = readFileSync(new URL(`evidence/${clip.id}.json`, PUBLIC_DIR));
  const evidenceSha = await sha256Hex(evidenceBytes);
  const evidence = JSON.parse(evidenceBytes.toString('utf8')) as Evidence;
  if (evidence.clipSha256 !== clipSha) {
    throw new Error(`${clip.id}: evidence was made for a different clip`);
  }
  return { clipSha, evidenceSha, evidence };
}

export const nowSecs = () => Math.floor(Date.now() / 1000);
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retries a re-entrant step when the public RPC rate-limits or times out. */
export async function retry<T>(fn: () => Promise<T>, tries = 8, anyError = false): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const text = `${(err as Error).message} ${((err as { cause?: Error }).cause)?.message ?? ''}`;
      if (attempt >= tries || (!anyError && !/429|too many|fetch failed|websocket|timed? ?out|econnreset|blockhash|node is behind/i.test(text))) throw err;
      console.log(`retrying after: ${text.slice(0, 90)}`);
      await sleep(Math.min(30_000, 2500 * 2 ** attempt));
    }
  }
}

export function numArg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
}
