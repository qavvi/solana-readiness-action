// Only loaded by an isolated test child. Model a host with inherited defaults
// that happen to match every missing field of the recorded Edgenet transfer.
import { readFileSync } from "node:fs";
const record = JSON.parse(readFileSync(new URL("../fixtures/readiness-transfer.json", import.meta.url)));
Object.defineProperty(Object.prototype, "replay", {
  value: { execution: "success", balanceReplayVerified: true }, writable: true, configurable: true,
});
for (const key of ["transaction", "version", "slot", "transactionIndex", "meta", "fee", "computeUnitsConsumed",
  "loadedAccountsDataSize", "err", "preBalances", "postBalances"]) {
  const value = Object.hasOwn(record, key) ? record[key] : record.meta[key];
  Object.defineProperty(Object.prototype, key, { value, writable: true, configurable: true });
}
const { record: swap } = JSON.parse(readFileSync(
  new URL("../node_modules/@qavvi/capsules/examples/solana/edgenet-ml-dsa-swap.json", import.meta.url),
));
const { preTokenBalances } = swap.meta;
const row = preTokenBalances[0];
for (const [key, value] of Object.entries({ preTokenBalances, ...row, ...row.uiTokenAmount })) {
  Object.defineProperty(Object.prototype, key, { value, writable: true, configurable: true });
}
