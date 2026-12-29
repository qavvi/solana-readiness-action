import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inspectReadiness } from "@qavvi/capsules/readiness";
import { matchedSolSenderScheme, matchesSolTransfer } from "../src/transfer.mjs";

// Isolate the layout checks. Altered inspections below are synthetic and
// cannot be passed to the Action, which always verifies wire signatures.
const tx = inspectReadiness(readFileSync("fixtures/mixed-transfer.bin"));
const [ix] = tx.instructions;
const terms = { sender: tx.accountKeys[1], recipient: tx.accountKeys[2], lamports: "1" };
const edited = changes => ({ ...tx, instructions: [{ ...ix, ...changes }] });

test("only the verified instruction source determines the matched SOL sender scheme", () => {
  assert.equal(matchedSolSenderScheme(tx, terms), "Ed25519");
  // Synthetic inspection only. The mixed wire fixture has the opposite roles.
  const reversed = { ...tx, feePayerScheme: "Ed25519", signers: [
    { ...tx.signers[0], scheme: "Ed25519" }, { ...tx.signers[1], scheme: "ML-DSA-44" },
  ] };
  assert.equal(matchedSolSenderScheme(reversed, terms), "ML-DSA-44");
  assert.equal(matchedSolSenderScheme(reversed, { ...terms, sender: tx.feePayer }), undefined);
  assert.equal(matchedSolSenderScheme(edited({ accountIndices: [0, 2] }), terms), undefined);
});

test("direct SOL transfer matching rejects additional or unresolved accounts and altered privileges", () => {
  assert.equal(matchesSolTransfer(tx, terms), true);
  for (const candidate of [
    { ...tx, lookupCount: 1 },
    { ...tx, unresolvedAccountCount: 1 },
    { ...tx, accountKeys: [...tx.accountKeys, tx.feePayer] },
    { ...tx, writableAccountIndices: [1, 2] },
    { ...tx, writableAccountIndices: [0, 2] },
    { ...tx, writableAccountIndices: [0, 1] },
    { ...tx, writableAccountIndices: [0, 1, 2, 3] },
    { ...tx, instructions: [ix, ix] },
    edited({ accountIndices: [0, 2] }),
    edited({ accountIndices: [1, 0] }),
    edited({ accountIndices: [1, 2, 0] }),
    edited({ programId: tx.feePayer }),
    edited({ dataBase64: "AwAAAAEAAAAAAAAA" }),
    edited({ dataBase64: ix.dataBase64 + "AA==" }),
  ]) assert.equal(matchesSolTransfer(candidate, terms), false);
});

test("the signed u64 amount must match exactly above the safe integer limit", () => {
  const candidate = edited({ dataBase64: Buffer.from("020000000100000000002000", "hex").toString("base64") });
  assert.equal(matchesSolTransfer(candidate, { ...terms, lamports: "9007199254740993" }), true);
  assert.equal(matchesSolTransfer(candidate, { ...terms, lamports: "9007199254740992" }), false);
});
