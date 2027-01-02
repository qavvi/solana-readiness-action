import { appendFileSync } from "node:fs";
import { assessReadiness, inspectReadiness, verifyReadinessExecution } from "@qavvi/capsules/readiness";
import { ChecksumMismatch, readInputs } from "./read.mjs";
import { checkedLoadedAccountsDataSize, exceedsSignedComputeLimit } from "./compute.mjs";
import { matchedSolSenderScheme } from "./transfer.mjs";
import { planSignerBudget } from "@qavvi/capsules/benchmark";
import bs58 from "bs58";

const descriptions = {
  "invalid-policy": "Check true or false flags and byte limits from 0 to 8192. Supply baseline and max-growth together. Use 64 lowercase hex digits for baseline-sha256. Preserving ML positions requires a pinned baseline.",
  "invalid-evidence-pins": "Supply 64 lowercase hex digits for transaction-sha256 and, only with a separate record, record-sha256.",
  "missing-wire-pin": "Supply wire-sha256 from the reviewed signed binary when require-wire-pin is true.",
  "invalid-wire-pin": "Use 64 lowercase hex digits for wire-sha256.",
  "wire-checksum-mismatch": "The signed transaction bytes differ from the reviewed binary.",
  "transaction-checksum-mismatch": "The transaction file differs from the reviewed file.",
  "record-checksum-mismatch": "The separate record differs from the reviewed file.",
  "invalid-input": "Check the workspace path, size and file format. Use a separate record only with signed binary input.",
  "missing-transaction-id": "Set expected-transaction-id from a trusted source when require-transaction-id is true.",
  "transaction-id-mismatch": "The verified candidate does not match the expected transaction ID.",
  "missing-fee-payer": "Set expected-fee-payer from a trusted source when require-fee-payer is true.",
  "invalid-fee-payer": "Supply a nonzero 32-byte Solana address in base58 for expected-fee-payer.",
  "fee-payer-mismatch": "The first signer of the verified candidate differs from the expected fee payer.",
  "missing-sol-transfer": "Set expected-sender, expected-recipient and expected-lamports together from the approved order.",
  "invalid-sol-transfer": "Use distinct nonzero Solana addresses and a positive decimal u64 amount in lamports without leading zeros.",
  "sol-transfer-mismatch": "The signed candidate must contain only the expected direct SOL transfer. Check the accounts, amount and instructions.",
  "missing-sol-reference": "Supply sol-reference and sol-reference-sha256 together for the second SOL observation.",
  "invalid-sol-reference-pin": "Use 64 lowercase hex digits for sol-reference-sha256.",
  "sol-reference-checksum-mismatch": "The SOL reference differs from its reviewed file.",
  "invalid-sol-reference": "Use a separate pinned getTransaction JSON file with a successful direct SOL balance replay.",
  "sol-reference-mismatch": "The signed transaction or reported SOL execution details differ between observations.",
  "missing-fee-limit": "Set max-fee-lamports when require-fee-limit is true.",
  "invalid-fee-limit": "Supply a positive decimal u64 fee limit in lamports without leading zeros.",
  "fee-limit-exceeded": "The reported fee for the reviewed SOL transfer exceeds the approved limit.",
  "missing-compute-limit": "Set max-compute-units when require-compute-limit is true.",
  "invalid-compute-limit": "Use a nonnegative safe decimal integer without leading zeros for max-compute-units.",
  "compute-unavailable": "The replayed candidate must report meta.computeUnitsConsumed.",
  "compute-limit-exceeded": "The candidate reports more compute units than the approved limit.",
  "missing-slot-window": "Set both first-slot and last-slot from the approved order.",
  "invalid-slot-window": "Use positive safe decimal integers without leading zeros. The first slot cannot exceed the last.",
  "slot-outside-window": "The candidate reports the SOL transfer outside the approved slot window.",
  "invalid-transaction": "Check the signed bytes, transaction version and all required signatures.",
  "invalid-signer-plan": "List one ML-DSA-44 or Ed25519 per signer in signed order, payer first, separated by commas without spaces. Keep existing ML-DSA-44 signers.",
  "invalid-record": "The snapshot is invalid or does not match the signed transaction.",
  "invalid-baseline": "Check the separate baseline file, its checksum, signed bytes and any included snapshot.",
  "missing-baseline-pin": "Set baseline-sha256 from a reviewed source when require-baseline-pin is true.",
  "baseline-execution-failed": "The baseline snapshot reports failed execution.",
  "baseline-projection-unavailable": "The baseline needs resolved lookup tables and a supported v2 layout.",
  "ml-position-regression": "A required ML-DSA-44 signer position is missing or uses another scheme. Check signed order, starting with the payer.",
  "growth-exceeded": "The projected transaction grew by more bytes than max-growth allows.",
  "execution-failed": "The supplied snapshot reports failed execution.",
  "replay-unavailable": "Provide a matching snapshot for a supported transfer with verifiable balance changes.",
  "projection-unavailable": "Resolve lookup tables and check the v2 account and instruction limits.",
  "over-limit": "The projected transaction exceeds the v2 size limit.",
  "insufficient-room": "The projected size leaves less space than min-free requires.",
  "ed25519-present": "At least one signer still uses Ed25519.",
  "payer-not-ml": "The fee payer must use ML-DSA-44.",
  "sender-not-ml": "The SOL sender must use ML-DSA-44.",
};

