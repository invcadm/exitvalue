/**
 * Demo-only signature proof. Generates an ephemeral ed25519 keypair, signs the
 * exact memo served by the app, posts it to the decision endpoint, and shows
 * that tampering is rejected. No funds, no wallet extension, no secret stored.
 *
 * Usage:
 *   npx tsx scripts/demo-sign.ts [treasuryId] [baseUrl]
 */
import { Keypair } from "@solana/web3.js";
import nacl from "tweetnacl";
import bs58 from "bs58";

const treasuryId = process.argv[2] ?? "atlas-dao";
const base = (process.argv[3] ?? process.env.BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");

const memoRes = await fetch(`${base}/api/memo/${encodeURIComponent(treasuryId)}`);
if (!memoRes.ok) {
  console.error(`Could not fetch memo: ${memoRes.status} ${await memoRes.text()}`);
  process.exit(1);
}
const memoJson = (await memoRes.json()) as { memo: string; memoHash: string };
const memo = memoJson.memo;
const memoHash = memoJson.memoHash;

const keypair = Keypair.generate();
const signature = nacl.sign.detached(new TextEncoder().encode(memo), keypair.secretKey);
const signer = keypair.publicKey.toBase58();

const post = await fetch(`${base}/api/decision`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    treasuryId,
    memo,
    memoHash,
    signer,
    signature: bs58.encode(signature),
    wallet: "demo-ephemeral-keypair",
  }),
});
const posted = (await post.json()) as { verified?: boolean; error?: string };
console.log(`sign:   ${post.status} verified=${posted.verified} ${posted.error ?? ""}`);
console.log(`signer: ${signer}`);
console.log(`hash:   ${memoHash}`);

const tampered = await fetch(`${base}/api/decision`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    treasuryId,
    memo: `${memo}\nTAMPERED`,
    memoHash,
    signer,
    signature: bs58.encode(signature),
  }),
});
console.log(`tamper: ${tampered.status} ${(await tampered.text()).slice(0, 160)}`);
if (tampered.status !== 400) process.exitCode = 1;
