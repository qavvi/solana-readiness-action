import { build } from "esbuild";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const migration = process.argv[2] === "--migration";
const kit = migration ? (await import("./pinned-kit.mjs")).pinnedKit(process.argv[3]) : null;
const base = migration ? "migration/" : "";
const outfile = base + "dist/index.mjs";
const { metafile } = await build({
  entryPoints: [base + "src/index.mjs"],
  plugins: kit ? [kit.plugin] : [],
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node24",
  metafile: true,
  legalComments: "eof",
});

const output = metafile.outputs[outfile];
const localOnly = new Set(["node:fs", "node:path", "node:crypto"]);
if (output.imports.some(({ path }) => migration ? !localOnly.has(path) : !path.startsWith("node:"))) {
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
if (kit) licenses.unshift(kit.license);
writeFileSync(base + "dist/LICENSES.txt", licenses.join("\n\n") + "\n");
