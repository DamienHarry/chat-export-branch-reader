"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
new vm.Script(html.split("<script>")[1].split("</script>")[0]);
const core=html.split('<script id="engine">')[1].split("</script>")[0];
const {parsePart,trace,examples,transcript,matching,findBranch,sharedPrefix,budget,fence,splitPaths,adjacentReference,prepareExcerpt,excerptFile,reviewMasks}=vm.runInNewContext(
  core+";({parsePart,trace,examples,transcript,matching,findBranch,sharedPrefix,budget,fence,splitPaths,adjacentReference,prepareExcerpt,excerptFile,reviewMasks})"
);
const msg=(parent,role,body)=>({parent,message:{author:{role},content:{content_type:"text",parts:[body]}}});
const read=raw=>parsePart(JSON.stringify(raw)).records[0];

test("current branch comes first even when a sibling precedes it",()=>{
  const doc=read(examples()[0]);
  assert.equal(doc.tips.length,2);
  assert.equal(doc.tips[0],"route-b");
  const a=trace(doc,doc.tips[0]),b=trace(doc,doc.tips[1]);
  assert.equal(sharedPrefix(a.rows,b.rows),3);
  assert.match(transcript(doc,0,"md"),/mountains/);
  assert.doesNotMatch(transcript(doc,0,"md"),/coast after dark/);
  assert.match(transcript(doc,1,"txt"),/Lantern Bay/);
});
test("case-insensitive search can lead into an alternate branch",()=>{
  const record=read(examples()[0]);
  const {hit}=matching(record,"  LANTERN bay ");
  assert.equal(findBranch(record,hit),1);
  assert.equal(matching(record,"night train").title,true);
  assert.equal(matching(record,"unobtainium"),null);
  assert.ok(matching(read(examples()[1]),"自行车"));
});
test("split files stay separate and BOM works",()=>{
  const q=budget();
  const p1=parsePart("\uFEFF"+JSON.stringify([examples()[0]]),1,q);
  const p2=parsePart(JSON.stringify({conversations:examples().slice(1)}),2,q);
  assert.equal(p1.records[0].source,1);
  assert.equal(p2.records[1].source,2);
  assert.equal(q.chats,3);
});
test("unknown rows are skipped and counted",()=>{
  const d=parsePart(JSON.stringify([null,{},examples()[0],{mapping:{x:{parent:null}}}]));
  assert.equal(d.rejected,3);
  assert.equal(d.records.length,1);
  assert.throws(()=>parsePart("["),/invalid/);
  assert.throws(()=>parsePart("{}"),/shape/);
  assert.throws(()=>parsePart(JSON.stringify(examples()),1,{chats:20000,nodes:0,chars:0}),/big/);
});
test("hidden, non-conversation, tool and non-text nodes never leak into text",()=>{
  const o={mapping:{u:msg(null,"user","shown"),h:msg("u","assistant","hidden"),
    s:msg("h","system","secret"),t:msg("s","tool","raw tool"),a:msg("t","assistant","to tool"),
    f:msg("a","assistant","summary"),end:msg("f","assistant","final")},current_node:"end"};
  o.mapping.h.message.metadata={is_visually_hidden_from_conversation:true};
  o.mapping.a.message.recipient="calculator";
  o.mapping.f.message.content.content_type="reasoning";
  const record=read(o),txt=transcript(record,0,"txt");
  assert.match(txt,/shown/);
  assert.match(txt,/final/);
  assert.doesNotMatch(txt,/secret|hidden|raw tool|to tool|summary/);
  assert.equal(matching(record,"secret"),null);
});
test("attachment objects are counted but not exposed",()=>{
  const c=msg(null,"user","visible");
  c.message.content.content_type="multimodal_text";
  c.message.content.parts.push({asset_pointer:"private-object"});
  const record=read({title:"Private title",mapping:{c},current_node:"c"});
  const md=transcript(record,0,"md");
  assert.doesNotMatch(md,/private/i);
  assert.match(md,/1 non-text parts omitted/);
  assert.match(transcript(record,0,"txt",true),/Private title/);
});
test("missing current node falls back visibly, broken paths are marked",()=>{
  const r=read({current_node:"missing",mapping:{x:msg("oops","user","Hello")}});
  assert.equal(r.selected,null);
  assert.ok(trace(r,"x").incomplete);
  assert.match(transcript(r,0,"md"),/Warning/);
  assert.throws(()=>transcript(r,-1,"md"),/invalidBranch/);
});
test("cycles never loop or duplicate the path",()=>{
  const record=read({mapping:{a:msg("b","user","one"), b:msg("a","assistant","two")},current_node:"a"});
  const p=trace(record,record.tips[0]);
  assert.equal(p.incomplete,true);assert.equal(p.rows.length,2);
});
test("invisible leaves that end at the same visible turn do not duplicate it",()=>{
  const r=read({mapping:{u:msg(null,"user","main"),a:msg("u","tool","x"),b:msg("u","tool","y")},current_node:"b"});
  assert.equal(r.tips.length,1);
  assert.equal(r.selected,"u");
});
test("literal Markdown uses a longer fence than any message",()=>{
  const content="\x60\x60\x60\x60\n![no](https://example.org)\n<unsafe>";
  assert.equal(fence(content).split("\n")[0],"\x60".repeat(5)+"text");
  assert.ok(transcript(read(examples()[2]),0,"md").includes("\x60".repeat(4)+"text"));
});
test("unusual JSON keys are ordinary graph IDs",()=>{
  const mapping=Object.fromEntries([["__proto__",msg(null,"user","hello")],["constructor",msg("__proto__","assistant","world")]]);
  const r=read({mapping,current_node:"constructor"});
  assert.equal(trace(r,r.tips[0]).rows.length,2);
});
test("long reverse-ordered histories have no recursion limit dependency",()=>{
  const mapping={};
  for(let k=11999;k>=0;k--)mapping["n"+k]=msg(k?"n"+(k-1):null,k%2?"user":"assistant","m"+k);
  const r=read({mapping,current_node:"n11999"});
  assert.equal(trace(r,r.selected).rows.length,12000);
});
test("all paths in 100 deterministic trees match an independent parent walk",()=>{
  let seed=52;
  const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
  for(let k=0;k<100;k++){
    const mapping={};
    for(let j=0;j<32;j++)mapping["m"+j]=msg(j?"m"+rand(j):null,"user","Msg "+j);
    const r=read({mapping,current_node:"m31"});
    for(const end of r.tips) {
      const expected=[];
      for(let id=end;id;id=mapping[id].parent)expected.unshift(id);
      assert.deepEqual(Array.from(trace(r,end).rows,m=>m.id),expected);
    }
    for(const key of Object.keys(mapping)){
      const branch=findBranch(r,key);
      assert.ok(branch>=0);
      assert.ok(trace(r,r.tips[branch]).rows.some(m=>m.id===key));
    }
  }
});

