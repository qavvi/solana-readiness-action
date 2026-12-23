import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync,
  symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { authorityDevnet } from "@qavvi/capsules/authorities";
import { createAuthorityLock } from "@qavvi/capsules/authority-lock";
import qavvi from "../fixtures/qavvi.json" with { type: "json" };
import { digest, pretty, signedFiles } from "./approval.mjs";

const action = fileURLToPath(new URL("../history/dist/index.mjs", import.meta.url));
const lock = readFileSync(new URL("../fixtures/qavvi.lock.json", import.meta.url), "utf8");
const pin = digest(lock);
const start = qavvi.slot + 10;
const end = start + 10;
const snapshot = (slot, record = qavvi) => JSON.stringify({ ...record, slot });
// Intentionally out of slot order. A filename is never an observation time.
const history = [snapshot(end), snapshot(start), snapshot(start + 5)];
const signed = signedFiles(lock);

// Independently reproduce the SDK replay commitment over the exact file bytes.
function historyPin(files, baseline = pin) {
  return digest(["qavvi.authority-history.v1", baseline, ...files.map(digest).sort(), ""].join("\n"));
}

function drift(slot) {
  const changed = structuredClone(qavvi);
  const bytes = Buffer.from(changed.account.data[0], "base64");
  bytes[0] = 1;
  bytes.fill(4, 4, 36);
  changed.account.data[0] = bytes.toString("base64");
  return snapshot(slot, changed);
}

// Fail even if the action swallows an attempt to contact an RPC.
const offline = "data:text/javascript," + encodeURIComponent(`
  import { writeFileSync } from "node:fs";
  import { Socket } from "node:net";
  function blocked() {
    writeFileSync(process.env.HISTORY_ATTEMPT, "blocked");
    throw Error("Network disabled");
  }
  globalThis.fetch = Socket.prototype.connect = blocked;
`);

function run({
  files = history, expected = "", inputs = {}, baseline = lock, approval, setup,
} = {}) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "qavvi-history-")));
  try {
    const root = join(dir, "workspace");
    const folder = join(root, "private-canary");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(root, "lock.json"), baseline);
    files.forEach((data, index) => writeFileSync(join(folder, "snapshot-" + index + ".json"), data));
    const env = {
      GITHUB_WORKSPACE: root,
      GITHUB_OUTPUT: join(dir, "outputs"),
      GITHUB_STEP_SUMMARY: join(dir, "summary"),
      HISTORY_ATTEMPT: join(dir, "network"),
      INPUT_LOCK: "lock.json", INPUT_HISTORY: "private-canary",
      "INPUT_HISTORY-SHA256": historyPin(files, digest(baseline)),
      "INPUT_FROM-SLOT": String(start), "INPUT_THROUGH-SLOT": String(end),
      "INPUT_MAX-SLOT-GAP": "5",
    };
    const hidden = [
      dir, "private-canary", "snapshot-0.json", "::warning::", qavvi.address, qavvi.genesisHash,
      qavvi.account.data[0].slice(0, 48), pin, env["INPUT_HISTORY-SHA256"],
    ];
    if (approval) {
      writeFileSync(join(root, "policy.json"), approval.policy);
      writeFileSync(join(root, "signatures.json"), approval.approval);
      const policy = JSON.parse(approval.policy);
      const proof = JSON.parse(approval.approval);
      Object.assign(env, {
        INPUT_APPROVAL: "signatures.json", INPUT_POLICY: "policy.json",
        "INPUT_POLICY-SHA256": digest(approval.policy),
      });
      hidden.push(
        "signatures.json", "policy.json", policy.applicationId, digest(approval.policy),
        ...policy.publicKeys.map(key => key.slice(0, 32)),
        ...proof.signatures.flatMap(row => [row.keyId, row.signatureBase64.slice(0, 32)]),
      );
    } else env.INPUT_SHA256 = digest(baseline);
    for (const [name, value] of Object.entries(inputs)) env["INPUT_" + name.toUpperCase()] = value;
    setup?.(root, folder);

    const child = spawnSync(process.execPath, ["--import", offline, action], {
      cwd: root, env, encoding: "utf8", timeout: 10000,
    });
    assert.equal(existsSync(env.HISTORY_ATTEMPT), false);
    assert.equal(child.status, expected ? 1 : 0);
    const raw = readFileSync(env.GITHUB_OUTPUT, "utf8");
    const summary = readFileSync(env.GITHUB_STEP_SUMMARY, "utf8");
    const logged = [child.stdout, child.stderr, raw, summary].join("\n");
    assert.ok(raw.length < 1024 && summary.length < 4096 && logged.length < 12000);
    for (const value of hidden) assert.ok(!logged.includes(value), "Private history data in output");
    const lines = raw.trim().split("\n");
    for (const line of lines) assert.match(line, /^[a-z-]+=[a-z0-9,-]*$/);
    const result = Object.fromEntries(lines.map(line => line.split("=")));
    assert.equal(Object.keys(result).length, lines.length);
    assert.equal(result.passed, String(!expected));
    assert.equal(result.issues, expected);
    if (expected.startsWith("invalid-") || expected === "history-digest-mismatch")
      assert.deepEqual(Object.keys(result).sort(), ["issues", "passed"]);
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("history replay checks exact file bytes and counts unique slots, including repeated files", () => {
  const files = [history[0], "[" + history[1] + "]", history[2], history[0]];
  const result = run({ files, inputs: { "history-sha256": historyPin(files.toReversed()) } });
  assert.equal(result["first-slot"], String(start));
  assert.equal(result["last-slot"], String(end));
  assert.equal(result.slots, "3");
  assert.equal(result.files, "4");
  assert.equal(result["largest-gap"], "5");
  assert.equal(result["gap-count"], "0");
  assert.equal(result["authorities-matched"], "true");
  assert.equal(result["coverage-matched"], "true");
  assert.ok(!Object.hasOwn(result, "approval-count"));
  assert.ok(!Object.hasOwn(result, "approval-sequence"));
});

