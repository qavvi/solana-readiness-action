# Solana authority history

A merchant can block a checkout release if a payment program's upgrade key changed during maintenance, even if the original key returned before the last check. This Node 24 action compares every saved observation with the reviewed authority lock. It runs offline without a wallet, RPC or package installation.

## Check a release

Save raw account snapshots in a dedicated directory. Each observed slot must include every locked account. Use regular UTF-8 `.json` files with one account or a single-slot array. Keep the lock and reports outside the directory.

On a trusted machine, review the lock and the captures. Use [the SDK replay tool](https://github.com/qavvi/qavvi-agent-kit/tree/main/scripts/authority-replay) to obtain `historySha256`. **Pin both digests independently** in protected variables before CI runs. Computing either pin from the proposed changes inside CI defeats the check. The history digest binds the lock and exact file bytes, including duplicate files. Renaming files preserves the digest.

After checkout, add this step. Replace the illustrative slots with your required interval and pin the action to a reviewed full commit SHA for production.

```yaml
- uses: qavvi/solana-readiness-action/authorities/history@main
  with:
    lock: security/authorities.lock.json
    sha256: ${{ vars.QAVVI_AUTHORITY_SHA256 }}
    history: security/history
    history-sha256: ${{ vars.QAVVI_HISTORY_SHA256 }}
    from-slot: '484765545'
    through-slot: '484766145'
    max-slot-gap: '10'
```

All digests require 64 lowercase hexadecimal characters. For [signed lock approval](../README.md#require-signed-approvals), replace `sha256` with `approval`, `policy` and `policy-sha256`. Keep `history-sha256` in either mode. Paths are workspace-relative. The network defaults to `mainnet`.

Use positive decimal integers. Start at or after the lock slot and end later. Samples must span the window. The full distance between consecutive samples crossing either boundary counts toward the limit.

## Interpret the result

Exit 0 requires `passed=true`. Exit 1 reports one or more `issues` from `invalid-policy`, `invalid-approval`, `invalid-lock`, `invalid-history`, `history-digest-mismatch`, `authority-drift` and `coverage-gap`. See [all outputs](action.yml).

The [CI smoke test](../../.github/workflows/test.yml) synthesizes a second slot from one recorded mint. Real checks depend on trusted captures. They cannot detect changes between samples, prove consensus or establish current account state.