function flag(name) {
  const value = process.env["INPUT_" + name] ?? "false";
  if (value !== "true" && value !== "false") throw Error();
  return value === "true";
}

function byteLimit(value) {
  if (!/^(0|[1-9][0-9]{0,3})$/.test(value) || Number(value) > 8192) throw Error();
  return Number(value);
}

// Match the Capsules address format without assuming an Ed25519 key.
// Limit work before decoding a workflow input.
function validAddress(value) {
  if (value.length < 32 || value.length > 44) return false;
  const bytes = bs58.decodeUnsafe(value);
  return bytes?.length === 32 && bytes.some(b => b !== 0) && bs58.encode(bytes) === value;
}

function positiveU64(value) {
  return /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= 0xffff_ffff_ffff_ffffn;
}

function transferPolicy(needsOrder) {
  const required = flag("REQUIRE-SOL-TRANSFER") || needsOrder;
  const sender = process.env["INPUT_EXPECTED-SENDER"];
  const recipient = process.env["INPUT_EXPECTED-RECIPIENT"];
  const lamports = process.env["INPUT_EXPECTED-LAMPORTS"];
  if (!required && !sender && !recipient && !lamports) return {};
  if (!sender || !recipient || !lamports) return { issue: "missing-sol-transfer" };
  if (!validAddress(sender) || !validAddress(recipient) || sender === recipient ||
      !positiveU64(lamports))
    return { issue: "invalid-sol-transfer" };
  return { terms: { sender, recipient, lamports } };
}

function slotPolicy() {
  const required = flag("REQUIRE-SLOT-WINDOW");
  const first = process.env["INPUT_FIRST-SLOT"];
  const last = process.env["INPUT_LAST-SLOT"];
  if (!required && !first && !last) return {};
  if (!first || !last) return { issue: "missing-slot-window" };
  const slot = value => /^[1-9][0-9]{0,15}$/.test(value) && Number.isSafeInteger(Number(value));
  if (!slot(first) || !slot(last) || Number(first) > Number(last))
    return { issue: "invalid-slot-window" };
  return { bounds: { first: Number(first), last: Number(last) } };
}

