#!/usr/bin/env node
"use strict";
// Compare two groups of local files. Nothing from the conversations is
// interpolated into output, including diagnostics and filenames.
const fs = require("node:fs");
const { open, stat } = require("node:fs/promises");
const B = require("./src/snapshots.cjs");
const usage = `Usage: node compare.cjs BEFORE AFTER [--rows] [--check]
       node compare.cjs --before A1.json --before A2.json --after B.zip [--rows] [--check]

Use one ZIP or 1–64 UTF-8 conversation JSON files per side.
The limit is 64 MiB of conversation data per side. ZIP attachments are skipped.
Default output contains counts only. --rows adds status and numbered positions.
--check exits 1 on any visible difference or unresolved comparison.
Invalid inputs, unsupported ZIPs and read errors exit 2.`;

function options(args) {
  const inputs = { before: [], after: [], rows: false, check: false };
  const plain = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--before" || arg === "--after") {
      const file = args[++i];
      if (!file || file.startsWith("-")) throw Error("usage");
      inputs[arg.slice(2)].push(file);
    } else if (arg === "--rows" || arg === "--check") {
      const flag = arg.slice(2);
      if (inputs[flag]) throw Error("usage");
      inputs[flag] = true;
    } else if (!arg || arg.startsWith("-")) throw Error("usage");
    else plain.push(arg);
  }
  if (plain.length) {
    if (plain.length !== 2 || inputs.before.length || inputs.after.length) throw Error("usage");
    inputs.before.push(plain[0]);
    inputs.after.push(plain[1]);
  }
  for (const files of [inputs.before, inputs.after])
    if (!files.length || files.length > 64) throw Error("usage");
  return inputs;
}
async function load(paths) {
  if (paths.length > 1 && paths.some((name) => /\.zip$/i.test(name))) throw Error("zipOne");
  let total = 0;
  const sources = [];
  for (const name of paths) {
    const info = await stat(name);
    if (!info.isFile()) throw Error("file");
    if (!/\.zip$/i.test(name) && (total += info.size) > 64 * 1024 * 1024)
      throw Error("snapshotLimit");
    // openAsBlob uses disk-backed slices. Older Node 18 can still handle
    // small inputs without buffering large ZIPs just to read the directory.
    let file;
    if (typeof fs.openAsBlob === "function") file = await fs.openAsBlob(name);
    else {
      if (info.size > 64 * 1024 * 1024) throw Error("oldNode");
      const handle = await open(name, "r");
      try {
        file = new Blob([await handle.readFile()]);
      } finally {
        await handle.close();
      }
    }
    sources.push({
      name,
      size: file.size,
      stream: () => file.stream(),
      slice: (...args) => file.slice(...args),
    });
  }
  return B.read(sources);
}
async function main(args) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(usage);
    return 0;
  }
  const { before, after, rows, check } = options(args);
  const a = await load(before),
    b = await load(after);
  const comparison = B.compare(a, b);
  console.log(JSON.stringify(B.report(comparison, rows), null, 2));
  return check && comparison.stats.counts.same !== comparison.pairs.length ? 1 : 0;
}
if (require.main === module)
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      const messages = {
        usage,
        oldNode: "Use Node.js 22 or newer to read large ZIP archives.",
        big: "One export exceeds the local comparison limits.",
        snapshotLimit: "Choose up to 64 conversation files and 64 MiB per side.",
        zipOne: "Choose one ZIP per side or a group of extracted JSON files.",
        zipMany: "The archive has ambiguous folders or conversation part names.",
        zipEmpty: "No conversation ZIP entries were found.",
        zipMethod: "Use an unencrypted Store or Deflate archive, or extract the JSON files first.",
      };
      console.error(
        Object.hasOwn(messages, e.message)
          ? messages[e.message]
          : "Cannot compare these files. Check the JSON structure, UTF-8, archive and file paths.",
      );
      process.exitCode = 2;
    },
  );
module.exports = { options, load };
