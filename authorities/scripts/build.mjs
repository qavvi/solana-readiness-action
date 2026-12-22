import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Keep the sub-action reproducible without a prerelease dependency on npm.
const archive = "vendor/qavvi-capsules-0.31.0-rc.3.tgz";
const expected = "7b40f5ef4471643b2bbf63753a99af8246af4f252a7acc41dfb80db4e4b2f6fa";
if (createHash("sha256").update(readFileSync(archive)).digest("hex") !== expected)
  throw Error("Unexpected Capsules release artifact");

const { metafile, outputFiles } = await build({
  entryPoints: ["src/index.mjs"],
  outfile: "dist/index.mjs",
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  target: "node24",
  metafile: true,
  legalComments: "eof",
});

const output = metafile.outputs["dist/index.mjs"];
if (output.imports.some(({ path }) => !path.startsWith("node:"))) {
  throw Error("Unexpected runtime dependency");
}
const packages = new Set();
for (const [name, source] of Object.entries(output.inputs)) {
  if (!source.bytesInOutput || !name.startsWith("node_modules/")) continue;
  const root = name.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/)[0];
  packages.add(root);
}
const licenses = [...packages].sort().map(root => {
  const pkg = JSON.parse(readFileSync(root + "/package.json", "utf8"));
  const file = ["LICENSE", "LICENSE.md", "LICENSE.txt"].find(f => existsSync(root + "/" + f));
  if (!file) throw Error("Missing license for " + pkg.name);
  return pkg.name + " " + pkg.version + "\n\n" + readFileSync(root + "/" + file, "utf8").trim();
});
const check = process.argv.includes("--check");
if (!check) mkdirSync("dist", { recursive: true });
for (const [path, text] of [
  ["dist/index.mjs", outputFiles[0].text],
  ["dist/LICENSES.txt", licenses.join("\n\n") + "\n"],
]) {
  if (!check) writeFileSync(path, text);
  else if (readFileSync(path, "utf8") !== text) throw Error("Rebuild " + path);
}
