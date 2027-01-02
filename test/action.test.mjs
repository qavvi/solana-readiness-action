import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { linkSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { inspectReadiness } from "@qavvi/capsules/readiness";
import { checkedLoadedAccountsDataSize, exceedsSignedComputeLimit } from "../src/compute.mjs";

const snapshot = JSON.parse(readFileSync("fixtures/readiness-transfer.json"));
const signed = Buffer.from(snapshot.transaction[0], "base64");
const privateUnits = 17382;
const legacy = readFileSync("fixtures/legacy-transfer.bin");
const mixed = readFileSync("fixtures/mixed-transfer.bin");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function check(t, inputs = {}, expected = "", files = {}, summaryLines = [], hostDefaults = false) {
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
  const preload = hostDefaults ? ["--import", resolve("test/record-defaults.mjs")] : [];
  const result = spawnSync(process.execPath, [...preload, resolve("dist/index.mjs")], {
    env, cwd: root, encoding: "utf8", timeout: 10000,
  });
  const raw = readFileSync(env.GITHUB_OUTPUT, "utf8");
  const summary = readFileSync(env.GITHUB_STEP_SUMMARY, "utf8");
  const visible = [result.stdout, result.stderr, raw, summary].join("\n");
  const privateText = [root, String(privateUnits), "private-canary", snapshot.transaction[0].slice(0, 20), "::warning::", "legacy.bin"];
  if (inputs["expected-transaction-id"]?.length >= 40) privateText.push(inputs["expected-transaction-id"]);
  privateText.push(idV2, idLegacy, secondId, reviewedPayer, secondPayer);
  if (inputs["expected-fee-payer"]?.length >= 32) privateText.push(inputs["expected-fee-payer"]);
  for (const key of Object.keys(transfer)) {
    // Short amounts can also occur in the public signer counts and sizes.
    if (inputs[key]?.length >= 6) privateText.push(inputs[key]);
  }
  if (inputs["max-fee-lamports"]?.length >= 4) privateText.push(inputs["max-fee-lamports"]);
  for (const key of ["first-slot", "last-slot", "max-compute-units"]) {
    if (inputs[key]?.length >= 6) privateText.push(inputs[key]);
  }
  for (const key of ["baseline-sha256", "transaction-sha256", "record-sha256", "wire-sha256", "sol-reference-sha256"]) {
    if (inputs[key]) privateText.push(inputs[key]);
  }
  privateText.push(archivePin);
  for (const text of privateText) {
    assert.equal(visible.includes(text), false, "private input escaped");
  }
  const out = Object.fromEntries(raw.trim().split("\n").map(line => line.split("=")));
  assert.equal(out.issues, expected);
  assert.equal(out.passed, String(!expected));
  assert.equal(result.status, expected ? 1 : 0);
  assert.ok(result.stdout.includes(summary));
  const rows = summary.split("\n");
  for (const line of summaryLines) {
    const found = line.startsWith("|") ? rows.includes(line) : summary.includes(line);
    assert.ok(found, "missing summary line " + line);
  }
  if (!inputs.baseline) assert.ok(!summary.includes("### Projected size comparison"));
  assert.ok(!expected || result.stderr.includes("::error::"));
  return out;
}

const secondId = "5f106b7314e9fca327378d3152627dc1067c07ea6b8dea9d8da6f4146e7d20b1";
const idV2 = "156bbff38a6f13cb9ca1de20ba3fafb71f2180836cd18a35db67d9a85e0879ea";
const idLegacy = "633Wy8XTKnWMG9bARwFS2WyZJ9QMtEynJPdBjCaRuYFmXom6axTgS36Ny172bVCaBPLKvPqumHj4hQF6KvwGyKWx";

const archive = readFileSync("fixtures/readiness-transfer.json");
const archivePin = "4d7cba9633dffaa285035452737f13502359b6197c573109f03c107d7e2b33a5";
const pinnedEvidence = {
  "require-evidence-pins": "true", "transaction-sha256": archivePin,
  "expected-transaction-id": idV2, "require-replay": "true",
};

test("evidence pins distinguish changed RPC metadata even when the signed ID and balances match", t => {
  assert.equal(digest(archive), archivePin);
  const changed = archive.toString().replace('"slot": 851974', '"slot": 851975');
  assert.equal(JSON.parse(changed).slot, 851975);
  const idOnly = { "expected-transaction-id": idV2, "require-replay": "true" };
  assert.deepEqual(check(t, idOnly, "", { "record.json": changed }), check(t, idOnly));
  const out = check(t, pinnedEvidence, "", { "record.json": archive },
    ["| Transaction file SHA-256 | Matched |", "| Expected transaction ID | Matched |"]);
  assert.equal(out["transaction-pinned"], "true");
  assert.equal(out["record-pinned"], undefined);
  for (const value of [changed, JSON.stringify(snapshot), archive.toString().replaceAll("\n", "\r\n"),
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), archive]), '{ "private-canary":']) {
    const failure = check(t, pinnedEvidence, "transaction-checksum-mismatch", { "record.json": value });
    assert.deepEqual(failure, { passed: "false", issues: "transaction-checksum-mismatch" });
  }
});

test("evidence pins cover both the signed binary and the separate record before replay", t => {
  const inputs = { ...pinnedEvidence, transaction: "signed.bin", record: "record.json",
    "transaction-sha256": digest(signed), "record-sha256": archivePin };
  const files = { "record.json": archive };
  const matched = check(t, inputs, "", files, ["| Transaction file SHA-256 | Matched |", "| Record file SHA-256 | Matched |"]);
  assert.equal(matched["transaction-pinned"], "true");
  assert.equal(matched["record-pinned"], "true");
  assert.equal(matched["balance-replay-verified"], "true");
  for (const value of [JSON.stringify(snapshot), archive.toString().replace("851974", "851975"), "private-canary"]) {
    assert.deepEqual(check(t, inputs, "record-checksum-mismatch", { "record.json": value }),
      { passed: "false", issues: "record-checksum-mismatch" });
  }
  check(t, { ...inputs, "transaction-sha256": archivePin, "record-sha256": digest(signed) },
    "transaction-checksum-mismatch", files);
  check(t, inputs, "transaction-checksum-mismatch", { ...files, "signed.bin": legacy });
});

test("evidence pins fail closed on incomplete, malformed or misplaced checksums", t => {
  for (const invalid of [
    { "require-evidence-pins": "true" },
    { "require-evidence-pins": "true", "transaction-sha256": "" },
    { "transaction-sha256": digest(signed), record: "record.json" },
    { "record-sha256": archivePin, record: "record.json" },
    { "transaction-sha256": digest(signed), "record-sha256": archivePin },
    { "transaction-sha256": digest(signed), "record-sha256": "", record: "record.json" },
    ...[archivePin.toUpperCase(), "x".repeat(64), archivePin.slice(1), archivePin + "\n", "private-canary"].flatMap(value => [
      { "transaction-sha256": value },
      { "transaction-sha256": digest(signed), record: "record.json", "record-sha256": value },
    ]),
  ]) {
    assert.deepEqual(check(t, { transaction: "missing.bin", ...invalid }, "invalid-evidence-pins"),
      { passed: "false", issues: "invalid-evidence-pins" });
  }
  check(t, { "require-evidence-pins": "1" }, "invalid-policy");
  check(t, { "require-evidence-pins": "false", "transaction-sha256": digest(signed) }, "transaction-checksum-mismatch");
  const empty = check(t, { "require-evidence-pins": "false", "transaction-sha256": "", "record-sha256": "" });
  assert.deepEqual(empty, check(t));
  assert.equal(empty["transaction-pinned"], undefined);
});

test("matching evidence pins do not replace ID, signature, snapshot or baseline checks", t => {
  const files = { "record.json": archive };
  check(t, { ...pinnedEvidence, "expected-transaction-id": secondId }, "transaction-id-mismatch", files);
  const changed = Buffer.from(signed);
  changed[changed.length - 1] ^= 1;
  check(t, { ...pinnedEvidence, transaction: "signed.bin", "transaction-sha256": digest(changed) },
    "invalid-transaction", { "signed.bin": changed });
  const altered = structuredClone(snapshot);
  altered.meta.postBalances[0]++;
  const raw = JSON.stringify(altered);
  check(t, { "transaction-sha256": digest(raw) }, "invalid-record", { "record.json": raw });
  check(t, { ...pinnedEvidence, baseline: "legacy.bin", "max-growth": "0", "baseline-sha256": digest(signed) },
    "invalid-baseline", files);
  const metrics = check(t, { ...pinnedEvidence, baseline: "legacy.bin", "max-growth": "0",
    "baseline-sha256": digest(legacy), "min-free": "4295" }, "insufficient-room", files);
  assert.equal(metrics["transaction-pinned"], "true");
  assert.equal(metrics["baseline-pinned"], "true");
  assert.equal(metrics.passed, "false");
});

test("wire pins distinguish two valid signatures over the same v2 message", t => {
  const resigned = readFileSync("fixtures/mixed-resigned.bin");
  const id = inspectReadiness(mixed).transactionId;
  assert.equal(inspectReadiness(resigned).transactionId, id);
  assert.notEqual(digest(mixed), digest(resigned));
  // Synthetic balances. Even a fresh archive approval and matching ID cannot
  // replace the operator's independently reviewed signed binary.
  const policy = { ...sponsoredOrder, transaction: "record.json", "max-fee-lamports": "10000",
    "expected-transaction-id": id, "require-evidence-pins": "true" };
  for (const [wire, other] of [[mixed, resigned], [resigned, mixed]]) {
    const record = JSON.stringify({
      version: 2, slot: 1, transactionId: id, transaction: [wire.toString("base64"), "base64"],
      wireSha256: digest(other), "wire-pinned": true,
      meta: { fee: 10000, err: null, preBalances: [20000, 5, 0, 1], postBalances: [10000, 4, 1, 1] },
    });
    const files = { "record.json": record };
    const pinned = { ...policy, "transaction-sha256": digest(record) };
    const before = check(t, pinned, "", files);
    assert.equal(before["transaction-id-matched"], "true");
    assert.equal(before["fee-within-limit"], "true");
    assert.equal(before["wire-pinned"], undefined);
    assert.deepEqual(check(t, { ...pinned, "wire-sha256": digest(wire) }, "", files,
      ["| Signed binary SHA-256 | Matched |"]), { ...before, "wire-pinned": "true" });
    rejectTransfer(t, { ...pinned, "wire-sha256": digest(other) }, "wire-checksum-mismatch", files);
  }
});

test("wire pins keep archive formatting, signatures, replay and baseline checks separate", t => {
  const wirePin = "a6a17fa4d9d63bda00e6512ccaa54d26eb223af19f35819ef81d994c09260920";
  assert.equal(digest(signed), wirePin);
  const inputs = { ...pinnedEvidence, "require-wire-pin": "true", "wire-sha256": wirePin };
  const files = { "record.json": archive };
  const padded = archive.toString() + "\n";
  const changed = { "record.json": padded };
  const report = check(t, inputs, "", files);
  assert.equal(report["wire-pinned"], "true");
  assert.equal(report["transaction-pinned"], "true");
  assert.equal(report["balance-replay-verified"], "true");
  rejectTransfer(t, inputs, "transaction-checksum-mismatch", changed);
  assert.deepEqual(check(t, { ...inputs, "transaction-sha256": digest(padded) }, "", changed), report);
  rejectTransfer(t, { ...inputs, "wire-sha256": archivePin }, "wire-checksum-mismatch", files);
  rejectTransfer(t, { ...inputs, "expected-transaction-id": secondId }, "transaction-id-mismatch", files);
  const bad = JSON.stringify({ ...snapshot, meta: { ...snapshot.meta, postBalances: [0, 0, 0] } });
  rejectTransfer(t, { ...inputs, "transaction-sha256": digest(bad) }, "invalid-record", { "record.json": bad });
  const compare = { ...inputs, baseline: "legacy.bin", "baseline-sha256": digest(legacy), "max-growth": "0" };
  rejectTransfer(t, { ...compare, "baseline-sha256": wirePin }, "invalid-baseline", files);
  rejectTransfer(t, { ...compare, "wire-sha256": digest(legacy) }, "wire-checksum-mismatch", files);
  const failed = check(t, { ...compare, "min-free": "4295" }, "insufficient-room", files);
  assert.equal(failed["wire-pinned"], "true");
  assert.equal(failed["baseline-pinned"], "true");
});

