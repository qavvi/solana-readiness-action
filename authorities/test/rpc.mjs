// Imported only by the action subprocesses in this suite. No live network.
import { appendFileSync, readFileSync } from "node:fs";
import qavvi from "../fixtures/qavvi.json" with { type: "json" };

globalThis.fetch = async (url, { body, redirect, credentials }) => {
  const { id, method, params } = JSON.parse(body);
  appendFileSync(process.env.RPC_LOG, JSON.stringify({ url, method, params, redirect, credentials }) + "\n");
  const mode = process.env.RPC_TEST;
  if (!mode || mode === "outage") throw Error("::warning::private-canary");
  const record = mode === "devnet" ?
    JSON.parse(readFileSync(process.env.DEV_FIXTURE, "utf8")) : qavvi;
  if (method === "getGenesisHash") {
    return Response.json({ jsonrpc:"2.0", id,
      result: mode === "network" ? "wrong-genesis" : record.genesisHash });
  }
  if (method !== "getMultipleAccounts") throw Error("Unexpected RPC");
  if (mode === "expire") {
    const later = Date.now() + 3600 * 1000;
    Date.now = () => later;
  }
  const result = {
    context: { slot: record.slot + 10 },
    value: [record.account, null],
  };
  if (mode === "missing") result.value[0] = null;
  if (mode === "changed") {
    const data = Buffer.from(record.account.data[0], "base64");
    data[0] = 1;
    data.fill(9, 4, 36);
    result.value[0].data[0] = data.toString("base64");
  }
  return Response.json({ jsonrpc:"2.0", id, result });
};
