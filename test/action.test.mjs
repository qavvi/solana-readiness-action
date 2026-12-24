import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { linkSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const snapshot = JSON.parse(readFileSync("fixtures/readiness-transfer.json"));
const signed = Buffer.from(snapshot.transaction[0], "base64");
const legacy = readFileSync("fixtures/legacy-transfer.bin");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function check(t, inputs = {}, expected = "", files = {}, summaryLines = []) {
  const root = mkdtempSync(join(tmpdir(), "readiness-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = {
    GITHUB_WORKSPACE: root,
    GITHUB_OUTPUT: join(root, "outputs"),
    GITHUB_STEP_SUMMARY: join(root, "summary"),
    INPUT_TRANSACTION: "record.json",
  };
  for (const [key, value] of Object.entries(inputs)) env["INPUT_" + key.toUpperCase()] = value;
  const data = { "record.json": JSON.stringify(snapshot), "signed.bin": signed, "legacy.bin": legacy, ...files };
  for (const [path, bytes] of Object.entries(data)) writeFileSync(join(root, path), bytes);
  symlinkSync("legacy.bin", join(root, "link.bin"));
  symlinkSync(".", join(root, "folder"));
  writeFileSync(join(root, "original.bin"), legacy);
  linkSync(join(root, "original.bin"), join(root, "hard-link.bin"));
  const result = spawnSync(process.execPath, [resolve("dist/index.mjs")], {
    env, cwd: root, encoding: "utf8", timeout: 10000,
  });
  const raw = readFileSync(env.GITHUB_OUTPUT, "utf8");
  const summary = readFileSync(env.GITHUB_STEP_SUMMARY, "utf8");
  const visible = [result.stdout, result.stderr, raw, summary].join("\n");
  const privateText = [root, "private-canary", snapshot.transaction[0].slice(0, 20), "::warning::", "legacy.bin"];
  if (inputs["baseline-sha256"]) privateText.push(inputs["baseline-sha256"]);
  for (const text of privateText) {
    assert.equal(visible.includes(text), false, "private input escaped");
  }
  const out = Object.fromEntries(raw.trim().split("\n").map(line => line.split("=")));
  assert.equal(out.issues, expected);
  assert.equal(out.passed, String(!expected));
  assert.equal(result.status, expected ? 1 : 0);
  assert.ok(result.stdout.includes(summary));
  for (const line of summaryLines) assert.ok(summary.includes(line), "missing summary line " + line);
  if (!inputs.baseline) assert.ok(!summary.includes("### Projected size comparison"));
  assert.ok(!expected || result.stderr.includes("::error::"));
  return out;
}

test("recorded ML-DSA-44 transfer passes strict requirements at the exact boundary", t => {
  const out = check(t, { "min-free": "4294", "require-ml": "true", "require-replay": "true" });
  assert.deepEqual(out, {
    passed: "true", issues: "", format: "v2", "signatures-verified": "true",
    "fee-payer-scheme": "ML-DSA-44", "ml-dsa-44": "1", ed25519: "0",
    "wire-bytes": "3898", "projected-bytes": "3898", "remaining-bytes": "4294",
    "balance-replay-verified": "true",
  });
  check(t, { "min-free": "4295" }, "insufficient-room");
});

test("raw bytes can use a matching snapshot and require balance replay", t => {
  const tx = { transaction: "signed.bin", "require-ml-payer": "true", "require-replay": "true" };
  check(t, tx, "replay-unavailable");
  check(t, { ...tx, record: "record.json" });
  check(t, { transaction: "legacy.bin", record: "record.json" }, "invalid-record");
  check(t, { record: "record.json" }, "invalid-input");
});

test("legacy signatures pass the default size policy only", t => {
  const tx = { transaction: "legacy.bin" };
  const out = check(t, tx);
  assert.equal(out["fee-payer-scheme"], "Ed25519");
  assert.equal(out["projected-bytes"], "3898");
  assert.equal(out["wire-bytes"], "215");
  assert.equal(out["balance-replay-verified"], "false");
  check(t, { ...tx, "require-ml": "true" }, "ed25519-present");
  check(t, { ...tx, "require-ml-payer": "true" }, "payer-not-ml");
});

test("invalid signatures stop evaluation before reporting metrics", t => {
  const copy = Buffer.from(legacy);
  copy[1] ^= 1;
  const out = check(t, { transaction: "bad.bin" }, "invalid-transaction", { "bad.bin": copy });
  assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  const modified = Buffer.from(signed);
  modified[modified.length - 1] ^= 1;
  check(t, { transaction: "bad.bin" }, "invalid-transaction", { "bad.bin": modified });
});

test("reject inconsistent balances and failed transactions even without requiring replay", t => {
  const record = structuredClone(snapshot);
  record.meta.postBalances[0]++;
  check(t, {}, "invalid-record", { "record.json": JSON.stringify(record) });
  record.meta.err = "InsufficientFundsForFee";
  record.meta.status = { Err: record.meta.err };
  record.meta.postBalances = [...record.meta.preBalances];
  record.meta.postBalances[0] -= record.meta.fee;
  check(t, {}, "execution-failed", { "record.json": JSON.stringify(record) });
});

test("reject ambiguous flags and invalid headroom", t => {
  for (const value of ["1e2", "-1", "8193", "0.1", "private-canary"]) {
    check(t, { "min-free": value }, "invalid-policy");
  }
  for (const key of ["require-ml", "require-ml-payer", "require-replay"]) {
    check(t, { [key]: "yes" }, "invalid-policy");
  }
});

test("reject missing, oversized and malformed inputs without leaking content", t => {
  for (const transaction of ["", "../private-canary", "/etc/hosts", "link.bin", "folder/legacy.bin", "x\n::warning::private-canary"]) {
    check(t, { transaction }, "invalid-input");
  }
  check(t, {}, "invalid-input", { "record.json": "private-canary\n::warning::" });
  check(t, {}, "invalid-input", { "record.json": Buffer.alloc(524289) });
  check(t, { transaction: "large.bin" }, "invalid-input", { "large.bin": Buffer.alloc(8193) });
});

// Sign empty messages with disposable keys. No RPC or funded account is needed.
function fixture(n, version = "legacy", lookup = false) {
  const keys = Array.from({ length: n }, () => generateKeyPairSync("ed25519"));
  const message = Buffer.concat([
    ...(version === "v0" ? [Buffer.of(128)] : []),
    Buffer.of(n, 0, 0, n),
    ...keys.map(k => k.publicKey.export({ type: "spki", format: "der" }).subarray(-32)),
    Buffer.alloc(32), Buffer.of(0),
    ...(version === "v0" ? lookup ? [Buffer.of(1), Buffer.alloc(32, 1), Buffer.of(1, 0, 0)] : [Buffer.of(0)] : []),
  ]);
  return Buffer.concat([Buffer.of(n), ...keys.map(k => sign(null, message, k.privateKey)), message]);
}

test("v0 and over-limit projections fail closed when a migration does not fit", t => {
  const tx = { transaction: "tx.bin" };
  assert.equal(check(t, tx, "", { "tx.bin": fixture(1, "v0") }).format, "v0");
  check(t, tx, "projection-unavailable", { "tx.bin": fixture(1, "v0", true) });
  const out = check(t, tx, "over-limit", { "tx.bin": fixture(3) });
  assert.ok(Number(out["remaining-bytes"]) < 0);
});

const compare = { baseline: "legacy.bin", "max-growth": "0" };

test("the pinned legacy and ML-DSA-44 transfers have the same projected size", t => {
  const candidate = {
    "require-ml": "true", "require-ml-payer": "true", "require-replay": "true",
    "min-free": "4294",
  };
  const original = check(t, { ...candidate, baseline: "", "max-growth": "", "baseline-sha256": "" });
  const pinned = { ...compare, "baseline-sha256": digest(legacy), ...candidate };
  const out = check(t, pinned, "", {}, [
    "| Signed | 215 | 3898 |", "| Projected v2 | 3898 | 3898 |", "| Remaining | 4294 | 4294 |",
    "| 0 | 0 | 0 |", "Baseline signatures verified. File checksum matched.",
  ]);
  assert.deepEqual(out, {
    ...original, "baseline-pinned": "true", "baseline-format": "legacy",
    "baseline-signatures-verified": "true", "baseline-wire-bytes": "215",
    "baseline-projected-bytes": "3898", "baseline-remaining-bytes": "4294",
    "projected-growth-bytes": "0", "growth-remaining-bytes": "0",
  });
  assert.deepEqual(check(t, { ...pinned, transaction: "signed.bin", record: "record.json" }), out);
  check(t, { ...pinned, "min-free": "4295" }, "insufficient-room");
  check(t, { ...compare, transaction: "legacy.bin", baseline: "signed.bin", "require-ml": "true" }, "ed25519-present");
});

test("adding a signer consumes the exact allowance and fails one byte below it", t => {
  const files = { "before.bin": fixture(1, "v0"), "after.bin": fixture(2) };
  const policy = { baseline: "before.bin", transaction: "after.bin", "max-growth": "3766", "min-free": "610" };
  const out = check(t, policy, "", files, [
    "| Projected v2 | 3816 | 7582 |", "| Remaining | 4376 | 610 |", "| 3766 | 3766 | 0 |",
    "No file checksum supplied.",
  ]);
  assert.equal(out["baseline-pinned"], "false");
  assert.equal(out["baseline-format"], "v0");
  assert.equal(out["projected-growth-bytes"], "3766");
  assert.equal(out["growth-remaining-bytes"], "0");
  const short = { ...policy, "max-growth": "3765" };
  const over = check(t, short, "growth-exceeded", files, ["| 3766 | 3765 | -1 |"]);
  assert.equal(over["growth-remaining-bytes"], "-1");
  check(t, { ...short, "min-free": "611", "require-ml-payer": "true", "require-replay": "true" },
    "insufficient-room,payer-not-ml,replay-unavailable,growth-exceeded", files);
});

test("the absolute cap still applies and a smaller replacement may repair an oversized projection", t => {
  const files = { "large.bin": fixture(3), "small.bin": fixture(1) };
  const policy = { baseline: "small.bin", transaction: "large.bin", "max-growth": "8192" };
  const out = check(t, policy, "over-limit", files);
  assert.equal(out["projected-growth-bytes"], "7532");
  assert.equal(out["growth-remaining-bytes"], "660");
  check(t, { ...policy, "max-growth": "0" }, "over-limit,growth-exceeded", files);
  const improved = check(t, { baseline: "large.bin", transaction: "small.bin", "max-growth": "0" }, "", files);
  assert.equal(improved["baseline-remaining-bytes"], "-3156");
  assert.equal(improved["projected-growth-bytes"], "-7532");
  assert.equal(improved["growth-remaining-bytes"], "7532");
  assert.equal(improved["remaining-bytes"], "4376");
});

test("an unavailable projection on either side fails without inventing a zero delta", t => {
  const files = { "before.bin": fixture(1, "v0", true), "after.bin": fixture(1, "v0", true) };
  const prior = check(t, { ...compare, baseline: "before.bin" }, "baseline-projection-unavailable", files,
    ["| Projected v2 | Unavailable | 3898 |", "| Unavailable | 0 | Unavailable |"]);
  assert.equal(prior["baseline-projected-bytes"], "");
  assert.equal(prior["baseline-remaining-bytes"], "");
  assert.equal(prior["projected-growth-bytes"], "");
  assert.equal(prior["growth-remaining-bytes"], "");
  const candidate = check(t, { ...compare, transaction: "after.bin" }, "projection-unavailable", files);
  assert.equal(candidate["projected-growth-bytes"], "");
  assert.equal(candidate["growth-remaining-bytes"], "");
  check(t, { ...compare, transaction: "after.bin", baseline: "before.bin" },
    "projection-unavailable,baseline-projection-unavailable", files);
});

test("partial policies and noncanonical byte limits or file pins fail before reading the files", t => {
  const pin = digest(legacy);
  for (const policy of [
    { baseline: "legacy.bin" }, { "max-growth": "0" }, { "baseline-sha256": pin },
    { baseline: "legacy.bin", "baseline-sha256": pin }, { "max-growth": "1", "baseline-sha256": pin },
    ...["", "01", "+1", "-0", "-1", "1e2", "0.1", "8193", "10000", " 1", "1\n", "private-canary"]
      .map(value => ({ ...compare, "max-growth": value })),
    ...[pin.toUpperCase(), pin.slice(1), pin + "a", "g".repeat(64), "private-canary"]
      .map(value => ({ ...compare, "baseline-sha256": value })),
  ]) {
    const out = check(t, { ...policy, transaction: "missing.bin" }, "invalid-policy");
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  }
});

test("the baseline must be a distinct, bounded regular workspace file", t => {
  for (const baseline of [
    "private-canary.bin", "../private-canary", "/etc/hosts", "folder/legacy.bin", "link.bin", "hard-link.bin",
    "x\n::warning::private-canary", "folder\\legacy.bin", "record.json", "./record.json", ".", "x".repeat(4097),
  ]) {
    const out = check(t, { ...compare, baseline }, "invalid-baseline");
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  }
  check(t, { ...compare, transaction: "signed.bin", record: "record.json", baseline: "record.json" }, "invalid-baseline");
  for (const [baseline, bytes] of [
    ["prior.bin", Buffer.alloc(0)], ["prior.bin", Buffer.alloc(8193)], ["prior.json", Buffer.alloc(524289)],
    ["prior.json", Buffer.of(255)], ["prior.json", "private-canary\n::warning::"], ["prior.json", "{}"],
  ]) {
    check(t, { ...compare, baseline }, "invalid-baseline", { [baseline]: bytes });
  }
  // Independent copies of an unchanged transaction are valid.
  check(t, { ...compare, transaction: "current.bin", baseline: "./legacy.bin" }, "", { "current.bin": legacy });
});

test("matching checksums cannot replace signature verification on either transaction", t => {
  const multisig = fixture(2);
  multisig[65] ^= 1; // Only the second signer's signature changes.
  const modified = Buffer.from(signed);
  modified[modified.length - 1] ^= 1;
  for (const wire of [multisig, modified]) {
    const files = { "private-canary.bin": wire };
    const policy = { ...compare, baseline: "private-canary.bin", "baseline-sha256": digest(wire) };
    const out = check(t, policy, "invalid-baseline", files);
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
    check(t, { ...compare, transaction: "private-canary.bin" }, "invalid-transaction", files);
  }
  check(t, { ...compare, "baseline-sha256": digest(signed) }, "invalid-baseline");
});

test("JSON baselines verify the full record and pin its exact bytes, including whitespace", t => {
  const prior = JSON.stringify(snapshot) + "\n";
  const policy = { ...compare, transaction: "legacy.bin", baseline: "private-canary.json" };
  const pinned = { ...policy, "baseline-sha256": digest(prior) };
  const out = check(t, pinned, "", { [policy.baseline]: prior });
  assert.equal(out["baseline-pinned"], "true");
  assert.equal(out["baseline-format"], "v2");
  assert.equal(out["projected-growth-bytes"], "0");
  check(t, pinned, "invalid-baseline", { [policy.baseline]: prior.trim() });
  check(t, policy, "invalid-baseline", { [policy.baseline]: JSON.stringify({ transaction: snapshot.transaction }) });
  const record = structuredClone(snapshot);
  record.meta.postBalances[0]++;
  check(t, policy, "invalid-baseline", { [policy.baseline]: JSON.stringify(record) });
  record.meta.err = "InsufficientFundsForFee";
  record.meta.status = { Err: record.meta.err };
  record.meta.postBalances = [...record.meta.preBalances];
  record.meta.postBalances[0] -= record.meta.fee;
  check(t, policy, "baseline-execution-failed", { [policy.baseline]: JSON.stringify(record) });
});