test("wire pins cover raw and paired binaries without replacing other evidence", t => {
  const inputs = { transaction: "signed.bin", "wire-sha256": digest(signed), "transaction-sha256": digest(signed) };
  assert.equal(check(t, inputs)["wire-pinned"], "true");
  rejectTransfer(t, { ...inputs, "wire-sha256": archivePin }, "wire-checksum-mismatch");
  const paired = { ...inputs, record: "record.json", "record-sha256": archivePin };
  const files = { "record.json": archive };
  const report = check(t, paired, "", files);
  for (const key of ["wire-pinned", "record-pinned", "transaction-pinned", "balance-replay-verified"])
    assert.equal(report[key], "true");
  rejectTransfer(t, { ...paired, "wire-sha256": archivePin }, "wire-checksum-mismatch", files);
  rejectTransfer(t, { ...paired, "record-sha256": digest(signed) }, "record-checksum-mismatch", files);
  const damaged = Buffer.from(signed);
  damaged[damaged.length - 1] ^= 1;
  rejectTransfer(t, { ...inputs, "transaction-sha256": digest(damaged), "wire-sha256": digest(damaged) },
    "invalid-transaction", { "signed.bin": damaged });
});

test("wire pins require all candidate files and reject incomplete policy before reading", t => {
  const absent = { transaction: "missing.bin" };
  const required = { ...absent, "require-wire-pin": "true" };
  rejectTransfer(t, required, "missing-wire-pin");
  rejectTransfer(t, { ...required, "wire-sha256": "" }, "missing-wire-pin");
  rejectTransfer(t, { ...absent, "require-wire-pin": "1" }, "invalid-policy");
  for (const pin of [archivePin.toUpperCase(), archivePin.slice(1), archivePin + "\n", "private-canary"])
    rejectTransfer(t, { ...absent, "wire-sha256": pin }, "invalid-wire-pin");
  rejectTransfer(t, { ...absent, "wire-sha256": archivePin }, "invalid-evidence-pins");
  rejectTransfer(t, { ...absent, "wire-sha256": archivePin, "transaction-sha256": archivePin,
    record: "separate.json" }, "invalid-evidence-pins");
  assert.deepEqual(check(t, { "wire-sha256": "", "require-wire-pin": "false" }), check(t));
});

test("two archived v2 transfers both pass replay but cannot substitute for each other", t => {
  const files = { "second.json": readFileSync("fixtures/edgenet-transfer-555506.json") };
  const policy = { "require-transaction-id": "true", "min-free": "4294", "require-ml": "true", "require-replay": "true" };
  const first = check(t, { ...policy, "expected-transaction-id": idV2 });
  const other = check(t, { ...policy, transaction: "second.json", "expected-transaction-id": secondId }, "", files);
  assert.deepEqual(other, first);
  assert.equal(other["balance-replay-verified"], "true");
  for (const [transaction, id] of [["second.json", idV2], ["record.json", secondId]]) {
    const out = check(t, { ...policy, transaction, "expected-transaction-id": id }, "transaction-id-mismatch", files);
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  }
});

test("a trusted ID distinguishes two valid candidates with identical projected sizes", t => {
  const policy = { "min-free": "4294", "require-transaction-id": "true", "expected-transaction-id": idV2 };
  const match = check(t, { ...policy, "require-replay": "true" }, "", {}, ["| Expected transaction ID | Matched |"]);
  assert.equal(match["transaction-id-matched"], "true");
  const classical = check(t, { ...policy, transaction: "legacy.bin", "expected-transaction-id": idLegacy });
  assert.equal(classical["projected-bytes"], match["projected-bytes"]);
  assert.equal(classical["transaction-id-matched"], "true");
  for (const inputs of [{ ...policy, transaction: "legacy.bin" }, { ...policy, "expected-transaction-id": idLegacy }]) {
    assert.deepEqual(check(t, inputs, "transaction-id-mismatch"), { passed: "false", issues: "transaction-id-mismatch" });
  }
});

test("the expected ID applies to signed bytes before replay or baseline checks", t => {
  const inputs = { transaction: "signed.bin", record: "record.json", "expected-transaction-id": idV2 };
  assert.equal(check(t, inputs)["transaction-id-matched"], "true");
  const edited = JSON.stringify({ ...snapshot, signature: idLegacy, transactionId: idLegacy });
  check(t, inputs, "invalid-record", { "record.json": edited });
  check(t, { ...inputs, "expected-transaction-id": idLegacy }, "transaction-id-mismatch", { "record.json": edited });
  check(t, { ...inputs, "expected-transaction-id": idLegacy, baseline: "missing.bin", "max-growth": "0" },
    "transaction-id-mismatch");
  const damaged = Buffer.from(signed);
  damaged[damaged.length - 1] ^= 1;
  check(t, { transaction: "signed.bin", "expected-transaction-id": idV2 }, "invalid-transaction", { "signed.bin": damaged });
});

test("a required transaction ID fails closed when a workflow variable is absent or empty", t => {
  const required = { "require-transaction-id": "true", transaction: "missing.bin" };
  for (const inputs of [required, { ...required, "expected-transaction-id": "" }])
    assert.deepEqual(check(t, inputs, "missing-transaction-id"), { passed: "false", issues: "missing-transaction-id" });
  check(t, { "require-transaction-id": "yes" }, "invalid-policy");
  assert.deepEqual(check(t, { "expected-transaction-id": "", "require-transaction-id": "false" }), check(t));
  assert.equal(check(t)["transaction-id-matched"], undefined);
});

test("any supplied transaction ID must match exactly and stays out of reports", t => {
  for (const value of [idV2.toUpperCase(), " " + idV2, idV2 + "\n", idV2.slice(0, 63),
    "private-canary\n::warning::control", " ", "x".repeat(2048)]) {
    check(t, { "require-transaction-id": "false", "expected-transaction-id": value }, "transaction-id-mismatch");
  }
  const v0 = fixture(1, "v0");
  const inputs = { transaction: "v0.bin", "expected-transaction-id": inspectReadiness(v0).transactionId };
  assert.equal(check(t, inputs, "", { "v0.bin": v0 })["transaction-id-matched"], "true");
  check(t, inputs, "transaction-id-mismatch", { "v0.bin": fixture(1, "v0") });
});

test("the default summary distinguishes ML-DSA-44 and replay results from requirements", t => {
  check(t, {}, "", {}, [
    "| ML-DSA-44 required | No |", "| Balance replay required | No |",
    "| Verified signatures | 1 ML-DSA-44, 0 Ed25519 |", "| Balance replay | Verified |",
  ]);
});

