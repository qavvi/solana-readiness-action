import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync,
} from "node:fs";
import { join } from "node:path";
import { signedBytesFromRecord } from "@qavvi/capsules/readiness";

// Read data from the checkout only. Never resolve a path from transaction content.
function readFile(root, name, limit) {
  if (!name || /[\x00-\x1f:\\]/.test(name)) throw Error();
  let path = root;
  for (const segment of name.split("/")) {
    if (!segment || segment === "..") throw Error();
    path = join(path, segment);
    if (lstatSync(path).isSymbolicLink()) throw Error();
  }
  const file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(file);
    if (!stat.isFile() || stat.size < 1 || stat.size > limit) throw Error();
    const bytes = new Uint8Array(stat.size);
    let pos = 0;
    while (pos < bytes.length) {
      const count = readSync(file, bytes, pos, bytes.length - pos);
      if (!count) throw Error();
      pos += count;
    }
    if (fstatSync(file).size !== bytes.length) throw Error();
    return bytes;
  } finally {
    closeSync(file);
  }
}

function readRecord(root, name) {
  const raw = readFile(root, name, 512 * 1024);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
}

export function readInputs(workspace, transaction, record) {
  const root = realpathSync(workspace);
  if (transaction.toLowerCase().endsWith(".json")) {
    if (record) throw Error();
    const snapshot = readRecord(root, transaction);
    return { wire: signedBytesFromRecord(snapshot), snapshot };
  }
  return {
    wire: readFile(root, transaction, 8192),
    snapshot: record ? readRecord(root, record) : undefined,
  };
}
