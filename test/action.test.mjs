import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const snapshot = JSON.parse(readFileSync("fixtures/readiness-transfer.json"));
const signed = Buffer.from(snapshot.transaction[0], "base64");
const legacy = readFileSync("fixtures/legacy-transfer.bin");

function check(t, inputs = {}, expected = "", files = {}) {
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
  const result = spawnSync(process.execPath, [resolve("dist/index.mjs")], {
    env, cwd: root, encoding: "utf8", timeout: 10000,
  });
  const raw = readFileSync(env.GITHUB_OUTPUT, "utf8");
  const summary = readFileSync(env.GITHUB_STEP_SUMMARY, "utf8");
  const visible = [result.stdout, result.stderr, raw, summary].join("\n");
  for (const text of [root, "private-canary", snapshot.transaction[0].slice(0, 20), "::warning::"]) {
    assert.equal(visible.includes(text), false, "private input escaped");
  }
  const out = Object.fromEntries(raw.trim().split("\n").map(line => line.split("=")));
  assert.equal(out.issues, expected);
  assert.equal(out.passed, String(!expected));
  assert.equal(result.status, expected ? 1 : 0);
  assert.ok(result.stdout.includes(summary));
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