test("a valid lock cannot excuse a byte change, deletion or extra duplicate under the original digest", () => {
  const inputs = { "history-sha256": historyPin(history) };
  for (const files of [
    [history[0] + "\n", ...history.slice(1)], history.slice(0, 2), [...history, history[1]],
  ]) run({ files, inputs, expected: "history-digest-mismatch" });
});

test("a correctly pinned history can still have an interior gap or a missing endpoint", () => {
  const expected = "coverage-gap";
  const gap = run({ files: history.slice(0, 2), expected });
  assert.equal(gap["largest-gap"], "10");
  assert.equal(gap["gap-count"], "1");
  assert.equal(gap["authorities-matched"], "true");
  assert.equal(gap["coverage-matched"], "false");
  for (const files of [history.slice(1), [history[0], history[2]]])
    run({ files, expected });
  const crossing = run({
    files: [snapshot(start - 4), snapshot(start + 2), snapshot(start + 7), snapshot(end)], expected,
  });
  assert.equal(crossing["largest-gap"], "6");
});

test("a transient mint authority between clean endpoints fails even with approved lock and history pins", () => {
  const files = [history[0], history[1], drift(start + 5)];
  const result = run({ files, approval: signed, expected: "authority-drift" });
  assert.equal(result["authorities-matched"], "false");
  assert.equal(result["coverage-matched"], "true");
  run({ files, inputs: { "max-slot-gap": "4" }, expected: "authority-drift,coverage-gap" });
});

test("the history action requires complete canonical pins, slots and one trust mode", () => {
  const expected = "invalid-policy";
  for (const inputs of [
    { history: "" }, { lock: "" }, { sha256: "" }, { "history-sha256": "" },
    { "history-sha256": historyPin(history).toUpperCase() }, { "max-slot-gap": "0" },
    { "from-slot": "" }, { "through-slot": "" }, { "from-slot": String(end) },
    { "from-slot": String(qavvi.slot - 1) }, { live: "true" }, { record: "snapshot-0.json" },
    { "max-slot-gap": "01" }, { "through-slot": "9007199254740992" }, { network: "testnet" },
  ]) run({ inputs, expected });
  for (const inputs of [{ sha256: pin }, { policy: "" }, { approval: "" }, { "policy-sha256": "" }])
    run({ approval: signed, inputs, expected });
});

test("signed release quorum, sequence, expiry and the separate policy pin guard replay", () => {
  const result = run({ approval: signed });
  assert.equal(result["approval-count"], "2");
  assert.equal(result["approval-sequence"], "17");
  const expected = "invalid-approval";
  const proof = JSON.parse(signed.approval);
  const policy = JSON.parse(signed.policy);
  run({ approval: signed, expected, inputs: { "policy-sha256": "0".repeat(64) } });
  run({ approval: signedFiles(lock, Math.floor(Date.now() / 1000) - 3600), expected });
  run({ approval: { ...signed, policy: pretty({ ...policy, minSequence: 18 }) }, expected });
  run({ approval: { ...signed, approval: pretty({ ...proof, signatures: proof.signatures.slice(0, 1) }) }, expected });
  run({ approval: signed, baseline: lock + "\n", expected });
  run({ approval: signed, expected: "history-digest-mismatch", inputs: { "history-sha256": pin } });
});

test("the history lock and every observation must use the selected network", () => {
  run({ inputs: { sha256: "0".repeat(64) }, expected: "invalid-lock" });
  run({ inputs: { network: "devnet" }, expected: "invalid-lock" });
  const dev = { ...qavvi, genesisHash: authorityDevnet };
  const { text } = createAuthorityLock([dev], { addresses: [dev.address], genesisHash: authorityDevnet });
  const files = [start, start + 5, end].map(slot => snapshot(slot, dev));
  run({ files, baseline: text, inputs: { network: "devnet" } });
  run({ files: [history[0], history[1], files[1]], expected: "invalid-history" });
});

test("invalid records fail closed without reflecting input or workflow commands", () => {
  for (const files of [
    [], ["::warning::private-canary"], [Buffer.of(0xff)], [snapshot(qavvi.slot - 1)],
    [...history, drift(start + 5)], [history[0].replace('{"version":', '{"version":1,"version":')],
  ]) run({ files, expected: "invalid-history" });
});

test("only regular workspace files in a safely resolved directory can contribute", () => {
  const expected = "invalid-history";
  for (const path of ["../private-canary", "private-canary/../private-canary", "/tmp/private-canary", "lock.json"])
    run({ inputs: { history: path }, expected });
  run({
    inputs: { history: "linked" }, expected,
    setup: root => symlinkSync("private-canary", join(root, "linked"), "dir"),
  });
  for (const link of [linkSync, symlinkSync]) {
    run({
      expected,
      setup(root, folder) {
        const sample = join(folder, "snapshot-0.json");
        const other = join(root, "other.json");
        writeFileSync(other, history[0]);
        rmSync(sample);
        link(other, sample);
      },
    });
  }
  run({
    approval: signed, inputs: { policy: "linked" }, expected: "invalid-approval",
    setup: root => symlinkSync("policy.json", join(root, "linked")),
  });
});
