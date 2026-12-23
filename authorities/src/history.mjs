import { spawnSync } from "node:child_process";
import { appendFileSync, lstatSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { authorityDevnet, authorityMainnet } from "@qavvi/capsules/authorities";
import { maxAuthorityLockBytes, parseAuthorityLock } from "@qavvi/capsules/authority-lock";
import {
  maxAuthorityApprovalBytes, maxAuthorityPolicyBytes, parseAuthorityApprovalPolicy, verifyAuthorityApproval,
} from "@qavvi/capsules/authority-approval";
import { readText, workspacePath } from "./read.mjs";

const descriptions = {
  "invalid-policy": "Supply a lock, one approval mode, a pinned history directory and a valid network and slot window.",
  "invalid-approval": "Check the detached approval, policy checksum, network, sequence and validity period.",
  "invalid-lock": "Check the workspace lock, expected network and independent checksum.",
  "invalid-history": "Could not validate the complete saved history. Check the directory, records and slot boundaries.",
  "history-digest-mismatch": "The recorded file set did not match the independent history checksum.",
  "authority-drift": "At least one observation changed a pinned field or had incomplete authority coverage.",
  "coverage-gap": "The observations did not span the requested window or exceeded the allowed slot gap.",
};
const digest = value => /^[0-9a-f]{64}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
function requireValid(ok) {
  if (!ok) throw Error();
}
function slot(text) {
  requireValid(/^[1-9][0-9]{0,15}$/.test(text) && Number.isSafeInteger(Number(text)));
  return Number(text);
}

function inputs(env) {
  const {
    INPUT_LOCK: lock, INPUT_SHA256: sha256, INPUT_HISTORY: history, "INPUT_HISTORY-SHA256": pin,
    INPUT_APPROVAL: approval, INPUT_POLICY: policy, "INPUT_POLICY-SHA256": policyPin,
    INPUT_NETWORK: network = "mainnet",
  } = env;
  const signed = Boolean(approval || policy || policyPin);
  requireValid(lock && history && digest(pin) && ["mainnet", "devnet"].includes(network));
  requireValid(signed ? approval && policy && digest(policyPin) && !sha256 : digest(sha256));
  requireValid(!env.INPUT_RECORD && (!env.INPUT_LIVE || env.INPUT_LIVE === "false"));
  const fromSlot = slot(env["INPUT_FROM-SLOT"]);
  const throughSlot = slot(env["INPUT_THROUGH-SLOT"]);
  const maxSlotGap = slot(env["INPUT_MAX-SLOT-GAP"]);
  requireValid(fromSlot < throughSlot);
  const genesisHash = network === "mainnet" ? authorityMainnet : authorityDevnet;
  return { lock, history, pin, approval, policy, policyPin, sha256, genesisHash, fromSlot, throughSlot, maxSlotGap };
}

function replay(lockPath, directory, options) {
  const runner = fileURLToPath(new URL("./replay.mjs", import.meta.url));
  const args = [
    runner, lockPath, "--sha256", options.sha256, "--dir", directory,
    "--history-sha256", options.pin, "--from-slot", String(options.fromSlot),
    "--through-slot", String(options.throughSlot), "--max-slot-gap", String(options.maxSlotGap),
  ];
  if (options.genesisHash === authorityDevnet) args.push("--devnet");
  // The bundled CLI reads only local records. No inherited credentials,
  // preload flags, shell, stdin or forwarding of its detailed JSON report.
  return spawnSync(process.execPath, args, {
    cwd: dirname(runner), env: {}, shell: false, windowsHide: true,
    stdio: ["ignore", "pipe", "ignore"], encoding: "utf8",
    timeout: 60_000, killSignal: "SIGKILL", maxBuffer: 2 * 1024 * 1024,
  });
}

function summarize(child, options, lock, approved) {
  requireValid(!child.error && !child.signal && [0, 2, 3].includes(child.status));
  const data = JSON.parse(child.stdout);
  requireValid(data.format === "qavvi.authority-replay.v1" && data.consensusVerified === false);
  if (child.status === 2) {
    if (data.issue === "history-digest-mismatch" && data.matched === false)
      return { issues: ["history-digest-mismatch"] };
    return { issues: ["invalid-history"] };
  }
  // Only publish totals from complete, pinned replay results. Check the
  // runner's versioned contract and exit status before trusting any counts.
  const { files, slots, firstSlot, lastSlot, matchedSlots, coverage } = data;
  requireValid(!data.issue && data.historyPinned === true && data.historySha256 === options.pin &&
    data.lockSha256 === options.sha256 && data.genesisHash === options.genesisHash &&
    data.baselineSlot === lock.slot && count(firstSlot) && firstSlot >= lock.slot &&
    count(lastSlot) && lastSlot >= firstSlot && count(files) && files <= 128 &&
    count(slots) && slots > 0 && slots <= files && count(matchedSlots) && matchedSlots <= slots &&
    Array.isArray(data.results) && data.results.length === slots &&
    data.results[0].slot === firstSlot && data.results.at(-1).slot === lastSlot &&
    data.authoritiesMatched === (matchedSlots === slots));
  requireValid(coverage.fromSlot === options.fromSlot && coverage.throughSlot === options.throughSlot &&
    coverage.maxSlotGap === options.maxSlotGap && count(coverage.largestGap) &&
    coverage.largestGap <= lastSlot - firstSlot && Array.isArray(coverage.gaps) &&
    coverage.gaps.length < slots && (coverage.gaps.length > 0) === (coverage.largestGap > options.maxSlotGap) &&
    coverage.spansWindow === (firstSlot <= options.fromSlot && lastSlot >= options.throughSlot) &&
    coverage.matched === (coverage.spansWindow && !coverage.gaps.length));
  const issues = [];
  if (!data.authoritiesMatched) issues.push("authority-drift");
  if (!coverage.matched) issues.push("coverage-gap");
  requireValid(data.matched === (issues.length === 0) && data.matched === (child.status === 0));
  return { issues, metrics: {
    "first-slot": firstSlot, "last-slot": lastSlot, slots, files,
    "largest-gap": coverage.largestGap, "gap-count": coverage.gaps.length,
    "authorities-matched": data.authoritiesMatched, "coverage-matched": coverage.matched,
    ...(approved && {
      "approval-count": approved.signers.length,
      "approval-sequence": approved.sequence,
    }),
  }};
}

function evaluate() {
  let issue = "invalid-policy";
  try {
    const options = inputs(process.env);
    const workspace = process.env.GITHUB_WORKSPACE;
    issue = "invalid-lock";
    const path = workspacePath(workspace, options.lock);
    const text = readText(workspace, options.lock, maxAuthorityLockBytes);
    let approved;
    if (options.approval) {
      issue = "invalid-approval";
      const config = parseAuthorityApprovalPolicy(readText(workspace, options.policy, maxAuthorityPolicyBytes), {
        sha256: options.policyPin, genesisHash: options.genesisHash,
      });
      approved = verifyAuthorityApproval(text, readText(workspace, options.approval, maxAuthorityApprovalBytes), config);
      options.sha256 = approved.sha256;
    }
    issue = "invalid-lock";
    const lock = parseAuthorityLock(text, options);
    if (options.fromSlot < lock.slot) return { issues: ["invalid-policy"] };
    issue = "invalid-history";
    const directory = workspacePath(workspace, options.history);
    requireValid(lstatSync(directory).isDirectory());
    const child = replay(path, directory, options);
    if (approved) {
      const now = Math.floor(Date.now() / 1000);
      if (!(approved.issuedAt <= now && now < approved.expiresAt)) return { issues: ["invalid-approval"] };
    }
    return summarize(child, options, lock, approved);
  } catch {
    return { issues: [issue] };
  }
}

function report({ issues, metrics }) {
  const passed = issues.length === 0;
  const outputs = { passed, issues: issues.join(","), ...metrics };
  const rows = ["## Solana authority history " + (passed ? "passed" : "failed"), ""];
  if (metrics) {
    rows.push(
      "Checked " + metrics.files + " files across " + metrics.slots + " observed slots, from " +
        metrics["first-slot"] + " to " + metrics["last-slot"] + ".",
      "",
      "Largest gap in the requested window was " + metrics["largest-gap"] +
        " slots. Gaps over the limit totaled " + metrics["gap-count"] + ".",
      "",
    );
    if (metrics["approval-count"]) rows.push(
      "Approval sequence " + metrics["approval-sequence"] + " had " + metrics["approval-count"] +
        " verified signatures from distinct keys.", "",
    );
  }
  for (const issue of issues) {
    rows.push("- " + descriptions[issue]);
    console.error("::error::" + descriptions[issue]);
  }
  rows.push("", "Offline replay covers saved observations only. It cannot establish consensus finality, " +
    "current network state or what happened between observations.");
  const summary = rows.join("\n") + "\n";
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,
    Object.entries(outputs).map(([key, value]) => key + "=" + value + "\n").join(""));
  console.log(summary);
  if (!passed) process.exitCode = 1;
}

try {
  report(evaluate());
} catch {
  console.error("::error::Could not write the authority history report.");
  process.exitCode = 1;
}
