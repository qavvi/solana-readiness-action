[![Qavvi Solana Readiness Action](assets/solana-readiness.jpg)](https://qavvi.xyz/readiness)

# Solana Readiness Action

Check whether a signed Solana transaction would still fit if every signer moved to ML-DSA-44. The action verifies each current signature, identifies the fee payer's signature scheme and reports how many bytes the projected v2 transaction has left.

A [recorded Ed25519 transfer](fixtures/legacy-transfer.bin) uses 215 bytes today. Its projected size is 3,898 bytes, leaving 4,294 bytes under the SDK's 8,192-byte limit. Add a new instruction or signer and the same check can flag a size regression in a pull request.

To catch changes before they use up the remaining space, [compare two signed transactions](#limit-growth-against-a-reviewed-transaction) and set a maximum increase in projected bytes.

You can also [check a saved v1 transaction](#check-a-saved-v1-transaction) without editing the original RPC archive or changing its checksum.

To check the sender, recipient and amount, [match a direct SOL transfer to an order](#match-a-direct-sol-transfer-to-an-order). For sponsored payments, you can [check the sponsor address](#keep-a-sponsor-across-different-transactions) and [verify the sender's signature scheme separately](#check-the-sol-sender-separately).

To check whether an Ed25519 funding transfer reached the ML-DSA-44 address that later signed a payment, [verify an archived Edgenet migration](migration/README.md). This optional action checks two distinct transactions against one pinned approval.

To check who can upgrade a program, mint or freeze tokens, or change a multisig, use the separate [Solana Authority Check](authorities/README.md). It compares a reviewed lock against saved account data or a fresh finalized RPC observation. The original transaction action runs independently.

A program can change its upgrade authority and restore it before the next release. [Check the recorded history](authorities/history) to catch changes in earlier observations and fail a build when the saved slots are too far apart.

## Check a transaction in CI

Save a public, expired transaction fixture at `fixtures/transfer.bin` and add `.github/workflows/solana-readiness.yml`. Use a complete signed transaction in binary form, including signatures. You can use the [legacy fixture](fixtures/legacy-transfer.bin) above to try the workflow.

```yaml
name: Solana readiness
on: [pull_request, push]
permissions:
  contents: read

jobs:
  readiness:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6.1.0
        with:
          persist-credentials: false
      - uses: qavvi/solana-readiness-action@v1.0.0
        with:
          transaction: fixtures/transfer.bin
          min-free: '256'
```

For production workflows, pin the action to a reviewed [release commit SHA](https://github.com/qavvi/solana-readiness-action/releases). The bundled Node 24 action reads fixture data directly. It needs no project dependency installation, RPC, wallet or secrets. It never signs or broadcasts a transaction. Its report contains aggregate metrics and fixed issue codes. Keep keys, private data and still-spendable transactions out of your repository.

## Match a reviewed transaction ID

The archived Edgenet transfers at [slot 851974](fixtures/readiness-transfer.json) and [slot 555506](fixtures/edgenet-transfer-555506.json) both pass signature verification and balance replay. Both project to 3,898 bytes. If a release requires the first transfer, set its expected ID independently so the second transfer cannot stand in for it.

Run this example in a trusted checkout of this revision. Swap the file for `fixtures/edgenet-transfer-555506.json` to reproduce `transaction-id-mismatch`.

```yaml
- name: Check the reviewed Edgenet transfer
  id: evidence
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    expected-transaction-id: '156bbff38a6f13cb9ca1de20ba3fafb71f2180836cd18a35db67d9a85e0879ea'
    require-transaction-id: 'true'
    require-ml: 'true'
    require-replay: 'true'
    min-free: '4294'
```

For pull requests, keep the workflow and verifier outside the candidate's control. Pin the action to a reviewed commit that supports these inputs. The `v1.0.0` release predates them. Use a separately reviewed public ID in protected configuration, such as `expected-transaction-id: ${{ vars.READINESS_TRANSACTION_ID }}`. Never derive that value from the submitted record. Keep `require-transaction-id` set to `'true'` so a missing variable fails. Require `passed` and `transaction-id-matched` to both equal `'true'` before accepting the result.

The action verifies the candidate signatures and compares the SDK-derived ID exactly before checking replay or the baseline. Legacy, v0 and v1 use the first signature in base58. Edgenet v2 uses a lowercase hex message ID. Each signature still has to verify. A v2 match alone cannot identify the exact signature bytes. This check cannot authenticate the network, snapshot metadata, block inclusion or finality.

An empty expected ID disables this check unless required. A missing required ID returns `missing-transaction-id`. A nonempty ID always enables comparison, even if the flag is false. A mismatch returns `transaction-id-mismatch`. Both failures emit only `passed=false` and the issue code. The action omits both IDs from its outputs, summary and annotations. GitHub can still display workflow inputs in runner logs. Supply public IDs only.

## Keep a sponsor across different transactions

If your app pays fees for customers, the transaction ID changes with each request. Use `expected-fee-payer` to require the same sponsor. The action verifies every signature and compares the candidate's first signer with the public address you supply. A second signer, the baseline payer and a proposed migration plan cannot satisfy the check.

Try this in a trusted checkout of this revision. The [transfer at slot 851974](fixtures/readiness-transfer.json) passes. Substitute [the transfer at slot 555506](fixtures/edgenet-transfer-555506.json) and the check returns `fee-payer-mismatch`. Both Edgenet transfers use ML-DSA-44 and pass balance replay independently.

```yaml
- name: Verify the fee sponsor
  id: sponsor
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    expected-fee-payer: 'DB5Ye6VwZCGMnNzsGVuogg1ysGVPdGWJsaMQcfSVT2sL'
    require-fee-payer: 'true'
    require-ml-payer: 'true'
    require-replay: 'true'
```

In your workflow, pin the action to a reviewed commit with these inputs. The original `v1.0.0` tag predates them. Set `expected-fee-payer: ${{ vars.READINESS_SPONSOR }}` from an independently reviewed source outside the submitted change. Keep `require-fee-payer: 'true'` so a missing variable stops the job before any file read. Use public addresses only. GitHub may display inputs in runner logs even though the action omits addresses from its outputs, summaries and annotations.

Any nonempty value enables the check. Missing required values return `missing-fee-payer`. Malformed addresses return `invalid-fee-payer`. A different verified first signer returns `fee-payer-mismatch`. These failures emit only `passed=false` and the issue code.

Require both `passed` and `fee-payer-matched` to equal `true`. Use `require-ml-payer` to check the sponsor's signature scheme separately. Add `expected-transaction-id` to accept only a particular transaction. A match identifies the historical signer. It cannot establish current authority, payment terms, execution or finality.

## Match a direct SOL transfer to an order

[This payment](fixtures/legacy-transfer.bin) and [this funding transfer](fixtures/legacy-funding.bin) have the same fee payer, signature scheme and size. The first sends 1,000,000 lamports. The second sends 33,160,000 to a different account. Use the approved order to check the sender, recipient and amount even when a fresh blockhash changes the transaction ID.

Run this step in a trusted checkout of this revision. Change only `transaction` to `fixtures/legacy-funding.bin` to reproduce `sol-transfer-mismatch`.

```yaml
- name: Match the customer's order
  id: order
  uses: ./
  with:
    transaction: fixtures/legacy-transfer.bin
    expected-sender: 'BbLE4AXXhS3m8cAfz8jBSZ9KUEVqmpsc1jjm8e27gGT4'
    expected-recipient: '3uvf4QnWCdpC3oxUykPz5MVAfTK6TkJFDYk6ys1jgJ9J'
    expected-lamports: '1000000'
    require-sol-transfer: 'true'
```

In your workflow, pin a reviewed commit that supports these inputs. The `v1.0.0` release predates them. Keep all three values outside the proposed change. A nonempty value enables the entire check. Set `require-sol-transfer` to `true` so three empty workflow variables fail too.

The sender signs one direct System Program transfer. A separate sponsor can sign first and pay the fee. Use `expected-fee-payer` to identify that sponsor. The only other accounts allowed are the writable recipient and the read-only System Program. Swaps, extra instructions and lookup tables fail this check.

Incomplete inputs return `missing-sol-transfer`. Invalid addresses, identical sender and recipient, or invalid amounts return `invalid-sol-transfer`. Different signed terms or an unsupported transfer layout return `sol-transfer-mismatch`. These failures withhold transaction metrics. The report omits the order values.

Check both `passed` and `sol-transfer-matched`. Matching the signed instruction leaves fees, execution and settlement unchecked. Even a failed payment can carry the right instructions.

## Limit the reported SOL fee

Give CI a fee ceiling from your approved order. The action checks the signed fee payer, sender, recipient and amount, then replays the candidate's reported balances. The ceiling applies to the fee alone. A sender who pays their own fee has a larger total debit. With a separate sponsor, the sponsor pays the fee and the sender pays the transfer amount.

Run this step from a trusted checkout of this revision. The archived Edgenet transfer reports a 5,000 lamport fee on a 1,000,000 lamport payment. A ceiling of `5000` passes. Change it to `4999` to reproduce `fee-limit-exceeded`.

```yaml
- name: Check the approved payment and its fee
  id: budget
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    transaction-sha256: '4d7cba9633dffaa285035452737f13502359b6197c573109f03c107d7e2b33a5'
    expected-fee-payer: 'DB5Ye6VwZCGMnNzsGVuogg1ysGVPdGWJsaMQcfSVT2sL'
    expected-sender: 'DB5Ye6VwZCGMnNzsGVuogg1ysGVPdGWJsaMQcfSVT2sL'
    expected-recipient: 'H6JENrXn4t75FSeYDHMxUBYQdTPQp1twK3YzRNpqA7sK'
    expected-lamports: '1000000'
    max-fee-lamports: '5000'
    require-fee-limit: 'true'
```

In your workflow, pin a reviewed commit containing this check. The `v1.0.0` release predates it. Keep the pins and ceiling outside the proposed change. Set `require-fee-limit` to `true` when a missing workflow variable must fail. Any nonempty ceiling requires the fee payer, sender, recipient, amount and successful replay, even when the individual requirement flags are false.

Supply a JSON result or a signed binary with a separate `record`. A baseline cannot supply the candidate's balance evidence. The ceiling cannot relax the SDK's fee calculation or prove execution, settlement or finality. This offline check cannot prevent spending.

Require both `passed` and `fee-within-limit` to be `true`. A successful fee check can coexist with a failed signer or size check. A missing required ceiling returns `missing-fee-limit`. Malformed limits return `invalid-fee-limit`. A failed execution or unavailable replay leaves the fee result absent. The action omits the fee and ceiling values from its outputs and summary.

## Check the reported payment slot

An old payment can have the same sender, recipient and amount as a new order. Set a slot window from your order to reject an otherwise matching record outside that period. Use a trusted checkout of this revision for the example. The archived Edgenet transfer reports slot `851974`. The invoice period below is a test input.

```yaml
- name: Check the payment against the invoice period
  id: invoice
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    transaction-sha256: '4d7cba9633dffaa285035452737f13502359b6197c573109f03c107d7e2b33a5'
    expected-sender: 'DB5Ye6VwZCGMnNzsGVuogg1ysGVPdGWJsaMQcfSVT2sL'
    expected-recipient: 'H6JENrXn4t75FSeYDHMxUBYQdTPQp1twK3YzRNpqA7sK'
    expected-lamports: '1000000'
    first-slot: '851974'
    last-slot: '852074'
    require-slot-window: 'true'
- name: Require a passing check and an in-range slot
  if: >-
    steps.invoice.outputs.passed != 'true' ||
    steps.invoice.outputs.reported-slot-in-window != 'true'
  run: exit 1
```

Both endpoints count. Set them equal to require one slot. Raising `first-slot` to `851975` returns `slot-outside-window` even though the signed transfer, balances and file digest still match. The summary shows the verdict and omits the slot numbers.

- Supply both bounds as positive decimal integers up to 9,007,199,254,740,991 without leading zeros. Either nonempty input enables the check. Set `require-slot-window` to `true` so empty workflow variables cannot disable it. Missing bounds return `missing-slot-window`. Invalid or reversed bounds return `invalid-slot-window`.
- The check requires the [exact order](#match-a-direct-sol-transfer-to-an-order), [SHA-256 pins for all candidate files](#pin-the-exact-evidence-files) and successful balance replay. For a signed binary plus a separate `record`, supply both `transaction-sha256` and `record-sha256`. A baseline cannot supply the candidate slot.
- Pin a reviewed action commit containing this check. The `v1.0.0` tag predates it. Keep the file approvals, order and bounds outside the proposed change. Use the same cluster for the order and the evidence.

The wallet signs the payment message. RPC supplies the slot. A file digest only confirms which bytes you reviewed. This check cannot prove the cluster, inclusion or finality, prevent reuse within a window or authorize credit.

## Compare two observations of a SOL payment

Two records can show the same transfer and both balance while reporting different starting balances. Set `sol-reference` to catch this before accepting a payment record in CI. A [migration baseline](#limit-growth-against-a-reviewed-transaction) can still describe a different transaction.

In a trusted checkout of this revision, run `npm ci --ignore-scripts --no-audit --no-fund` before the example. It uses two encodings of **one archived Edgenet observation** at slot 555506 to exercise the comparison offline.

```yaml
- name: Extract the same Edgenet record from the pinned SDK for this offline test
  run: |
    node --input-type=module <<'NODE'
    import { readFileSync, writeFileSync } from 'node:fs';
    const path = 'node_modules/@qavvi/capsules/examples/solana/edgenet-ml-dsa-transfer.json';
    const { record } = JSON.parse(readFileSync(path, 'utf8'));
    writeFileSync('sol-reference.json', JSON.stringify(record), { flag: 'wx' });
    NODE
- name: Require the two SOL records to agree
  id: agreement
  uses: ./
  with:
    transaction: fixtures/edgenet-transfer-555506.json
    transaction-sha256: '10a13e6bda6c84dc9a130e4e664c8aee137578913158610dd301ea99a24b906b'
    sol-reference: sol-reference.json
    sol-reference-sha256: '6c30f55276556a9f6bcf18b8082b1fb59a094e6e60d27a15927abd1e92087780'
    require-sol-reference: 'true'
    expected-sender: 'mfeFx1xvbVUbfvfSfYzjpMP8cW4WPPfhPuP7X16gNzm'
    expected-recipient: 'GPhc7rtrhjXVojvzoiV1F2GnAoUcQA1XhvNV3A9iABF5'
    expected-lamports: '1000000'
- name: Check agreement and the overall verdict
  if: >-
    steps.agreement.outputs.passed != 'true' ||
    steps.agreement.outputs.balance-replay-verified != 'true' ||
    steps.agreement.outputs.sol-reference-matched != 'true'
  run: exit 1
```

For your own workflow, collect separate observations from the same cluster. Save each base64 `getTransaction` result object without its RPC envelope. Pin a reviewed action commit containing the check. The `v1.0.0` tag predates it. Keep the approved order and [file digests](#pin-the-exact-evidence-files) outside the proposed change. A binary candidate with a separate `record` requires both candidate digests in addition to the reference digest.

- Both records must pass balance replay for one direct SOL transfer. The action compares every signed byte, the slot, fee and each account's starting and ending lamports. If either record reports `transactionIndex`, `meta.computeUnitsConsumed` or `meta.loadedAccountsDataSize`, the other must report the same value. Zero counts. Null and missing both mean unreported.
- Either reference input enables the check. Set `require-sol-reference` to `true` to fail on empty variables. Missing inputs return `missing-sol-reference`. A malformed digest returns `invalid-sol-reference-pin`. Changed file bytes return `sol-reference-checksum-mismatch`.
- Reusing a candidate file or supplying an invalid reference returns `invalid-sol-reference`. Conflicting observations return `sol-reference-mismatch`. Other policies can still fail after a match, so require both `passed` and `sol-reference-matched`.

Agreement covers only the listed fields. The action does not compare logs, confirmation status or block contents. Two copies can agree on incorrect data. This check cannot prove source independence, VM execution, inclusion or finality, or authorize credit.

## Check a saved v1 transaction

In a trusted checkout of this revision, run `npm ci --ignore-scripts --no-audit --no-fund`. This example reads the [original devnet swap archive](https://github.com/qavvi/qavvi-agent-kit/blob/f130ac8432a7520a4eae91bc36b8996121132fbd/examples/quantum-readiness/evidence/rpc/06-swap.json) from the pinned SDK. For other repositories, check in your own reviewed file and pin an action commit that supports v1 transactions. The `v1.1.0` action tag predates this feature.

```yaml
- name: Check the archived v1 swap
  uses: ./
  with:
    transaction: node_modules/@qavvi/capsules/examples/quantum-readiness/evidence/rpc/06-swap.json
    transaction-sha256: '3ff48d4b317f02790a34054975e2a48adbaff1f72b4d97b6c36be372a3c29e63'
    wire-sha256: '1672abc23a815f62e6f129f091d764e081676b5b70c436e3c46dcfeea2e77198'
    min-free: '2943'
```

The signed transaction uses 1,579 bytes. The v2 estimate keeps the program data intact and replaces the single Ed25519 envelope signature with an ML-DSA-44 signer entry. The result is 5,249 bytes with 2,943 bytes left. The SDK accepts v1 transactions up to 4,096 bytes. The 8,192-byte budget applies to the v2 estimate.

The action verifies the envelope signature. It does not verify embedded program authorizations or replay this swap. The record reports successful execution. Setting `require-ml` fails with `ed25519-present`. Setting `require-replay` or a workflow compute ceiling fails with `replay-unavailable`. You can use the same archive as a pinned size baseline for a different candidate.

## Limit reported compute units

For a successful v1 or v2 transaction, the action checks any reported `meta.computeUnitsConsumed` against the explicit compute limit in the verified message. This check applies even without a workflow ceiling. The [Edgenet transfer](fixtures/readiness-transfer.json) signs a limit of 20,000 CU. A record claiming success at 20,001 CU fails even if the workflow allows 30,000.

- A count equal to the signed limit is valid. An explicit zero allows only zero. An omitted limit, a missing or null count, and failed execution skip this comparison.
- The action checks each record against its own signed bytes. A contradiction returns `invalid-record`, `invalid-sol-reference` or `invalid-baseline` for the corresponding input and withholds metrics. Pin a reviewed commit containing this check. The `v1.1.0` tag predates it.

Set a compute ceiling to catch a higher RPC count even when the same signed transfer still balances. In a trusted checkout of this revision, the recorded Edgenet transfer passes at 150 compute units (CU). Lower the ceiling to 149 to reproduce `compute-limit-exceeded`.

```yaml
- name: Check the transfer's reported compute usage
  id: compute
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    transaction-sha256: '4d7cba9633dffaa285035452737f13502359b6197c573109f03c107d7e2b33a5'
    max-compute-units: '150'
    require-compute-limit: 'true'
- name: Require a passing check and a compute result
  if: >-
    steps.compute.outputs.passed != 'true' ||
    steps.compute.outputs.reported-compute-within-limit != 'true'
  run: exit 1
```

- Pin a reviewed commit containing this feature. The `v1.0.0` tag predates it. Keep the ceiling and [SHA-256 file pins](#pin-the-exact-evidence-files) outside the proposed change. A separate record requires both file digests.
- Use a decimal integer from 0 to 9,007,199,254,740,991 without leading zeros. Any nonempty limit enables the check. Set `require-compute-limit` to `true` to reject a missing or empty variable with `missing-compute-limit`. Malformed ceilings return `invalid-compute-limit`.
- The candidate must pass local balance replay. This works for supported System transfers and the Edgenet swap. A missing or null `meta.computeUnitsConsumed` returns `compute-unavailable`, even when a baseline reports a count. A reported zero is valid. The action omits both numbers from its outputs and summary.

The RPC reports this count. Pinning a file preserves the reviewed bytes. Balance replay cannot independently measure validator work, authenticate the RPC or predict the cost of a future signer migration.

## Pin the exact evidence files

The same v2 message can have different valid signatures. An RPC can also report a different slot for the same signed bytes. To detect changes to a reviewed snapshot, pin the entire file before parsing it. The verifier hashes the bytes it actually reads, including whitespace and line endings.

Run this step in a trusted checkout of this revision. It checks the [Edgenet transfer at slot 851974](fixtures/readiness-transfer.json). Changing only the slot to 851975 still passes the ID and balance checks by themselves. The original SHA-256 pin rejects the edited file.

```yaml
- name: Check the reviewed evidence file
  id: pinned
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    transaction-sha256: '4d7cba9633dffaa285035452737f13502359b6197c573109f03c107d7e2b33a5'
    require-evidence-pins: 'true'
    expected-transaction-id: '156bbff38a6f13cb9ca1de20ba3fafb71f2180836cd18a35db67d9a85e0879ea'
    require-transaction-id: 'true'
    require-replay: 'true'
```

| Candidate files | Required pins when enabled |
| --- | --- |
| Single JSON snapshot | `transaction-sha256` of the complete JSON file |
| Signed binary only | `transaction-sha256` of the entire binary, including signatures |
| Signed binary plus separate JSON `record` | `transaction-sha256` of the binary and `record-sha256` of the JSON file |

Any nonempty candidate digest enables checks for every candidate file. Use `require-evidence-pins: 'true'` to fail if all checksum variables are missing or empty. To require a separate snapshot alongside a binary, also require replay and check `record-pinned`. The baseline has its own independent `baseline-sha256` policy.

Review the artifact first and keep its lowercase digest in a protected workflow or repository variable outside the submitted checkout. Pin the action to a reviewed commit supporting these inputs. The original `v1.0.0` tag predates them. Computing both values from the submitted files in the same job cannot detect substitution.

In this revision, every candidate, baseline or SOL reference snapshot must contain its own `transaction`, `version`, `slot` and `meta`. Include `fee`, `err`, `preBalances` and `postBalances` in `meta`. A successful transfer needs an explicit `"err": null`. An Edgenet swap also needs both SPL balance lists with raw amounts and decimals.

An extra `meta.error` field fails the check even when its value is null. A matching file digest cannot resolve conflicting execution fields or supply missing evidence. Signed binary inputs without a snapshot still support signature and size checks.

A match only establishes equality with the reviewed bytes. Signatures, transaction ID checks and replay requirements still apply. A checksum cannot prove that an RPC reported the real slot or that a transaction finalized. The SDK's public payment record and a raw RPC result are different files and need separate digests.

### Match the signed binary inside JSON

If you reviewed a signed transaction before receiving its RPC record, keep the digest of that binary. Set `wire-sha256` to this value. The action decodes the signed bytes in `transaction[0]` and checks them against your digest, including every signature. The [original](fixtures/mixed-transfer.bin) and [re-signed](fixtures/mixed-resigned.bin) synthetic transfers have the same v2 ID and different binary digests.

Run this example in a trusted checkout of this revision. The first digest covers the Edgenet JSON file. The second covers the 3,898 signed bytes inside it.

```yaml
- name: Match the archived transfer to the reviewed binary
  id: reviewed
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    transaction-sha256: '4d7cba9633dffaa285035452737f13502359b6197c573109f03c107d7e2b33a5'
    wire-sha256: 'a6a17fa4d9d63bda00e6512ccaa54d26eb223af19f35819ef81d994c09260920'
    require-wire-pin: 'true'
    require-replay: 'true'
- name: Require both matches
  if: steps.reviewed.outputs.passed != 'true' || steps.reviewed.outputs.wire-pinned != 'true' || steps.reviewed.outputs.transaction-pinned != 'true'
  run: exit 1
```

Changing the last digit of the binary digest to `1` gives `wire-checksum-mismatch`. Reformatting JSON requires a fresh file review, while the binary digest stays the same. For raw binary input both digests cover identical bytes. A separate record still needs its own checksum.

Set `require-wire-pin` to `'true'` when the digest comes from a workflow variable. A missing or empty value then fails with `missing-wire-pin`. A malformed value fails with `invalid-wire-pin`. Any supplied binary digest requires all candidate file checksums. Check `passed` as well as `wire-pinned` because a matching binary can still fail a migration or fee policy.

## Limit growth against a reviewed transaction

Keep a signed example of the previous release as `baseline`. Set `max-growth` to the number of extra bytes the new transaction may use after both transactions are projected to all ML-DSA-44 signers. Use `'0'` to allow only an unchanged or smaller projection. Omit both inputs to keep the single-transaction check.

This example runs in a checkout of this repository, as in [the CI workflow](.github/workflows/test.yml). In another repository, use `qavvi/solana-readiness-action@` followed by a reviewed commit SHA that includes these inputs. The original `v1.0.0` release predates the comparison.

```yaml
- name: Check the transfer against the reviewed legacy fixture
  uses: ./
  with:
    transaction: fixtures/readiness-transfer.json
    baseline: fixtures/legacy-transfer.bin
    baseline-sha256: 'b38f7be43f37e44d2e565694d596abddc22f94d8e89327565ca18ad103fd4424'
    require-baseline-pin: 'true'
    max-growth: '0'
    min-free: '4294'
    require-ml: 'true'
    require-replay: 'true'
```

| Bytes | Baseline | Candidate |
| --- | ---: | ---: |
| Signed | 215 | 3,898 |
| Projected v2 | 3,898 | 3,898 |
| Remaining | 4,294 | 4,294 |

Both projections are the same size, so the zero-growth check passes. If an instruction adds 24 projected bytes under a 16-byte allowance, the action fails with `growth-exceeded` and reports `-8` bytes left in that allowance. The candidate must also fit the absolute limit and preserve `min-free`. The baseline may start over the limit so you can measure a repair.

The action independently verifies both sets of signatures and checks each supplied JSON snapshot for consistency. A failed execution or unavailable projection on either side fails the check. The payer, all-signer and replay requirements apply to the candidate. You can also [retain ML-DSA-44 signer positions from a pinned baseline](#keep-migrated-signer-positions-on-ml-dsa-44). Choose fixtures for the same operation. This check compares sizes and cannot establish that the instructions do equivalent work.

### Require the reviewed baseline

The [mixed transfer](fixtures/mixed-transfer.bin) projects to 7,664 bytes. Against the 3,898-byte legacy projection it grows by 3,766 bytes and fails a zero-growth check. Replace the baseline with the [two-signer fixture](fixtures/edgenet-two-signers.bin) and the same candidate appears to shrink by 195 bytes. Both baselines have valid signatures.

For a release gate, run `shasum -a 256 fixtures/legacy-transfer.bin` on a trusted checkout. Keep that digest and the policy outside the submitted change. If you use `baseline-sha256: ${{ vars.READINESS_BASELINE_SHA256 }}`, keep `require-baseline-pin: 'true'` in the protected workflow. An unset or empty digest then stops the check before the action reads either transaction. A different file at the same path fails the checksum check.

By default, an empty digest allows an unpinned comparison. A nonempty digest is always enforced. `require-evidence-pins` covers the candidate files separately. `preserve-ml-positions` still requires a pinned baseline even if `require-baseline-pin` is false. Check both `passed` and `baseline-pinned` before accepting a release.

## Keep migrated signer positions on ML-DSA-44

A smaller transaction can still reverse part of a migration. A size comparison alone will accept a drop from 7,859 to 7,664 projected bytes. Even a requirement for an ML-DSA-44 payer would miss a change to the second signer.

Set `preserve-ml-positions: 'true'` with a reviewed baseline, its SHA-256 and a growth limit. The action reads the verified signatures in order, starting with the fee payer. Every ML-DSA-44 position in the baseline must still use ML-DSA-44. A missing position counts as a loss, even if every remaining signer uses ML-DSA-44. A projected signer plan cannot satisfy this check.

The following step runs from a checkout of this revision. The released `v1.0.0` does not include this option. For another repository, pin the action to a reviewed commit that supports the input and supply your own fixtures.

```yaml
- name: Preserve signed positions while adding a second ML-DSA-44 signer
  id: retain
  uses: ./
  with:
    transaction: fixtures/edgenet-two-signers.bin
    baseline: fixtures/mixed-transfer.bin
    baseline-sha256: 'd246626477b5a76ecb022f4fd61a63c4438fcc7ff09a6ec8afbfa45c15296347'
    max-growth: '195'
    preserve-ml-positions: 'true'
```

The [synthetic baseline](fixtures/mixed-transfer.bin) has an ML-DSA-44 payer and an Ed25519 second signer. The [archived Edgenet transaction](fixtures/edgenet-two-signers.bin) has two ML-DSA-44 signers. Its bytes come from [Agent Kit slot 2113421](https://github.com/qavvi/qavvi-agent-kit/blob/39b5b350e180bfd5405b3f97c31b10803973b2b8/docs/typed-signers.md#check-a-public-edgenet-sample), SHA-256 `f179d4e8668895511a6b2b59bfbac91d269b0178f39bbb79995654a6be017dbf`.

| Baseline | Candidate | Projected change | Required ML positions | Lost | Outcome |
| --- | --- | ---: | ---: | ---: | --- |
| Mixed | Two ML signatures | +195 bytes | 1 | 0 | Passes at the 195-byte limit |
| Two ML signatures | Mixed | -195 bytes | 2 | 1 | Fails with `ml-position-regression` |

These fixtures illustrate signature layouts only. Choose transactions with stable signer roles for a release gate. The check cannot tell whether the same keys, people or instructions occupy those positions. It cannot establish execution or finality. A baseline with no ML-DSA-44 signatures protects zero positions. Use `require-ml-payer` or `require-ml` to set an initial requirement.

## Plan a migration in stages

The [synthetic transfer](fixtures/mixed-transfer.bin) has an ML-DSA-44 fee payer and an Ed25519 sender. Their signed v2 transaction uses 3,995 bytes. Moving the sender to ML-DSA-44 would consume another 3,669 bytes, leaving 528. To reproduce both numbers, run this step in a trusted checkout of this revision. In another repository, pin a reviewed action commit that includes the sender check and copy the fixture. The original `v1.0.0` tag predates these inputs.

```yaml
- name: Estimate the signed mixed transfer before full migration
  id: mixed
  uses: ./
  with:
    transaction: fixtures/mixed-transfer.bin
    expected-sender: 'Bow1CGKGDB9mNxeWdw85E2aCthQ1oZX4oFEe7fYT17ew'
    expected-recipient: '79cu2QNvp92chEmBhBgcUfERDT9KHnUcr8eiJb5WzKML'
    expected-lamports: '1'
    require-sol-transfer: 'true'
    signer-plan: 'ML-DSA-44,Ed25519'
    require-ml-payer: 'true'
    min-free: '528'
```

| Layout | Message bytes | Signer bytes | Total bytes | Free bytes |
| --- | ---: | ---: | ---: | ---: |
| Mixed plan, same as the signed fixture | 196 | 3,799 | 3,995 | 4,197 |
| Both signers on ML-DSA-44 | 196 | 7,468 | 7,664 | 528 |

List one scheme per required signature in signed order, starting with the fee payer. Use exactly `Ed25519` or `ML-DSA-44`, separated by commas without spaces. An Ed25519 signer can stay or upgrade. An ML-DSA-44 signer must stay in that slot. Wrong counts, unknown schemes and downgrades return `invalid-signer-plan`. For legacy and v0, the action first estimates the v2 message length. Unresolved lookup tables leave size estimates unavailable.

Use `plan-fits` to check the proposed layout against 8,192 bytes. Use `passed` for the release decision. The plan cannot satisfy a signature requirement, change the baseline or weaken the all-ML size and growth checks. For example, changing `min-free` above to `529` fails with `insufficient-room` even though the mixed plan fits. The estimate creates no transaction and says nothing about whether a program accepts the migrated accounts.

### Check the SOL sender separately

The example above passes the fee payer check. Its `fee-payer-scheme` is `ML-DSA-44`, while `sol-sender-scheme` is `Ed25519`. A sponsor can upgrade before the wallet sending the SOL.

Add `require-ml-sender: 'true'` under `with` to reproduce `sender-not-ml`. Even a plan of `'ML-DSA-44,ML-DSA-44'` still fails. For a passing example, add the same requirement to the [archived Edgenet fee check](#limit-the-reported-sol-fee). There the sender pays its own fee and signs with ML-DSA-44.

The sender check requires all three [approved order values](#match-a-direct-sol-transfer-to-an-order), even when `require-sol-transfer` is false. The action identifies the source of the signed transfer only after the order matches. Use `require-ml-payer` separately to require the sponsor to migrate too. Check `passed` before accepting a result. A sender signature alone cannot prove execution or settlement.

## Tighten the policy as you migrate

By default a valid Ed25519 transaction passes if its projected all-ML-DSA-44 layout fits. To require a migrated fee payer first, set `require-ml-payer` to `'true'`. To require every signature to use ML-DSA-44 and check a recorded transfer's balances, use the stricter step below with a copy of [this public Edgenet snapshot](fixtures/readiness-transfer.json).

```yaml
- uses: qavvi/solana-readiness-action@v1.0.0
  with:
    transaction: fixtures/readiness-transfer.json
    require-ml: 'true'
    require-replay: 'true'
```

| Input | Default | Meaning |
| --- | --- | --- |
| `transaction` | Required | Signed transaction bytes up to 8,192 bytes, or a `.json` file containing the [getTransaction](https://solana.com/docs/rpc/http/gettransaction) result object with base64 encoding. Omit the outer JSON-RPC envelope. |
| `transaction-sha256` | Empty | Lowercase SHA-256 hex digest of the exact `transaction` file. |
| `record-sha256` | Empty | Lowercase SHA-256 hex digest of a separate `record` file. Requires a transaction checksum. |
| `require-evidence-pins` | `false` | Require checksums for every supplied candidate file even if checksum inputs are empty. A compute ceiling or slot window always requires these pins. |
| `wire-sha256` | Empty | [Reviewed signed binary](#match-the-signed-binary-inside-json) digest as 64 lowercase hex digits. Requires all candidate file checksums. |
| `require-wire-pin` | `false` | Fail before reading files if `wire-sha256` is missing or empty. |
| `expected-transaction-id` | Empty | Separately trusted ID of the candidate. Any nonempty value requires an exact match. |
| `require-transaction-id` | `false` | Fail when the expected ID is missing or empty. |
| `expected-fee-payer` | Empty | Independently trusted base58 address of the candidate fee payer. Must encode 32 bytes and cannot be all zero. |
| `require-fee-payer` | `false` | Fail when the expected fee payer is missing or empty. |
| `expected-sender` | Empty | Public base58 address signing the transfer. May differ from the fee payer. Supply all three order values together. |
| `expected-recipient` | Empty | A different nonzero public base58 address receiving the SOL. |
| `expected-lamports` | Empty | Positive decimal u64 string without leading zeros. Excludes fees. |
| `require-sol-transfer` | `false` | Fail if any order value is empty, including when all three are missing. |
| `sol-reference` | Empty | Separate [SOL observation](#compare-two-observations-of-a-sol-payment) in a workspace JSON file. Requires the exact order, all file pins and successful replay. |
| `sol-reference-sha256` | Empty | SHA-256 of the complete reference file in 64 lowercase hex digits. |
| `require-sol-reference` | `false` | Require the reference and its digest even when both workflow variables are empty. |
| `max-fee-lamports` | Empty | Inclusive reported fee ceiling as a positive decimal u64 string without leading zeros. Requires the expected fee payer, all three SOL order terms and successful replay. |
| `require-fee-limit` | `false` | Fail before reading files when the ceiling is missing or empty. |
| `max-compute-units` | Empty | [Inclusive reported CU limit](#limit-reported-compute-units), including zero. Requires all candidate file pins and successful balance replay. |
| `require-compute-limit` | `false` | Fail before reading files when the compute ceiling is missing or empty. |
| `first-slot` | Empty | Earliest [reported payment slot](#check-the-reported-payment-slot) allowed. Requires both bounds, all three SOL order terms, all candidate file digests and successful balance replay. |
| `last-slot` | Empty | Latest permitted slot, inclusive. Use positive safe decimal integers without leading zeros. |
| `require-slot-window` | `false` | Fail before reading files if either bound is missing or empty. |
| `record` | Empty | Optional JSON result to match against independently supplied signed binary bytes. |
| `signer-plan` | Empty | Optional list of candidate signer schemes in signed order, payer first. Adds a separate v2 estimate. |
| `baseline` | Empty | A separate signed binary or self-contained `.json` result in the same format as `transaction`. Requires `max-growth`. |
| `baseline-sha256` | Empty | Optional 64-character lowercase SHA-256 hex digest of the entire baseline file, including any JSON whitespace. Requires `baseline` and `max-growth`. |
| `require-baseline-pin` | `false` | Require a comparison with `baseline`, `baseline-sha256` and `max-growth`, even when workflow variables are empty. |
| `preserve-ml-positions` | `false` | Keep every signed ML-DSA-44 position from the baseline. Requires `baseline`, `baseline-sha256` and `max-growth`. |
| `max-growth` | Empty | Largest allowed increase in projected bytes, from 0 to 8192 inclusive. Requires `baseline`. |
| `min-free` | `0` | Minimum free bytes after projection. Accepts integers from 0 to 8192 inclusive. |
| `require-ml-payer` | `false` | Require an ML-DSA-44 fee payer. Other signers may use Ed25519. |
| `require-ml-sender` | `false` | Require an ML-DSA-44 signature from the sender of the approved direct SOL transfer. Requires all three order inputs. |
| `require-ml` | `false` | Require ML-DSA-44 for all current signers, including the payer. |
| `require-replay` | `false` | Require a matching record with a supported local balance calculation. Fee ceilings, compute ceilings and slot windows always require replay. |

Use workspace-relative paths up to 4,096 characters with forward slashes. Symlinks, hard links, parent path segments and JSON files over 512 KiB are rejected. The baseline must be a different file from the transaction and any separate record. Flags accept `true` or `false`. Write byte limits as decimal integers without signs, whitespace or leading zeros.

### Snapshot checks in this revision

These checks apply to JSON transactions, separate records, SOL references and baselines, even when the baseline checksum matches. The examples pinned to `v1.0.0` predate this change. Pin the reviewed commit to use the stricter reader.

- Save only the `getTransaction` result. Omit top-level `jsonrpc`, `result` and `error`. Keep nesting within 32 levels of objects and arrays. Each object needs unique keys after JSON escapes are decoded.
- Numeric fields named `version`, `slot`, `transactionIndex`, `fee`, `computeUnitsConsumed`, `accountIndex`, `decimals`, `index`, `programIdIndex` or `stackHeight` must be unsigned integers up to 9,007,199,254,740,991 at every depth. The same rule applies to numeric entries in `preBalances`, `postBalances` and `accounts` arrays.
- Write those integers without fractions, exponents or negative zero. For example, `"transactionIndex":1e-500` fails even though ordinary JSON parsing rounds it to zero. The reader checks the original number spelling. SPL display amounts can be fractional. Keep raw token amounts as decimal strings.
- Report `meta.loadedAccountsDataSize` as an unquoted integer from 0 to 4,294,967,295 bytes, even for v1. Omit it or use `null` if unknown. For successful v1 and v2 transactions, the count cannot exceed an explicit signed `loadedAccountsDataSizeLimit`, including a limit of zero. This check runs independently of compute usage.
- The top-level `transactionIndex` reports a position within a slot. Use a JSON integer such as `0`. If the position is unknown, omit the field or use `null`. Only a [SOL reference](#compare-two-observations-of-a-sol-payment) has to agree with the candidate's position. A migration baseline can describe a different transaction.
- For verified v1 transactions the SDK also accepts decimal strings for the slot, fee, compute count and lamport balances. A v1 archive with reported-only execution can also quote the position. Use canonical digits in the same safe range, such as `"0"` or `"31"`, without signs, spaces or leading zeros. Replayed transfers, SOL references and every other transaction version still require numeric positions when reported. The signed wire determines the version.
- If present, `signature` and `transactionId` must each match the transaction ID the SDK derives from the signed bytes.

Malformed candidate JSON or an invalid number spelling returns `invalid-input`. A disallowed position value or conflicting identifiers return `invalid-record`. The same errors in a baseline or SOL reference return `invalid-baseline` or `invalid-sol-reference`, respectively. These checks cannot prove block position, inclusion or finality.

## Read the results

The job summary shows which checks you required alongside the observed signatures, balance replay and size estimates. Two runs can verify the same transfer but enforce different policies. For example, a successful balance replay can appear even when your workflow allows a missing snapshot.

`ML-DSA-44 required` shows `No`, `Fee payer only`, `SOL sender only`, `Fee payer and SOL sender` or `All signers`. Requiring all signers takes precedence over either role for signature checks. The sender requirement still enforces the order match. `Balance replay required` shows `Yes` or `No`. These rows describe the signed transaction's policy, independent of any migration plan. They appear whenever the action can report transaction metrics, including when a policy check fails. The original `v1.0.0` tag predates these rows.

The action exits with a failure on any issue and writes these step outputs.

| Outputs | Meaning |
| --- | --- |
| `passed`, `issues` | Boolean result and comma-separated issue codes. These are the only outputs for invalid input, policy, transaction or record. |
| `transaction-pinned`, `record-pinned` | Each is true only for the corresponding file with a matching checksum. Omitted without that pin or when metrics are withheld. Check `passed` separately. |
| `wire-pinned` | True when the signed binary matches `wire-sha256`. Omitted without this digest or when metrics are withheld. |
| `transaction-id-matched` | True only for a matching expected ID. Omitted when no ID was supplied or metrics are withheld. Other policies can still fail. |
| `format`, `signatures-verified` | Current wire format (legacy, v0, v1 or v2) and envelope signature verification result. |
| `fee-payer-matched` | True when the first signer matched the expected address. Omitted without a pin or when metrics are withheld. Other checks can still fail. |
| `sol-transfer-matched` | True when the signed candidate matched the expected direct SOL transfer. Omitted when disabled or when metrics are withheld. Other checks can still fail. |
| `sol-reference-matched` | True when both pinned SOL records agree. Omitted without a match or when metrics are withheld. Check `passed` as well. |
| `sol-sender-scheme` | Verified scheme of the matched SOL sender, `Ed25519` or `ML-DSA-44`. Omitted without an order match or when metrics are withheld. |
| `fee-within-limit` | True at or below the ceiling, false above it. Omitted without a ceiling, without successful direct transfer replay or when metrics are withheld. Check `passed` separately. |
| `reported-compute-within-limit` | True at or below the ceiling, false above it. Omitted without a checked candidate count or when metrics are withheld. Check `passed` separately. |
| `reported-slot-in-window` | True inside the inclusive bounds, false outside. Omitted without a window, without successful direct transfer replay or when metrics are withheld. Check `passed` separately. |
| `fee-payer-scheme`, `ml-dsa-44`, `ed25519` | Current payer scheme and signer counts by scheme. |
| `wire-bytes`, `projected-bytes`, `remaining-bytes` | Actual size, estimate and remaining space. Negative space means over budget. Unavailable projections leave the last two fields empty. |
| `balance-replay-verified` | Whether supported balance changes were recomputed from a supplied record. |
| `plan-fee-payer-scheme`, `plan-ml-dsa-44`, `plan-ed25519` | Planned payer scheme and signer counts. Only emitted with a valid plan. |
| `plan-projected-bytes`, `plan-remaining-bytes`, `plan-fits` | Estimated v2 size, bytes left (negative if over budget) and whether the plan fits the size limit. Only emitted with a valid plan. All three are empty if projection is unavailable. |

Comparisons add the following outputs. With either projection unavailable, both growth fields are empty.

| Outputs | Meaning |
| --- | --- |
| `baseline-format`, `baseline-signatures-verified` | Baseline wire format and signature verification result. |
| `baseline-pinned` | True when the supplied checksum matched, false when omitted. |
| `baseline-wire-bytes`, `baseline-projected-bytes`, `baseline-remaining-bytes` | Baseline signed size, projected size and projected free space. The last two are empty if unavailable. |
| `baseline-ml-positions`, `lost-ml-positions` | Required ML-DSA-44 positions and how many the candidate lost. Only emitted when preservation is enabled and the comparison is valid. |
| `projected-growth-bytes` | Candidate projected bytes minus baseline projected bytes. A negative number is a reduction. |
| `growth-remaining-bytes` | `max-growth` minus projected growth. A negative result means the growth allowance was exceeded. The separate `remaining-bytes` output still measures the absolute size limit. |

Incomplete, misplaced or malformed candidate file checksums return `invalid-evidence-pins`. A change to the transaction file returns `transaction-checksum-mismatch`. A change to a separate record returns `record-checksum-mismatch`. After those checks, a mismatch with the reviewed signed binary returns `wire-checksum-mismatch`. These failures emit only `passed=false` and the fixed issue code.

An invalid signature fails with `invalid-transaction`. Other input errors use `invalid-input`, `invalid-policy` or `invalid-record`. Size failures use `projection-unavailable`, `over-limit` or `insufficient-room`. Role checks can report `payer-not-ml`, `sender-not-ml` or both. With `require-ml`, a single `ed25519-present` covers all signers. A failed transaction in the snapshot always fails with `execution-failed`. Required replay without a supported snapshot fails with `replay-unavailable`.

When `require-baseline-pin` is true and the checksum is absent or empty, the only outputs are `passed=false` and `issues=missing-baseline-pin`. Other incomplete comparison settings and malformed checksums use `invalid-policy`. An unsafe baseline path, mismatched checksum, bad signature or inconsistent baseline record returns only `passed=false` and `issues=invalid-baseline`. Other comparison failures use `baseline-execution-failed`, `baseline-projection-unavailable`, `ml-position-regression` or `growth-exceeded` and retain the available metrics.

## Scope

- [Qavvi Capsules 0.37.0](https://www.npmjs.com/package/@qavvi/capsules/v/0.37.0) models 3,734 bytes per ML-DSA-44 signer with the SDK's v2 layout. Unresolved v0 address lookup tables and layouts beyond supported account or instruction limits fail the projection. A passing size estimate cannot establish program compatibility or network activation.
- Supplied records are checked for consistency with the signed transaction. Balance replay supports the SDK's Edgenet System transfer and fixed bilateral swap profiles. An offline record cannot authenticate the cluster, establish inclusion or prove finality. See the [SDK methodology](https://github.com/qavvi/qavvi-agent-kit/blob/main/docs/readiness.md).
- The [public benchmark archive](https://github.com/qavvi/qavvi-agent-kit/tree/af0fa762578b221bb4d2340feafb48826e486d71/benchmarks) supplies the benchmark fixtures. The legacy binaries contain the signed bytes from slots [845167](fixtures/legacy-funding.bin) (the funding record), [845179](fixtures/legacy-transfer.bin) and [845210](fixtures/legacy-transfer-845210.bin) in `edgenet-001.json`. All three Ed25519 transfers use the same fee payer and distinct transaction IDs. The JSON fixture preserves the recorded ML-DSA-44 transfer.
- [The archived transfer at slot 555506](fixtures/edgenet-transfer-555506.json) contains only the `record` field from [Agent Kit's public Edgenet example](https://github.com/qavvi/qavvi-agent-kit/blob/4a30ccf0d91bd8c874d33bf351c2bae576e214ae/examples/solana/edgenet-ml-dsa-transfer.json).
- The two mixed binaries are the `original` and `resigned` entries from the [Solana Kit interoperability fixture](https://github.com/qavvi/qavvi-agent-kit/blob/aefca47ae8fa62b3e8ceb31ad187508f118036a2/tests/interop/solana-kit/fixtures/mixed.json). Their signatures verify offline. These synthetic examples have no execution or settlement evidence.

## Rebuild and test

Use Node 24. Commit the rebuilt bundle and notices together with source changes.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm test
git diff --exit-code -- dist
```

[MIT license](LICENSE) · [Bundled dependency notices](dist/LICENSES.txt)
