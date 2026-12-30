#!/usr/bin/env node
"use strict";
// The standalone page has three executable blocks. Pin those exact blocks,
// including whitespace. HTML parsing normalizes CRLF to LF before CSP checks.
const {createHash}=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");

function pin(page){
  const blocks=Array.from(page.matchAll(/<script(?: id="(?:engine|zip)")?>([\s\S]*?)<\/script>/g),m=>m[1]);
  if(blocks.length!==3||page.split("<script").length!==5||
    !page.includes('<script type="application/octet-stream" id="sampleZip">'))
    throw Error("Check the expected three scripts and the non-executable sample ZIP.");
  const pins=blocks.map(code=>"'sha256-"+createHash("sha256").update(code.replace(/\r\n?/g,"\n")).digest("base64")+"'");
  const policy=/script-src [^";]+;/g;
  if(page.match(policy)?.length!==1)throw Error("Check the single script-src directive.");
  return page.replace(policy,"script-src "+pins.join(" ")+";");
}

module.exports=pin;
if(require.main===module){
  const file=path.join(__dirname,"index.html"),page=fs.readFileSync(file,"utf8"),next=pin(page);
  if(process.argv.length!==3||!["--write","--check"].includes(process.argv[2])){
    console.error("Usage: node pin.cjs --check | --write");process.exitCode=2;
  }else if(process.argv[2]==="--write"){
    if(page!==next)fs.writeFileSync(file,next);
  }else if(page!==next){
    console.error("Review changes and run node pin.cjs --write to refresh the script hashes.");
    process.exitCode=1;
  }
}