function evidencePins(record, needsPins) {
  const required = flag("REQUIRE-EVIDENCE-PINS") || needsPins;
  const transactionPin = process.env["INPUT_TRANSACTION-SHA256"];
  const recordPin = process.env["INPUT_RECORD-SHA256"];
  const wirePin = process.env["INPUT_WIRE-SHA256"];
  const digest = /^[a-f0-9]{64}$/;
  if (flag("REQUIRE-WIRE-PIN") && !wirePin) return { issue: "missing-wire-pin" };
  if (wirePin && !digest.test(wirePin)) return { issue: "invalid-wire-pin" };
  // A reviewed binary cannot stand in for approval of the containing record.
  if (!required && !wirePin && !transactionPin && !recordPin) return {};
  if (!digest.test(transactionPin ?? "") || (record ? !digest.test(recordPin ?? "") : recordPin))
    return { issue: "invalid-evidence-pins" };
  return { transactionPin, recordPin, wirePin };
}

function comparisonPolicy(sha256) {
  const baseline = process.env.INPUT_BASELINE;
  const growth = process.env["INPUT_MAX-GROWTH"];
  const preserve = flag("PRESERVE-ML-POSITIONS");
  if (preserve && !sha256) throw Error();
  if (!baseline && !growth && !sha256) return null;
  if (!baseline || (sha256 && !/^[a-f0-9]{64}$/.test(sha256))) throw Error();
  return { baseline, maxGrowth: byteLimit(growth), sha256, preserve };
}

function projectPlan(input, tx) {
  // Bound the input by verified signer count before splitting.
  if (input.length >= tx.signers.length * "ML-DSA-44,".length) throw Error();
  const schemes = input.split(",");
  if (schemes.length !== tx.signers.length) throw Error();
  let mlDsa44 = 0;
  for (const [index, scheme] of schemes.entries()) {
    if (scheme === "ML-DSA-44") mlDsa44++;
    else if (scheme !== "Ed25519" || tx.signers[index].scheme !== "Ed25519") throw Error();
  }
  const ed25519 = schemes.length - mlDsa44;
  // The classic message length is not the v2 envelope length. Respect unavailable layouts.
  const budget = tx.projection && planSignerBudget({
    messageBytes: tx.projection.messageBytes, mlDsa44, ed25519,
  });
  return {
    "plan-fee-payer-scheme": schemes[0],
    "plan-ml-dsa-44": mlDsa44,
    "plan-ed25519": ed25519,
    "plan-projected-bytes": budget?.wireBytes ?? "",
    "plan-remaining-bytes": budget?.remainingBytes ?? "",
    "plan-fits": budget?.fitsSizeLimit ?? "",
  };
}

// The pinned SDK checks values. Require the evidence in the file itself,
// even on a host that supplies matching defaults through the prototype.
function requireFields(value, names) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !names.every(name => Object.hasOwn(value, name))) throw Error();
}

function checkSnapshot({ wire, snapshot }, tx) {
  requireFields(snapshot, ["transaction", "version", "slot", "meta"]);
  const { meta } = snapshot;
  requireFields(meta, ["err", "fee", "preBalances", "postBalances"]);
  // The pinned SDK reads meta.err but ignores a conflicting error field.
  if (Object.hasOwn(meta, "error")) throw Error();
  if ("loadedAddresses" in meta && !Object.hasOwn(meta, "loadedAddresses")) throw Error();
  // The SDK treats a missing count as optional. Mask any inherited default
  // before replay so only a value from this file can satisfy a compute limit.
  const record = Object.hasOwn(meta, "computeUnitsConsumed") ? snapshot :
    { ...snapshot, meta: { ...meta, computeUnitsConsumed: null } };
  const replay = verifyReadinessExecution(wire, record);
  if (exceedsSignedComputeLimit(tx, replay)) throw Error();
  const loadedBytes = checkedLoadedAccountsDataSize(meta, replay.execution === "success" ? tx.config : null);
  // The SDK ignores position. Solana Kit v1 archives can quote it, just
  // like their slot and compute count. Use the verified wire version and
  // keep replayable records (including both SOL observations) numeric.
  let index = Object.hasOwn(snapshot, "transactionIndex") ? snapshot.transactionIndex : null;
  if (tx.version === 1 && replay.verification === "reported-only" && typeof index === "string" &&
      /^(0|[1-9][0-9]{0,15})$/.test(index)) index = Number(index);
  if (index !== null && (!Number.isSafeInteger(index) || index < 0)) throw Error();
  if (replay.verification === "edgenet-swap") {
    requireFields(meta, ["preTokenBalances", "postTokenBalances"]);
    for (const rows of [meta.preTokenBalances, meta.postTokenBalances]) {
      for (const row of rows) {
        requireFields(row, ["accountIndex", "owner", "mint", "programId", "uiTokenAmount"]);
        requireFields(row.uiTokenAmount, ["amount", "decimals"]);
      }
    }
  }
  return { replay, index, loadedBytes };
}

