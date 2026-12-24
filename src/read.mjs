import { createHash } from "node:crypto";
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync,
} from "node:fs";
import { isAbsolute, join } from "node:path";
import { signedBytesFromRecord } from "@qavvi/capsules/readiness";

// Read data from the checkout only. Never resolve a path from transaction content.
function readFile(root, name, limit, sha256) {
  if (!name || name.length > 4096 || /[\x00-\x1f:\\]/.test(name) || isAbsolute(name)) throw Error();
  let path = root;
  for (const segment of name.split("/")) {
    if (!segment || segment === "..") throw Error();
    path = join(path, segment);
    if (lstatSync(path).isSymbolicLink()) throw Error();
  }
  const original = lstatSync(path, { bigint: true });
  if (!original.isFile() || original.nlink !== 1n || original.size < 1n ||
      original.size > BigInt(limit) || realpathSync.native(path) !== path) throw Error();
  const file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    function checkFile() {
      const stat = fstatSync(file, { bigint: true });
      if (!stat.isFile() || stat.nlink !== 1n ||
          stat.dev !== original.dev || stat.ino !== original.ino ||
          stat.size !== original.size || stat.ctimeNs !== original.ctimeNs ||
          realpathSync.native(path) !== path) throw Error();
    }
    checkFile();
    const bytes = new Uint8Array(Number(original.size));
    let pos = 0;
    while (pos < bytes.length) {
      const count = readSync(file, bytes, pos, bytes.length - pos);
      if (!count) throw Error();
      pos += count;
    }
    checkFile();
    // The pin covers the complete file, including JSON formatting and line endings.
    if (sha256 && createHash("sha256").update(bytes).digest("hex") !== sha256) throw Error();
    return { bytes, id: original.dev + ":" + original.ino };
  } finally {
    closeSync(file);
  }
}

const jsonLimit = 512 * 1024;

function parseRecord(raw) {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
}

export function readInputs(workspace, transaction, record, sha256) {
  if (!isAbsolute(workspace)) throw Error();
  const root = realpathSync.native(workspace);
  const json = transaction.toLowerCase().endsWith(".json");
  if (json && record) throw Error();
  const file = readFile(root, transaction, json ? jsonLimit : 8192, sha256);
  const extra = record ? readFile(root, record, jsonLimit) : undefined;
  const snapshot = json ? parseRecord(file.bytes) : extra ? parseRecord(extra.bytes) : undefined;
  return {
    wire: json ? signedBytesFromRecord(snapshot) : file.bytes,
    snapshot,
    files: extra ? [file.id, extra.id] : [file.id],
  };
}
