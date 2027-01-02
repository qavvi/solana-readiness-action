# Check a wallet migration on Edgenet

A funding transfer and a payment can each have a valid signature even if a different wallet made the payment. This action checks that the Ed25519 transfer funded the exact ML-DSA-44 address that later signed and paid for the approved SOL transfer.

Use [the transaction action](../README.md) for one transaction, a size baseline or two observations of the same wire. Use this action for two distinct transactions. It runs offline on a Linux runner with Node 24. The bundle needs no package installation, wallet, secrets or RPC.

## Run the public replay

In a trusted checkout of this repository, add these steps after checkout. To use the action in another repository, replace `./migration` with `qavvi/solana-readiness-action/migration@<reviewed-full-commit-sha>` and provide your own three files and independent approval digest.

```yaml
- name: Check the archived Edgenet migration
  id: pair
  uses: ./migration
  with:
    approval: fixtures/edgenet-migration-approval.json
    approval-sha256: 'a340a3f59c4d2613383cbc2c2441c8726c924965296b753548e674cbc81802a3'
    funding: fixtures/edgenet-funding-555480.json
    payment: fixtures/edgenet-transfer-555506.json
```

The [funding record](../fixtures/edgenet-funding-555480.json) reports slot 555480. The [payment record](../fixtures/edgenet-transfer-555506.json) reports slot 555506. Expect `passed=true`, `order=later-slot` and `finalized=false`. The [pilot approval](../fixtures/edgenet-migration-approval.json) was reconstructed from a [public example](https://github.com/qavvi/qavvi-agent-kit/blob/a603e86fd268568c4b59833b3992f9fd2b106a72/examples/solana/edgenet-migration-files.mjs) for tests. It cannot establish what a person approved at the time of signing.

## Protect your own approval

1. Retain the original funding plan and its Ed25519 signature, the intended payment terms, the signed payment wire and the last slot you will accept. Keep these independently of the transaction reports.
2. Save each original `getTransaction` result object as JSON, without the RPC envelope. Review each file and include its lowercase SHA-256 in the approval. Use the same `qavvi.edgenet-migration.v1` format as the [Agent Kit reader](https://github.com/qavvi/qavvi-agent-kit/blob/a603e86fd268568c4b59833b3992f9fd2b106a72/src/migration-mcp.mjs). The approval contains public data only. Use canonical base64 for the funding public key, funding message and payment wire.
3. Pin the SHA-256 of the complete approval file in a protected workflow or a separately controlled repository variable. The digest covers every byte, including line endings. Never derive the trusted digest from the candidate checkout. Prevent the submitter from replacing the workflow, action or pin. For an untrusted pull request, use an independently pinned action and read candidate files only as data.

All four inputs are required. Use distinct regular `.json` files inside the workspace with relative paths. The approval limit is 16 KiB and each record limit is 32 KiB. Links, empty path segments, `.`, `..`, duplicate fields and extra approval terms fail the check.

## Read the verdict

A pass requires both exact file digests, both signatures, the approved terms and fees, and a successful balance replay for each transfer. The funded address must match the payment sender and fee payer. The reported funding slot must be at least the planning slot. The reported payment slot must be at most `lastSlot`.

If a record includes `meta.loadedAccountsDataSize`, use a whole number of bytes from 0 to 4,294,967,295. Omit the field or use `null` for an unknown size. Quoted numbers, negative zero, fractions and exponents fail even if JSON parsing would round them to a valid count.

The payment must fit its signed byte limit even when the RPC omits `computeUnitsConsumed`. In the pilot, the payment reports 149 bytes and the signed limit is 65,536. With fresh test digests, 65,536 passes and 65,537 fails. The legacy funding transaction has no such signed limit. The two records describe different transfers, so their byte counts can differ.

- `order=later-slot` means the payment has a greater reported slot. A shared slot requires two transaction indexes with the payment strictly later and gives `order=later-index`.
- `passed`, `signatures-verified`, `funded-sender-matched`, `balance-replay-verified` and `reported-slots-in-window` become true only on a complete pass. A failed check exits nonzero, sets these to false and omits `order`.
- `issues` is empty on success. Failures report `invalid-approval-pin` for a malformed digest, `invalid-files` for path or configuration errors, `order-unknown` for missing same-slot positions, or `migration-rejected` for all other evidence failures. The action does not echo file contents, paths, addresses, amounts or hashes. GitHub may display configured inputs in the step header.

**This is an archive check.** Slots, indexes and balances come from the supplied reports. Signatures do not authenticate the reports. Other activity may change the balance between the two transfers. A pass cannot establish the origin of the SOL spent, cluster identity, inclusion, execution, settlement, present control or mainnet support. `finalized` is always false.

## Rebuild

From the repository root with Node 24 and a local Agent Kit repository containing [a603e86](https://github.com/qavvi/qavvi-agent-kit/commit/a603e86fd268568c4b59833b3992f9fd2b106a72), run the following commands.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build:migration -- ../qavvi-agent-kit
git diff --exit-code -- migration/dist
npm test
```

The [build adapter](../scripts/pinned-kit.mjs) reads Git blobs at that exact revision and uses this action's locked dependencies. Uncommitted Agent Kit files do not enter the bundle. CI compares the three fixtures with the pinned example and checks the generated [notices](dist/LICENSES.txt) and code. Keep this pin, the [CI checkout](../.github/workflows/test.yml) and the fixture provenance together during review.

The pinned reader returns a verdict without the raw metadata. Before reporting a pass, the [migration action](src/index.mjs) reads the three files again under the same size limits and checks all three digests again. It uses the [shared transaction reader](../src/record.mjs) to check number spelling and takes the byte limit from the signed payment in the approval. If the second read returns different bytes for any file, the check fails.