test("side-by-side view starts at the first distinct visible node, even for equal text",()=>{
  const doc=read({mapping:{q:msg(null,"user","Q"),a:msg("q","assistant","same"),
    b:msg("q","assistant","same"),c:msg("a","tool","hidden"),d:msg("c","assistant","more")},current_node:"d"});
  const left=trace(doc,"d").rows,right=trace(doc,"b").rows;
  const view=splitPaths(left,right);
  assert.equal(view.shared,1);
  assert.equal(view.last.body,"Q");
  assert.deepEqual(Array.from(view.left,r=>r.id),["a","d"]);
  assert.deepEqual(Array.from(view.right,r=>r.id),["b"]);
  assert.equal(left.length,3);
  assert.equal(right.length,2);
});
test("one path can stop at the fork or have no ancestor in common",()=>{
  const s=[{id:"start"}],a=[...s,{id:"A"}],b=[{id:"else"}];
  assert.equal(splitPaths(s,a).left.length,0);
  assert.equal(splitPaths(a,s).right.length,0);
  assert.equal(splitPaths(a,b).last,null);
  assert.equal(splitPaths(a,b).shared,0);
});
test("reference navigation skips the export path and stops at both ends",()=>{
  assert.throws(()=>adjacentReference(3,2,1,0),/invalidBranch/);
  for(let count=2;count<100;count++){
    for(let primary=0;primary<count;primary++){
      const choices=Array.from({length:count},(_,i)=>i).filter(i=>i!==primary);
      for(let i=0;i<choices.length;i++){
        assert.equal(adjacentReference(count,primary,choices[i],1),choices[i+1]??null);
        assert.equal(adjacentReference(count,primary,choices[i],-1),choices[i-1]??null);
      }
    }
  }
});
test("comparing 250 generated path pairs preserves each full export path",()=>{
  for(let n=0;n<250;n++){
    const common=Array.from({length:n%37},(_,i)=>({id:"c"+i}));
    const left=[...common,...Array.from({length:n%11},(_,i)=>({id:"a"+i}))];
    const right=[...common,...Array.from({length:n%19},(_,i)=>({id:"b"+i}))];
    const view=splitPaths(left,right);
    assert.equal(view.shared,common.length);
    assert.deepEqual([...common,...view.left],left);
    assert.deepEqual([...common,...view.right],right);
  }
});
// Exercise the exact ZIP code included in the single HTML document.
// Node versions without a raw Deflate stream use the equivalent built-in adapter.
const {Blob}=require("node:buffer");
const {ReadableStream}=require("node:stream/web");
const {Duplex}=require("node:stream");
const {createInflateRaw}=require("node:zlib");
const archiveSource=html.split('<script id="zip">')[1].split('</script>')[0];
class RawStream {
  constructor(kind){
    assert.equal(kind,"deflate-raw");
    return Duplex.toWeb(createInflateRaw());
  }
}
const zip=vm.runInNewContext(core+"\n"+archiveSource+"\n;ChatArchive",{
  TextDecoder,TextEncoder,Blob,Uint8Array,DecompressionStream:RawStream,setTimeout
});
const sample=Buffer.from(html.split('id="sampleZip">')[1].split("</script>")[0],"base64");
function storeZip(entries,{comment="",offset=0,wide=false}={}){
  const data=[],directory=[];
  let p=offset,n=0;
  for(const [name,text] of entries){
    let crc=0xffffffff;
    const label=Buffer.from(name),raw=Buffer.from(text);
    for(const byte of raw){
      crc^=byte;
      for(let k=0;k<8;k++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1;
    }
    const h=Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50);h.writeUInt16LE(wide?45:20,4);
    h.writeUInt32LE((crc^0xffffffff)>>>0,14);
    h.writeUInt32LE(raw.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(label.length,26);
    const d=Buffer.alloc(46),extra=Buffer.alloc(wide?12:0);
    d.writeUInt32LE(0x02014b50);h.copy(d,6,4,30);
    d.writeUInt32LE(wide?0xffffffff:p,42);d.writeUInt16LE(extra.length,30);
    if(wide){extra.writeUInt16LE(1);extra.writeUInt16LE(8,2);extra.writeBigUInt64LE(BigInt(p),4);}
    data.push(h,label,raw);directory.push(d,label,extra);
    p+=h.length+label.length+raw.length;n+=d.length+label.length+extra.length;
  }
  const tail=Buffer.alloc(22);
  tail.writeUInt32LE(0x06054b50);
  tail.writeUInt16LE(wide?65535:entries.length,8);tail.writeUInt16LE(wide?65535:entries.length,10);
  tail.writeUInt32LE(n,12);tail.writeUInt32LE(wide?0xffffffff:p,16);
  tail.writeUInt16LE(Buffer.byteLength(comment),20);
  if(wide){
    const end=Buffer.alloc(56),locator=Buffer.alloc(20);
    end.writeUInt32LE(0x06064b50);end.writeUInt32LE(44,4);
    end.writeUInt32LE(entries.length,24);end.writeUInt32LE(entries.length,32);
    end.writeUInt32LE(n,40);end.writeBigUInt64LE(BigInt(p),48);
    locator.writeUInt32LE(0x07064b50);locator.writeBigUInt64LE(BigInt(p+n),8);locator.writeUInt32LE(1,16);
    directory.push(end,locator);
  }
  return Buffer.concat([...data,...directory,tail,Buffer.from(comment)]);
}
const one=JSON.stringify([examples()[0]]);
const asText=t=>zip.loose([new Blob([t])]);
test("downloadable archive matches all three examples and skips unrelated entries",async()=>{
  assert.deepEqual(sample,fs.readFileSync(path.join(__dirname,"examples","branch-reader-example.zip")));
  const bundle=await zip.inspect(new Blob([sample]));
  assert.equal(bundle.other,1);
  assert.deepEqual(Array.from(bundle.files,f=>f.name),["conversations-000.json","conversations-001.json"]);
  const result=await zip.collect(bundle.files);
  const plain=parsePart(JSON.stringify(examples()));
  assert.deepEqual(Array.from(result.records,r=>r.title),Array.from(plain.records,r=>r.title));
  const found=await zip.collect(bundle.files,"Lantern Bay");
  assert.equal(found.scanned,3);assert.equal(found.records.length,1);
  const record=found.records[0];
  const branch=findBranch(record,matching(record,"Lantern Bay").hit);
  assert.equal(branch,1);
  assert.equal(transcript(record,branch,"md"),transcript(plain.records[0],branch,"md"));
});
test("only selected ZIP member bytes are requested, numeric parts sort correctly and source positions survive",async()=>{
  const skip="MUST_NOT_READ";
  const data=storeZip([["image.bin",skip],["bundle/conversations-10.json",one],
    ["bundle/conversations-2.json",skip],["bundle/user.json",skip]]);
  const spans=[];
  const file={size:data.length,slice:(a,b)=>{
    spans.push([a,b]);return new Blob([data.subarray(a,b)]);
  }};
  const bundle=await zip.inspect(file);
  assert.equal(bundle.files[0].name,"conversations-2.json");
  const result=await zip.collect([bundle.files[1]]);
  assert.equal(result.records[0].source,2);
  let i=data.indexOf(skip);
  while(i>=0){
    assert.ok(spans.every(([a,b])=>b<=i || a>=i+skip.length));
    i=data.indexOf(skip,i+1);
  }
});
test("ZIP comments and ZIP64 offsets above four GiB work without a full-file read",async()=>{
  for(const wide of [false,true]){
    const offset=wide?5*1024**3:0;
    const raw=storeZip([["conversations.json",one]],{comment:"stored ✓",wide,offset});
    const file={size:raw.length+offset,slice:(start,stop)=>{
      assert.ok(stop-start<=65557);
      const leading=Math.max(0,offset-start);
      return new Blob([Buffer.alloc(leading),raw.subarray(Math.max(0,start-offset),stop-offset)]);
    }};
    const bundle=await zip.inspect(file);
    const result=await zip.collect(bundle.files,"coast");
    assert.equal(result.records[0].number,1);
  }
});
test("no false matches for unrelated JSON, duplicate names or mixed exports",async()=>{
  const inspect=names=>zip.inspect(new Blob([storeZip(names.map(k=>[k,one]))]));
  await assert.rejects(inspect(["messages.json","user.json","conversations.json.txt","__MACOSX/conversations.json"]),/zipEmpty/);
  await assert.rejects(inspect(["conversations.json","CONVERSATIONS.JSON"]),/zipMany/);
  await assert.rejects(inspect(["a/conversations-001.json","b/conversations-002.json"]),/zipMany/);
  assert.equal((await inspect(["folder/conversations_02.json"])).files.length,1);
});
test("truncation, inconsistent directory lengths and corrupt selected bytes cannot become an import",async()=>{
  const data=storeZip([["conversations.json",one]]);
  await assert.rejects(zip.inspect(new Blob([data.subarray(0,-1)])),/zipBad/);
  const bad=Buffer.from(data);bad[bad.indexOf("Lantern Bay")]=74;
  await assert.rejects(zip.collect((await zip.inspect(new Blob([bad]))).files),/zipBad/);
  const entry=asText(one)[0];
  await assert.rejects(zip.collect([{...entry,size:entry.size-1}]),/zipBad/);
  await assert.rejects(zip.collect([{...entry,size:entry.size+1}]),/zipBad/);
});
test("selected size limits and cancellation apply before committing any result",async()=>{
  assert.equal(zip.choice([],"").error,"zipPick");
  assert.equal(zip.choice([{size:64*1024*1024}],"").error,"");
  assert.equal(zip.choice([{size:64*1024*1024+1}],"  ").error,"zipFilter");
  assert.equal(zip.choice([{size:512*1024*1024}],"some").error,"");
  assert.equal(zip.choice([{size:512*1024*1024+1}],"some").error,"zipLimit");
  assert.equal(zip.choice(Array(65).fill({size:1}),"some").error,"zipLimit");
  await assert.rejects(zip.collect(asText(one),"",()=>{},()=>false),/zipCanceled/);
  await assert.rejects(zip.collect(asText(one),"no_such_string"),/zipNone/);
});

test("filtered imports preserve Unicode, branch matches, original record numbers and rejected rows across byte splits",async()=>{
  const doc={title:"Winter",current_node:"now",mapping:{
    parent:msg(null,"user","q"),
    now:msg("parent","assistant","ordinary"),
    other:msg("parent","assistant",'braces },] quoted "🪷" slash \\ / 雪山 ❄'),
    skip:msg("other","tool","private tool response")}};
  const content="\ufeff\n "+JSON.stringify([null,examples()[1],doc,doc],null,1)+" \n";
  const bytes=Buffer.from(content);
  for(const width of [1,2,3,9,11,17,29,101,1024,5000]){
    const entry={size:bytes.length,source:31,stream:()=>new ReadableStream({
      start(controller){
        for(let i=0;i<bytes.length;i+=width)controller.enqueue(bytes.subarray(i,i+width));
        controller.close();
      }
    })};
    const seen=[];
    const result=await zip.collect([entry]," 雪山 ❄ ",p=>seen.push(p));
    assert.deepEqual(Array.from(result.records,r=>[r.number,r.source]),[[3,31],[4,31]]);
    assert.equal(result.scanned,4);assert.equal(result.rejected,1);
    assert.equal(seen.at(-1).processed,bytes.length);
    assert.equal(seen.at(-1).kept,2);
    const r=result.records[0];
    assert.equal(findBranch(r,matching(r,"🪷").hit),1);
    assert.equal(matching(r,"private tool response"),null);
  }
  for(const obj of [doc,{conversations:[doc]}]){
    const out=await zip.collect(asText(JSON.stringify(obj)),"winter");
    assert.equal(out.records.length,1);
    assert.equal(out.records[0].tips[0],"now");
  }
});
test("an interrupted or malformed filtered stream never returns a partial library",async()=>{
  for(const bad of [one+",[]",one.slice(0,-1),one.replace(/]$/,",]"),"[,"+one.slice(1),"["+one.slice(0,-2)+"]","[]]"]){
    await assert.rejects(zip.collect(asText(bad),"coast"),/invalid/);
  }
  let live=true;
  await assert.rejects(zip.collect(asText(one),"coast",p=>{if(p.processed)live=false;},()=>live),/zipCanceled/);
  const nonUtf=Buffer.concat([Buffer.from(one.slice(0,-1)),Buffer.from([255,93])]);
  await assert.rejects(zip.collect(zip.loose([new Blob([nonUtf])]),"coast"));
});
test("300 generated arrays yield identical JSON at arbitrary string and escape boundaries",()=>{
  let seed=97013;
  function random(max){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%max;}
  const bag=['\n','},{"','\u000b','\\','"}\\\n',' [ ] ','雪山','📦',null,1,false,{},[]];
  for(let round=0;round<300;round++){
    const arr=Array.from({length:random(19)},()=>({body:Array.from({length:random(12)},()=>bag[random(bag.length)])}));
    const raw="  \n"+JSON.stringify(arr,null,random(3))+"   ";
    const found=[],reader=zip.arrayReader(text=>found.push(JSON.parse(text)));
    for(let pos=0;pos<raw.length;){
      const end=pos+1+random(43);
      reader.push(raw.slice(pos,end));
      pos=end;
    }
    reader.finish();
    assert.deepEqual(found,arr);
  }
});

