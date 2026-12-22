// Tests only. No signing or private key input exists in the action itself.
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { assembleAuthorityApproval, authorityApprovalBytes } from "@qavvi/capsules/authority-approval";

export const digest = text => createHash("sha256").update(text).digest("hex");
export const pretty = data => JSON.stringify(data, null, 2) + "\n";
const base64 = value => Buffer.from(value).toString("base64");

export function signedFiles(lock, instant = Math.floor(Date.now() / 1000)) {
  const pins = {
    sha256: digest(lock), genesisHash: JSON.parse(lock).genesisHash, applicationId: "qavvi.ci/release",
  };
  const metadata = { ...pins, sequence: 17, issuedAt: instant - 60, expiresAt: instant + 600 };
  const bytes = authorityApprovalBytes(lock, metadata);
  const publicKeys = [], signatures = [];
  for (let i = 0; i < 3; i++) {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    try {
      const publicKeyBase64 = base64(publicKey);
      publicKeys.push(publicKeyBase64);
      if (i < 2) signatures.push({
        publicKeyBase64, signatureBase64: base64(ml_dsa65.sign(bytes, secretKey)),
      });
    } finally {
      secretKey.fill(0);
    }
  }
  return {
    approval: assembleAuthorityApproval(lock, metadata, signatures),
    policy: pretty({ ...pins, publicKeys, threshold: 2, minSequence: 17 }),
  };
}

// Generate public fixtures just for the action.yml smoke test. These ephemeral
// approvers and test-only pin must never be used to gate an actual release.
if (import.meta.main) {
  const lock = readFileSync("fixtures/qavvi.lock.json", "utf8");
  const { approval, policy } = signedFiles(lock);
  mkdirSync("approval-check");
  writeFileSync("approval-check/approval.json", approval, { flag: "wx" });
  writeFileSync("approval-check/policy.json", policy, { flag: "wx" });
  appendFileSync(process.env.GITHUB_OUTPUT, "checksum=" + digest(policy) + "\n");
}
