import { createHash } from "node:crypto";
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync,
} from "node:fs";
import { isAbsolute, join } from "node:path";
import { signedBytesFromRecord } from "@qavvi/capsules/readiness";
import { parseRecord } from "./record.mjs";

// Fixed roles let the action distinguish pin failures without exposing a path.
export class ChecksumMismatch extends Error {
  constructor(role) {
    super();
    this.role = role;
  }
}

function checkDigest(bytes, pin, role) {
  if (pin && createHash("sha256").update(bytes).digest("hex") !== pin)
    throw new ChecksumMismatch(role);
}

// Read data from the checkout only. Never resolve a path from transaction content.
function readFile(root, name, limit, sha256, role) {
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
    checkDigest(bytes, sha256, role);
    return { bytes, id: original.dev + ":" + original.ino };
  } finally {
    closeSync(file);
  }
}

const jsonLimit = 512 * 1024;

export function readInputs(workspace, transaction, record, { transactionPin, recordPin, wirePin } = {}) {
  if (!isAbsolute(workspace)) throw Error();
  const root = realpathSync.native(workspace);
  const json = transaction.toLowerCase().endsWith(".json");
  if (json && record) throw Error();
  const file = readFile(root, transaction, json ? jsonLimit : 8192, transactionPin, "transaction");
  const extra = record ? readFile(root, record, jsonLimit, recordPin, "record") : undefined;
  const snapshot = json ? parseRecord(file.bytes) : extra ? parseRecord(extra.bytes) : undefined;
  // Hash the same bytes passed to signature verification, including every signature.
  if (json && !Object.hasOwn(snapshot, "transaction")) throw Error();
  const wire = json ? signedBytesFromRecord(snapshot) : file.bytes;
  checkDigest(wire, wirePin, "wire");
  return {
    wire,
    snapshot,
    files: extra ? [file.id, extra.id] : [file.id],
  };
}
