import { appendFileSync } from "node:fs";
import { workspacePath } from "../../authorities/src/read.mjs";
import { createMigrationReader } from "kit:src/migration-mcp.mjs";
import { readPinned, validDigest } from "kit:src/pinned-mcp-file.mjs";
import { parseProjectJson } from "kit:src/project-json.mjs";
import { inspectTypedTransaction } from "kit:src/capsules/typed-signers.js";
import { checkedLoadedAccountsDataSize } from "../../src/compute.mjs";
import { parseRecord } from "../../src/record.mjs";

const approvalLimit = 16 * 1024;
const recordLimit = 32 * 1024;

// The pinned pair reader returns a verdict without the original metadata.
// Reauthenticate all three files before applying the root action's byte checks.
// The approval binds both record digests and the exact signed payment wire.
function checkLoadedBytes({ approvalFile, approvalSha256, fundingFile, paymentFile }) {
  const approval = readPinned(approvalFile, approvalSha256, approvalLimit);
  const { funding, native } = parseProjectJson(approval.bytes, approvalLimit);
  const source = readPinned(fundingFile, funding.sha256, recordLimit, approval.stat);
  const payment = readPinned(paymentFile, native.sha256, recordLimit, approval.stat, source.stat);
  // Both transfers passed replay. Only the v2 payment has a signed limit.
  const { config } = inspectTypedTransaction(Buffer.from(native.wire, "base64"));
  checkedLoadedAccountsDataSize(parseRecord(source.bytes).meta);
  checkedLoadedAccountsDataSize(parseRecord(payment.bytes).meta, config);
}

function verify(env) {
  const approvalSha256 = env["INPUT_APPROVAL-SHA256"];
  if (!validDigest(approvalSha256)) return { issue: "invalid-approval-pin" };
  let files, read;
  try {
    const file = (name) => workspacePath(env.GITHUB_WORKSPACE, env["INPUT_" + name]);
    files = {
      approvalFile: file("APPROVAL"), approvalSha256,
      fundingFile: file("FUNDING"), paymentFile: file("PAYMENT"),
    };
    read = createMigrationReader(files);
  } catch {
    return { issue: "invalid-files" };
  }

  try {
    const pair = read();
    if (pair.scope === "archived-edgenet-migration" &&
        pair.approvalDigestChecked === true && pair.recordDigestsChecked === true &&
        pair.signaturesVerified === true && pair.balanceReplayVerified === true &&
        pair.fundedSenderMatched === true && pair.reportedSlotsInWindow === true &&
        pair.finalized === false && pair.executionVerified === false &&
        pair.settlementVerified === false && pair.currentAuthorityVerified === false &&
        pair.fundProvenanceVerified === false &&
        (pair.order === "later-slot" || pair.order === "later-index")) {
      checkLoadedBytes(files);
      return { order: pair.order };
    }
  } catch (error) {
    if (error.message === "Cannot establish migration order without both transaction indexes.")
      return { issue: "order-unknown" };
  }
  return { issue: "migration-rejected" };
}

function report(env, { order, issue }) {
  const passed = order !== undefined;
  const result = passed ? "Pair matched (" + order + ")." : "Check failed (" + issue + ").";
  const summary = "### Edgenet migration\n\n" + result +
    " This offline check does not establish execution, finality or the source of funds.\n";
  const outputs = {
    issues: issue ?? "",
    ...(passed ? { order } : {}),
    "signatures-verified": passed,
    "funded-sender-matched": passed,
    "balance-replay-verified": passed,
    "reported-slots-in-window": passed,
    finalized: false,
    passed,
  };
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
  if (env.GITHUB_OUTPUT) {
    const lines = Object.entries(outputs).map(([key, value]) => key + "=" + value + "\n").join("");
    appendFileSync(env.GITHUB_OUTPUT, lines);
  }
  console.log(summary);
  if (!passed) process.exitCode = 1;
}

try {
  report(process.env, verify(process.env));
} catch {
  console.error("Could not complete the offline Edgenet migration check.");
  process.exitCode = 1;
}
