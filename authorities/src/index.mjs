import { appendFileSync } from "node:fs";
import {
  authorityDevnet, authorityMainnet, authorityRpc, maxAuthoritySnapshotBytes,
} from "@qavvi/capsules/authorities";
import {
  checkAuthorityLock, maxAuthorityLockBytes, parseAuthorityLock, readAuthorityLock,
} from "@qavvi/capsules/authority-lock";
import { readText } from "./read.mjs";

const descriptions = {
  "invalid-policy": "Provide a lock, an independent lowercase SHA-256 pin and exactly one evidence source. Check the network and minimum slot.",
  "invalid-lock": "Check the workspace lock path, file format, pinned network and independent checksum.",
  "invalid-record": "Check snapshot paths, format, account order, network and slot floor.",
  "live-unavailable": "Could not read consistent finalized accounts at the required slot. Check the selected network and RPC availability.",
  "authority-drift": "Pinned fields changed. Review the affected entries before releasing.",
  "incomplete": "A mint contains unsupported extensions. Inspect their authority fields before releasing.",
};
const deployment = new Set(["programData", "deployedSlot", "codeBytes", "codeSha256"]);

function inputs(env) {
  const {
    INPUT_LOCK: lock, INPUT_SHA256: sha256, INPUT_RECORD: record,
    INPUT_LIVE: live = "false", INPUT_NETWORK: network = "mainnet",
    "INPUT_MIN-SLOT": slot = "",
  } = env;
  if (!lock || !sha256 || !/^[a-f0-9]{64}$/.test(sha256) ||
      !["true", "false"].includes(live) || (live === "true") === Boolean(record) ||
      !["mainnet", "devnet"].includes(network)) throw Error();
  const minContextSlot = slot === "" ? undefined : Number(slot);
  if (slot && (!Number.isSafeInteger(minContextSlot) || minContextSlot < 1 ||
      String(minContextSlot) !== slot)) throw Error();
  const genesisHash = network === "mainnet" ? authorityMainnet : authorityDevnet;
  return { lock, record, network, options: { sha256, minContextSlot, genesisHash } };
}

async function evaluate() {
  let issue = "invalid-policy";
  try {
    const { lock, record, network, options } = inputs(process.env);
    const workspace = process.env.GITHUB_WORKSPACE;
    issue = "invalid-lock";
    const text = readText(workspace, lock, maxAuthorityLockBytes);
    // Check the pin and genesis before touching the second file or any RPC.
    parseAuthorityLock(text, options);
    let check;
    if (record) {
      issue = "invalid-record";
      const value = JSON.parse(readText(workspace, record, maxAuthoritySnapshotBytes));
      check = checkAuthorityLock(text, Array.isArray(value) ? value : [value], options);
    } else {
      issue = "live-unavailable";
      const endpoint = network === "mainnet" ?
        "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com";
      ({ check } = await readAuthorityLock(text, { ...options, rpc: authorityRpc(globalThis.fetch, endpoint) }));
    }
    const accounts = check.addresses.map((address, index) => {
      const changes = check.changes.filter(entry => entry.address === address);
      return {
        position: index + 1, changes: changes.length,
        deployment: changes.some(entry => deployment.has(entry.field)),
        incomplete: check.incomplete.includes(address),
      };
    });
    const issues = [];
    if (check.changes.length) issues.push("authority-drift");
    if (check.incomplete.length) issues.push("incomplete");
    if (check.matched !== (issues.length === 0)) throw Error();
    return { issues, accounts, metrics: {
      source: record ? "record" : "live",
      network,
      "baseline-slot": check.baselineSlot,
      slot: check.slot,
      accounts: accounts.length,
      "changed-accounts": accounts.filter(account => account.changes).length,
      "changed-fields": check.changes.length,
      "deployment-changed": accounts.some(account => account.deployment),
      "incomplete-accounts": check.incomplete.length,
      complete: check.incomplete.length === 0,
    }};
  } catch {
    // Never forward filesystem, parser or RPC messages to a workflow command.
    return { issues: [issue] };
  }
}

function report({ issues, metrics, accounts }) {
  const passed = issues.length === 0;
  const outputs = { passed, issues: issues.join(","), ...metrics };
  const rows = ["## Solana authority check " + (passed ? "passed" : "failed"), ""];
  if (metrics) {
    rows.push(
      "Checked " + metrics.accounts + " " + metrics.network + (metrics.accounts === 1 ? " account" : " accounts") + " at slot " + metrics.slot +
        " against the lock from slot " + metrics["baseline-slot"] + ".",
      "",
      metrics.source === "record" ?
        "This check used a saved observation. It cannot show later changes." :
        "This check used a finalized RPC observation. It relies on the public RPC for account data.",
      "",
      "| Lock position | Changed fields | Deployment changed | Coverage |",
      "| --- | ---: | --- | --- |",
    );
    for (const a of accounts) {
      rows.push("| " + a.position + " | " + a.changes + " | " +
        (a.deployment ? "Yes" : "No") + " | " + (a.incomplete ? "Partial" : "Complete") + " |");
    }
    rows.push("", "This comparison does not prove consensus finality or identify who controls a key.");
  }
  for (const issue of issues) {
    rows.push("", "- " + descriptions[issue]);
    console.error("::error::" + descriptions[issue]);
  }
  // At most ten rows. Only fixed labels, counts, slot numbers and booleans.
  const summary = rows.join("\n") + "\n";
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,
    Object.entries(outputs).map(([key, value]) => key + "=" + value + "\n").join(""));
  console.log(summary);
  if (!passed) process.exitCode = 1;
}

try {
  report(await evaluate());
} catch {
  console.error("::error::Could not write the authority report.");
  process.exitCode = 1;
}