test("validate local fields and signed or unsigned streaming descriptors before decompression",async()=>{
  const data=storeZip([["conversations.json",one]]);
  const directory=data.indexOf(Buffer.from("504b0102","hex"));
  const open=async bytes=>zip.collect((await zip.inspect(new Blob([bytes]))).files);
  for(const offset of [14,18,22]){
    const invalid=Buffer.from(data);
    invalid[offset]^=1;
    await assert.rejects(open(invalid),/zipBad/);
  }
  for(const signature of [true,false]){
    const local=Buffer.from(data.subarray(0,directory));
    const tail=Buffer.from(data.subarray(directory));
    const fields=Buffer.from(local.subarray(14,26));
    const descriptor=signature?Buffer.concat([Buffer.from("504b0708","hex"),fields]):fields;
    local.writeUInt16LE(8,6);local.fill(0,14,26);
    tail.writeUInt16LE(8,8);
    tail.writeUInt32LE(directory+descriptor.length,tail.length-6);
    const archive=Buffer.concat([local,descriptor,tail]);
    assert.equal((await open(archive)).records.length,1);
    for(const offset of [-12,-8,-4]){
      const bad=Buffer.from(archive);bad[directory+descriptor.length+offset]^=1;
      await assert.rejects(open(bad),/zipBad/);
    }
  }
  const badLength=Buffer.from(sample);
  const central=badLength.indexOf(Buffer.from("504b0102","hex"));
  badLength.writeUInt32LE(badLength.readUInt32LE(central+20)+1,central+20);
  await assert.rejects(open(badLength),/zipBad/);
});

