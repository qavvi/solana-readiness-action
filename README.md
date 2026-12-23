[![Qavvi Solana Readiness Action](assets/solana-readiness.jpg)](https://qavvi.xyz/readiness)

# Solana Readiness Action

Check whether a signed Solana transaction would still fit if every signer moved to ML-DSA-44. The action verifies each current signature, identifies the fee payer's signature scheme and reports how many bytes the projected v2 transaction has left.

A [recorded Ed25519 transfer](fixtures/legacy-transfer.bin) uses 215 bytes today. Its projected size is 3,898 bytes, leaving 4,294 bytes under the SDK's 8,192-byte limit. Add a new instruction or signer and the same check can flag a size regression in a pull request.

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
| `record` | Empty | Optional JSON result to match against independently supplied signed binary bytes. |
| `min-free` | `0` | Minimum free bytes after projection. Accepts integers from 0 to 8192 inclusive. |
| `require-ml-payer` | `false` | Require an ML-DSA-44 fee payer. Other signers may use Ed25519. |
| `require-ml` | `false` | Require ML-DSA-44 for all current signers, including the payer. |
| `require-replay` | `false` | Require a matching record with a supported local balance calculation. |

Use workspace-relative paths with forward slashes. Symlinks, parent path segments and JSON files over 512 KiB are rejected. Flags accept `true` or `false`.

## Read the results

The job summary shows the measured and projected sizes side by side. The action exits with a failure on any issue and writes these step outputs.

| Outputs | Meaning |
| --- | --- |
| `passed`, `issues` | Boolean result and comma-separated issue codes. These are the only outputs for invalid input, policy, transaction or record. |
| `format`, `signatures-verified` | Current wire format (legacy, v0 or v2) and signature verification result. |
| `fee-payer-scheme`, `ml-dsa-44`, `ed25519` | Current payer scheme and signer counts by scheme. |
| `wire-bytes`, `projected-bytes`, `remaining-bytes` | Actual size, estimate and remaining space. Negative space means over budget. Unavailable projections leave the last two fields empty. |
| `balance-replay-verified` | Whether supported balance changes were recomputed from a supplied record. |

An invalid signature fails with `invalid-transaction`. Other input errors use `invalid-input`, `invalid-policy` or `invalid-record`. Size failures use `projection-unavailable`, `over-limit` or `insufficient-room`. Signer policies use `payer-not-ml` or `ed25519-present`. A failed transaction in the snapshot always fails with `execution-failed`. Required replay without a supported snapshot fails with `replay-unavailable`.

## Scope

- [Qavvi Capsules 0.30.1](https://www.npmjs.com/package/@qavvi/capsules/v/0.30.1) models 3,734 bytes per ML-DSA-44 signer with the SDK's v2 layout. Unresolved v0 address lookup tables and layouts beyond supported account or instruction limits fail the projection. A passing size estimate cannot establish program compatibility or network activation.
- Supplied records are checked for consistency with the signed transaction. Balance replay supports the SDK's Edgenet System transfer and fixed bilateral swap profiles. An offline record cannot authenticate the cluster, establish inclusion or prove finality. See the [SDK methodology](https://github.com/qavvi/qavvi-agent-kit/blob/main/docs/readiness.md).
- The [public benchmark archive](https://github.com/qavvi/qavvi-agent-kit/tree/af0fa762578b221bb4d2340feafb48826e486d71/benchmarks) supplies both fixtures. The legacy binary is the first Ed25519 attempt in `edgenet-001.json`. The JSON fixture preserves the recorded ML-DSA-44 transfer.

## Rebuild and test

Use Node 24. Commit the rebuilt bundle and notices together with source changes.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm test
git diff --exit-code -- dist
```

[MIT license](LICENSE) · [Bundled dependency notices](dist/LICENSES.txt)
