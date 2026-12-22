# Solana Authority Check

Stop a release when a program's code or upgrade key changes. Watch a token's mint and freeze authorities, Token-2022 delegates and pointers, or an SPL multisig's threshold and signer positions. Include each dependency you want to check in a reviewed [Qavvi authority lock](https://github.com/qavvi/qavvi-agent-kit/blob/main/docs/authority-lock.md).

The action requires a SHA-256 pin for that file. By default it compares a saved observation without contacting a network. Set `live` explicitly to read the pinned public accounts from Solana. Both modes run in Node 24 without a wallet, secret, transaction or dependency installation on the runner.

## Reproduce a historical check

In this repository the [CI workflow](../.github/workflows/test.yml) compares the [Qavvi mint observation](fixtures/qavvi.json) at mainnet slot 484,765,545 against its [reviewed lock](fixtures/qavvi.lock.json). Run the same check from the repository root on macOS or Linux with Node 24.

```sh
GITHUB_WORKSPACE="$PWD" \
INPUT_LOCK=authorities/fixtures/qavvi.lock.json \
INPUT_SHA256=496439788061ba2e593e5c6b6f2b9000c885f9a69fe8592f04813a5f5fd3b47a \
INPUT_RECORD=authorities/fixtures/qavvi.json \
node authorities/dist/index.mjs
```

The recorded run checks one account and reports zero changes. To observe the same mint now, replace `INPUT_RECORD=authorities/fixtures/qavvi.json` with `INPUT_LIVE=true`. This sends the pinned public addresses and their derived ProgramData addresses to Solana's public RPC.

## Add a release check

1. [Scan the public accounts and create the lock](https://github.com/qavvi/qavvi-agent-kit/blob/main/docs/authority-lock.md#scan-the-live-accounts). Review the accounts, permissions and code hashes against independent records.
2. Commit the unmodified lock and the raw snapshots in lock order. In this workflow the files are `security/authorities.lock.json` and `security/accounts.json`. Store the separately approved digest in the repository variable `QAVVI_AUTHORITY_SHA256`. A digest calculated from a candidate file during the same job cannot authenticate that file.
3. Add the workflow below. For production, [pin the action to a reviewed full commit SHA](https://docs.github.com/en/actions/reference/security/secure-use#using-third-party-actions) in place of `main`. Protect changes to the workflow, the checksum variable and the action revision. An attacker able to replace the trusted digest or the workflow can replace the baseline.

```yaml
name: Solana authorities
on: [push, pull_request]
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6.1.0
        with:
          persist-credentials: false
      - uses: qavvi/solana-readiness-action/authorities@main
        with:
          lock: security/authorities.lock.json
          sha256: ${{ vars.QAVVI_AUTHORITY_SHA256 }}
          record: security/accounts.json
```

The offline step tests recorded account state only. For a fresh release check, replace the second step with this one. Use the same approved lock and digest.

```yaml
- uses: qavvi/solana-readiness-action/authorities@main
  id: authorities
  with:
    lock: security/authorities.lock.json
    sha256: ${{ vars.QAVVI_AUTHORITY_SHA256 }}
    live: 'true'
```

Live mode checks the network genesis first. It then requests the pinned accounts and their possible ProgramData records in a single `getMultipleAccounts` call at finalized commitment. It uses only `https://api.mainnet-beta.solana.com` or `https://api.devnet.solana.com`. A rate limit, stale result or RPC outage fails the check. There are no automatic retries or fallbacks to a saved record.

## Inputs

| Input | Requirement |
| --- | --- |
| `lock` | Required workspace-relative path to the SDK-generated file. Up to 128 KiB, with one to ten distinct accounts. |
| `sha256` | Required independent pin. Supply exactly 64 lowercase hexadecimal characters. The exact file bytes, including the final newline, must match. |
| `record` | Required in offline mode. A snapshot object or ordered array up to 4 MiB. Supply raw Qavvi observations, not a derived report. |
| `live` | Defaults to `'false'`. Setting `'true'` requires omitting `record`. |
| `network` | Defaults to `mainnet`. Select `devnet` explicitly for a devnet lock. |
| `min-slot` | Optional positive decimal integer. The effective floor is the larger of this value and the lock slot. |

Use regular UTF-8 files under the checkout and paths with forward slashes. Symlinks, hard links, absolute paths and dot segments are rejected. Use the exact original lock file across operating systems. A newline conversion changes its checksum.

## Read the result

A failed check exits nonzero. The summary shows at most ten rows in lock order, without account addresses, file paths or raw provider diagnostics.

| Output | Meaning |
| --- | --- |
| `passed`, `issues` | Boolean result and comma-separated issue codes. Only these two are available if a comparison could not run. |
| `source`, `network` | `record` or `live`, and the selected Solana network. |
| `baseline-slot`, `slot` | The lock slot and observation slot. |
| `accounts`, `changed-accounts`, `changed-fields` | Total accounts, number with any drift and number of changed fields. |
| `deployment-changed` | Whether a program's allocated code hash, size, deployment slot or ProgramData address changed. A change to the upgrade key alone is counted separately as field drift. |
| `complete`, `incomplete-accounts` | Whether all local authority fields were recognized and the number of accounts with incomplete coverage. |

Input and evidence errors return `invalid-policy`, `invalid-lock`, `invalid-record` or `live-unavailable`. Changed fields return `authority-drift`. Unknown extensions return `incomplete` and can also trigger drift. Inspect the changed entries with the SDK before approving updates. Never automatically replace a failing lock.

Mint supply changes, metadata contents, fee rates and pause state are outside the authority comparison. Code hashes include allocation padding. Linked accounts must be tracked separately. The check cannot authenticate a saved record or RPC, detect changes between observations, establish consensus finality or infer a signing scheme from an address. [SDK coverage and limits](https://github.com/qavvi/qavvi-agent-kit/blob/main/docs/authorities.md)

## Rebuild

From this directory with Node 24, run the following commands.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check:dist
npm test
```

After source changes, run `npm run build` and commit the bundle and notices together. This sub-action uses the vendored `@qavvi/capsules` 0.31.0-rc.1 archive. The [build](scripts/build.mjs) checks its SHA-256 and npm checks its lockfile integrity. The [root transaction action](../README.md) remains on 0.30.1.

[MIT license](../LICENSE) · [Bundled dependency notices](dist/LICENSES.txt)
