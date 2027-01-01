import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix, resolve } from "node:path";

// The published Capsules package does not contain the migration file reader.
// Resolve its imports from Git objects only, never from the other working tree.
const revision = "a603e86fd268568c4b59833b3992f9fd2b106a72";

export function pinnedKit(repository) {
  if (!repository) throw Error("Pass the local Agent Kit repository after --.");
  const read = (file) => execFileSync("git", [
    "--no-replace-objects", "-C", resolve(repository), "cat-file", "blob", revision + ":" + file,
  ], { encoding: "utf8", env: { ...process.env, GIT_NO_LAZY_FETCH: "1" } });
  const { dependencies } = JSON.parse(read("package.json"));
  for (const name of ["bs58", "@noble/curves", "@noble/hashes", "@noble/post-quantum"]) {
    const installed = JSON.parse(readFileSync("node_modules/" + name + "/package.json", "utf8"));
    if (installed.version !== dependencies[name]) throw Error("Agent Kit version mismatch for " + name);
  }
  return {
    license: "Qavvi Agent Kit " + revision + "\n\n" + read("LICENSE").trim(),
    plugin: {
      name: "pinned-agent-kit",
      setup(build) {
        const namespace = "agent-kit";
        build.onResolve({ filter: /^kit:src\// }, ({ path }) => ({ namespace, path: path.slice(4) }));
        build.onResolve({ namespace, filter: /^\./ }, ({ path, importer }) => ({
          namespace, path: posix.join(posix.dirname(importer), path),
        }));
        build.onLoad({ namespace, filter: /.*/ }, ({ path }) => ({
          contents: read(path), loader: "js", resolveDir: process.cwd(),
        }));
      },
    },
  };
}
