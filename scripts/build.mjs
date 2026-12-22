import { build } from "esbuild";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const { metafile } = await build({
  entryPoints: ["src/index.mjs"],
  outfile: "dist/index.mjs",
  bundle: true,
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
writeFileSync("dist/LICENSES.txt", licenses.join("\n\n") + "\n");