const excerpt=(lines,terms="",omit=[])=>prepareExcerpt(
  lines.map((body,i)=>({role:i%2?"assistant":"user",body,id:"HIDDEN-"+i,omitted:10})),1,lines.length,new Set(omit),terms);
test("excerpts carry only selected message text and roles, with no path or archive metadata",()=>{
  const doc=read(examples()[0]),coast=trace(doc,doc.tips[1]).rows;
  const out=prepareExcerpt(coast,2,4,new Set([2]),"Lantern Bay\nSea Cliffs");
  assert.deepEqual(Object.keys(out),["messages","hits"]);
  assert.deepEqual(Array.from(out.hits),[1,1]);
  assert.equal(out.messages.length,2);
  for(const message of out.messages)assert.deepEqual(Object.keys(message),["role","body"]);
  for(const format of ["html","md"])for(const zh of [false,true]){
    const file=excerptFile(out,zh,format);
    assert.match(file,/short headline/);assert.match(file,/Harbor/);
    assert.doesNotMatch(file,/Lantern|Cliffs|route-|mountains|Pine Valley|Designing|platform|first-time|option|Path 2|omitted/);
    assert.equal(file.split("⟦…⟧").length-1,2);
  }
  assert.equal(coast[3].body.includes("Lantern Bay"),true);
});
test("matching uses literal case-sensitive lines, covering overlaps and touching runs",()=>{
  const doc=excerpt(["ababa xYz xyz ABCD 香蕉🍑桃子","a*b a.b {x} <[ok]> (hello)","ab","ab"],
    " aba \r\nbab\nxyz\nxyz\nAB\nBC\nCD\n香蕉🍑\n🍑桃子\na.b\n\n{.*}\n<[ok]>\nabab");
  assert.deepEqual(Array.from(doc.hits),[2,1,1,1,1,1,1,1,1,1,0,1,1]);
  assert.deepEqual(Array.from(doc.messages,m=>m.body),["⟦…⟧ xYz ⟦…⟧ ⟦…⟧ ⟦…⟧","a*b ⟦…⟧ {x} ⟦…⟧ (hello)","ab","ab"]);
  assert.equal(excerpt(["foobar"],"foo\n⟦…⟧bar").messages[0].body,"⟦…⟧bar");
});
test("active markup stays plain text in an independent HTML file and in fenced Markdown",()=>{
  const body='</div><img src=x onerror="bad()">\n</style><script>bad()</script>\n&copy; \n'+"\x60".repeat(6)+"\n![pic](https://example.test)\n你好";
  const doc=excerpt([body]);
  const html=excerptFile(doc,false,"html");
  assert.doesNotMatch(html,/<(script|img|a |link |iframe|object|form|base)\b/i);
  assert.match(html,/default-src 'none'/);
  assert.match(html,/&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.match(html,/&amp;copy;/);
  const md=excerptFile(doc,true,"md");
  assert.equal(md,"# 对话摘录\n\n## 用户\n\n"+"\x60".repeat(7)+"text\n"+body+"\n"+"\x60".repeat(7)+"\n");
  assert.throws(()=>excerptFile(doc,false,"xml"),/clipFormat/);
});
test("invalid ranges, no visible text and unsupported controls fail closed",()=>{
  const rows=[{body:"one",role:"user"},{body:"two",role:"assistant"}];
  for(const [a,b] of [[0,2],[-1,1],[1,3],[2,1],[1.5,2],[NaN,2],[1,Infinity],["1",1]])
    assert.throws(()=>prepareExcerpt(rows,a,b,new Set(),""),/clipRange/);
  assert.throws(()=>excerpt(["one","two"],"",[1,2]),/clipEmpty/);
  assert.throws(()=>excerpt([" \n\t "]),/clipEmpty/);
  assert.equal(excerpt(["  ","two"]).messages[0].body,"two");
  for(const issue of ["\u202E","\u2067","\ud800","\u0000","\u001b"]){
    assert.throws(()=>excerpt(["A"+issue]),/clipControl/);
    assert.throws(()=>excerpt(["A"],"test"+issue+"end"),/clipControl/);
    assert.equal(excerpt(["A"+issue,"ok"],"",[1]).messages[0].body,"ok");
  }
  assert.equal(excerpt(["עברית 👨‍👧"]).messages[0].body,"עברית 👨‍👧");
});
test("bounds protect the preview and handle dense overlapping input",()=>{
  assert.equal(excerpt(Array(40).fill("a")).messages.length,40);
  assert.throws(()=>excerpt(Array(41).fill("a")),/clipMany/);
  assert.throws(()=>excerpt(["a".repeat(100001)]),/clipLong/);
  for(const t of ["x".repeat(257),"x\n".repeat(33)," ".repeat(8257)])assert.throws(()=>excerpt(["x"],t),/clipTerms/);
  const dense=excerpt(["a".repeat(100000)],Array(32).fill("a".repeat(256)).join("\n"));
  assert.ok(dense.hits.every(n=>n===99745));
  assert.equal(dense.messages[0].body,"⟦…⟧");
});
test("750 generated selections agree with a naive per-character oracle",()=>{
  let seed=2452133;
  const choose=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>4)%n;
  const word=n=>Array.from({length:n},()=>"abbc*?a水"[choose(8)]).join("");
  for(let turn=0;turn<750;turn++){
    const lines=Array.from({length:2+choose(6)},()=>word(1+choose(130)));
    const skip=lines.flatMap((_,i)=>i&&choose(3)===0?[i+1]:[]);
    const terms=Array.from({length:choose(15)},()=>word(1+choose(5)));
    const expected=[],counts=terms.map(()=>0);
    lines.forEach((text,i)=>{
      if(skip.includes(i+1))return;
      const mark=Array(text.length).fill(false);
      for(let j=0;j<text.length;j++)terms.forEach((value,k)=>{
        if(text.startsWith(value,j)){counts[k]++;mark.fill(true,j,j+value.length);}
      });
      expected.push([...text].map((c,j)=>mark[j]?(mark[j-1]?"":"⟦…⟧"):c).join(""));
    });
    const doc=excerpt(lines,terms.join("\n"),skip);
    assert.deepEqual(Array.from(doc.hits),counts);
    assert.deepEqual(Array.from(doc.messages,m=>m.body),expected);
  }
});