// A migration baseline can describe a different transaction. A payment
// reference must describe this exact signed wire and the same ledger changes.
function matchesReference(path, pin, candidate, tx, { replay, index, loadedBytes }) {
  const other = readInputs(process.env.GITHUB_WORKSPACE, path, undefined, { transactionPin: pin });
  if (!other.snapshot || candidate.files.includes(other.files[0])) throw Error();
  // Reuse the verified inspection only when every signed byte matches.
  const sameWire = Buffer.from(candidate.wire).equals(other.wire);
  const { replay: observed, index: position, loadedBytes: otherBytes } =
    checkSnapshot(other, sameWire ? tx : inspectReadiness(other.wire));
  if (observed.execution !== "success" || !observed.balanceReplayVerified ||
      observed.verification !== "system-transfers" || observed.transfers.length !== 1) throw Error();
  // Two valid v2 signatures can cover the same message and share its ID.
  return sameWire &&
    replay.slot === observed.slot && index === position &&
    replay.feeLamports === observed.feeLamports &&
    replay.computeUnitsConsumed === observed.computeUnitsConsumed && loadedBytes === otherBytes &&
    replay.accountDeltas.length === observed.accountDeltas.length &&
    replay.accountDeltas.every((account, i) => {
      const otherAccount = observed.accountDeltas[i];
      return account.address === otherAccount.address &&
        account.preLamports === otherAccount.preLamports &&
        account.postLamports === otherAccount.postLamports;
    });
}

function compare({ baseline, maxGrowth, sha256, preserve }, files, tx, issues) {
  const prior = readInputs(process.env.GITHUB_WORKSPACE, baseline, undefined, { transactionPin: sha256 });
  if (files.includes(prior.files[0])) throw Error();
  // Only the candidate must satisfy today's limits and migration requirements.
  const before = inspectReadiness(prior.wire);
  if (prior.snapshot !== undefined) {
    const { replay } = checkSnapshot(prior, before);
    if (replay.execution === "failed") issues.push("baseline-execution-failed");
  }
  if (!before.projection) issues.push("baseline-projection-unavailable");
  const metrics = {
    "baseline-pinned": Boolean(sha256),
    "baseline-format": before.format,
    "baseline-signatures-verified": before.signaturesVerified,
    "baseline-wire-bytes": before.wireBytes,
    "baseline-projected-bytes": before.projection?.wireBytes ?? "",
    "baseline-remaining-bytes": before.projection?.remainingBytes ?? "",
    "projected-growth-bytes": "",
    "growth-remaining-bytes": "",
  };
  if (preserve) {
    // Compare verified layouts only. Missing positions count as losses and
    // a different ML signer elsewhere cannot compensate for a lost position.
    let required = 0;
    let lost = 0;
    for (const [index, signer] of before.signers.entries()) {
      if (signer.scheme !== "ML-DSA-44") continue;
      required++;
      if (tx.signers[index]?.scheme !== "ML-DSA-44") lost++;
    }
    metrics["baseline-ml-positions"] = required;
    metrics["lost-ml-positions"] = lost;
    if (lost) issues.push("ml-position-regression");
  }
  if (before.projection && tx.projection) {
    const growth = tx.projection.wireBytes - before.projection.wireBytes;
    metrics["projected-growth-bytes"] = growth;
    metrics["growth-remaining-bytes"] = maxGrowth - growth;
    if (growth > maxGrowth) issues.push("growth-exceeded");
  }
  return metrics;
}

