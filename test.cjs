"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
new vm.Script(html.split("<script>")[1].split("</script>")[0]);
const core=html.split('<script id="engine">')[1].split("</script>")[0];
const {parsePart,trace,examples,transcript,matching,findBranch,sharedPrefix,budget,fence,splitPaths,adjacentReference}=vm.runInNewContext(
  core+";({parsePart,trace,examples,transcript,matching,findBranch,sharedPrefix,budget,fence,splitPaths,adjacentReference})"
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