const triangleExample=vm.runInNewContext(core+";triangleExample");

const clues=vm.runInNewContext(core+"\n;CluePaths");
const terms=v=>clues.phrases(v);
const check=(record,text)=>clues.inspect(record,terms(text),true);
test("clue search distinguishes two remembered stops in different answers from a short shared thread",()=>{
  const doc=read(examples()[0]);
  const split=check(doc,"Pine Valley\nLantern Bay");
  assert.equal(split.kind,"split");
  assert.equal(split.max,1);assert.equal(split.cover.length,2);
  assert.deepEqual(Array.from(split.cover,p=>[p.branch,p.mask]),[[0,1],[1,2]]);
  assert.equal(split.blocked,3);
  const same=check(doc,"u: itinerary\na: Lantern Bay");
  assert.equal(same.kind,"together");assert.equal(same.count,1);
  assert.deepEqual([same.best.branch,same.best.first,same.best.last],[1,3,4]);
  assert.deepEqual(Array.from(same.best.positions),[3,4]);
  assert.equal(check(doc,"U: itinerary\nu: Lantern Bay"),null);
  assert.equal(check(doc,"Designing\nLantern Bay"),null);
  const joined=check(doc,"coastal stops\nLantern Bay");
  assert.equal(joined.best.last,joined.best.first);
  for(const text of ["","only","a: \nU:a","1\n2\n3\n4\n5\n6\n7\n8\n9","ok\n"+"x".repeat(201),"foo\nFOO"," a: Hi\nA: hi"])
    assert.throws(()=>terms(text),/clue/);
  const phrase=terms("*: a: b\nu: 细雨\nA: 细雨");
  assert.equal(phrase[0].folded,"a: b");assert.equal(phrase[1].role,"user");
});
test("clues ignore hidden messages, do not glue conversations, and decline damaged ancestry",()=>{
  const hidden=msg("root","assistant","canyon");hidden.message.metadata={is_visually_hidden_from_conversation:true};
  const bot=msg("hidden","assistant","peaks");bot.message.recipient="browser";
  const r=read({title:"Pine Valley",mapping:{root:msg(null,"user","notes"),hidden,bot,
    last:msg("bot","assistant","Jade!")}});
  for(const clue of ["Peaks","canyon","pine valley","notES\ncanyon"])
    assert.equal(check(r,clue+"\nJade"),null);
  const match=check(r,"notes\nJADE!");
  assert.deepEqual([match.best.first,match.best.last],[1,2]);
  for(const parent of ["missing","child"]){
    const malformed=read({current_node:"child",mapping:{start:msg(parent,"user","words"),
      child:msg("start","assistant","reply")}});
    assert.equal(check(malformed,"words\nreply").kind,"broken");
  }
  const repeated=read({mapping:{a:msg(null,"assistant","first"),b:msg("a","assistant","second first"),
    c:msg("b","assistant","second"),d:msg("c","user","first second")},current_node:"b"});
  const out=check(repeated,"second\nfirst");
  assert.equal(out.count,2);assert.equal(out.best.branch,0);
  assert.deepEqual([out.best.first,out.best.last],[2,2]);
});
test("all pairs can occur together yet no path contains the three clues",()=>{
  const fixture=fs.readFileSync(path.join(__dirname,"examples/three-branches.json"),"utf8");
  assert.deepEqual(JSON.parse(fixture),JSON.parse(JSON.stringify([triangleExample()])));
  const result=check(parsePart(fixture).records[0],"Lighthouse\nBookshop\nWindmill");
  assert.equal(result.kind,"split");assert.equal(result.max,2);
  assert.equal(result.cover.length,2);assert.equal(result.blocked,7);
  assert.deepEqual(Array.from(result.witnesses,w=>w.path.mask),[6,5,3]);
  const mapping={};
  for(let i=0;i<8;i++)mapping[i]=msg(null,"assistant","CH"+i);
  const many=check(read({mapping}),Object.keys(mapping).map(i=>"CH"+i).join("\n"));
  assert.equal(many.cover.length,8);
  assert.equal(many.max,1);assert.equal(clues.bits(many.blocked),2);
});
test("900 random parent forests agree with enumerating paths, windows, covers, and all clue subsets",()=>{
  let seed=432432,complete=0,apart=0,none=0;
  const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
  for(let round=0;round<900;round++){
    const k=2+rand(6),n=2+rand(14),tokens=Array.from({length:k},(_,i)=>"["+i+"]");
    const qs=tokens.map(t=>["","u:","a:","",""][rand(5)]+t).join("\n");
    const pieces=[];
    for(let i=0;i<n;i++){
      const parent=i&&rand(9)?"n"+rand(i):null;
      const content=tokens.filter(()=>!rand(4)).join(" ")||"—";
      pieces.push(["n"+i,msg(parent,rand(14)?rand(2)?"user":"assistant":"tool",content)]);
    }
    // Reverse insertion order and set sometimes-internal active endpoints.
    const r=read({mapping:Object.fromEntries(pieces.reverse()),current_node:"n"+rand(n)});
    if(!r)continue;
    const needle=terms(qs),full=(1<<k)-1;
    const matrix=r.tips.map(tip=>trace(r,tip).rows.map(row=>
      needle.reduce((m,q,j)=>m|((!q.role||row.role===q.role)&&row.body.includes(tokens[j])?1<<j:0),0)));
    const masks=matrix.map(items=>items.reduce((a,b)=>a|b,0));
    const result=clues.inspect(r,needle,true),fast=clues.inspect(r,needle);
    assert.equal(fast?.kind,result?.kind);
    if(masks.reduce((a,b)=>a|b,0)!==full){assert.equal(result,null);none++;continue;}
    if(masks.includes(full)){
      complete++;
      assert.equal(result.kind,"together");
      assert.equal(result.count,masks.filter(m=>m===full).length);
      const found=[];
      for(let j=0;j<matrix.length;j++)for(let lo=0;lo<matrix[j].length;lo++){
        let mask=0;
        for(let hi=lo;hi<matrix[j].length;hi++){
          mask|=matrix[j][hi];
          if(mask===full)found.push([hi-lo,hi+1,j,lo+1]);
        }
      }
      const best=found.sort((x,y)=>x[0]-y[0]||x[1]-y[1]||x[2]-y[2])[0];
      const b=result.best;
      assert.deepEqual([b.last-b.first,b.last,b.branch,b.first],best);
      for(let i=0;i<k;i++){
        const p=b.positions[i];assert.ok(b.first<=p&&p<=b.last);
        assert.ok(matrix[b.branch][p-1]&(1<<i));
      }
      continue;
    }
    apart++;
    assert.equal(result.kind,"split");
    let min=masks.length;
    for(let subset=1;subset<2**masks.length;subset++){
      let covered=0,count=0;
      for(let i=0;i<masks.length;i++)if(subset&(1<<i)){covered|=masks[i];count++;}
      if(covered===full)min=Math.min(min,count);
    }
    assert.equal(result.cover.length,min);
    assert.equal(result.cover.reduce((all,p)=>all|masks[p.branch],0),full);
    let size=k;
    for(let subset=1;subset<=full;subset++){
      if(masks.every(m=>(m&subset)!==subset))
        size=Math.min(size,subset.toString(2).replaceAll("0","").length);
    }
    assert.equal(result.witnesses.length,size);
    assert.equal(clues.bits(result.blocked),size);
    assert.ok(masks.every(m=>(m&result.blocked)!==result.blocked));
    for(const w of result.witnesses)
      assert.equal(masks[w.path.branch]&result.blocked,result.blocked^(1<<w.omit));
  }
  assert.ok(complete>40&&apart>24&&none>100,JSON.stringify({complete,apart,none}));
});
test("a 12,000-message common prefix with 12,000 alternatives is visited once",()=>{
  const count=12000,map={};
  for(let i=count-1;i>=0;i--) {
    map["b"+i]=msg("q"+(count-1),"assistant","coast");
    map["q"+i]=msg(i?"q"+(i-1):null,"user",i===0?"tides":"continue");
  }
  const doc=read({mapping:map,current_node:"b0"});
  let accesses=0;
  const get=doc.nodes.get.bind(doc.nodes);
  doc.nodes.get=key=>{accesses++;return get(key);};
  const result=check(doc,"coast\ntides");
  assert.equal(result.count,count);
  assert.deepEqual([result.best.branch,result.best.first,result.best.last],[0,1,count+1]);
  assert.ok(accesses<5*doc.nodes.size,"each shared prefix should be cached");
});

