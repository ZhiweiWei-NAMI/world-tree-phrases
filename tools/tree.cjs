"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { rollup } = require("rollup");

const root = path.resolve(__dirname, "..");
const vendor = path.resolve(__dirname, "node_modules/three");
function verified(file, expected) {
  const bytes = fs.readFileSync(path.join(vendor, file));
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  if (digest !== expected) throw new Error("Unexpected Three.js r180 file: " + file);
  return bytes.toString("utf8");
}

async function build() {
  const license = verified("LICENSE", "bfe119ea4fd413f5f7ca3fcd63adb0c4a073ed39daa2fe7d3e6b769e21272601");
  const template = fs.readFileSync(path.join(root, "src/index.template.html"), "utf8");
  if (!template.includes(license)) throw new Error("Missing Three.js license in the template");

  const sources = {
    entry: fs.readFileSync(path.join(root, "src/worldtree.js"), "utf8"),
    three: verified("build/three.module.js", "c8211c69345d2e9949dc7a8ac969380497aa0600a5a8ac6a459c8cd02dd9cb8a"),
    "./three.core.js": verified("build/three.core.js", "eb077d2417f61d3e6d9264c317cabc4ea35769ed6b0ab533067292a550784c20"),
  };
  const bundle = await rollup({
    input: "entry",
    treeshake: { moduleSideEffects: true },
    plugins: [{
      name: "offline-three",
      resolveId(id) {
        if (!Object.hasOwn(sources, id)) throw new Error("Unexpected dependency: " + id);
        return id;
      },
      load(id) { return sources[id]; },
    }],
  });
  try {
    const { output } = await bundle.generate({ format: "iife", compact: true, sourcemap: false });
    const [part] = output;
    if (output.length !== 1 || part.type !== "chunk" || part.imports.length ||
        part.dynamicImports.length || part.exports.length || !part.code ||
        /\b(?:eval\s*\(|new\s+Function\s*\(|import\s*\(|import\.meta)/.test(part.code)) {
      throw new Error("Tree renderer must be a single, static, self-contained script");
    }
    process.stdout.write(part.code);
  } finally {
    await bundle.close();
  }
}
build().catch(error => { console.error(error); process.exitCode = 1; });
