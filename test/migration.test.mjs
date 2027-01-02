import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { verifyReadinessExecution } from "@qavvi/capsules/readiness";

const entry = resolve("migration/dist/index.mjs");
const sha = text => createHash("sha256").update(text).digest("hex");
const json = value => JSON.stringify(value, null, 2) + "\n";
const read = name => readFileSync("fixtures/" + name + ".json", "utf8");
const original = {
  approval: read("edgenet-migration-approval"),
  funding: read("edgenet-funding-555480"),
  payment: read("edgenet-transfer-555506"),
};
const pin = "a340a3f59c4d2613383cbc2c2441c8726c924965296b753548e674cbc81802a3";

// Only synthetic cases recompute pins. A real workflow must trust them separately.
function synthetic(edit, text = {}) {
  const a = JSON.parse(original.approval);
  const f = JSON.parse(original.funding);
  const p = JSON.parse(original.payment);
  edit(a, f, p);
  const funding = text.funding ?? json(f);
  const payment = text.payment ?? json(p);
  a.funding.sha256 = sha(funding);
  a.native.sha256 = sha(payment);
  return { approval: json(a), funding, payment };
}

function run(t, expected, files = original, setup) {
  const root = mkdtempSync(join(tmpdir(), "private-pair-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const workspace = join(root, "checkout");
  const dir = join(workspace, "review");
  mkdirSync(dir, { recursive: true });
  const env = {
    GITHUB_WORKSPACE: workspace,
    GITHUB_OUTPUT: join(root, "output"),
    GITHUB_STEP_SUMMARY: join(root, "summary"),
    INPUT_APPROVAL: "review/approval.json",
    "INPUT_APPROVAL-SHA256": files === original ? pin : sha(files.approval),
    INPUT_FUNDING: "review/funding.json",
    INPUT_PAYMENT: "review/payment.json",
  };
  for (const [key, value] of Object.entries(files)) writeFileSync(join(dir, key + ".json"), value);
  setup?.(env, dir);
  const processResult = spawnSync(process.execPath, [entry], {
    cwd: workspace, env, encoding: "utf8", timeout: 10000,
  });
  const passed = expected === "later-slot" || expected === "later-index";
  assert.equal(processResult.status, passed ? 0 : 1);
  assert.equal(processResult.stderr, "");
  const output = readFileSync(env.GITHUB_OUTPUT, "utf8");
  const summary = readFileSync(env.GITHUB_STEP_SUMMARY, "utf8");
  assert.equal(processResult.stdout, summary + "\n");
  const lines = output.trimEnd().split("\n");
  const outputs = Object.fromEntries(lines.map(line => line.split("=")));
  assert.equal(Object.keys(outputs).length, lines.length);
  assert.deepEqual(outputs, {
    issues: passed ? "" : expected,
    ...(passed ? { order: expected } : {}),
    "signatures-verified": String(passed),
    "balance-replay-verified": String(passed),
    "funded-sender-matched": String(passed),
    "reported-slots-in-window": String(passed),
    finalized: "false",
    passed: String(passed),
  });
  const visible = output + summary;
  for (const value of [root, "review/", "::warning::", pin, ...Object.values(files).map(sha)])
    assert.ok(!visible.includes(value));
  assert.doesNotMatch(visible, /[A-Za-z0-9+/]{32,}|\d{4,}/);
}

test("the recorded funding and payment match the pinned pilot without claiming finality", t => {
  assert.equal(sha(original.approval), pin);
  run(t, "later-slot");
});

test("the signed byte limit applies only to the payment, independently of compute usage", t => {
  const pair = bytes => synthetic((a, f, p) => {
    delete p.meta.computeUnitsConsumed;
    f.meta.loadedAccountsDataSize = 65_537;
    p.meta.loadedAccountsDataSize = bytes;
  });
  for (const count of [0, 65_536, null, undefined])
    run(t, "later-slot", pair(count));
  run(t, "migration-rejected", pair(65_537));
  // A valid count still needs both the record digest and the approval pin.
  const changed = pair(65_536);
  run(t, "migration-rejected", { ...changed, approval: original.approval });
  run(t, "migration-rejected", changed, env => { env["INPUT_APPROVAL-SHA256"] = pin; });
});

for (const role of ["funding", "payment"]) {
  test(role + " bytes require an exact unsigned integer even with fresh synthetic digests", t => {
    const field = '"loadedAccountsDataSize": 149';
    assert.ok(original[role].includes(field));
    const edit = text => synthetic(() => {}, { [role]: original[role].replace(field, text) });
    for (const value of ["4294967296", "-0", "-1", "0.25", "149.000000000000001", "149e0", '"149"', "false"]) {
      run(t, "migration-rejected", edit('"loadedAccountsDataSize": ' + value));
    }
    run(t, "migration-rejected", edit('"loadedAccountsDataSiz\\u0065": 65537,' + field));
    run(t, "later-slot", edit('"loadedAccountsDataSiz\\u0065": 149'));
    run(t, "later-slot", edit(field + ',"unrelated": 0.5'));
  });
}

test("a different valid ML-DSA-44 payment passes standalone but cannot spend as the funded sender", t => {
  const other = JSON.parse(read("readiness-transfer"));
  const wire = other.transaction[0];
  const replay = verifyReadinessExecution(Buffer.from(wire, "base64"), other);
  assert.equal(replay.balanceReplayVerified, true);
  const [sender, recipient] = replay.accountDeltas;
  const files = synthetic((a, f, p) => {
    assert.notEqual(sender.address, a.funding.plan.destination);
    assert.ok(other.slot > f.slot);
    a.lastSlot = other.slot;
    Object.assign(p, other);
    a.native = {
      wire, transactionId: replay.transactionId, sender: sender.address,
      recipient: recipient.address, lamports: recipient.deltaLamports,
    };
  });
  assert.equal(files.payment, read("readiness-transfer"));
  run(t, "migration-rejected", files);
});

for (const [label, expected, edit] of [
  ["later index from zero", "later-index", (a, f, p) => { a.lastSlot = p.slot = f.slot; p.transactionIndex = 1; }],
  ["same position", "migration-rejected", (a, f, p) => { p.slot = f.slot; }],
  ["missing index", "order-unknown", (a, f, p) => { p.slot = f.slot; delete f.transactionIndex; }],
  ["reversed slots", "migration-rejected", (a, f, p) => { a.funding.plan.slot--; p.slot = f.slot - 1; }],
  ["expired window", "migration-rejected", a => { a.lastSlot--; }],
  ["funding before approval", "migration-rejected", a => { a.funding.plan.slot++; }],
  ["fee above cap", "migration-rejected", a => { a.funding.plan.maxFeeLamports = "4999"; }],
  ["different network", "migration-rejected", a => { a.funding.plan.network = "mainnet-beta"; }],
  ["different recipient", "migration-rejected", a => { a.native.recipient = a.funding.plan.source; }],
  ["inconsistent funding", "migration-rejected", (a, f) => { f.meta.postBalances[1]++; }],
  ["inconsistent payment", "migration-rejected", (a, f, p) => { p.meta.postBalances[0]++; }],
  ["contradictory outcome", "migration-rejected", (a, f, p) => { p.meta.status = { Err: "::warning::" }; }],
  ["different signed payment", "migration-rejected", (a, f, p) => {
    const wire = Buffer.from(a.native.wire, "base64");
    wire[1750] ^= 1;
    p.transaction[0] = a.native.wire = wire.toString("base64");
  }],
]) {
  test("repinned synthetic pair with " + label, t => run(t, expected, synthetic(edit)));
}

test("duplicate keys and oversized records fail even when their digests match", t => {
  for (const funding of [original.funding.replace("{", '{"slot":1,'), original.funding + " ".repeat(32768)])
    run(t, "migration-rejected", synthetic(() => {}, { funding }));
  run(t, "migration-rejected", { ...original, approval: original.approval.replace("{", '{"lastSlot":1,') });
});

test("changed bytes in any one file invalidate the pair", t => {
  for (const key of Object.keys(original))
    run(t, "migration-rejected", original, (_, dir) => writeFileSync(join(dir, key + ".json"), original[key] + " "));
});

test("all four inputs are mandatory", t => {
  for (const key of ["INPUT_APPROVAL", "INPUT_FUNDING", "INPUT_PAYMENT", "INPUT_APPROVAL-SHA256"])
    run(t, key.endsWith("SHA256") ? "invalid-approval-pin" : "invalid-files", original, env => delete env[key]);
});

test("reject traversal, links, aliases and non-JSON evidence", t => {
  for (const name of ["review/../review/funding.json", "link/funding.json", "review/payment.json", "review/funding.txt"]) {
    run(t, "invalid-files", original, (env, dir) => {
      symlinkSync("review", join(dir, "../link"));
      writeFileSync(join(dir, "funding.txt"), original.funding);
      env.INPUT_FUNDING = name;
    });
  }
  for (const link of [linkSync, symlinkSync]) {
    run(t, link === linkSync ? "migration-rejected" : "invalid-files", original, (_, dir) => {
      const file = join(dir, "funding.json");
      renameSync(file, file + ".original");
      link(file + ".original", file);
    });
  }
});