test("clue filters stream both ZIP parts, distinguish split paths, and skip malformed conversations",async()=>{
  const files=(await zip.inspect(new Blob([sample]))).files;
  const both="Pine Valley\nLantern Bay",together="u: itinerary\na: Lantern Bay";
  const any=await zip.collect(files,both,undefined,undefined,"any");
  assert.equal(any.scanned,3);
  assert.equal(any.records.length,1);
  assert.equal(any.records[0].number,1);
  const only=await zip.collect(files,together,undefined,undefined,"together");
  assert.equal(only.records.length,1);
  assert.equal(check(only.records[0],together).best.branch,1);
  await assert.rejects(zip.collect(files,both,undefined,undefined,"together"),/scanEmpty/);
  await assert.rejects(zip.collect(files,"one",undefined,undefined,"any"),/clueCount/);
  await assert.rejects(zip.collect(files,together,undefined,()=>false,"any"),/zipCanceled/);
  assert.equal(zip.choice(files,both,"unknown").error,"clueCount");
  const issue={mapping:{z:msg("absent","assistant","a problem")}};
  for(const wrap of [conversations=>conversations,conversations=>({conversations})]){
    const filtered=await zip.collect(asText(JSON.stringify(wrap([issue,...examples()]))),both,undefined,undefined,"any");
    assert.equal(filtered.broken,1);
    assert.equal(filtered.records.length,1);assert.equal(filtered.records[0].number,2);
  }
  const cross=asText(JSON.stringify(examples()));
  await assert.rejects(zip.collect(cross,"自行车\nLantern Bay",undefined,undefined,"any"),/scanEmpty/);
  const data=Buffer.from(JSON.stringify([{mapping:{q:msg(null,"user","🌊 月光"),
    a:msg("q","assistant","船票"),b:msg("q","assistant","depart")}}]));
  for(const width of [1,2,3,11,25,600]){
    const entry={source:1,size:data.length,stream:()=>new ReadableStream({start(c){
      for(let i=0;i<data.length;i+=width)c.enqueue(data.subarray(i,i+width));
      c.close();
    }})};
    const result=await zip.collect([entry],"u:🌊\na:船票",undefined,undefined,"together");
    assert.equal(result.records.length,1);
    assert.deepEqual(Array.from(check(result.records[0],"u:🌊\na:船票").best.positions),[1,2]);
  }
});
test("visible highlight offsets account for expanding lowercase Unicode",()=>{
  const locate=vm.runInNewContext(core+";literalRange");
  const text="İzmir 🌊 İ Lighthouse 月光";
  for(const word of ["🌊","月光","İ","Lighthouse"]){
    const [a,b]=locate(text,word.toLowerCase());
    assert.equal(text.slice(a,b),word);
  }
  assert.equal(locate(text,"elsewhere"),null);
});

