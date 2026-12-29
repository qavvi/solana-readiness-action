// Only call with a signature-verified inspection and validated order terms.
// The pinned SDK exposes the signed instruction even without an RPC record.
export function matchesSolTransfer(tx, { sender, recipient, lamports }) {
  const n = tx.signers.length;
  if ((n !== 1 && n !== 2) || tx.lookupCount || tx.unresolvedAccountCount ||
      tx.accountKeys.length !== n + 2 || tx.instructions.length !== 1) return false;

  // The fee payer signs first. With a separate sponsor, the sender signs
  // second. Only the writable recipient and read-only System Program follow.
  const [ix] = tx.instructions;
  const writable = tx.writableAccountIndices;
  if (ix.programIndex !== n + 1 || ix.programId !== "11111111111111111111111111111111" ||
      ix.accountIndices.length !== 2 || ix.accountIndices[0] !== n - 1 || ix.accountIndices[1] !== n ||
      !writable.includes(0) || !writable.includes(n - 1) || !writable.includes(n) || writable.includes(n + 1) ||
      tx.accountKeys[n - 1] !== sender || tx.accountKeys[n] !== recipient) return false;

  // Compare the entire instruction with SystemInstruction::Transfer. Never
  // convert lamports through a floating-point number, even above 2^53.
  const expected = Buffer.alloc(12);
  expected.writeUInt32LE(2, 0);
  expected.writeBigUInt64LE(BigInt(lamports), 4);
  return ix.dataBase64 === expected.toString("base64");
}

export function matchedSolSenderScheme(tx, terms) {
  if (!matchesSolTransfer(tx, terms)) return;
  // Only the matched instruction binds the source to a verified signer.
  // A sponsor can be the first signer and use a different scheme.
  const [source] = tx.instructions[0].accountIndices;
  return tx.signers[source].scheme;
}
