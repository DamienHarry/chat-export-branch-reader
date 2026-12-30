"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {spawnSync} = require("node:child_process");
const API = require("./src/account.cjs");
const B = require("./src/snapshots.cjs");
const E = require("./src/engine.cjs");
const Archive = require("./src/archive.cjs");
const here = (...p) => path.join(__dirname, ...p);
const read = (name) => JSON.parse(fs.readFileSync(here("examples", "account", name + ".json"), "utf8"));
const raw = () => API.samples()[0][0];
const reader = (v) => E.parsePart(JSON.stringify(v));
const parse = (...values) => B.parse(JSON.stringify(values));
const first = (value) => reader(value).records[0];
const file = (obj) => Object.assign(new Blob([JSON.stringify(obj)]), {name: "conversation.json"});
const following = (record, key) => B.read([file(record)], () => {}, () => true, key);
const engine = fs.readFileSync(here("index.html"), "utf8").split('<script id="engine">')[1].split("</script>")[0];
const inPage = vm.runInNewContext(engine + ";({parsePart,transcript,BranchChanges})", {TextEncoder});

test("provider namespaces separate identical strings in both exports, in either order", () => {
  for (const zh of [false, true]) {
    const pair = API.samples(zh);
    for (const [j, key] of ["before", "after"].entries())
      assert.deepEqual(pair[j], read(key + (zh ? "-zh" : "")));
    const [a, b] = pair.map((chats) => parse(...chats));
    const result = B.compare(a, b);
    assert.deepEqual(B.report(result, true), read("counts"));
    assert.deepEqual(result.pairs.map((p) => [p.a.number,p.b.number,p.kind]), [[1,2,"branch"],[2,1,"same"]]);
    assert.equal(result.stats.messages.movedOff, 1);
    assert.equal(result.stats.messages.movedOn, 1);
    assert.equal(B.compare(parse(pair[0][0]),parse(pair[0][1])).stats.matched, 0);
    for (const [left,right] of [[a,b],[b,a]]) {
      const r = B.compare(left,right);
      assert.equal(r.stats.matched, 2);
      for (const p of r.pairs) assert.equal(p.a.record.provider,p.b.record.provider);
      assert.doesNotMatch(JSON.stringify(B.report(r, true)),/Claude|ChatGPT|0000-4000|Locker|Print pickup|取版画/);
    }
    const x = inPage.BranchChanges;
    const check = x.compare(...pair.map((chats) => x.parse(JSON.stringify(chats))));
    assert.deepEqual(JSON.parse(JSON.stringify(x.report(check, true))), read("counts"));
  }
});

test("linked messages use their parent links, independently of array order or dates", () => {
  const c = API.samples()[1][1];
  c.created_at = "2025-09-01T01:05:00.123456+08:00";
  c.updated_at = "not the date";
  const view = first({conversations:[c]});
  assert.equal(view.dateText, "2025-08-31");
  assert.equal(view.title, "Print pickup");
  assert.equal(view.provider, "Claude");
  assert.equal(view.selected, c.current_leaf_message_uuid);
  assert.equal(view.tips.length,2);
  const hit = E.matching(view, "LOCKER 17").hit;
  assert.equal(E.findBranch(view, hit),1);
  assert.equal(E.trace(view,view.tips[1]).rows[0].role, "user");
  assert.equal(E.trace(view,view.tips[1]).rows[1].role, "assistant");
  assert.match(E.trace(view,view.tips[0]).rows[1].body, /42/);
  const terms = E.CluePaths.phrases("a: Locker 17\na: Locker 42");
  const clues = E.CluePaths.inspect(view, terms, true);
  assert.equal(clues.kind, "split");
  assert.equal(clues.max, 1);
  assert.equal(clues.witnesses.length, 2);
  assert.equal(B.compare(parse(c),parse({...c,chat_messages:[...c.chat_messages].reverse()})).pairs[0].kind, "same");
});