function evaluate() {
  let stage = "invalid-policy";
  try {
    const free = byteLimit(process.env["INPUT_MIN-FREE"] ?? "0");
    // An empty workflow variable must not silently disable a required
    // comparison, even if every comparison input was supplied by variables.
    const baselinePin = process.env["INPUT_BASELINE-SHA256"];
    if (flag("REQUIRE-BASELINE-PIN") && !baselinePin)
      return { issues: ["missing-baseline-pin"] };
    const policy = comparisonPolicy(baselinePin);
    const requireMlDsa44 = flag("REQUIRE-ML");
    const requirePayer = flag("REQUIRE-ML-PAYER");
    const requireSender = flag("REQUIRE-ML-SENDER");
    const feeLimit = process.env["INPUT_MAX-FEE-LAMPORTS"];
    if (flag("REQUIRE-FEE-LIMIT") && !feeLimit) return { issues: ["missing-fee-limit"] };
    if (feeLimit && !positiveU64(feeLimit)) return { issues: ["invalid-fee-limit"] };
    const computeInput = process.env["INPUT_MAX-COMPUTE-UNITS"];
    if (flag("REQUIRE-COMPUTE-LIMIT") && !computeInput) return { issues: ["missing-compute-limit"] };
    if (computeInput && (!/^(0|[1-9][0-9]{0,15})$/.test(computeInput) || !Number.isSafeInteger(Number(computeInput))))
      return { issues: ["invalid-compute-limit"] };
    const computeLimit = computeInput ? Number(computeInput) : undefined;
    const slots = slotPolicy();
    if (slots.issue) return { issues: [slots.issue] };
    const { bounds } = slots;
    const reference = process.env["INPUT_SOL-REFERENCE"];
    const referencePin = process.env["INPUT_SOL-REFERENCE-SHA256"];
    if ((flag("REQUIRE-SOL-REFERENCE") || reference || referencePin) && (!reference || !referencePin))
      return { issues: ["missing-sol-reference"] };
    if (referencePin && !/^[a-f0-9]{64}$/.test(referencePin))
      return { issues: ["invalid-sol-reference-pin"] };
    const needsPinnedReplay = Boolean(bounds || reference) || computeLimit !== undefined;
    const requireReplay = flag("REQUIRE-REPLAY") || Boolean(feeLimit) || needsPinnedReplay;
    // Actions may supply an empty string for an unset workflow variable.
    const requireId = flag("REQUIRE-TRANSACTION-ID");
    const expectedId = process.env["INPUT_EXPECTED-TRANSACTION-ID"];
    if (requireId && !expectedId) return { issues: ["missing-transaction-id"] };
    const expectedPayer = process.env["INPUT_EXPECTED-FEE-PAYER"];
    if ((flag("REQUIRE-FEE-PAYER") || feeLimit) && !expectedPayer) return { issues: ["missing-fee-payer"] };
    if (expectedPayer && !validAddress(expectedPayer)) return { issues: ["invalid-fee-payer"] };
    const { terms, issue } = transferPolicy(requireSender || Boolean(feeLimit || bounds || reference));
    if (issue) return { issues: [issue] };
    const record = process.env.INPUT_RECORD;
    // Slot and compute usage are RPC metadata. Require approval of the complete record
    // even when the workflow already pinned the signed transaction.
    const pins = evidencePins(record, needsPinnedReplay);
    if (pins.issue) return { issues: [pins.issue] };
    stage = "invalid-input";
    const candidate = readInputs(
      process.env.GITHUB_WORKSPACE, process.env.INPUT_TRANSACTION, record, pins,
    );
    const { wire, snapshot, files } = candidate;

    stage = "invalid-transaction";
    const { inspection: tx, issues } = assessReadiness(wire, {
      minFreeBytes: free,
      requireMlDsa44,
    });
    // Match only verified candidate instructions and signers. Ignore
    // order labels in the snapshot and any transfer in the baseline.
    if (expectedId && tx.transactionId !== expectedId)
      return { issues: ["transaction-id-mismatch"] };
    if (expectedPayer && tx.feePayer !== expectedPayer)
      return { issues: ["fee-payer-mismatch"] };
    const senderScheme = terms && matchedSolSenderScheme(tx, terms);
    if (terms && !senderScheme)
      return { issues: ["sol-transfer-mismatch"] };
    if (!requireMlDsa44) {
      if (requirePayer && tx.feePayerScheme !== "ML-DSA-44") issues.push("payer-not-ml");
      if (requireSender && senderScheme !== "ML-DSA-44") issues.push("sender-not-ml");
    }
    stage = "invalid-record";
    const observation = snapshot === undefined ? null : checkSnapshot(candidate, tx);
    const replay = observation?.replay;
    let feeWithinLimit, slotInWindow, referenceMatched;
    if (replay?.execution === "failed") issues.push("execution-failed");
    else if (requireReplay && !replay?.balanceReplayVerified) issues.push("replay-unavailable");
    else if (feeLimit || bounds || reference) {
      // Only successful replay of the candidate's direct transfer qualifies.
      if (replay.execution !== "success" || replay.verification !== "system-transfers" ||
          replay.transfers.length !== 1) return { issues: ["invalid-record"] };
      if (feeLimit) {
        // The payer's total debit can include the payment itself.
        feeWithinLimit = BigInt(replay.feeLamports) <= BigInt(feeLimit);
        if (!feeWithinLimit) issues.push("fee-limit-exceeded");
      }
      if (bounds) {
        slotInWindow = replay.slot >= bounds.first && replay.slot <= bounds.last;
        if (!slotInWindow) issues.push("slot-outside-window");
      }
      if (reference) {
        stage = "invalid-sol-reference";
        if (!matchesReference(reference, referencePin, candidate, tx, observation))
          return { issues: ["sol-reference-mismatch"] };
        referenceMatched = true;
      }
    }

    // Only fixed labels, counts and booleans leave the verifier.
    const metrics = {
      format: tx.format,
      "signatures-verified": tx.signaturesVerified,
      "fee-payer-scheme": tx.feePayerScheme,
      "ml-dsa-44": tx.mlDsa44,
      ed25519: tx.ed25519,
      "wire-bytes": tx.wireBytes,
      "projected-bytes": tx.projection?.wireBytes ?? "",
      "remaining-bytes": tx.projection?.remainingBytes ?? "",
      "balance-replay-verified": replay?.balanceReplayVerified ?? false,
    };
    if (pins.transactionPin) metrics["transaction-pinned"] = true;
    if (pins.recordPin) metrics["record-pinned"] = true;
    if (pins.wirePin) metrics["wire-pinned"] = true;
    if (referenceMatched) metrics["sol-reference-matched"] = true;
    if (expectedId) metrics["transaction-id-matched"] = true;
    if (expectedPayer) metrics["fee-payer-matched"] = true;
    if (senderScheme) {
      metrics["sol-transfer-matched"] = true;
      metrics["sol-sender-scheme"] = senderScheme;
    }
    if (computeLimit !== undefined && replay?.execution === "success" && replay.balanceReplayVerified) {
      const units = replay.computeUnitsConsumed;
      if (units == null) issues.push("compute-unavailable");
      else {
        metrics["reported-compute-within-limit"] = units <= computeLimit;
        if (units > computeLimit) issues.push("compute-limit-exceeded");
      }
    }
    if (feeWithinLimit !== undefined) metrics["fee-within-limit"] = feeWithinLimit;
    if (slotInWindow !== undefined) metrics["reported-slot-in-window"] = slotInWindow;
    const plan = process.env["INPUT_SIGNER-PLAN"];
    if (plan) {
      stage = "invalid-signer-plan";
      Object.assign(metrics, projectPlan(plan, tx));
    }
    if (policy) {
      stage = "invalid-baseline";
      Object.assign(metrics, compare(policy, files, tx, issues));
    }
    return {
      metrics, issues, free, hasRecord: Boolean(replay), maxGrowth: policy?.maxGrowth,
      requireMlDsa44, requirePayer, requireSender, requireReplay,
    };
  } catch (error) {
    if (stage === "invalid-sol-reference" && error instanceof ChecksumMismatch)
      return { issues: ["sol-reference-checksum-mismatch"] };
    // Keep the existing invalid-baseline result for a baseline checksum failure.
    if (stage === "invalid-input" && error instanceof ChecksumMismatch) {
      if (error.role === "wire") return { issues: ["wire-checksum-mismatch"] };
      return { issues: [error.role === "record" ? "record-checksum-mismatch" : "transaction-checksum-mismatch"] };
    }
    // Filesystem, parser and SDK errors can include caller-controlled text.
    return { issues: [stage] };
  }
}

