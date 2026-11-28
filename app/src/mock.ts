import { address, none, some } from '@solana/kit';
import { CameraStatus, RoundStatus, Side, type Bet, type Camera, type Round } from '../../client/src/index';
import { nowSeconds } from './round';

// DEMO preview fixtures. They describe a sample scoreboard, independent of the clip and RPC.
const start = BigInt(Math.floor(nowSeconds()));
const empty = new Uint8Array(32);
// Public identifiers used only as keys for DEMO preview rows.
const keys = [
  '11111111111111111111111111111111',
  'SysvarC1ock11111111111111111111111111111111',
  'SysvarRent111111111111111111111111111111111',
  'SysvarStakeHistory1111111111111111111111111',
].map(address);

const cameraExamples = [
  { name: 'nyc-avenue-01', country: 'US', status: CameraStatus.Approved, rounds: 8n, earned: 125_000_000n, host: keys[0] },
  { name: 'motorway-aerial-01', country: 'XX', status: CameraStatus.Approved, rounds: 12n, earned: 180_000_000n, host: keys[0] },
  { name: 'tokyo-crossing-01', country: 'JP', status: CameraStatus.Pending, rounds: 0n, earned: 0n, host: keys[1] },
  { name: 'istanbul-highway-01', country: 'TR', status: CameraStatus.Approved, rounds: 6n, earned: 90_000_000n, host: keys[0] },
];
export const previewHost = keys[0];
export const previewCameras = cameraExamples.map(({ country, ...camera }, index): { publicKey: typeof keys[number]; data: Camera } => ({
  publicKey: keys[index],
  data: { ...camera, country: new TextEncoder().encode(country), discriminator: empty, registeredAt: start, bump: 0 },
}));

const fixture: Round = {
  discriminator: empty, bump: 0, id: 24n, camera: keys[0], host: keys[0], rangeLo: 10, rangeHi: 12,
  clipHash: empty, evidenceHash: empty, createdAt: start, betsCloseAt: start + 45n,
  windowEndAt: start + 66n, settleDeadline: start + 126n, settledAt: 0n,
  count: 0, status: RoundStatus.Open, winningSide: none(), bettors: 19,
  poolUnder: 720_000_000n, poolRange: 1_050_000_000n, poolOver: 1_280_000_000n, fee: 0n, feeCollected: false,
};
const finished: Round = {
  ...fixture, id: 23n, camera: keys[1], rangeLo: 5, rangeHi: 7, createdAt: start - 240n, betsCloseAt: start - 210n,
  windowEndAt: start - 203n, settledAt: start - 200n, settleDeadline: start - 143n,
  status: RoundStatus.Settled, count: 6, winningSide: some(Side.Range), fee: 50_000_000n,
};

const fixtures: Round[] = [fixture, finished, {
  ...finished, id: 22n, camera: keys[2], host: keys[1], rangeLo: 2, rangeHi: 4, count: 0,
  status: RoundStatus.Void, winningSide: none(), settledAt: 0n, fee: 0n,
}];

export const previewRounds = fixtures.map((data, index) => ({ data, address: keys[index] }));
export const previewConfig = { feeBps: 250, hostShareBps: 5000, challengeSecs: 120n };
export const previewBets = previewRounds.slice(1).map(({ data, address }): { round: Round; bet: Bet } => ({
  round: data,
  bet: { discriminator: empty, round: address, owner: keys[0], side: Side.Over, amount: 50_000_000n, placedAt: data.createdAt, bump: 0 },
}));
