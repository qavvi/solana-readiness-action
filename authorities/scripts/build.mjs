import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Keep the sub-action reproducible without a prerelease dependency on npm.
const archive = "vendor/qavvi-capsules-0.31.0-rc.7.tgz";
const expected = "a7111ffc6696ee35dbec0c8f4e27c49b03e35a82164b4b82573caad8712e93d4";
if (createHash("sha256").update(readFileSync(archive)).digest("hex") !== expected)
  throw Error("Unexpected Capsules release artifact");

const sdk = "node_modules/@qavvi/capsules/";
const installed = JSON.parse(readFileSync(sdk + "package.json","utf8"));
if (archive !== "vendor/qavvi-capsules-" + installed.version + ".tgz")
  throw Error("Install the pinned SDK before building");

const packages = new Set();
const artifacts = new Map();
for (const [entry, outfile] of [
  ["src/index.mjs", "dist/index.mjs"],
  ["src/history.mjs", "history/dist/index.mjs"],
  [sdk + "scripts/authority-replay/index.mjs", "history/dist/replay.mjs"],
]) {
  const { metafile, outputFiles } = await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    target: "node24",
    metafile: true,
    legalComments: "eof",
  });
  const output = metafile.outputs[outfile];
  if (output.imports.some(({ path }) => !path.startsWith("node:"))) {
    throw Error("Unexpected runtime dependency");
  }
  artifacts.set(outfile, outputFiles[0].text);
  for (const [name, source] of Object.entries(output.inputs)) {
    if (!source.bytesInOutput || !name.startsWith("node_modules/")) continue;
    const root = name.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/)[0];
    packages.add(root);
  }
}
const licenses = [...packages].sort().map(root => {
  const pkg = JSON.parse(readFileSync(root + "/package.json", "utf8"));
  const file = ["LICENSE", "LICENSE.md", "LICENSE.txt"].find(f => existsSync(root + "/" + f));
  if (!file) throw Error("Missing license for " + pkg.name);
  return pkg.name + " " + pkg.version + "\n\n" + readFileSync(root + "/" + file, "utf8").trim();
});
const check = process.argv.includes("--check");
if (!check) {
  mkdirSync("dist", { recursive: true });
  mkdirSync("history/dist", { recursive: true });
}
artifacts.set("dist/LICENSES.txt", licenses.join("\n\n") + "\n");
for (const [path, text] of artifacts) {
  if (!check) writeFileSync(path, text);
  else if (readFileSync(path, "utf8") !== text) throw Error("Rebuild " + path);
}
