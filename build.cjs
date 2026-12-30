#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const pin = require("./pin.cjs");
const read = (file) =>
  fs.readFileSync(path.join(__dirname, "src", file), "utf8").replace(/\r\n?/g, "\n");

function browser(file) {
  return read(file)
    .replace(/^\/\/ Node imports\n[^]*?^\/\/ Browser code\n/m, "")
    .replace(/\n\/\/ Node exports\n[^]*$/, "")
    .replace(/\n$/, "");
}

function build() {
  let page = read("page.html");
  const shell = browser("reader.js");
  if (shell.split("/* CHANGE VIEW */").length !== 2) throw Error("Review the comparison slot.");
  for (const [file, source] of [
    ["changes.css", read("changes.css")],
    ["changes.html", read("changes.html")],
    ["engine.cjs", [browser("account.cjs"), browser("engine.cjs"), browser("variants.cjs"), browser("snapshots.cjs")].filter(Boolean).join("\n")],
    ["archive.cjs", browser("archive.cjs")],
    ["reader.js", shell.replace("/* CHANGE VIEW */", () => browser("changes.js"))],
  ]) {
    const slot = "@@" + file + "@@";
    if (
      page.split(slot).length !== 2 ||
      /<\/script/i.test(source) ||
      (file.endsWith(".css") && /<\/style/i.test(source))
    )
      throw Error("Review the " + file + " boundary.");
    page = page.replace(slot, () => source);
  }
  return pin(page);
}
module.exports = build;
if (require.main === module) {
  const dest = path.join(__dirname, "index.html"),
    page = build();
  const old = fs.readFileSync(dest, "utf8").replace(/\r\n?/g, "\n");
  if (process.argv.length !== 3 || !["--check", "--write"].includes(process.argv[2])) {
    console.error("Run node build.cjs --write or node build.cjs --check");
    process.exitCode = 2;
  } else if (process.argv[2] === "--write") {
    if (old !== page) fs.writeFileSync(dest, page);
  } else if (old !== page) {
    console.error("Run node build.cjs --write and commit index.html.");
    process.exitCode = 1;
  }
}