test("typed text outranks flattened text, private blocks and attachment fields are never displayed", () => {
  const c = raw(), [q,m] = c.chat_messages;
  q.content = [];
  m.text = "x-private-fallback";
  m.content = [
    {type:"text",text:"Visible\r\npart"},
    {type:"thinking",thinking:"x-private-thought",text:"x-private-alias"},
    {type:"tool_result",text:"x-private-result",content:[{type:"text",text:"x-private-nested"}]},
    {type:"tool_use",input:{"url":"x-private-url"}},
    {type:"text",is_hidden:true,text:"x-private-hidden"},
    {type:"text",text:"Last line",citations:[{url:"x-private-citation"}]},
    null, "x-private-primitive",
  ];
  m.attachments = [{file_name:"x-private-file",extracted_content:"x-private-body"}];
  m.files = [{name:"x-private-url"}];
  const r = first(c);
  const text = r.nodes.get(m.uuid).text;
  assert.equal(text.body,"Visible\npart\nLast line");
  assert.equal(text.omitted,8);
  assert.equal(E.matching(r,"x-private"),null);
  assert.equal(E.matching(r,"blue print").hit,q.uuid);
  for (const mode of ["md","txt"]) {
    const out = inPage.transcript(r,0,mode);
    assert.match(out,/Visible\npart\nLast line/);
    assert.doesNotMatch(out,/x-private/);
  }
  for (const unsupported of [[{type:"tool_result",text:"x-private"}], {text:"x-private"}]) {
    m.content = unsupported;
    assert.equal(E.matching(first(c),"x-private"),null);
  }
});

test("non-display roles stay out of search and cannot fabricate a changed visible parent", () => {
  const c=raw(), before=parse(c), [q,reply]=c.chat_messages;
  const tool={uuid:"internal",sender:"tool",parent_message_uuid:q.uuid,text:"private event"};
  reply.parent_message_uuid=tool.uuid;
  c.chat_messages.push(tool,{uuid:"end",sender:"assistant",parent_message_uuid:reply.uuid,text:"private",is_hidden:true});
  c.current_leaf_message_uuid="end";
  const r=first(c);
  assert.equal(r.selected,reply.uuid);
  assert.equal(E.matching(r,"private"),null);
  assert.equal(B.compare(before,parse(c)).stats.counts.same,1);
});

test("file order is readable without inventing a parent, current path or shared clue position", async () => {
  const c = raw();
  for(const m of c.chat_messages) {
    delete m.parent_message_uuid;
    delete m.uuid;
  }
  const r=first(c);
  assert.equal(r.orderOnly,true);
  assert.equal(r.selected,null);
  assert.equal(r.tips.length,1);
  assert.ok([...r.nodes.values()].every(n=>n.parent===null));
  assert.equal(E.findBranch(r,E.matching(r,"west desk").hit),0);
  const rows=E.trace(r,r.tips[0]).rows;
  assert.equal(rows.length,3);
  assert.match(rows[1].body,/17/);
  assert.match(rows[2].body,/42/);
  assert.match(inPage.transcript(r,0,"md"),/File order only[\s\S]*alternative replies/);
  assert.equal(E.CluePaths.inspect(r,E.CluePaths.phrases("east\nwest")).kind,"broken");
  assert.equal(parse(c).entries[0].issue,"order");
  assert.equal(B.compare(parse(c),parse(c)).stats.matched,0);
  const selected=await Archive.collect(Archive.loose([file([c])]),"west");
  assert.equal(selected.records.length,1);
});

test("root sentinels, invalid parents, duplicates, malformed identifiers and missing endpoints", () => {
  for(const root of [null,"00000000-0000-4000-8000-000000000000","00000000-0000-0000-0000-000000000000"]){
    const c=raw();
    c.chat_messages[0].parent_message_uuid=root;
    assert.equal(parse(c).stats.review,0);
  }
  const a=raw();
  a.chat_messages[1].parent_message_uuid=a.chat_messages[1].uuid;
  assert.equal(parse(a).entries[0].issue,"graph");
  const b=raw();
  delete b.chat_messages[0].parent_message_uuid;
  assert.equal(parse(b).entries[0].issue,"graph");
  const c=raw();
  delete c.current_leaf_message_uuid;
  assert.equal(parse(c).entries[0].issue,"current");
  for (const bad of [""," padded","a\nb","\u0000c",true,{},null,"a".repeat(513),raw().chat_messages[0].uuid]){
    const d=raw(); d.chat_messages[2].uuid=bad;
    assert.equal(reader(d).rejected,1);
  }
  const fake=raw();
  fake.chat_messages=null;
  assert.equal(parse(raw(),fake).entries[0].issue,"duplicate");
  const mixed={...raw(),...API.samples()[0][1]};
  assert.equal(parse(mixed).entries[0].issue,"conflict");
  assert.equal(reader(mixed).rejected,1);
  assert.equal(parse({uuid:"nope",chat_messages:[]}).entries[0].issue,"unreadable");
});

