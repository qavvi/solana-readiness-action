import { appendFileSync } from "node:fs";
import { assessReadiness, verifyReadinessExecution } from "@qavvi/capsules/readiness";
import { readInputs } from "./read.mjs";

const descriptions = {
  "invalid-policy": "Choose true or false for each flag and an integer from 0 to 8192 for min-free.",
  "invalid-input": "Check the workspace path, size and file format. Use a separate record only with signed binary input.",
  "invalid-transaction": "Check the signed bytes, transaction version and all required signatures.",
  "invalid-record": "The snapshot is invalid or does not match the signed transaction.",
  "execution-failed": "The supplied snapshot reports failed execution.",
  "replay-unavailable": "Provide a matching snapshot for a supported transfer with verifiable balance changes.",
  "projection-unavailable": "Resolve lookup tables and check the v2 account and instruction limits.",
  "over-limit": "The projected transaction exceeds the v2 size limit.",
  "insufficient-room": "The projected size leaves less space than min-free requires.",
  "ed25519-present": "At least one signer still uses Ed25519.",
  "payer-not-ml": "The fee payer must use ML-DSA-44.",
};

function flag(name) {
  const value = process.env["INPUT_" + name] ?? "false";
  if (value !== "true" && value !== "false") throw Error();
  return value === "true";
}

function evaluate() {
  let stage = "invalid-policy";
  try {
    const free = process.env["INPUT_MIN-FREE"] ?? "0";
    if (!/^(0|[1-9][0-9]{0,3})$/.test(free) || Number(free) > 8192) throw Error();
    const requireMlDsa44 = flag("REQUIRE-ML");
    const requirePayer = flag("REQUIRE-ML-PAYER");
    const requireReplay = flag("REQUIRE-REPLAY");
    stage = "invalid-input";
    const { wire, snapshot } = readInputs(
      process.env.GITHUB_WORKSPACE,
      process.env.INPUT_TRANSACTION,
      process.env.INPUT_RECORD,
    );

    stage = "invalid-transaction";
    const { inspection: tx, issues } = assessReadiness(wire, {
      minFreeBytes: Number(free),
      requireMlDsa44,
    });
    if (requirePayer && tx.feePayerScheme !== "ML-DSA-44" && !requireMlDsa44) {
      issues.push("payer-not-ml");
    }
    stage = "invalid-record";
    const replay = snapshot === undefined ? null : verifyReadinessExecution(wire, snapshot);
    if (replay?.execution === "failed") issues.push("execution-failed");
    else if (requireReplay && !replay?.balanceReplayVerified) issues.push("replay-unavailable");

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
    return { metrics, issues, free, hasRecord: Boolean(replay) };
  } catch {
    // Filesystem, parser and SDK errors can include caller-controlled text.
    return { issues: [stage] };
  }
}

function report({ issues, metrics, free, hasRecord }) {
  const passed = issues.length === 0;
  const outputs = { passed, issues: issues.join(","), ...metrics };
  const rows = ["## Solana readiness " + (passed ? "passed" : "failed"), ""];
  if (metrics) {
    const m = metrics;
    const replay = m["balance-replay-verified"] ? "Verified" : hasRecord ? "Unavailable" : "No snapshot";
    rows.push(
      "| Check | Result |",
      "| --- | --- |",
      "| Signed transaction | " + m.format + ", " + m["wire-bytes"] + " bytes |",
      "| Fee payer | " + m["fee-payer-scheme"] + " |",
      "| Verified signatures | " + m["ml-dsa-44"] + " ML-DSA-44, " + m.ed25519 + " Ed25519 |",
      "| Projected v2 bytes | " + (m["projected-bytes"] || "Unavailable") + " |",
      "| Remaining bytes | " + (m["remaining-bytes"] === "" ? "Unavailable" : m["remaining-bytes"]) + " |",
      "| Required free bytes | " + free + " |",
      "| Balance replay | " + replay + " |",
      "",
      "The projection assumes ML-DSA-44 for all signers and an 8192-byte limit. This offline check cannot establish finality.",
    );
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