test("recorded ML-DSA-44 transfer passes strict requirements at the exact boundary", t => {
  const out = check(t, { "min-free": "4294", "require-ml": "true", "require-replay": "true" }, "", {}, [
    "| ML-DSA-44 required | All signers |", "| Balance replay required | Yes |",
  ]);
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

function rejectSnapshot(t, text, issue = "invalid-input") {
  const strict = { "require-ml": "true", "require-replay": "true" };
  const files = { "private-canary.json": text };
  for (const [inputs, expected] of [
    [{ transaction: "private-canary.json" }, issue],
    [{ transaction: "signed.bin", record: "private-canary.json" }, issue],
    [{ baseline: "private-canary.json", "baseline-sha256": digest(text), "max-growth": "0" }, "invalid-baseline"],
  ]) {
    const out = check(t, { ...strict, ...inputs }, expected, files);
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  }
}

test("snapshot inputs reject duplicate decoded names and mixed RPC envelopes even when pinned", t => {
  const text = JSON.stringify(snapshot);
  rejectSnapshot(t, text.replace('"err":null', '"err":"private-canary","err":null'));
  rejectSnapshot(t, text.replace('"fee":', '"f\\u0065e":0,"fee":'));
  rejectSnapshot(t, text.replace('"Ok":null', '"Ok":1,"Ok":null'));
  for (const key of ["jsonrpc", "result", "error"]) {
    rejectSnapshot(t, JSON.stringify({ ...snapshot, [key]: null }));
  }
});

test("snapshot numbers must be exact before JSON rounding", t => {
  const text = JSON.stringify(snapshot);
  for (const [from, to] of [
    ['"slot":851974', '"slot":851974.00000000001'],
    ['"version":2', '"version":2.0000000000000001'],
    ['"computeUnitsConsumed":150', '"computeUnitsConsumed":15e1'],
    ['"loadedAccountsDataSize":149', '"loadedAccountsDataSize":149.000000000000001'],
    ['"fee":5000', '"fee":5000.00000000000001'],
    ['"preBalances":[3010000,0', '"preBalances":[3010000,1e-500'],
    ['"postBalances":[2005000', '"postBalances":[2005000.00000000001'],
  ]) {
    const modified = text.replace(from, to);
    assert.deepEqual(JSON.parse(modified), snapshot);
    rejectSnapshot(t, modified);
  }
  for (const number of ["-0", "9007199254740992", "1e400"]) {
    check(t, {}, "invalid-input", { "record.json": text.replace('"fee":5000', '"fee":' + number) });
  }
});

test("a rounded transaction position cannot pass replay or a checksum-pinned comparison", t => {
  const text = JSON.stringify(snapshot);
  const rounded = text.replace('"transactionIndex":0', '"transaction\\u0049ndex":1e-500');
  assert.notEqual(rounded, text);
  assert.deepEqual(JSON.parse(rounded), snapshot);
  rejectSnapshot(t, rounded);
});

test("v2 transaction positions must be numeric even without a SOL reference", t => {
  for (const transactionIndex of ["0", false, [], { value: "private-canary" }]) {
    rejectSnapshot(t, JSON.stringify({ ...snapshot, transactionIndex }), "invalid-record");
  }
});

// Use the original Solana Kit result, including its formatting and quoted integers.
const v1Path = "node_modules/@qavvi/capsules/examples/quantum-readiness/evidence/rpc/";
const v1Swap = readFileSync(v1Path + "06-swap.json");
const v1Pin = "3ff48d4b317f02790a34054975e2a48adbaff1f72b4d97b6c36be372a3c29e63";
const v1Record = JSON.parse(v1Swap);
const v1Wire = Buffer.from(v1Record.transaction[0], "base64");
const v1Policy = {
  "transaction-sha256": v1Pin,
  "wire-sha256": "1672abc23a815f62e6f129f091d764e081676b5b70c436e3c46dcfeea2e77198",
  "expected-transaction-id": "2vgnz4zy1pyjqvpB3anprupHMDzvLtjyVHc14XP8JgecitYkyf5JCbJNwz6VKRyWXdqUAD1UaYELWgxgpWiLexJW",
};

test("v1 archives preserve file and wire pins and count only envelope signatures", t => {
  const files = { "record.json": v1Swap, "swap.bin": v1Wire };
  const out = check(t, { ...v1Policy, "min-free": "2943" }, "", files, [
    "| Balance replay | Unavailable |", "| Verified signatures | 0 ML-DSA-44, 1 Ed25519 |",
    "The v1 check covers envelope signatures only.",
  ]);
  assert.deepEqual(out, {
    passed: "true", issues: "", format: "v1", "signatures-verified": "true",
    "fee-payer-scheme": "Ed25519", "ml-dsa-44": "0", ed25519: "1",
    "wire-bytes": "1579", "projected-bytes": "5249", "remaining-bytes": "2943",
    "balance-replay-verified": "false", "transaction-pinned": "true",
    "wire-pinned": "true", "transaction-id-matched": "true",
  });
  const split = { ...v1Policy, transaction: "swap.bin", record: "record.json",
    "transaction-sha256": digest(v1Wire), "record-sha256": v1Pin };
  assert.deepEqual(check(t, split, "", files), { ...out, "record-pinned": "true" });
  const rewritten = { "record.json": JSON.stringify({ ...v1Record, transactionIndex: 31 }) };
  check(t, v1Policy, "transaction-checksum-mismatch", rewritten);
  check(t, { ...v1Policy, "require-ml": "true", "require-replay": "true" },
    "ed25519-present,replay-unavailable", files);
  const capped = check(t, { ...v1Policy, "max-compute-units": "233797" }, "replay-unavailable", files);
  assert.equal(capped["reported-compute-within-limit"], undefined);
});

test("v1 baselines compare projected size independently of the candidate execution", t => {
  const files = { "prior.json": v1Swap, "record.json": readFileSync(v1Path + "02-transfer.json") };
  const policy = { baseline: "prior.json", "baseline-sha256": v1Pin, "max-growth": "0",
    "preserve-ml-positions": "true" };
  const smaller = check(t, policy, "", files);
  assert.equal(smaller["projected-growth-bytes"], "-461");
  assert.equal(smaller["baseline-ml-positions"], "0");
  const mixed = check(t, { ...policy, "require-ml": "true", "require-replay": "true" }, "",
    { "prior.json": v1Swap }, ["The v1 check covers envelope signatures only."]);
  assert.equal(mixed["baseline-format"], "v1");
  assert.equal(mixed["baseline-pinned"], "true");
  assert.equal(mixed["balance-replay-verified"], "true");
});

test("v1 accepts exact archive positions and rejects malformed values even when pinned", t => {
  for (const transactionIndex of ["0", "9007199254740991", 31, null, undefined]) {
    const raw = JSON.stringify({ ...v1Record, transactionIndex });
    check(t, { ...v1Policy, "transaction-sha256": digest(raw) }, "", { "record.json": raw });
  }
  for (const transactionIndex of ["", "00", "01", "-0", " 1", "+1", "1.0", "1e0", "9007199254740992", false, ["1"]]) {
    const raw = JSON.stringify({ ...v1Record, transactionIndex });
    check(t, { ...v1Policy, "transaction-sha256": digest(raw) }, "invalid-record", { "record.json": raw });
  }
});

test("v1 rejects meta.error in pinned archives, split records and baselines", t => {
  const raw = JSON.stringify({ ...v1Record, meta: { ...v1Record.meta, error: { message: "private-canary" } } });
  const pin = digest(raw);
  rejectTransfer(t, { ...v1Policy, "transaction-sha256": pin }, "invalid-record", { "record.json": raw });
  rejectTransfer(t, { ...v1Policy, transaction: "swap.bin", record: "record.json",
    "transaction-sha256": digest(v1Wire), "record-sha256": pin }, "invalid-record",
    { "swap.bin": v1Wire, "record.json": raw });
  rejectTransfer(t, { baseline: "prior.json", "baseline-sha256": pin, "max-growth": "0" },
    "invalid-baseline", { "prior.json": raw });
});

test("v1 rejects contradictory archive data and invalid signatures across file roles", t => {
  for (const change of [
    { transactionIndex: "0031" }, { signature: idLegacy }, { transactionId: idV2 }, { version: 2 },
    { meta: { ...v1Record.meta, computeUnitsConsumed: "1400001" } },
    { meta: { ...v1Record.meta, computeUnitsConsumed: "233797.0" } },
    { meta: { ...v1Record.meta, loadedAccountsDataSize: "149" } },
    { meta: { ...v1Record.meta, loadedAccountsDataSize: 67_108_865 } },
  ]) {
    const raw = JSON.stringify({ ...v1Record, ...change });
    check(t, { transaction: "swap.bin", record: "swap.json" }, "invalid-record",
      { "swap.bin": v1Wire, "swap.json": raw });
    check(t, { baseline: "swap.json", "baseline-sha256": digest(raw), "max-growth": "0" },
      "invalid-baseline", { "swap.json": raw });
  }
  const modified = Buffer.from(v1Wire);
  modified[modified.length - 1] ^= 1;
  check(t, { transaction: "swap.bin" }, "invalid-transaction", { "swap.bin": modified });
  check(t, {}, "invalid-record", { "record.json": JSON.stringify({ ...snapshot, version: 1, transactionIndex: "0" }) });
});

test("a binary without a snapshot cannot inherit a successful replay", t => {
  const inputs = { transaction: "signed.bin", "require-replay": "true" };
  const out = check(t, inputs, "replay-unavailable", {}, [], true);
  assert.equal(out["balance-replay-verified"], "false");
});

test("matching file and wire pins cannot approve an invalid transaction position", t => {
  const raw = JSON.stringify({ ...snapshot, transactionIndex: "0" });
  const files = { "record.json": raw };
  const policy = { ...windowPolicy, "wire-sha256": digest(signed) };
  rejectTransfer(t, policy, "transaction-checksum-mismatch", files);
  rejectTransfer(t, { ...policy, "transaction-sha256": digest(raw) }, "invalid-record", files);
  rejectTransfer(t, { ...policy, transaction: "signed.bin", record: "record.json",
    "transaction-sha256": digest(signed), "record-sha256": digest(raw) }, "invalid-record", files);
});

test("optional transaction positions do not bind a migration baseline to the candidate slot", t => {
  for (const transactionIndex of [undefined, null, 0, Number.MAX_SAFE_INTEGER]) {
    const prior = JSON.stringify({ ...snapshot, slot: snapshot.slot - 1, transactionIndex });
    const out = check(t, { ...windowPolicy, baseline: "prior.json", "baseline-sha256": digest(prior),
      "max-growth": "0" }, "", { "record.json": archive, "prior.json": prior });
    assert.equal(out["baseline-pinned"], "true");
    assert.equal(out["reported-slot-in-window"], "true");
  }
});

test("inner instruction positions must be exact before checking the transfer profile", t => {
  const record = structuredClone(snapshot);
  record.meta.innerInstructions = [{
    index: 0, instructions: [{ programIdIndex: 2, accounts: [0, 1], stackHeight: 2, data: "1" }],
  }];
  const text = JSON.stringify(record);
  // The transfer profile rejects even a well-formed extra instruction.
  rejectSnapshot(t, text, "invalid-record");
  for (const [from, to] of [
    ['"index":0', '"index":1e-500'],
    ['"programIdIndex":2', '"programIdIndex":2.00000000000000001'],
    ['"stackHeight":2', '"stackHeight":2e0'],
    ['"accounts":[0,1]', '"acc\\u006funts":[0,1.00000000000000001]'],
  ]) {
    const modified = text.replace(from, to);
    assert.notEqual(modified, text);
    assert.deepEqual(JSON.parse(modified), record);
    rejectSnapshot(t, modified);
  }
});

test("position checks preserve omitted fields, account strings and unrelated display fractions", t => {
  const record = { ...snapshot, extra: {
    accounts: ["private-canary", 0, 1], display: [1.5, 2.75], stackHeight: null,
  } };
  delete record.transactionIndex;
  check(t, { "require-replay": "true" }, "", { "record.json": JSON.stringify(record) });
});

test("snapshot identifiers must agree with the signed bytes", t => {
  const transactionId = "156bbff38a6f13cb9ca1de20ba3fafb71f2180836cd18a35db67d9a85e0879ea";
  const record = { ...snapshot, transactionId, signature: transactionId };
  check(t, { "require-replay": "true" }, "", { "record.json": JSON.stringify(record) });
  for (const key of ["transactionId", "signature"]) {
    rejectSnapshot(t, JSON.stringify({ ...record, [key]: "private-canary" }), "invalid-record");
  }
  rejectSnapshot(t, JSON.stringify({ ...snapshot, signature: null }), "invalid-record");
});

test("snapshot depth counts containers and ignores escaped punctuation in strings", t => {
  let value = 'private-canary \\" : [{}] ' + "[".repeat(40);
  for (let depth = 1; depth < 32; depth++) value = [value];
  check(t, {}, "", { "record.json": JSON.stringify({ ...snapshot, value }) });
  check(t, {}, "invalid-input", { "record.json": JSON.stringify({ ...snapshot, value: [value] }) });
});

test("swap replay requires SPL evidence inside the approved file", t => {
  const { record } = JSON.parse(readFileSync("node_modules/@qavvi/capsules/examples/solana/edgenet-ml-dsa-swap.json"));
  const run = (value, issue) => {
    const raw = JSON.stringify(value);
    check(t, { "require-replay": "true", "transaction-sha256": digest(raw) },
      issue, { "record.json": raw }, [], true);
  };
  run(record, "");
  for (const key of ["preTokenBalances", "accountIndex", "mint", "owner", "programId", "uiTokenAmount", "amount", "decimals"]) {
    const changed = structuredClone(record);
    const row = changed.meta.preTokenBalances[0];
    const source = [changed.meta, row, row.uiTokenAmount].find(part => Object.hasOwn(part, key));
    delete source[key];
    run(changed, "invalid-record");
  }
});

test("snapshot swap replay allows fractional UI values and checks exact SPL indexes and decimals", t => {
  const { record } = JSON.parse(readFileSync("node_modules/@qavvi/capsules/examples/solana/edgenet-ml-dsa-swap.json"));
  for (const { uiTokenAmount: ui } of [...record.meta.preTokenBalances, ...record.meta.postTokenBalances]) {
    ui.amount = String(BigInt(ui.amount) + 123n);
    ui.uiAmount = Number(ui.amount) / 10 ** ui.decimals;
    ui.uiAmountString = String(ui.uiAmount);
  }
  const text = JSON.stringify(record);
  check(t, { "require-replay": "true" }, "", { "record.json": text });
  for (const field of ['"accountIndex":2', '"decimals":6']) {
    const modified = text.replace(field, field + ".00000000000000001");
    assert.notEqual(modified, text);
    check(t, {}, "invalid-input", { "record.json": modified });
  }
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

// Only model layout. The optional dummy instruction uses a two-byte short_vec length.
function fixture(n, version = "legacy", lookup = false, payload = 0) {
  assert.ok(payload === 0 || (payload >= 128 && payload < 16384));
  const keys = Array.from({ length: n }, () => generateKeyPairSync("ed25519"));
  const message = Buffer.concat([
    ...(version === "v0" ? [Buffer.of(128)] : []),
    Buffer.of(n, 0, payload ? 1 : 0, payload ? n + 1 : n),
    ...keys.map(k => k.publicKey.export({ type: "spki", format: "der" }).subarray(-32)),
    ...(payload ? [Buffer.alloc(32)] : []),
    Buffer.alloc(32),
    ...(payload ? [Buffer.of(1, n, 0, 128 | (payload & 127), payload >> 7), Buffer.alloc(payload)] : [Buffer.of(0)]),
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

test("the signed mixed transfer distinguishes today's signatures, an ordered plan and full migration", t => {
  assert.equal(digest(mixed), "d246626477b5a76ecb022f4fd61a63c4438fcc7ff09a6ec8afbfa45c15296347");
  const files = { "mixed.bin": mixed };
  const tx = { transaction: "mixed.bin", "require-ml-payer": "true", "min-free": "528" };
  const current = check(t, tx, "", files, [
    "| ML-DSA-44 required | Fee payer only |", "| Balance replay required | No |",
  ]);
  assert.equal(current["wire-bytes"], "3995");
  assert.equal(current["projected-bytes"], "7664");
  assert.equal(current["remaining-bytes"], "528");
  assert.equal(current["plan-fits"], undefined);
  const plan = { ...tx, "signer-plan": "ML-DSA-44,Ed25519" };
  const out = check(t, plan, "", files, [
    "| Planned fee payer | ML-DSA-44 |", "| Planned v2 bytes | 3995 |", "| Planned remaining bytes | 4197 |",
  ]);
  assert.deepEqual(out, {
    ...current, "plan-fee-payer-scheme": "ML-DSA-44", "plan-ml-dsa-44": "1", "plan-ed25519": "1",
    "plan-projected-bytes": "3995", "plan-remaining-bytes": "4197", "plan-fits": "true",
  });
  const upgrade = { ...tx, "signer-plan": "ML-DSA-44,ML-DSA-44" };
  const full = check(t, upgrade, "", files);
  assert.equal(full["plan-projected-bytes"], "7664");
  assert.equal(full["plan-remaining-bytes"], "528");
  assert.equal(full["ml-dsa-44"], "1");
  assert.equal(full["plan-ml-dsa-44"], "2");
  check(t, { ...upgrade, "require-ml": "true", "require-replay": "true" }, "ed25519-present,replay-unavailable", files, [
    "| ML-DSA-44 required | All signers |", "| Balance replay required | Yes |",
    "| Verified signatures | 1 ML-DSA-44, 1 Ed25519 |", "| Balance replay | No snapshot |",
    "| Planned signers | 2 ML-DSA-44, 0 Ed25519 |",
  ]);
  check(t, { ...plan, "min-free": "529" }, "insufficient-room", files);
  const growth = check(t, { ...plan, ...compare, "max-growth": "3765" }, "growth-exceeded", files);
  assert.equal(growth["projected-growth-bytes"], "3766");
  assert.equal(growth["growth-remaining-bytes"], "-1");
});

test("a plan binds the payer by position and uses the v2 envelope for legacy and v0", t => {
  const single = check(t, { transaction: "legacy.bin", "signer-plan": "Ed25519" });
  assert.equal(single["plan-projected-bytes"], "229"); // 164 projected message bytes, not 150.
  for (const version of ["legacy", "v0"]) {
    const files = { "pair.bin": fixture(2, version) };
    const tx = { transaction: "pair.bin", "signer-plan": "ML-DSA-44,Ed25519" };
    const payer = check(t, tx, "", files);
    const sender = check(t, { ...tx, "signer-plan": "Ed25519,ML-DSA-44" }, "", files);
    assert.equal(payer["plan-fee-payer-scheme"], "ML-DSA-44");
    assert.equal(sender["plan-fee-payer-scheme"], "Ed25519");
    assert.equal(payer["plan-projected-bytes"], "3913");
    assert.equal(sender["plan-projected-bytes"], "3913");
    check(t, { ...tx, "require-ml-payer": "true" }, "payer-not-ml", files);
  }
});

test("mixed and full migration projections distinguish the last fitting byte from the first excess byte", t => {
  for (const version of ["legacy", "v0"]) {
    for (const extra of [0, 1]) {
      const tx = { transaction: "tx.bin", "signer-plan": "ML-DSA-44,ML-DSA-44,Ed25519" };
      // 42 header + 4 accounts * 32 + 8 config + 4 instruction header + 477 data = 659.
      // Two ML entries and one Ed entry add 7533. The all-ML gate still fails at both sizes.
      const staged = check(t, tx, "over-limit", { "tx.bin": fixture(3, version, false, 477 + extra) });
      assert.equal(staged["plan-projected-bytes"], String(8192 + extra));
      assert.equal(staged["plan-remaining-bytes"], extra ? "-1" : "0");
      assert.equal(staged["plan-fits"], String(!extra));
      assert.equal(staged["projected-bytes"], String(11861 + extra));
      const full = check(t, { ...tx, "signer-plan": "ML-DSA-44,ML-DSA-44" },
        extra ? "over-limit" : "", { "tx.bin": fixture(2, version, false, 574 + extra) });
      assert.equal(full["plan-projected-bytes"], String(8192 + extra));
      assert.equal(full["projected-bytes"], String(8192 + extra));
      assert.equal(full["plan-fits"], String(!extra));
    }
  }
});

test("a plan never substitutes for a verified layout or exposes invalid input", t => {
  const files = { "mixed.bin": mixed };
  for (const plan of ["ML-DSA-44", "ML-DSA-44,Ed25519,Ed25519", "Ed25519,ML-DSA-44", "Ed25519,Ed25519",
    "ML-DSA-44, Ed25519", "ML-DSA-44,ed25519", "ML-DSA-44,Ed25519\n", "ML-DSA-44,,Ed25519",
    "private-canary\n::warning::", Array(13).fill("Ed25519").join(","), "x".repeat(4096)]) {
    const out = check(t, { transaction: "mixed.bin", "signer-plan": plan }, "invalid-signer-plan", files);
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  }
  const modified = Buffer.from(mixed);
  modified[modified.length - 1] ^= 1;
  const bad = check(t, { transaction: "mixed.bin", "signer-plan": "ML-DSA-44,ML-DSA-44" },
    "invalid-transaction", { "mixed.bin": modified });
  assert.deepEqual(Object.keys(bad), ["passed", "issues"]);
  const unavailable = check(t, { transaction: "alt.bin", "signer-plan": "ML-DSA-44" },
    "projection-unavailable", { "alt.bin": fixture(1, "v0", true) }, ["| Planned v2 bytes | Unavailable |"]);
  for (const field of ["plan-projected-bytes", "plan-remaining-bytes", "plan-fits"]) assert.equal(unavailable[field], "");
  assert.deepEqual(check(t, { "signer-plan": "" }), check(t));
});

test("the pinned legacy and ML-DSA-44 transfers have the same projected size", t => {
  const candidate = {
    "require-ml": "true", "require-ml-payer": "true", "require-replay": "true",
    "min-free": "4294",
  };
  const original = check(t, { ...candidate, baseline: "", "max-growth": "", "baseline-sha256": "" });
  const pinned = { ...compare, "baseline-sha256": digest(legacy), ...candidate };
  const out = check(t, pinned, "", {}, [
    "| ML-DSA-44 required | All signers |", "| Balance replay required | Yes |",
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

const paired = readFileSync("fixtures/edgenet-two-signers.bin");
const pairPin = "f179d4e8668895511a6b2b59bfbac91d269b0178f39bbb79995654a6be017dbf";
const staged = {
  transaction: "mixed.bin", baseline: "pair.bin", "baseline-sha256": pairPin,
  "max-growth": "0", "require-ml-payer": "true", "signer-plan": "ML-DSA-44,ML-DSA-44",
};
const retention = { "preserve-ml-positions": "true" };
const positions = { "pair.bin": paired, "mixed.bin": mixed };

const reviewedPayer = "DB5Ye6VwZCGMnNzsGVuogg1ysGVPdGWJsaMQcfSVT2sL";
const second = readFileSync("fixtures/edgenet-transfer-555506.json");
const secondPayer = inspectReadiness(Buffer.from(JSON.parse(second).transaction[0], "base64")).feePayer;
const sponsor = { "expected-fee-payer": reviewedPayer, "require-fee-payer": "true" };

const transfer = {
  "expected-sender": reviewedPayer,
  "expected-recipient": "H6JENrXn4t75FSeYDHMxUBYQdTPQp1twK3YzRNpqA7sK",
  "expected-lamports": "1000000",
};

function rejectTransfer(t, inputs, issues, files = {}) {
  assert.deepEqual(check(t, inputs, issues, files), { passed: "false", issues });
}

test("SOL transfer pins report the verified sender scheme and preserve independent policy failures", t => {
  const empty = { "expected-sender": "", "expected-recipient": "", "expected-lamports": "" };
  assert.deepEqual(check(t, { ...empty, "require-sol-transfer": "false" }), check(t));
  const files = { "record.json": archive };
  for (const [policy, issues, pins = transfer] of [
    [{ ...sponsor, ...pinnedEvidence }, "", { ...transfer, "require-sol-transfer": "true" }],
    [{ transaction: "signed.bin", "require-replay": "true" }, "replay-unavailable"],
    [{ "min-free": "4295" }, "insufficient-room"],
    [{ transaction: "legacy.bin", "require-ml": "true" }, "ed25519-present", {
      "expected-sender": "BbLE4AXXhS3m8cAfz8jBSZ9KUEVqmpsc1jjm8e27gGT4",
      "expected-recipient": "3uvf4QnWCdpC3oxUykPz5MVAfTK6TkJFDYk6ys1jgJ9J", "expected-lamports": "1000000",
    }],
  ]) {
    const original = check(t, policy, issues, files);
    const matched = check(t, { ...policy, ...pins }, issues, files, ["| Expected SOL transfer | Matched |"]);
    // These fixtures each have exactly one signer.
    assert.deepEqual(matched, { ...original, "sol-transfer-matched": "true",
      "sol-sender-scheme": original["fee-payer-scheme"] });
  }
});

test("SOL transfer pins are required together before file access", t => {
  const missing = { transaction: "missing.bin" };
  rejectTransfer(t, { ...missing, "require-sol-transfer": "true" }, "missing-sol-transfer");
  for (const [key, value] of Object.entries(transfer)) {
    rejectTransfer(t, { ...missing, [key]: value, "require-sol-transfer": "false" }, "missing-sol-transfer");
    rejectTransfer(t, { ...missing, ...transfer, [key]: "" }, "missing-sol-transfer");
  }
  for (const flag of ["yes", ""]) {
    rejectTransfer(t, { ...missing, ...transfer, "require-sol-transfer": flag }, "invalid-policy");
  }
});

test("SOL transfer pins require distinct nonzero addresses and canonical positive u64 amounts", t => {
  for (const invalid of [
    { "expected-recipient": reviewedPayer },
    { "expected-recipient": "1".repeat(32) },
    { "expected-sender": "2".repeat(32) },
    { "expected-sender": " " + reviewedPayer },
    { "expected-recipient": "private-canary\n::warning::test" },
    ...["0", "-1", "+1", "01", "1.0", "1e6", " 1", "1\n", "18446744073709551616", "9".repeat(2048)]
      .map(value => ({ "expected-lamports": value })),
  ]) {
    rejectTransfer(t, { transaction: "missing.bin", ...transfer, ...invalid }, "invalid-sol-transfer");
  }
  rejectTransfer(t, { ...transfer, "expected-lamports": "18446744073709551615" }, "sol-transfer-mismatch");
});

test("SOL transfer pins check each signed term and ignore snapshot labels", t => {
  for (const changed of [
    { "expected-sender": secondPayer }, { "expected-recipient": secondPayer }, { "expected-lamports": "1000001" },
  ]) {
    const pins = { ...transfer, ...changed };
    const edited = JSON.stringify({ ...snapshot, sender: pins["expected-sender"],
      recipient: pins["expected-recipient"], lamports: pins["expected-lamports"] });
    rejectTransfer(t, { ...pins, "require-sol-transfer": "false", "require-replay": "true" },
      "sol-transfer-mismatch", { "record.json": edited });
  }
});

test("SOL transfer pins check verified bytes before replaying a separate record", t => {
  const inputs = { ...transfer, transaction: "signed.bin", record: "record.json" };
  const wrong = { ...inputs, "expected-lamports": "1000001" };
  const damaged = Buffer.from(signed);
  damaged[damaged.length - 1] ^= 1;
  rejectTransfer(t, wrong, "invalid-transaction", { "signed.bin": damaged });
  const bad = structuredClone(snapshot);
  bad.meta.postBalances[0]++;
  const files = { "record.json": JSON.stringify(bad) };
  rejectTransfer(t, wrong, "sol-transfer-mismatch", files);
  rejectTransfer(t, inputs, "invalid-record", files);
});

test("SOL transfer terms distinguish equal-size payments with the same verified payer", t => {
  const funding = readFileSync("fixtures/legacy-funding.bin");
  assert.equal(digest(funding), "f204192464d6003cc6deb8834f88b34687ab40bdba04cd152e5b02a9699bbfed");
  const files = { "funding.bin": funding };
  const payer = "BbLE4AXXhS3m8cAfz8jBSZ9KUEVqmpsc1jjm8e27gGT4";
  const policy = { transaction: "legacy.bin", "expected-fee-payer": payer };
  assert.deepEqual(check(t, policy), check(t, { ...policy, transaction: "funding.bin" }, "", files));
  const order = { ...policy, "expected-sender": payer, "expected-lamports": "1000000",
    "expected-recipient": "3uvf4QnWCdpC3oxUykPz5MVAfTK6TkJFDYk6ys1jgJ9J", "require-sol-transfer": "true" };
  assert.equal(check(t, order)["sol-transfer-matched"], "true");
  // A matching baseline must never substitute for the candidate.
  rejectTransfer(t, { ...order, transaction: "funding.bin", baseline: "legacy.bin", "max-growth": "0" },
    "sol-transfer-mismatch", files);
});

const sponsoredOrder = {
  transaction: "mixed.bin", "expected-fee-payer": "ANs5WiVVQwFjf89gEkMyDbSHCfKm2UznpRjMCkhfaRGz",
  "expected-sender": "Bow1CGKGDB9mNxeWdw85E2aCthQ1oZX4oFEe7fYT17ew",
  "expected-recipient": "79cu2QNvp92chEmBhBgcUfERDT9KHnUcr8eiJb5WzKML", "expected-lamports": "1",
};

test("SOL transfer pins distinguish a sponsored sender from the fee payer", t => {
  const inputs = sponsoredOrder;
  const out = check(t, inputs, "", positions);
  assert.equal(out["sol-transfer-matched"], "true");
  assert.equal(out["fee-payer-matched"], "true");
  rejectTransfer(t, { ...inputs, "expected-sender": inputs["expected-fee-payer"] }, "sol-transfer-mismatch", positions);
});

test("a migrated sponsor and an all-ML plan cannot satisfy a SOL sender requirement", t => {
  const policy = { ...staged, ...sponsoredOrder };
  const out = check(t, policy, "", positions,
    ["| SOL sender | Ed25519 |", "| ML-DSA-44 required | Fee payer only |"]);
  assert.equal(out["fee-payer-scheme"], "ML-DSA-44");
  assert.equal(out["sol-sender-scheme"], "Ed25519");
  assert.equal(out["plan-ml-dsa-44"], "2");
  const strict = { ...policy, "require-ml-sender": "true" };
  const failed = check(t, strict, "sender-not-ml", positions,
    ["| SOL sender | Ed25519 |", "| ML-DSA-44 required | Fee payer and SOL sender |"]);
  assert.deepEqual(failed, { ...out, passed: "false", issues: "sender-not-ml" });
  check(t, { ...strict, "require-ml": "true" }, "ed25519-present", positions,
    ["| ML-DSA-44 required | All signers |"]);
  check(t, { ...strict, ...retention, "require-replay": "true" },
    "sender-not-ml,replay-unavailable,ml-position-regression", positions);
});

test("SOL sender policy checks a self-funded transfer independently of replay and fees", t => {
  const policy = { ...transfer, "require-ml-sender": "true" };
  const verified = check(t, policy, "", {}, [
    "| SOL sender | ML-DSA-44 |", "| ML-DSA-44 required | SOL sender only |",
  ]);
  assert.equal(verified["sol-sender-scheme"], "ML-DSA-44");
  const raw = check(t, { ...policy, transaction: "signed.bin" });
  assert.equal(raw["sol-sender-scheme"], "ML-DSA-44");
  assert.equal(raw["balance-replay-verified"], "false");
  const expensive = check(t, { ...policy, ...sponsor, "max-fee-lamports": "4999" }, "fee-limit-exceeded");
  assert.equal(expensive["sol-sender-scheme"], "ML-DSA-44");
  assert.equal(expensive["fee-within-limit"], "false");
});

test("a self-funded Ed25519 transfer can fail both role checks on the same signature", t => {
  const inputs = { transaction: "legacy.bin", "require-ml-sender": "true", "signer-plan": "ML-DSA-44",
    "expected-sender": "BbLE4AXXhS3m8cAfz8jBSZ9KUEVqmpsc1jjm8e27gGT4",
    "expected-recipient": "3uvf4QnWCdpC3oxUykPz5MVAfTK6TkJFDYk6ys1jgJ9J", "expected-lamports": "1000000" };
  const out = check(t, inputs, "sender-not-ml");
  assert.equal(out["sol-sender-scheme"], "Ed25519");
  assert.equal(out["fee-payer-scheme"], "Ed25519");
  assert.equal(out["plan-fee-payer-scheme"], "ML-DSA-44");
  const both = { ...inputs, "require-ml-payer": "true" };
  check(t, both, "payer-not-ml,sender-not-ml");
  check(t, { ...both, "require-ml": "true" }, "ed25519-present");
});

test("SOL sender policy requires a complete order and a supported verified transfer", t => {
  const required = { "require-ml-sender": "true", "require-sol-transfer": "false" };
  const absent = { ...required, transaction: "missing.bin" };
  rejectTransfer(t, absent, "missing-sol-transfer");
  rejectTransfer(t, { ...absent, "require-ml": "true" }, "missing-sol-transfer");
  for (const key of Object.keys(transfer))
    rejectTransfer(t, { ...absent, ...transfer, [key]: "" }, "missing-sol-transfer");
  for (const value of ["", "True", "1", "private-canary"])
    rejectTransfer(t, { ...absent, ...transfer, "require-ml": "true", "require-ml-sender": value }, "invalid-policy");
  rejectTransfer(t, { ...absent, ...transfer, "require-sol-transfer": "1" }, "invalid-policy");
  rejectTransfer(t, { ...required, ...transfer, "expected-lamports": "2" }, "sol-transfer-mismatch");
  rejectTransfer(t, { ...required, ...transfer, transaction: "pair.bin" }, "sol-transfer-mismatch", positions);
  const altered = Buffer.from(mixed);
  altered[altered.length - 1] ^= 1;
  rejectTransfer(t, { ...required, ...sponsoredOrder }, "invalid-transaction", { "mixed.bin": altered });
  const unpinned = { transaction: "mixed.bin", "require-ml-payer": "true" };
  const original = check(t, unpinned, "", positions);
  assert.equal(original["sol-sender-scheme"], undefined);
  assert.deepEqual(check(t, { ...unpinned, "require-ml-sender": "false" }, "", positions), original);
});

const feePolicy = { ...transfer, "expected-fee-payer": reviewedPayer, "max-fee-lamports": "5000" };

const windowPolicy = {
  ...transfer, "transaction-sha256": archivePin, "first-slot": "851974", "last-slot": "851974",
};

test("approved snapshots cannot use inherited execution fields in any file role", t => {
  const inputs = { ...windowPolicy, ...feePolicy, "require-evidence-pins": "true" };
  const run = (policy, files, issue) => check(t, policy, issue, files, [], true);
  const good = run(inputs, { "record.json": archive }, "");
  assert.equal(good["reported-slot-in-window"], "true");
  assert.equal(good["fee-within-limit"], "true");
  for (const key of ["transaction", "version", "slot", "meta", "fee", "err", "preBalances", "postBalances"]) {
    const changed = structuredClone(snapshot);
    delete (Object.hasOwn(changed, key) ? changed : changed.meta)[key];
    const raw = JSON.stringify(changed);
    const pin = digest(raw);
    const files = { "record.json": raw };
    run({ ...inputs, "transaction-sha256": pin }, files, key === "transaction" ? "invalid-input" : "invalid-record");
    run({ ...inputs, transaction: "signed.bin", record: "record.json",
      "transaction-sha256": digest(signed), "record-sha256": pin }, files, "invalid-record");
    run({ ...inputs, baseline: "before.json", "baseline-sha256": pin, "max-growth": "0" },
      { "record.json": archive, "before.json": raw }, "invalid-baseline");
  }
});

test("slot window accepts both endpoints and leaves earlier workflows unchanged", t => {
  const files = { "record.json": archive };
  const original = { ...transfer, "transaction-sha256": archivePin };
  const before = check(t, original, "", files);
  assert.equal(before["reported-slot-in-window"], undefined);
  assert.deepEqual(check(t, { ...original,
    "first-slot": "", "last-slot": "", "require-slot-window": "false" }, "", files), before);
  for (const bounds of [
    { "require-slot-window": "true" },
    { "first-slot": "1" },
    { "last-slot": "9007199254740991", "require-slot-window": "false" },
  ]) {
    const checked = check(t, { ...windowPolicy, ...bounds }, "", files,
      ["| Reported transfer slot | In range |", "| Balance replay required | Yes |"]);
    assert.deepEqual(checked, { ...before, "reported-slot-in-window": "true" });
  }
  for (const bounds of [
    { "first-slot": "851975", "last-slot": "9007199254740991" },
    { "first-slot": "1", "last-slot": "851973" },
  ]) {
    const result = check(t, { ...windowPolicy, ...bounds }, "slot-outside-window", files,
      ["| Reported transfer slot | Out of range |"]);
    assert.equal(result["reported-slot-in-window"], "false");
    assert.equal(result["balance-replay-verified"], "true");
  }
});

test("slot window requires canonical bounds, a complete order and all file pins before reading", t => {
  const missing = { ...windowPolicy, transaction: "missing.bin" };
  for (const key of ["first-slot", "last-slot"]) {
    rejectTransfer(t, { ...missing, [key]: "" }, "missing-slot-window");
    for (const value of ["0", "01", "-1", "+1", "1.1", "1e2", " 1", "1\n",
      "9007199254740992", "1".repeat(40), "private-canary"])
      rejectTransfer(t, { ...missing, [key]: value }, "invalid-slot-window");
  }
  rejectTransfer(t, { transaction: "missing.bin", "require-slot-window": "true" }, "missing-slot-window");
  rejectTransfer(t, { ...missing, "first-slot": "851975" }, "invalid-slot-window");
  for (const key of ["require-slot-window", "require-replay", "require-sol-transfer", "require-evidence-pins"])
    rejectTransfer(t, { ...missing, [key]: "yes" }, "invalid-policy");
  for (const key of Object.keys(transfer))
    rejectTransfer(t, { ...missing, [key]: "" }, "missing-sol-transfer");
  rejectTransfer(t, { ...missing, "transaction-sha256": "" }, "invalid-evidence-pins");
  rejectTransfer(t, { ...missing, record: "absent.json" }, "invalid-evidence-pins");
  rejectTransfer(t, { ...windowPolicy, "expected-lamports": "1000001" }, "sol-transfer-mismatch",
    { "record.json": archive });
});

test("slot window checks the pinned candidate independently of file, wire and fee matches", t => {
  const policy = { ...windowPolicy, ...feePolicy, "wire-sha256": digest(signed),
    "expected-transaction-id": idV2, "require-replay": "false" };
  const changed = JSON.stringify({ ...snapshot, slot: 851973, context: { slot: 851974 },
    reportedSlotInWindow: true, blockTime: 851974 });
  const files = { "record.json": changed };
  rejectTransfer(t, policy, "transaction-checksum-mismatch", files);
  const reviewed = { ...policy, "transaction-sha256": digest(changed) };
  const early = check(t, reviewed, "slot-outside-window", files);
  for (const key of ["transaction-pinned", "wire-pinned", "transaction-id-matched",
    "sol-transfer-matched", "fee-within-limit", "balance-replay-verified"])
    assert.equal(early[key], "true");
  assert.equal(early["reported-slot-in-window"], "false");
  const over = check(t, { ...reviewed, "max-fee-lamports": "4999" },
    "fee-limit-exceeded,slot-outside-window", files);
  assert.equal(over["fee-within-limit"], "false");
  assert.equal(over["reported-slot-in-window"], "false");
  const separate = { ...policy, transaction: "signed.bin", record: "record.json",
    "transaction-sha256": digest(signed), "record-sha256": archivePin };
  rejectTransfer(t, separate, "record-checksum-mismatch", files);
  const inRange = check(t, { ...separate, "min-free": "4295" }, "insufficient-room",
    { "record.json": archive });
  assert.equal(inRange["reported-slot-in-window"], "true");
});

test("slot window never credits a baseline, missing snapshot or unsuccessful replay", t => {
  const missing = check(t, { ...windowPolicy, transaction: "signed.bin", "transaction-sha256": digest(signed),
    baseline: "record.json", "max-growth": "0", "require-replay": "false" }, "replay-unavailable");
  assert.equal(missing["reported-slot-in-window"], undefined);
  const failed = structuredClone(snapshot);
  failed.meta.err = "InsufficientFundsForFee";
  failed.meta.status = { Err: failed.meta.err };
  failed.meta.postBalances = [...failed.meta.preBalances];
  failed.meta.postBalances[0] -= failed.meta.fee;
  const bytes = JSON.stringify(failed);
  const rejected = check(t, { ...windowPolicy, "transaction-sha256": digest(bytes) },
    "execution-failed", { "record.json": bytes });
  assert.equal(rejected["reported-slot-in-window"], undefined);
  for (const field of ['"slot":851974.00000000001', '"slot":851973,"slot":851974']) {
    const edited = JSON.stringify(snapshot).replace('"slot":851974', field);
    rejectTransfer(t, { ...windowPolicy, "transaction-sha256": digest(edited) },
      "invalid-input", { "record.json": edited });
  }
});

const computePolicy = { "max-compute-units": "150", "transaction-sha256": archivePin };

function countedRecord(units, record = snapshot) {
  return JSON.stringify({ ...record, meta: { ...record.meta, computeUnitsConsumed: units } });
}

test("loaded account bytes respect the signed limit independently of compute usage", t => {
  const encode = loadedAccountsDataSize => JSON.stringify({ ...snapshot,
    meta: { ...snapshot.meta, computeUnitsConsumed: undefined, loadedAccountsDataSize } });
  assert.equal(inspectReadiness(signed).config.loadedAccountsDataSizeLimit, 65_536);
  for (const size of [65_536, 0, null, undefined])
    check(t, { "require-replay": "true" }, "", { "record.json": encode(size) });
  const over = encode(65_537);
  rejectSnapshot(t, over, "invalid-record");
  rejectTransfer(t, { ...referenceInputs, "sol-reference-sha256": digest(over) },
    "invalid-sol-reference", { [reference]: over });
  rejectSnapshot(t, encode("149"), "invalid-record");
  rejectSnapshot(t, encode(0).replace('"loadedAccountsDataSize":0', '"loadedAccountsDataSize":-0'));
});

test("loaded account bytes require uint32 even without a signed limit", () => {
  const read = (mask, loadedAccountsDataSize) =>
    checkedLoadedAccountsDataSize({ loadedAccountsDataSize }, { mask, loadedAccountsDataSizeLimit: 0 });
  assert.equal(read(8, 0), 0);
  assert.throws(() => read(8, 1));
  assert.equal(read(4, 0xffff_ffff), 0xffff_ffff);
  for (const value of [-0, -1, 1.5, 0x1_0000_0000, false, {}])
    assert.throws(() => read(4, value));
});

test("signed compute limit rejects impossible success even under a looser workflow ceiling", t => {
  assert.equal(inspectReadiness(signed).config.computeUnitLimit, 20_000);
  const raw = countedRecord(20_001);
  const files = { "record.json": raw };
  rejectTransfer(t, { "max-compute-units": "30000", "transaction-sha256": digest(raw) },
    "invalid-record", files);
  rejectTransfer(t, {}, "invalid-record", files);
  rejectTransfer(t, { transaction: "signed.bin", record: "record.json" }, "invalid-record", files);
  for (const units of [20_000, 0, null, undefined]) {
    const out = check(t, { "require-replay": "true" }, "", { "record.json": countedRecord(units) });
    assert.equal(out["reported-compute-within-limit"], undefined);
  }
});

test("signed compute limit invalidates a pinned SOL reference before comparing counts", t => {
  const bytes = countedRecord(20_001);
  rejectTransfer(t, { ...referenceInputs, "sol-reference-sha256": digest(bytes) },
    "invalid-sol-reference", { [reference]: bytes });
  const exact = countedRecord(20_000);
  const input = { ...referenceInputs, "transaction-sha256": digest(exact), "sol-reference-sha256": digest(exact) };
  const out = check(t, input, "", { "record.json": exact, [reference]: exact });
  assert.equal(out["sol-reference-matched"], "true");
});

test("signed compute limit checks a baseline independently of the candidate and its policy", t => {
  const policy = { ...compare, transaction: "legacy.bin", baseline: "before.json" };
  const bytes = countedRecord(20_001);
  rejectTransfer(t, { ...policy, "baseline-sha256": digest(bytes) },
    "invalid-baseline", { [policy.baseline]: bytes });
  check(t, { ...computePolicy, ...compare, baseline: policy.baseline }, "",
    { "record.json": archive, [policy.baseline]: countedRecord(20_000) });
});

test("signed resource limits leave failed execution and its diagnostics intact", t => {
  const failed = structuredClone(snapshot);
  failed.meta.err = "InsufficientFundsForFee";
  failed.meta.status = { Err: failed.meta.err };
  failed.meta.postBalances = [...failed.meta.preBalances];
  failed.meta.postBalances[0] -= failed.meta.fee;
  failed.meta.loadedAccountsDataSize = 65_537;
  const bytes = countedRecord(20_001, failed);
  check(t, { "max-compute-units": "150", "transaction-sha256": digest(bytes) },
    "execution-failed", { "record.json": bytes });
  check(t, { ...compare, baseline: "before.json" }, "baseline-execution-failed", { "before.json": bytes });
  failed.meta.loadedAccountsDataSize = 2 ** 32;
  check(t, {}, "invalid-record", { "record.json": JSON.stringify(failed) });
});

test("signed compute limit distinguishes explicit zero from a missing configuration bit", () => {
  const reported = { execution: "success", computeUnitsConsumed: 1 };
  const zero = { config: { mask: 4, computeUnitLimit: 0 } };
  assert.equal(exceedsSignedComputeLimit(zero, reported), true);
  assert.equal(exceedsSignedComputeLimit(zero, { ...reported, computeUnitsConsumed: 0 }), false);
  assert.equal(exceedsSignedComputeLimit({ config: { mask: 8, computeUnitLimit: 0 } }, reported), false);
  assert.equal(exceedsSignedComputeLimit(inspectReadiness(legacy), reported), false);
});

test("compute limit is opt-in, inclusive and independent of other payment checks", t => {
  const files = { "record.json": archive };
  assert.deepEqual(check(t, { "max-compute-units": "", "require-compute-limit": "false" }), check(t));
  const exact = check(t, { ...computePolicy, "require-compute-limit": "true" }, "", files,
    ["| Balance replay required | Yes |", "| Reported compute units | Within limit |"]);
  assert.equal(exact["reported-compute-within-limit"], "true");
  assert.equal(exact["sol-transfer-matched"], undefined);
  const over = check(t, { ...windowPolicy, ...feePolicy, "max-compute-units": "149",
    "require-compute-limit": "false", "max-fee-lamports": "4999" },
    "fee-limit-exceeded,compute-limit-exceeded", files, ["| Reported compute units | Over limit |"]);
  assert.equal(over["reported-compute-within-limit"], "false");
  assert.equal(over["reported-slot-in-window"], "true");
});

test("compute policy checks workflow variables and all candidate pins before file access", t => {
  const absent = { transaction: "missing.bin", "require-compute-limit": "true" };
  rejectTransfer(t, absent, "missing-compute-limit");
  rejectTransfer(t, { ...absent, "max-compute-units": "" }, "missing-compute-limit");
  rejectTransfer(t, { ...absent, "require-compute-limit": "1" }, "invalid-policy");
  for (const value of ["-0", "-1", "01", "+1", "1.5", "1e2", " 1", "1\n",
    "9007199254740992", "1".repeat(40), "private-canary"])
    rejectTransfer(t, { ...absent, "max-compute-units": value }, "invalid-compute-limit");
  const unpinned = { ...absent, "max-compute-units": "0", "require-evidence-pins": "false" };
  rejectTransfer(t, unpinned, "invalid-evidence-pins");
  rejectTransfer(t, { ...unpinned, "transaction-sha256": digest(signed), record: "missing.json" },
    "invalid-evidence-pins");
});

test("compute limit binds the exact record even with unchanged signed bytes and balances", t => {
  const inputs = { ...computePolicy, transaction: "signed.bin", "transaction-sha256": digest(signed),
    record: "record.json", "record-sha256": archivePin, "wire-sha256": digest(signed) };
  const good = check(t, inputs, "", { "record.json": archive });
  assert.equal(good["reported-compute-within-limit"], "true");
  const changed = archive.toString().replace('"computeUnitsConsumed": 150', '"computeUnitsConsumed": 151');
  const files = { "record.json": changed };
  rejectTransfer(t, inputs, "record-checksum-mismatch", files);
  const high = check(t, { ...inputs, "record-sha256": digest(changed) }, "compute-limit-exceeded", files);
  assert.equal(high["reported-compute-within-limit"], "false");
});

test("compute limit distinguishes zero, absent or inherited counts and withholds numeric values", t => {
  const run = (units, limit, issue = "") => {
    const raw = JSON.stringify({ ...snapshot, computeUnitsConsumed: 0,
      meta: { ...snapshot.meta, computeUnitsConsumed: units } });
    return check(t, { "max-compute-units": limit, "transaction-sha256": digest(raw),
      baseline: "before.json", "max-growth": "0" }, issue,
      { "record.json": raw, "before.json": archive }, [], true)["reported-compute-within-limit"];
  };
  for (const value of [undefined, null]) assert.equal(run(value, "150", "compute-unavailable"), undefined);
  assert.equal(run("150", "150", "invalid-record"), undefined);
  assert.equal(run(0, "0"), "true");
  assert.equal(run(1, "0", "compute-limit-exceeded"), "false");
  assert.equal(run(privateUnits, "9007199254740991"), "true");
});

test("compute limit requires successful candidate replay and supports the Edgenet swap", t => {
  const { record, setup } = JSON.parse(readFileSync("node_modules/@qavvi/capsules/examples/solana/edgenet-ml-dsa-swap.json"));
  const run = (value, issue) => {
    const raw = JSON.stringify(value);
    return check(t, { "max-compute-units": "255", "transaction-sha256": digest(raw), "require-replay": "false" },
      issue, { "record.json": raw })["reported-compute-within-limit"];
  };
  assert.equal(run(record, ""), "true");
  assert.equal(run(setup, "replay-unavailable"), undefined);
  const missing = check(t, { ...computePolicy, transaction: "signed.bin", "transaction-sha256": digest(signed),
    baseline: "record.json", "max-growth": "0" }, "replay-unavailable");
  assert.equal(missing["reported-compute-within-limit"], undefined);
  const failed = structuredClone(snapshot);
  failed.meta.err = "InsufficientFundsForFee";
  failed.meta.status = { Err: failed.meta.err };
  failed.meta.postBalances = [...failed.meta.preBalances];
  failed.meta.postBalances[0] -= failed.meta.fee;
  assert.equal(run(failed, "execution-failed"), undefined);
});

test("fee ceiling admits the exact reported fee without revealing amounts", t => {
  const order = { ...sponsor, ...transfer };
  const before = check(t, order);
  assert.equal(before["fee-within-limit"], undefined);
  assert.deepEqual(check(t, { ...order, "max-fee-lamports": "", "require-fee-limit": "false" }), before);
  for (const value of ["5000", "5001", "18446744073709551615"]) {
    const out = check(t, { ...feePolicy, "max-fee-lamports": value }, "", {},
      ["| Reported SOL fee | Within limit |", "| Balance replay required | Yes |"]);
    assert.deepEqual(out, { ...before, "fee-within-limit": "true" });
  }
  const above = check(t, { ...feePolicy, "max-fee-lamports": "4999", "require-fee-limit": "false" },
    "fee-limit-exceeded", {}, ["| Reported SOL fee | Over limit |"]);
  assert.equal(above["fee-within-limit"], "false");
  assert.equal(above["balance-replay-verified"], "true");
  assert.equal(above["sol-transfer-matched"], "true");
  const unrelated = check(t, { ...feePolicy, "min-free": "4295" }, "insufficient-room");
  assert.equal(unrelated["fee-within-limit"], "true");
});

test("fee ceiling requires a canonical positive u64 and all four pins before file access", t => {
  const absent = { transaction: "missing.bin", "require-fee-limit": "true" };
  rejectTransfer(t, absent, "missing-fee-limit");
  rejectTransfer(t, { ...absent, "max-fee-lamports": "" }, "missing-fee-limit");
  for (const value of ["0", "01", " 5000", "5000\n", "5e3", "+1", "-1", "1.5",
    "18446744073709551616", "1".repeat(60), "private-canary"])
    rejectTransfer(t, { ...absent, ...feePolicy, "max-fee-lamports": value }, "invalid-fee-limit");
  for (const key of ["require-fee-limit", "require-sol-transfer", "require-fee-payer", "require-replay"])
    rejectTransfer(t, { ...absent, ...feePolicy, [key]: "yes" }, "invalid-policy");
  rejectTransfer(t, { ...absent, ...feePolicy, "expected-fee-payer": "" }, "missing-fee-payer");
  rejectTransfer(t, { ...absent, ...sponsor, "max-fee-lamports": "5000" }, "missing-sol-transfer");
  for (const key of Object.keys(transfer))
    rejectTransfer(t, { ...absent, ...feePolicy, [key]: "" }, "missing-sol-transfer");
  rejectTransfer(t, { ...feePolicy, "expected-fee-payer": secondPayer }, "fee-payer-mismatch");
  rejectTransfer(t, { ...feePolicy, "expected-lamports": "1000001" }, "sol-transfer-mismatch");
});

test("fee ceiling requires successful candidate replay even with a valid baseline", t => {
  const missing = check(t, { ...feePolicy, transaction: "signed.bin", baseline: "record.json",
    "max-growth": "0", "require-replay": "false" }, "replay-unavailable", {},
    ["| Balance replay required | Yes |"]);
  assert.equal(missing["fee-within-limit"], undefined);
  const failed = structuredClone(snapshot);
  failed.meta.err = "InsufficientFundsForFee";
  failed.meta.status = { Err: failed.meta.err };
  failed.meta.postBalances = [...failed.meta.preBalances];
  failed.meta.postBalances[0] -= failed.meta.fee;
  failed.feeWithinLimit = true;
  const bad = check(t, feePolicy, "execution-failed", { "record.json": JSON.stringify(failed) });
  assert.equal(bad["fee-within-limit"], undefined);
  const edited = structuredClone(snapshot);
  edited.meta.fee--;
  edited.meta.postBalances[0]++;
  rejectTransfer(t, feePolicy, "invalid-record", { "record.json": JSON.stringify(edited) });
});

test("fee ceiling checks the sponsor separately from the sender on a pinned record", t => {
  // Synthetic balances over an existing signed mixed-signer transaction.
  const record = {
    version: 2, slot: 1, transaction: [mixed.toString("base64"), "base64"],
    senderScheme: "ML-DSA-44", // An unsigned label cannot change the verified signer.
    meta: { fee: 10000, err: null, preBalances: [20000, 5, 0, 1], postBalances: [10000, 4, 1, 1] },
  };
  const files = { ...positions, "sponsored.json": JSON.stringify(record) };
  const inputs = { ...sponsoredOrder, record: "sponsored.json", "require-fee-limit": "true",
    "max-fee-lamports": "10000", "transaction-sha256": digest(mixed),
    "record-sha256": digest(files["sponsored.json"]) };
  const out = check(t, inputs, "", files);
  assert.equal(out["fee-within-limit"], "true");
  assert.equal(out["record-pinned"], "true");
  const strict = check(t, { ...inputs, "require-ml-sender": "true" }, "sender-not-ml", files);
  assert.equal(strict["sol-sender-scheme"], "Ed25519");
  assert.equal(strict["balance-replay-verified"], "true");
  assert.equal(strict["fee-within-limit"], "true");
  assert.equal(check(t, { ...inputs, "max-fee-lamports": "9999" }, "fee-limit-exceeded", files)
    ["fee-within-limit"], "false");
  record.meta.postBalances = [10001, 3, 1, 1];
  files["sponsored.json"] = JSON.stringify(record);
  rejectTransfer(t, inputs, "record-checksum-mismatch", files);
  rejectTransfer(t, { ...inputs, "record-sha256": digest(files["sponsored.json"]) }, "invalid-record", files);
});

test("SOL transfer pins reject a matching payment leg inside a replayable swap", t => {
  const { record, terms } = JSON.parse(readFileSync("node_modules/@qavvi/capsules/examples/solana/edgenet-ml-dsa-swap.json"));
  const files = { "record.json": JSON.stringify(record) };
  assert.equal(check(t, {}, "", files)["balance-replay-verified"], "true");
  rejectTransfer(t, {
    "expected-sender": terms.buyer, "expected-recipient": terms.seller, "expected-lamports": terms.lamports,
  }, "sol-transfer-mismatch", files);
});

test("a fee payer pin distinguishes equally sized ML transfers even with replay and retained positions", t => {
  const files = { "second.json": second };
  const comparison = {
    baseline: "second.json", "baseline-sha256": digest(second), "max-growth": "0",
    "preserve-ml-positions": "true", "require-ml-payer": "true", "require-replay": "true",
  };
  const prior = check(t, comparison, "", files);
  assert.equal(prior["fee-payer-matched"], undefined);
  assert.deepEqual(check(t, { ...comparison, "expected-fee-payer": "", "require-fee-payer": "false" }, "", files), prior);
  const out = check(t, { ...comparison, ...sponsor }, "", files, ["| Expected fee payer | Matched |"]);
  assert.deepEqual(out, { ...prior, "fee-payer-matched": "true" });
  assert.equal(out["lost-ml-positions"], "0");
  assert.equal(out["projected-growth-bytes"], "0");
  // Matching the baseline payer alone cannot satisfy a candidate pin.
  for (const inputs of [
    { ...comparison, "expected-fee-payer": secondPayer, "require-fee-payer": "false" },
    { ...sponsor, transaction: "second.json", "expected-transaction-id": secondId },
  ]) {
    assert.deepEqual(check(t, inputs, "fee-payer-mismatch", files),
      { passed: "false", issues: "fee-payer-mismatch" });
  }
});

test("one sponsor can sign distinct transactions while ID and signature scheme checks stay independent", t => {
  const next = readFileSync("fixtures/legacy-transfer-845210.bin");
  assert.equal(digest(next), "6203b82a5dd15ca0ef5a15f62dfce8f3af12f05d43d722d7d24566a20d2d60b1");
  const files = { "next.bin": next };
  const same = { "expected-fee-payer": inspectReadiness(legacy).feePayer };
  for (const transaction of ["legacy.bin", "next.bin"])
    assert.equal(check(t, { ...same, transaction }, "", files)["fee-payer-matched"], "true");
  const inputs = { ...same, transaction: "next.bin" };
  check(t, { ...inputs, "expected-transaction-id": idLegacy }, "transaction-id-mismatch", files);
  const failed = check(t, { ...inputs, "require-ml-payer": "true", "signer-plan": "ML-DSA-44" },
    "payer-not-ml", files);
  assert.equal(failed["fee-payer-matched"], "true");
  assert.equal(failed.passed, "false");
});

test("other valid signers and unsigned metadata cannot stand in for the first signer", t => {
  for (const wire of [mixed, paired]) {
    const [first, other] = inspectReadiness(wire).signers;
    const files = { "pair.bin": wire };
    const inputs = { transaction: "pair.bin", "require-ml-payer": "true" };
    assert.equal(check(t, { ...inputs, "expected-fee-payer": first.address }, "", files)["fee-payer-matched"], "true");
    check(t, { ...inputs, "expected-fee-payer": other.address }, "fee-payer-mismatch", files);
  }
  const edited = JSON.stringify({ ...snapshot, feePayer: secondPayer });
  check(t, { "expected-fee-payer": secondPayer }, "fee-payer-mismatch", { "record.json": edited });
});

test("a missing required or malformed fee payer fails before file access", t => {
  const required = { transaction: "missing.bin", "require-fee-payer": "true" };
  for (const inputs of [required, { ...required, "expected-fee-payer": "" }])
    assert.deepEqual(check(t, inputs, "missing-fee-payer"), { passed: "false", issues: "missing-fee-payer" });
  check(t, { ...sponsor, "require-fee-payer": "yes" }, "invalid-policy");
  for (const value of [
    " ", "1".repeat(32), "1".repeat(32) + "2", "0".repeat(44),
    "2".repeat(32), "z".repeat(44), " " + reviewedPayer, reviewedPayer + "\n",
    "private-canary\n::warning::test", "x".repeat(2048),
  ]) {
    const out = check(t, { transaction: "missing.bin", "expected-fee-payer": value }, "invalid-fee-payer");
    assert.deepEqual(out, { passed: "false", issues: "invalid-fee-payer" });
  }
});

test("the fee payer check requires verified bytes and cannot replace independent evidence checks", t => {
  const inputs = { ...sponsor, ...pinnedEvidence };
  const matched = check(t, inputs, "", { "record.json": archive });
  assert.equal(matched["fee-payer-matched"], "true");
  assert.equal(matched["transaction-id-matched"], "true");
  check(t, inputs, "transaction-checksum-mismatch");
  const damaged = Buffer.from(signed);
  damaged[damaged.length - 1] ^= 1;
  check(t, { transaction: "signed.bin", "expected-fee-payer": secondPayer }, "invalid-transaction",
    { "signed.bin": damaged });
  const separate = { ...sponsor, transaction: "signed.bin", record: "record.json" };
  const bad = structuredClone(snapshot);
  bad.meta.postBalances[0]++;
  const files = { "record.json": JSON.stringify(bad) };
  assert.deepEqual(check(t, separate, "invalid-record", files), { passed: "false", issues: "invalid-record" });
  check(t, { ...separate, "expected-fee-payer": secondPayer }, "fee-payer-mismatch", files);
  check(t, { ...sponsor, baseline: "missing.bin", "max-growth": "0" }, "invalid-baseline");
});

test("a missing baseline variable cannot turn growth into a passing size reduction", t => {
  const candidate = {
    ...compare, transaction: "mixed.bin",
    "transaction-sha256": digest(mixed), "require-evidence-pins": "true",
  };
  const strict = { ...candidate, "require-baseline-pin": "true" };
  const approved = { ...strict, "baseline-sha256": digest(legacy) };
  const original = check(t, approved, "growth-exceeded", positions);
  assert.equal(original["projected-growth-bytes"], "3766");
  assert.equal(original["baseline-pinned"], "true");
  assert.equal(original["transaction-pinned"], "true");

  // Same two paths and same candidate. A different valid signed baseline
  // makes an unpinned comparison pass even with mandatory candidate pins.
  const swapped = { ...positions, "legacy.bin": paired };
  const optional = check(t, candidate, "", swapped);
  assert.equal(optional["projected-growth-bytes"], "-195");
  assert.equal(optional["baseline-pinned"], "false");
  assert.deepEqual(check(t, {
    ...candidate, "require-baseline-pin": "false", "baseline-sha256": "",
  }, "", swapped), optional);
  assert.deepEqual(check(t, { ...strict, "baseline-sha256": "" }, "missing-baseline-pin", swapped),
    { passed: "false", issues: "missing-baseline-pin" });
  assert.deepEqual(check(t, approved, "invalid-baseline", swapped),
    { passed: "false", issues: "invalid-baseline" });
});

test("a required baseline pin is checked before opening any transaction", t => {
  const required = { "require-baseline-pin": "true", transaction: "missing.bin" };
  for (const config of [{}, compare, { ...compare, "baseline-sha256": "" }]) {
    const out = check(t, { ...required, ...config }, "missing-baseline-pin", {}, ["baseline-sha256"]);
    assert.deepEqual(out, { passed: "false", issues: "missing-baseline-pin" });
  }
  const pinned = { ...required, "baseline-sha256": digest(legacy) };
  for (const config of [
    pinned, { ...pinned, baseline: "legacy.bin" }, { ...pinned, "max-growth": "0" },
    { ...pinned, ...compare, "baseline-sha256": "private-canary" },
    { ...pinned, ...compare, "require-baseline-pin": "yes" },
    { ...pinned, ...compare, "require-baseline-pin": "" },
  ]) check(t, config, "invalid-policy");
});

test("requiring a baseline checksum is independent of candidate pins and signer retention", t => {
  const policy = { ...staged, "require-baseline-pin": "true" };
  const sizeOnly = check(t, policy, "", positions, ["Baseline signatures verified. File checksum matched."]);
  assert.equal(sizeOnly["baseline-pinned"], "true");
  assert.equal(sizeOnly["transaction-pinned"], undefined);
  assert.equal(sizeOnly["lost-ml-positions"], undefined);
  check(t, { ...policy, "require-evidence-pins": "true" }, "invalid-evidence-pins", positions);
  check(t, { ...policy, ...retention }, "ml-position-regression", positions);
  check(t, { ...retention, ...compare, "require-baseline-pin": "false" }, "invalid-policy");
  check(t, { ...policy, ...retention, "require-baseline-pin": "yes" }, "invalid-policy", positions);
});

test("a smaller candidate with an ML payer can still lose ML at a signed position", t => {
  assert.equal(digest(paired), pairPin);
  const sizeOnly = check(t, staged, "", positions);
  assert.equal(sizeOnly["projected-growth-bytes"], "-195");
  assert.equal(sizeOnly["plan-ml-dsa-44"], "2");
  assert.equal(sizeOnly["ml-dsa-44"], "1");
  assert.deepEqual(check(t, { ...staged, "preserve-ml-positions": "false" }, "", positions), sizeOnly);
  assert.equal(Object.hasOwn(sizeOnly, "baseline-ml-positions"), false);
  assert.equal(Object.hasOwn(sizeOnly, "lost-ml-positions"), false);
  const out = check(t, { ...staged, ...retention }, "ml-position-regression", positions, [
    "| ML-DSA-44 required | Fee payer only |",
    "### Preserve signed ML-DSA-44 positions", "| 2 | 1 |",
  ]);
  assert.equal(out["baseline-ml-positions"], "2");
  assert.equal(out["lost-ml-positions"], "1");
  assert.equal(out["projected-growth-bytes"], "-195");
  assert.equal(out["baseline-pinned"], "true");
  check(t, { ...staged, ...retention, "require-ml": "true" },
    "ed25519-present,ml-position-regression", positions);
});

test("retention counts missing positions, even when every remaining signer uses ML", t => {
  const input = { ...staged, ...retention, transaction: "signed.bin", "signer-plan": "", "require-ml": "true" };
  const out = check(t, input, "ml-position-regression", positions);
  assert.equal(out["ed25519"], "0");
  assert.equal(out["lost-ml-positions"], "1");
  const none = check(t, { ...input, transaction: "legacy.bin", "require-ml": "false",
    "require-ml-payer": "false" }, "ml-position-regression", positions);
  assert.equal(none["lost-ml-positions"], "2");
});

test("a pinned mixed layout can add ML while the growth gate remains independent", t => {
  const policy = {
    ...retention, transaction: "pair.bin", baseline: "mixed.bin",
    "baseline-sha256": digest(mixed), "max-growth": "195",
  };
  const out = check(t, policy, "", positions, [
    "### Preserve signed ML-DSA-44 positions", "| 1 | 0 |",
  ]);
  assert.equal(out["baseline-ml-positions"], "1");
  assert.equal(out["lost-ml-positions"], "0");
  assert.equal(out["projected-growth-bytes"], "195");
  const over = check(t, { ...policy, "max-growth": "194" }, "growth-exceeded", positions);
  assert.equal(over["lost-ml-positions"], "0");
  const empty = check(t, { ...compare, ...retention, "baseline-sha256": digest(legacy) });
  assert.equal(empty["baseline-ml-positions"], "0");
  assert.equal(empty["lost-ml-positions"], "0");
});

test("retention requires a pinned baseline and verifies both the JSON and binary layouts", t => {
  for (const policy of [
    retention, { ...retention, ...compare }, { ...staged, "preserve-ml-positions": "private-canary" },
    { ...retention, ...compare, "baseline-sha256": "" },
  ]) {
    const out = check(t, { ...policy, transaction: "missing.bin" }, "invalid-policy");
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  }
  const modified = Buffer.from(paired);
  modified[200] ^= 1;
  for (const file of [modified, paired]) {
    const out = check(t, { ...staged, ...retention, "baseline-sha256": digest(modified) },
      "invalid-baseline", { ...positions, "pair.bin": file });
    assert.deepEqual(Object.keys(out), ["passed", "issues"]);
  }
  const record = JSON.stringify(snapshot);
  const out = check(t, { ...retention, transaction: "legacy.bin", baseline: "record.json",
    "baseline-sha256": digest(record), "max-growth": "0" }, "ml-position-regression");
  assert.equal(out["lost-ml-positions"], "1");
  const candidate = check(t, { ...retention, ...staged, "signer-plan": "" },
    "invalid-transaction", { ...positions, "mixed.bin": modified });
  assert.deepEqual(Object.keys(candidate), ["passed", "issues"]);
});

const reference = "private-canary.json";
const referenceInputs = {
  ...transfer, "transaction-sha256": digest(JSON.stringify(snapshot)),
  "sol-reference": reference, "sol-reference-sha256": archivePin,
};

test("SOL reference requires both approved files and a complete order before any reads", t => {
  const missing = { transaction: "missing.bin" };
  for (const fields of [
    { "require-sol-reference": "true" },
    { "require-sol-reference": "true", "sol-reference": "", "sol-reference-sha256": "" },
    { "sol-reference": reference },
    { "sol-reference-sha256": archivePin },
  ]) rejectTransfer(t, { ...missing, ...fields }, "missing-sol-reference");
  for (const pin of [archivePin.toUpperCase(), archivePin.slice(1), archivePin + "\n", "private-canary"])
    rejectTransfer(t, { ...missing, ...referenceInputs, "sol-reference-sha256": pin }, "invalid-sol-reference-pin");
  for (const flag of ["", "1", "yes"])
    rejectTransfer(t, { ...missing, ...referenceInputs, "require-sol-reference": flag }, "invalid-policy");
  rejectTransfer(t, { ...missing, ...referenceInputs, "transaction-sha256": "", "require-evidence-pins": "false" }, "invalid-evidence-pins");
  rejectTransfer(t, { ...missing, ...referenceInputs, record: "other.json" }, "invalid-evidence-pins");
  rejectTransfer(t, { ...missing, ...referenceInputs, "expected-recipient": "" }, "missing-sol-transfer");
  assert.deepEqual(check(t, { "sol-reference": "", "sol-reference-sha256": "", "require-sol-reference": "false" }), check(t));
});

test("SOL reference accepts agreeing snapshots separately from a different migration baseline", t => {
  const files = { [reference]: archive };
  const out = check(t, { ...referenceInputs, ...compare, "require-replay": "false" }, "", files,
    ["| SOL reference | Matched |", "| Balance replay required | Yes |"]);
  assert.equal(out["sol-reference-matched"], "true");
  assert.equal(out["baseline-format"], "legacy");
  assert.equal(out["balance-replay-verified"], "true");
  const split = { ...referenceInputs, transaction: "signed.bin", record: "record.json",
    "require-sol-reference": "true", "transaction-sha256": digest(signed),
    "record-sha256": referenceInputs["transaction-sha256"] };
  assert.equal(check(t, split, "", files)["sol-reference-matched"], "true");
  rejectTransfer(t, { ...split, "sol-reference": "./record.json", "sol-reference-sha256": split["record-sha256"] },
    "invalid-sol-reference", files);
  rejectTransfer(t, { ...split, "record-sha256": archivePin }, "record-checksum-mismatch", files);
  const noReplay = check(t, { ...referenceInputs, transaction: "signed.bin", "transaction-sha256": digest(signed) },
    "replay-unavailable", files);
  assert.equal(noReplay["sol-reference-matched"], undefined);
  const capped = check(t, { ...referenceInputs, "max-compute-units": "149" }, "compute-limit-exceeded", files);
  assert.equal(capped["sol-reference-matched"], "true");
  assert.equal(capped.passed, "false");
});

test("pinned SOL observations reject meta.error even when null or status is absent", t => {
  const encode = patch => JSON.stringify({ ...snapshot, meta: { ...snapshot.meta, ...patch } });
  const omitted = encode({ status: undefined });
  check(t, { ...referenceInputs, "sol-reference-sha256": digest(omitted) }, "", { [reference]: omitted });
  for (const bytes of [encode({ error: null }), encode({ status: undefined, error: "private-canary" })]) {
    rejectTransfer(t, { ...pinnedEvidence, "transaction-sha256": digest(bytes) },
      "invalid-record", { "record.json": bytes });
    rejectTransfer(t, { ...referenceInputs, "sol-reference-sha256": digest(bytes) },
      "invalid-sol-reference", { [reference]: bytes });
  }
});

test("SOL reference rejects stale or malformed evidence without revealing file contents", t => {
  rejectTransfer(t, referenceInputs, "sol-reference-checksum-mismatch", { [reference]: archive + "\n" });
  rejectTransfer(t, { ...referenceInputs, "sol-reference": "record.json",
    "sol-reference-sha256": referenceInputs["transaction-sha256"] }, "invalid-sol-reference");
  rejectTransfer(t, { ...referenceInputs, "sol-reference": "signed.bin", "sol-reference-sha256": digest(signed) },
    "invalid-sol-reference");
  const failed = structuredClone(snapshot);
  failed.meta.err = "InsufficientFundsForFee";
  failed.meta.status = { Err: failed.meta.err };
  failed.meta.postBalances = [...failed.meta.preBalances];
  failed.meta.postBalances[0] -= failed.meta.fee;
  for (const bytes of [
    JSON.stringify(failed), JSON.stringify({ ...snapshot, transactionIndex: "0" }),
    JSON.stringify({ ...snapshot, signature: "private-canary" }),
    JSON.stringify({ ...snapshot, meta: { ...snapshot.meta, fee: 5001 } }),
    '{"slot":851974,' + JSON.stringify(snapshot).slice(1),
  ]) rejectTransfer(t, { ...referenceInputs, "sol-reference-sha256": digest(bytes) },
    "invalid-sol-reference", { [reference]: bytes });
  const data = JSON.stringify(failed);
  const out = check(t, { ...referenceInputs, "transaction-sha256": digest(data) },
    "execution-failed", { "record.json": data, [reference]: archive });
  assert.equal(out["sol-reference-matched"], undefined);
});

test("SOL reference checks each reported field after replay, including zero and missing values", t => {
  const run = (left, right, issue = "", defaults = false) => {
    const a = JSON.stringify(left), b = JSON.stringify(right);
    return check(t, { ...referenceInputs, "transaction-sha256": digest(a), "sol-reference-sha256": digest(b) },
      issue, { "record.json": a, [reference]: b }, [], defaults);
  };
  for (const change of [
    s => s.slot++, s => s.transactionIndex++, s => delete s.transactionIndex,
    s => s.meta.computeUnitsConsumed = 0, s => delete s.meta.computeUnitsConsumed,
    s => s.meta.loadedAccountsDataSize = 0, s => delete s.meta.loadedAccountsDataSize,
    ...[0, 1, 2].map(i => s => { s.meta.preBalances[i]++; s.meta.postBalances[i]++; }),
  ]) {
    const other = structuredClone(snapshot);
    change(other);
    const out = run(snapshot, other, "sol-reference-mismatch", true);
    assert.deepEqual(out, { passed: "false", issues: "sol-reference-mismatch" });
  }
  const none = structuredClone(snapshot);
  delete none.transactionIndex;
  delete none.meta.computeUnitsConsumed;
  delete none.meta.loadedAccountsDataSize;
  const empty = structuredClone(none);
  empty.transactionIndex = null;
  empty.meta.computeUnitsConsumed = null;
  empty.meta.loadedAccountsDataSize = null;
  assert.equal(run(none, empty, "", true)["sol-reference-matched"], "true");
  empty.meta.loadedAccountsDataSize = 0;
  run(none, empty, "sol-reference-mismatch", true);
  const malformed = { ...snapshot, transactionIndex: "0" };
  assert.equal(run(malformed, snapshot, "invalid-record").passed, "false");
});

test("SOL reference checks the entire signed wire even with the same v2 ID and sponsored order", t => {
  const resigned = readFileSync("fixtures/mixed-resigned.bin");
  assert.equal(inspectReadiness(mixed).transactionId, inspectReadiness(resigned).transactionId);
  const record = wire => JSON.stringify({
    version: 2, slot: 1, transaction: [wire.toString("base64"), "base64"],
    meta: { fee: 10000, err: null, preBalances: [20000, 5, 0, 1], postBalances: [10000, 4, 1, 1] },
  });
  const input = { ...sponsoredOrder, transaction: "record.json", "transaction-sha256": digest(record(mixed)),
    "sol-reference": reference, "sol-reference-sha256": digest(record(mixed)) };
  const files = { "record.json": record(mixed), [reference]: record(mixed) };
  assert.equal(check(t, input, "", files)["sol-reference-matched"], "true");
  rejectTransfer(t, { ...input, "sol-reference-sha256": digest(record(resigned)) },
    "sol-reference-mismatch", { ...files, [reference]: record(resigned) });
});
