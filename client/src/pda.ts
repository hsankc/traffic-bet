import { getProgramDerivedAddress, getU64Encoder, getUtf8Encoder, type Address } from '@solana/kit';
import { TRAFFIC_BET_PROGRAM_ADDRESS } from '../gen/src/generated/index.ts';

/** Round accounts are seeded by their sequential id: ["round", u64 le]. */
export async function findRoundPda(id: bigint | number): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: TRAFFIC_BET_PROGRAM_ADDRESS,
    seeds: [getUtf8Encoder().encode('round'), getU64Encoder().encode(BigInt(id))],
  });
  return pda;
}
