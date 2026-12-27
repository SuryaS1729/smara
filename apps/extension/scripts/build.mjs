import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const distDir = resolve(rootDir, "dist");
const isWatch = process.argv.includes("--watch");

function copyStaticFiles() {
  mkdirSync(distDir, { recursive: true });
  cpSync(resolve(rootDir, "public"), distDir, { recursive: true });
  cpSync(resolve(rootDir, "src/popup.html"), resolve(distDir, "popup.html"));
  cpSync(resolve(rootDir, "src/popup.css"), resolve(distDir, "popup.css"));
}

if (!isWatch) {
  rmSync(distDir, { recursive: true, force: true });
}
copyStaticFiles();

const sharedConfig = {
  bundle: true,
  sourcemap: isWatch,
  minify: !isWatch,
  target: "chrome120",
};

const targets = [
  {
    ...sharedConfig,
    entryPoints: [resolve(rootDir, "src/background.ts")],
    outfile: resolve(distDir, "background.js"),
    format: "esm",
  },
  {
    ...sharedConfig,
    entryPoints: [resolve(rootDir, "src/content.ts")],
    outfile: resolve(distDir, "content.js"),
    format: "iife",
  },
  {
    ...sharedConfig,
    entryPoints: [resolve(rootDir, "src/popup.ts")],
    outfile: resolve(distDir, "popup.js"),
    format: "iife",
  },
];

if (isWatch) {
  const contexts = await Promise.all(targets.map((cfg) => esbuild.context(cfg)));
  await Promise.all(contexts.map((ctx) => ctx.watch()));
  console.log("[smara-extension] Watching for changes... Output: apps/extension/dist");
} else {
  await Promise.all(targets.map((cfg) => esbuild.build(cfg)));
  console.log("[smara-extension] Built extension bundle into apps/extension/dist");
}
