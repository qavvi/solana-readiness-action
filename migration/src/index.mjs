import { appendFileSync } from "node:fs";
import { workspacePath } from "../../authorities/src/read.mjs";
import { createMigrationReader } from "kit:src/migration-mcp.mjs";
import { validDigest } from "kit:src/pinned-mcp-file.mjs";

function verify(env) {
  const approvalSha256 = env["INPUT_APPROVAL-SHA256"];
  if (!validDigest(approvalSha256)) return { issue: "invalid-approval-pin" };
  let read;
  try {
    const file = (name) => workspacePath(env.GITHUB_WORKSPACE, env["INPUT_" + name]);
    read = createMigrationReader({
      approvalFile: file("APPROVAL"), approvalSha256,
      fundingFile: file("FUNDING"), paymentFile: file("PAYMENT"),
    });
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
