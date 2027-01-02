import { createHash } from "node:crypto";
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync,
} from "node:fs";
import { isAbsolute, join } from "node:path";
import { signedBytesFromRecord } from "@qavvi/capsules/readiness";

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
// Match the Capsules snapshot reader before passing parsed data to the pinned SDK.
const integerFields = new Set([
  "version", "slot", "transactionIndex", "fee", "computeUnitsConsumed", "loadedAccountsDataSize",
  "accountIndex", "decimals", "index", "programIdIndex", "stackHeight",
]);
const integerArrays = new Set(["preBalances", "postBalances", "accounts"]);

// Every unquoted colon in valid JSON introduces one object member. Bound
// nesting before the reviver runs, then compare with the surviving keys.
function countMembers(text) {
  let members = 0;
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ":") members++;
    else if (c === "{" || c === "[") {
      if (++depth > 32) throw Error();
    } else if (c === "}" || c === "]") depth--;
  }
  return members;
}

function parseRecord(raw) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  let members = countMembers(text);
  const inexactArrays = new WeakSet();
  const record = JSON.parse(text, function (key, value, context) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      members -= Object.keys(value).length;
    }
    // A fractional token can round to an integer. Check the original spelling
    // for transaction metadata without banning fractional SPL display amounts.
    if (typeof value === "number" &&
        (!Number.isSafeInteger(value) || value < 0 || context.source !== String(value))) {
      if (!Number.isFinite(value) || integerFields.has(key)) throw Error();
      // Array elements are visited before the reviver sees the array's name.
      if (Array.isArray(this)) inexactArrays.add(this);
    }
    if (integerArrays.has(key) && inexactArrays.has(value)) throw Error();
    return value;
  });
  // JSON.parse collapses duplicate names, including escaped aliases.
  if (members !== 0 || !record || typeof record !== "object" || Array.isArray(record) ||
      ["jsonrpc", "result", "error"].some(key => Object.hasOwn(record, key))) throw Error();
  return record;
}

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