test("follow mode respects provider even when a title and every ID collide", async () => {
  const [a,b]=API.samples();
  const left=await following(a,"east stairs");
  const right=await following(b,left);
  const r=B.compare(left,right);
  assert.equal(r.stats.matched,1);
  assert.equal(r.stats.before.scanned,2);
  assert.equal(r.stats.after.scanned,2);
  assert.equal(r.stats.after.records,1);
  assert.equal(r.pairs[0].b.number,2);
  const duplicate=await following([...b,{uuid:a[0].uuid,chat_messages:null}],left);
  assert.equal(B.compare(left,duplicate).stats.matched,0);
  const unrelated=await following([b[0]],left);
  assert.equal(unrelated.stats.records,0);
  assert.equal(B.compare(left,unrelated).stats.counts.before,1);
});

test("limits count both providers in the same budget, including non-visible Claude records", () => {
  const n=E.budget();n.nodes=E.LIMIT.nodes-4;
  assert.throws(()=>E.parsePart(JSON.stringify(API.samples()[0]),1,n),/big/);
  const m=E.budget();m.chars=E.LIMIT.chars-2;
  assert.throws(()=>E.parsePart(JSON.stringify(raw()),1,m),/big/);
});

test("file comparison CLI returns the same privacy-preserving report", () => {
  const files=["before","after"].map(f=>here("examples","account",f+".json"));
  const result=spawnSync(process.execPath,[here("compare.cjs"),...files,"--rows","--check"],{encoding:"utf8"});
  assert.equal(result.status,1);
  assert.deepEqual(JSON.parse(result.stdout),read("counts"));
  assert.equal(result.stderr,"");
});

test("the portable CLI works alone with the built-in pair, private follow input and ZIPs", (t) => {
  const folder=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"branch-standalone-"));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const file=path.join(folder,"reader.cjs");
  const source=fs.readFileSync(here("dist","compare.cjs"));
  const build=require("./build-cli.cjs");
  assert.deepEqual(build(),source);
  fs.writeFileSync(file,source);
  const run=(args,input="")=>spawnSync(process.execPath,[file,...args],{cwd:folder,input,encoding:"utf8"});
  const demo=run(["--demo","--rows"]);
  assert.equal(demo.status,0,demo.stderr);
  assert.deepEqual(JSON.parse(demo.stdout),read("counts"));
  const result=run(["--follow","--demo","--check"],"east stairs\n");
  assert.equal(result.status,1,result.stderr);
  const checked=JSON.parse(result.stdout);
  assert.equal(checked.format,"branch-follow/1");
  assert.equal(checked.matched,1);
  assert.equal(checked.counts.branch,1);
  assert.doesNotMatch(result.stdout+result.stderr,/east stairs|Locker|pickup|0000-4000/);
  const archive=here("examples","branch-reader-example.zip");
  const original=run([archive,archive]);
  assert.equal(original.status,0,original.stderr);
  assert.equal(JSON.parse(original.stdout).before.records,3);
  for (const args of [["--demo","--demo"],["--demo","--before",archive],["--demo",archive,archive],
                       ["--demo","--follow"],["--demo","--rows","--rows"]])
    assert.equal(run(args).status,2);
  assert.deepEqual(fs.readdirSync(folder),["reader.cjs"]);
});

test("CLI build refuses to overwrite an existing file or execute an untrusted check target", (t) => {
  const folder=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"branch-build-"));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const file=path.join(folder,"copy.cjs");
  const run=(flag)=>spawnSync(process.execPath,[here("build-cli.cjs"),flag,file],{cwd:folder,encoding:"utf8"});
  assert.equal(run("--out").status,0);
  assert.equal(run("--check").status,0);
  const body=fs.readFileSync(file);
  const fake=Buffer.alloc(body.length,32);
  fake.write('require("node:fs").writeFileSync("ran","changed");');
  fs.writeFileSync(file,fake);
  assert.equal(run("--out").status,2);
  assert.equal(run("--check").status,1);
  assert.deepEqual(fs.readFileSync(file),fake);
  assert.deepEqual(fs.readdirSync(folder),["copy.cjs"]);
});