test("standalone CSP permits only the three exact reader scripts across LF or CRLF checkouts",()=>{
  const pin=require("./pin.cjs");
  assert.equal(pin(html),html);
  const lf=html.replace(/\r\n/g,"\n");
  assert.equal(pin(lf.replaceAll("\n","\r\n")).replaceAll("\r\n","\n"),lf);
  assert.match(html,/script-src (?:'sha256-[a-zA-Z0-9+/]{43}='\s?){3};/);
  assert.ok(!html.includes("script-src 'unsafe-inline'"));
  const changed=html.replace("function parsePart(","function  parsePart(");
  assert.notEqual(pin(changed),changed);
  assert.throws(()=>pin(html+"<script></script>"));
});

const spellings=(lines,terms,omit=[])=>reviewMasks(
  lines.map((body,i)=>({role:i%2?"assistant":"user",body,id:"DO_NOT_INCLUDE",title:"OMIT"})),
  1,lines.length,new Set(omit),terms);

test("four spellings across two messages keep one exact and three hidden variants separate",()=>{
  const rows=["Meet at Lantern Bay","ＬＡＮＴＥＲＮ　ＢＡＹ / Lantern\nBay / Lan\u200btern Bay. Gate 7."];
  const plan=spellings(rows,"Lantern Bay");
  assert.deepEqual(plan.exact,excerpt(rows,"Lantern Bay"));
  assert.equal(plan.exact.messages[1].body,rows[1]);
  assert.equal(plan.additional,3);
  assert.deepEqual([...plan.positions],[2]);
  assert.equal(plan.more.messages[1].body,"⟦…⟧ / ⟦…⟧ / ⟦…⟧. Gate 7.");
  for(const zh of [true,false])for(const format of ["md","html"]){
    const file=excerptFile(plan.more,zh,format);
    assert.doesNotMatch(file,/Lan|Bay|Ｌ|DO_NOT_INCLUDE|OMIT|positions|additional/);
    assert.match(file,/Gate 7/);
  }
});
test("compatibility forms, combining marks and emoji mask whole source clusters",()=>{
  const plan=spellings(["🪶 CAFE\u0301 · ﬃ · STRAẞE · 苏州\t  \n南 · ς · ①!"],"Café\nffi\nstrasse\n苏州 南\nΣ\n1");
  assert.equal(plan.more.messages[0].body,"🪶 ⟦…⟧ · ⟦…⟧ · ⟦…⟧ · ⟦…⟧ · ⟦…⟧ · ⟦…⟧!");
  assert.equal(plan.additional,6);
  assert.equal(spellings(["I like Café."],"Cafe").more,null);
  assert.equal(spellings(["family 👩‍🔬, 👩"],"👩").more.messages[0].body,"family ⟦…⟧, ⟦…⟧");
  assert.equal(spellings(["Ⅳ and Ⅳ"],"i").more.messages[0].body,"⟦…⟧ and ⟦…⟧");
});
test("literal and broader matches are unioned on the original, never a replacement token",()=>{
  const plan=spellings(["FooBaz · ABCD · ABC · BAZ · New\u2060ton · cc"],"Baz\nfoobaz\nAB\nbcD\nBAZ\nNewton\nc\n⟦…⟧Baz");
  assert.equal(plan.exact.messages[0].body,"Foo⟦…⟧ · ⟦…⟧CD · ⟦…⟧C · ⟦…⟧ · New\u2060ton · ⟦…⟧");
  assert.equal(plan.more.messages[0].body,"⟦…⟧ · ⟦…⟧ · ⟦…⟧ · ⟦…⟧ · ⟦…⟧ · ⟦…⟧");
  assert.equal(spellings(["ab"],"a\n⟦…⟧B").more,null);
  assert.equal(spellings(["a a"],"\u200b").more,null);
  assert.equal(spellings(["Áa\u0301"],"a").more,null);
});
test("ignore omitted rows, never bridge messages, never bypass the excerpt limits",()=>{
  const rows=["Lantern","Bay","LANTERN BAY","lantern bay","\t"];
  const plan=spellings(rows,"Lantern Bay",[3]);
  assert.deepEqual([...plan.positions],[4]);
  assert.deepEqual(Array.from(plan.more.messages,m=>m.body),["Lantern","Bay","⟦…⟧"]);
  assert.equal(spellings(rows,"Lantern Bay",[3,4]).more,null);
  assert.equal(spellings(rows,"").more,null);
  assert.throws(()=>spellings(["x\u202e"],"x"),/clipControl/);
  assert.throws(()=>spellings(["a".repeat(100001)],"a"),/clipLong/);
  assert.throws(()=>spellings(["a"],"x\n".repeat(33)),/clipTerms/);
});
test("cluster boundaries across windows, fallback and very long compatible forms",()=>{
  const check=(before,term,fragment)=>{
    const prefix="X".repeat(before),suffix="🥭".repeat(20);
    const plan=spellings([prefix+fragment+suffix],term);
    assert.equal(plan.more.messages[0].body,prefix+"⟦…⟧"+suffix);
  };
  for(let start=2043;start<=2049;start++){
    check(start,"é","E\u0301");
    check(start,"🪐A","🪐a");
    check(start,"👩","👩‍🔬");
  }
  const unavailable=vm.runInNewContext(core+";reviewMasks",{Intl:{}});
  assert.equal(unavailable([{role:"user",body:"𝒜bc"}],1,1,new Set(),"abc").unavailable,true);
  const huge=spellings(["\ufdfa".repeat(24000)],"x");
  assert.equal(huge.unavailable,true);
  assert.equal(huge.more,null);
  assert.equal(huge.exact.messages[0].body,"\ufdfa".repeat(24000));
});
test("a thousand selections agree with a per-character oracle on ASCII and full-width letters",()=>{
  let seed=2701;
  function pick(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;}
  const word=n=>Array.from({length:n},()=>"abcABCＡＢＣ"[pick(9)]).join("");
  const fold=s=>s.normalize("NFKC").toLowerCase();
  for(let n=0;n<1000;n++){
    const line=word(pick(58)+1),terms=Array.from({length:pick(6)+1},()=>word(pick(4)+1));
    const plan=spellings([line],terms.join("\n"));
    const exact=new Set(),all=new Set();
    for(let i=0;i<line.length;i++)for(const t of terms){
      if(fold(line).startsWith(fold(t),i))for(let j=i;j<i+t.length;j++){
        all.add(j);
        if(line.startsWith(t,i))exact.add(j);
      }
    }
    let body="",extra=0;
    for(let i=0;i<line.length;i++){
      if(!all.has(i))body+=line[i];
      else if(!all.has(i-1))body+="⟦…⟧";
      if(all.has(i)&&!exact.has(i)&&(!all.has(i-1)||exact.has(i-1)))extra++;
    }
    assert.equal(plan.additional,extra);
    assert.equal((plan.more||plan.exact).messages[0].body,body);
  }
});

test("line references use original positions, omit excluded text and stop after six ranges",()=>{
  const plan=spellings(["LANTERN BAY","LANTERN BAY\nwrap Lantern\n Bay.\nLan\u200dtern Bay","lantern bay","a"],"Lantern Bay",[1]);
  assert.deepEqual(Array.from(plan.locations,r=>[r.n,r.from,r.to]),[[2,1,1],[2,2,3],[2,4,4],[3,1,1]]);
  assert.equal(plan.additional,4);
  const many=spellings(["SECRET\n".repeat(20000).slice(0,98000)],"secret");
  assert.equal(many.additional,14000);
  assert.deepEqual(Array.from(many.locations,r=>r.from),[1,2,3,4,5,6]);
  assert.doesNotMatch(JSON.stringify(many.locations),/SECRET/i);
});