function displayBytes(bytes) {
  return bytes === "" ? "Unavailable" : bytes;
}

function signerRequirement(all, payer, sender) {
  if (all) return "All signers";
  if (payer && sender) return "Fee payer and SOL sender";
  if (sender) return "SOL sender only";
  return payer ? "Fee payer only" : "No";
}

function report({ issues, metrics, free, hasRecord, maxGrowth, requireMlDsa44, requirePayer, requireSender, requireReplay }) {
  const passed = issues.length === 0;
  const outputs = { passed, issues: issues.join(","), ...metrics };
  const rows = ["## Solana readiness " + (passed ? "passed" : "failed"), ""];
  if (metrics) {
    const m = metrics;
    const mlRequired = signerRequirement(requireMlDsa44, requirePayer, requireSender);
    const replay = m["balance-replay-verified"] ? "Verified" : hasRecord ? "Unavailable" : "No snapshot";
    rows.push(
      "| Check | Result |",
      "| --- | --- |",
      "| Signed transaction | " + m.format + ", " + m["wire-bytes"] + " bytes |",
      ...(m["transaction-pinned"] ? ["| Transaction file SHA-256 | Matched |"] : []),
      ...(m["record-pinned"] ? ["| Record file SHA-256 | Matched |"] : []),
      ...(m["wire-pinned"] ? ["| Signed binary SHA-256 | Matched |"] : []),
      ...(m["transaction-id-matched"] ? ["| Expected transaction ID | Matched |"] : []),
      "| Fee payer | " + m["fee-payer-scheme"] + " |",
      ...(m["fee-payer-matched"] ? ["| Expected fee payer | Matched |"] : []),
      ...(m["sol-transfer-matched"] ? [
        "| Expected SOL transfer | Matched |",
        "| SOL sender | " + m["sol-sender-scheme"] + " |",
      ] : []),
      ...(m["sol-reference-matched"] ? ["| SOL reference | Matched |"] : []),
      "| Verified signatures | " + m["ml-dsa-44"] + " ML-DSA-44, " + m.ed25519 + " Ed25519 |",
      "| ML-DSA-44 required | " + mlRequired + " |",
      "| Projected v2 bytes | " + displayBytes(m["projected-bytes"]) + " |",
      "| Remaining bytes | " + displayBytes(m["remaining-bytes"]) + " |",
      "| Required free bytes | " + free + " |",
      "| Balance replay | " + replay + " |",
      "| Balance replay required | " + (requireReplay ? "Yes" : "No") + " |",
      ...(Object.hasOwn(m, "fee-within-limit")
        ? ["| Reported SOL fee | " + (m["fee-within-limit"] ? "Within limit" : "Over limit") + " |"]
        : []),
      ...(Object.hasOwn(m, "reported-compute-within-limit")
        ? ["| Reported compute units | " + (m["reported-compute-within-limit"] ? "Within limit" : "Over limit") + " |"]
        : []),
      ...(Object.hasOwn(m, "reported-slot-in-window")
        ? ["| Reported transfer slot | " + (m["reported-slot-in-window"] ? "In range" : "Out of range") + " |"]
        : []),
      "",
    );
    if (m.format === "v1" || m["baseline-format"] === "v1") rows.push(
      "The v1 check covers envelope signatures only. The v2 estimate keeps embedded program authorizations in the message without verifying them.",
      "",
    );
    if (m["plan-fee-payer-scheme"]) rows.push(
      "### Signer migration plan",
      "",
      "| Estimate | Result |",
      "| --- | --- |",
      "| Planned fee payer | " + m["plan-fee-payer-scheme"] + " |",
      "| Planned signers | " + m["plan-ml-dsa-44"] + " ML-DSA-44, " + m["plan-ed25519"] + " Ed25519 |",
      "| Planned v2 bytes | " + displayBytes(m["plan-projected-bytes"]) + " |",
      "| Planned remaining bytes | " + displayBytes(m["plan-remaining-bytes"]) + " |",
      "",
      "The plan estimates size only. Signer requirements still check actual signatures.",
      "",
    );
    if (maxGrowth !== undefined) rows.push(
      "### Projected size comparison",
      "",
      "| Bytes | Baseline | Candidate |",
      "| --- | ---: | ---: |",
      "| Signed | " + m["baseline-wire-bytes"] + " | " + m["wire-bytes"] + " |",
      "| Projected v2 | " + displayBytes(m["baseline-projected-bytes"]) + " | " + displayBytes(m["projected-bytes"]) + " |",
      "| Remaining | " + displayBytes(m["baseline-remaining-bytes"]) + " | " + displayBytes(m["remaining-bytes"]) + " |",
      "",
      "| Projected growth (bytes) | Allowed | Remaining |",
      "| ---: | ---: | ---: |",
      "| " + displayBytes(m["projected-growth-bytes"]) + " | " + maxGrowth + " | " + displayBytes(m["growth-remaining-bytes"]) + " |",
      "",
      "Baseline signatures verified. " + (m["baseline-pinned"] ? "File checksum matched." : "No file checksum supplied."),
      "",
    );
    if (Object.hasOwn(m, "baseline-ml-positions")) rows.push(
      "### Preserve signed ML-DSA-44 positions",
      "",
      "| Required by baseline | Lost in candidate |",
      "| ---: | ---: |",
      "| " + m["baseline-ml-positions"] + " | " + m["lost-ml-positions"] + " |",
      "",
      "This compares schemes in signed order, starting with the payer. Signer identity and roles are outside this check.",
      "",
    );
    const scope = m["plan-fee-payer-scheme"] ? "The release policy for size and growth" : "The projection";
    rows.push(scope + " assumes ML-DSA-44 for all signers and an 8192-byte limit. This offline check cannot establish finality.");
  }
  for (const issue of issues) {
    rows.push("", "- " + descriptions[issue]);
    console.error("::error::" + descriptions[issue]);
  }
  const summary = rows.join("\n") + "\n";
  if (process.env.GITHUB_OUTPUT) {
    const lines = Object.entries(outputs).map(([key, value]) => key + "=" + value + "\n").join("");
    appendFileSync(process.env.GITHUB_OUTPUT, lines);
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
  if (!passed) process.exitCode = 1;
}

try {
  report(evaluate());
} catch {
  console.error("::error::Could not write the readiness report.");
  process.exitCode = 1;
}
