#!/usr/bin/env node
"use strict";
// Compare two groups of local files. Nothing from the conversations is
// interpolated into output, including diagnostics and filenames.
const fs = require("node:fs");
const { open, stat } = require("node:fs/promises");
const B = require("./src/snapshots.cjs");
const ClaudeAccount = require("./src/account.cjs");
const usage = `Usage: node compare.cjs BEFORE AFTER [--rows] [--check] [--follow]
       node compare.cjs --before A1.json --before A2.json --after B.zip [--rows] [--check]

       node compare.cjs --demo [--rows] [--check] [--follow]

Each side accepts a ZIP or 1–64 UTF-8 conversation JSON files.
Use ChatGPT or Claude account exports from the same account per provider.
--demo uses two built-in snapshots with colliding IDs, with no input files.
The limit is 64 MiB of conversation data per side. ZIP attachments are skipped.
--follow reads one phrase from standard input. Find matching chats in BEFORE,
then follow their IDs in AFTER even if the words changed. Scan up to 512 MiB
of JSON arrays per side. Output describes this subset only.
Default output contains counts only. --rows adds status and numbered positions.
--check exits 1 on any visible difference or unresolved comparison.
Invalid inputs, unsupported ZIPs and read errors exit 2.`;

function options(args) {
  if (args.includes("--demo")) {
    const valid = ["--demo", "--check", "--rows", "--follow"];
    if (args.some((x) => !valid.includes(x)) || new Set(args).size !== args.length)
      throw Error("usage");
    return {demo:true, rows:args.includes("--rows"), check:args.includes("--check"), follow:args.includes("--follow")};
  }
  const inputs = { before: [], after: [], rows: false, check: false, follow: false };
  const plain = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--before" || arg === "--after") {
      const file = args[++i];
      if (!file || file.startsWith("-")) throw Error("usage");
      inputs[arg.slice(2)].push(file);
    } else if (arg === "--rows" || arg === "--check" || arg === "--follow") {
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
async function load(paths, focus = null) {
  if (paths.length > 1 && paths.some((name) => /\.zip$/i.test(name))) throw Error("zipOne");
  let total = 0;
  const sources = [];
  for (const name of paths) {
    const info = await stat(name);
    if (!info.isFile()) throw Error("file");
    if (!/\.zip$/i.test(name) && (total += info.size) > (focus === null ? 64 : 512) * 1024 * 1024)
      throw Error(focus === null ? "snapshotLimit" : "zipLimit");
    // openAsBlob uses disk-backed slices. Older Node 18 can still handle
    // small inputs without buffering large ZIPs just to read the directory.
    let file;
    if (typeof fs.openAsBlob === "function") file = await fs.openAsBlob(name);
    else {
      if (Math.max(total, info.size) > 64 * 1024 * 1024) throw Error("oldNode");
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
  return B.read(sources, undefined, undefined, focus);
}
async function phrase() {
  if (process.stdin.isTTY) throw Error("focusInvalid");
  let length = 0;
  const parts = [];
  for await (const part of process.stdin) {
    length += part.length;
    if (length > 1024) throw Error("focusInvalid");
    parts.push(part);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts)).trim();
  } catch {
    throw Error("focusInvalid");
  }
}
async function main(args) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(usage);
    return 0;
  }
  const { before, after, rows, check, follow, demo } = options(args);
  const samples = demo ? ClaudeAccount.samples() : null;
  const read = (index, paths, focus) => {
    if (!samples) return load(paths, focus);
    const sample = Object.assign(new Blob([JSON.stringify(samples[index])]), {name: "conversations.json"});
    return B.read([sample], undefined, undefined, focus);
  };
  const a = await read(0, before, follow ? await phrase() : null),
    b = await read(1, after, follow ? a : null);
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
        oldNode: "Use Node.js 22 or newer for inputs above 64 MiB.",
        zipLimit: "Use at most 64 parts and 512 MiB of conversation JSON per side.",
        zipArray: "Use top-level conversation arrays for files over 64 MiB.",
        zipRecord: "Up to 200,000 array entries per side, each at most 16 Mi characters.",
        focusInvalid: "Pipe a single UTF-8 line of 1–200 characters into --follow.",
        focusKeys: "The combined identifiers exceed the scan limit.",
        focusEmpty: "No visible match in the earlier export.",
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
