import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync,
} from "node:fs";
import { isAbsolute, join } from "node:path";

function requireSafe(ok) {
  if (!ok) throw Error("Unsafe workspace file.");
}

// No traversal, absolute names or symlinks in any workspace path segment.
export function workspacePath(workspace, name) {
  requireSafe(typeof workspace === "string" && isAbsolute(workspace));
  requireSafe(typeof name === "string" && name.length > 0 && name.length <= 4096 &&
    !/[\x00-\x1f:\\]/.test(name) && !isAbsolute(name));
  let path = realpathSync.native(workspace);
  const parts = name.split("/");
  for (const part of parts) {
    requireSafe(part && part !== "." && part !== "..");
    path = join(path, part);
    requireSafe(!lstatSync(path).isSymbolicLink());
  }
  requireSafe(realpathSync.native(path) === path);
  return path;
}

// Read pinned files as data only. Bind the open descriptor to the regular
// file that passed validation before reading it.
export function readText(workspace, name, limit) {
  const path = workspacePath(workspace, name);
  const original = lstatSync(path, { bigint: true });
  requireSafe(original.isFile() && original.nlink === 1n &&
    original.size > 0n && original.size <= BigInt(limit) && realpathSync.native(path) === path);
  const file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    function checkFile() {
      const stat = fstatSync(file, { bigint: true });
      requireSafe(stat.isFile() && stat.nlink === 1n &&
        stat.dev === original.dev && stat.ino === original.ino &&
        stat.size === original.size && stat.ctimeNs === original.ctimeNs &&
        realpathSync.native(path) === path);
    }
    checkFile();
    const bytes = new Uint8Array(Number(original.size));
    let pos = 0;
    while (pos < bytes.length) {
      const count = readSync(file, bytes, pos, bytes.length - pos);
      requireSafe(count > 0);
      pos += count;
    }
    checkFile();
    // Preserve a BOM if present. The independent digest covers every byte.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } finally {
    closeSync(file);
  }
}
