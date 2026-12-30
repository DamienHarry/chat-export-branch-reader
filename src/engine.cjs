"use strict";
// Node imports
const ClaudeAccount = require("./account.cjs");
// Browser code
const LIMIT = {bytes:64*1024*1024,files:64,chats:20000,nodes:160000,chars:35000000};

function extractMessage(m) {
  if (!m || !["user","assistant"].includes(m.author?.role)) return null;
  if (m.metadata?.is_visually_hidden_from_conversation || (m.recipient && m.recipient!=="all")) return null;
  const content = m.content;
  if (!content || !["text","multimodal_text"].includes(content.content_type)) return null;
  const parts = Array.isArray(content.parts) ? content.parts : [];
  const body = parts.filter(p => typeof p === "string").join("\n").replace(/\r\n?/g,"\n");
  const omitted = parts.reduce((n,p)=>n+Number(typeof p!=="string"),0);
  if (!body.trim() && !omitted) return null;
  return {role:m.author.role, body, omitted};
}

function budget() { return {chats:0,nodes:0,chars:0}; }
function readMapping(c,numbers) {
  const map=c?.mapping;
  if(!map || typeof map!=="object" || Array.isArray(map))return null;
  const keys=Object.keys(map);
  numbers.nodes+=keys.length;
  if (numbers.nodes>LIMIT.nodes)throw Error("big");
  const nodes = new Map(), parents=new Set();
  let bad=0, visible=0;
  for (const key of keys) {
    const n=map[key];
    if(!n || typeof n!=="object" || Array.isArray(n) ||
      (n.parent!=null && typeof n.parent!=="string")) {bad++;continue;}
    const text=extractMessage(n.message);
    if (text) {
      if((numbers.chars+=text.body.length)>LIMIT.chars)throw Error("big");
      visible++;
    }
    nodes.set(key,{id:key,parent:n.parent??null,text});
    if(n.parent!=null)parents.add(n.parent);
  }
  const title=typeof c.title==="string" ? c.title.trim().slice(0,500) : "";
  const date=Number.isFinite(c.update_time)?c.update_time:c.create_time;
  const dateText=typeof date==="number" && date>0 && date<253402300800 ?
    new Date(date*1000).toISOString().slice(0,10) : "";
  return {nodes,parents,visible,title,dateText,bad,tip:c.current_node,provider:"ChatGPT",orderOnly:false};
}
function parsePart(input,source=1,numbers=budget(),observe=null) {
  let data;
  try {data=JSON.parse(input.replace(/^\uFEFF/,""));}
  catch {throw Error("invalid");}
  if (!Array.isArray(data)) {
    if (data?.mapping || ClaudeAccount.shape(data)) data=[data];
    else if(Array.isArray(data?.conversations))data=data.conversations;
    else throw Error("shape");
  }
  numbers.chats+=data.length;
  if (numbers.chats>LIMIT.chats)throw Error("big");
  const records=[]; let rejected=0;
  for(let j=0;j<data.length;j++){
    const c=data[j];
    // An unreadable row can still make an otherwise valid ID ambiguous.
    const slot=observe?.(c,source,j+1);
    const input=ClaudeAccount.shape(c)?ClaudeAccount.index(c,numbers,LIMIT):readMapping(c,numbers);
    if(!input?.visible){rejected++;continue;}
    const {nodes,parents,visible,title,dateText,tip,provider,orderOnly}=input;
    let bad=input.bad;
    if(orderOnly){
      const first=[...nodes.values()].find(n=>n.text).id;
      const record={source,number:j+1,title,dateText,visible,nodes,tips:[first],selected:null,bad,provider,orderOnly};
      if(slot)slot.record=record;
      records.push(record);
      continue;
    }
    // Index the nearest visible ancestor once per node. Do not duplicate a long shared path.
    const nearest=new Map();
    for(const key of nodes.keys()){
      if (nearest.has(key))continue;
      let cur=key, prev=null;
      const todo=[], seen=new Set();
      while(cur!==null && !nearest.has(cur)){
        if(!nodes.has(cur)||seen.has(cur)){bad++;break;}
        seen.add(cur);todo.push(cur);cur=nodes.get(cur).parent;
      }
      if(nearest.has(cur))prev=nearest.get(cur);
      while(todo.length){
        const id=todo.pop(); if(nodes.get(id).text)prev=id;
        nearest.set(id,prev);
      }
    }
    const selected=nearest.get(tip)??null;
    const tips=new Set();
    if(selected!==null)tips.add(selected);
    for(const key of nodes.keys())if(!parents.has(key) && nearest.get(key)!=null)tips.add(nearest.get(key));
    if(!tips.size){rejected++;continue;}
    const record={source,number:j+1,title,dateText,visible,nodes,tips:[...tips],selected,bad,provider,orderOnly};
    if(slot) {
      for (const n of nodes.values()) if (n.text)
        n.previous=n.parent===null?null:nearest.get(n.parent)??null;
      slot.record=record;
    }
    records.push(record);
  }
  return {records,rejected};
}

function trace(record,tip) {
  const rows=[], seen=new Set();
  if(record.orderOnly){
    if(tip!==record.tips[0])throw Error("invalidBranch");
    for(const n of record.nodes.values())if(n.text)rows.push({id:n.id,...n.text});
    return {rows,incomplete:false,omitted:rows.reduce((n,m)=>n+m.omitted,0)};
  }
  let id=tip,incomplete=false;
  while(id!==null) {
    if(seen.has(id)||!record.nodes.has(id)){incomplete=true;break;}
    const n=record.nodes.get(id);seen.add(id);
    if(n.text)rows.push({id,...n.text});
    id=n.parent;
  }
  rows.reverse();
  return {rows,incomplete,omitted:rows.reduce((n,m)=>n+m.omitted,0)};
}
function sharedPrefix(a,b) {
  let k=0;
  while(k<Math.min(a.length,b.length) && a[k].id===b[k].id)k++;
  return k;
}
// Match graph identity, never message text. Identical regenerated replies can be distinct.
function splitPaths(selected,reference) {
  const shared=sharedPrefix(selected,reference);
  return {shared,last:shared ? selected[shared-1] : null,
    left:selected.slice(shared),right:reference.slice(shared)};
}
function adjacentReference(count,selected,reference,step) {
  if(step!==-1&&step!==1)throw Error("invalidBranch");
  const next=reference+step===selected ? reference+2*step : reference+step;
  return next>=0&&next<count ? next : null;
}
function matching(record,phrase) {
  const q=phrase.trim().toLowerCase();
  if(!q || record.title.toLowerCase().includes(q))return {title:true,hit:null};
  for(const v of record.nodes.values()){
    if(v.text?.body.toLowerCase().includes(q))return {title:false,hit:v.id};
  }
  return null;
}
// Index one representative endpoint per matching ancestor in linear time, not a scan of every path.
function findBranch(record,hit) {
  if(hit===null)return 0;
  if(record.orderOnly)return record.nodes.get(hit)?.text?0:-1;
  const seen=new Set();
  for(let idx=0;idx<record.tips.length;idx++){
    let id=record.tips[idx];
    while(id!==null&&!seen.has(id)&&record.nodes.has(id)) {
      if(id===hit)return idx;
      seen.add(id);id=record.nodes.get(id).parent;
    }
  }
  return -1;
}

// A phrase belongs to one visible message. A set of phrases belongs to one
// path only when its last occurrences can all be reached by following parents.
const CluePaths=(()=>{
  const limit=8;
  function phrases(raw){
    if(typeof raw!=="string"||raw.length>1800)throw Error("clueLength");
    const terms=[],seen=new Set();
    for(const row of raw.split(/\r\n?|\n/)){
      const line=row.trim();
      if(!line)continue;
      const m=/^([ua*]):/i.exec(line);
      const role=({u:"user",a:"assistant"})[m?.[1].toLowerCase()]||"";
      const text=line.slice(m?2:0).trim();
      if(!text||text.length>200||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text))
        throw Error("clueLength");
      const folded=text.toLowerCase(),key=role+"\n"+folded;
      if(seen.has(key))throw Error("clueDuplicate");
      seen.add(key);terms.push({text,folded,role});
    }
    if(terms.length<2||terms.length>limit)throw Error("clueCount");
    return terms;
  }
  function bits(n){
    let count=0;
    for(;n;n&=n-1)count++;
    return count;
  }
  function matches(message,terms){
    if(!message?.body)return 0;
    const hay=message.body.toLowerCase();
    let mask=0;
    for(let i=0;i<terms.length;i++){
      const q=terms[i];
      if((!q.role||q.role===message.role)&&hay.includes(q.folded))mask|=1<<i;
    }
    return mask;
  }
  function prefer(a,b){
    return !b||a.last-a.first<b.last-b.first||
      (a.last-a.first===b.last-b.first&&a.last<b.last);
  }
  // Each visible prefix keeps one latest position per clue, plus its best
  // complete span so far. Siblings share the prefix and never its mutations.
  // The current endpoint can itself be an internal node.
  function inspect(record,terms,detail=false){
    if(record.bad||record.orderOnly)return {kind:"broken"};
    const k=terms.length,full=(1<<k)-1;
    const marks=new Map();
    let union=0;
    for(const node of record.nodes.values()){
      const mask=matches(node.text,terms);
      if(mask)marks.set(node.id,mask);
      union|=mask;
    }
    if(union!==full)return null;
    const paths=new Map(),cache=new Map(),pending=new Set();
    const origin={depth:0,mask:0,positions:Array(k).fill(0),best:null};
    let together=0,overall=null,max=0;
    for(let branch=0;branch<record.tips.length;branch++){
      const stack=[];
      let id=record.tips[branch];
      while(id!==null&&!cache.has(id)){
        if(!record.nodes.has(id)||pending.has(id))return {kind:"broken"};
        pending.add(id);stack.push(id);
        id=record.nodes.get(id).parent;
      }
      let state=cache.get(id)||origin;
      while(stack.length){
        const key=stack.pop(),node=record.nodes.get(key);
        pending.delete(key);
        if(node.text){
          const added=marks.get(key)||0,depth=state.depth+1,mask=state.mask|added;
          const positions=added?state.positions.slice():state.positions;
          let best=state.best;
          if(added){
            for(let i=0;i<k;i++)if(added&(1<<i))positions[i]=depth;
            if(mask===full){
              const candidate={first:Math.min(...positions),last:depth,positions,mask};
              if(prefer(candidate,best))best=candidate;
            }
          }
          state={depth,mask,positions,best};
        }
        cache.set(key,state);
      }
      if(!state.mask)continue;
      if(state.mask===full){
        together++;
        if(prefer(state.best,overall))overall={...state.best,branch};
        if(!detail)continue;
      }else max=Math.max(max,bits(state.mask));
      if(detail&&!paths.has(state.mask)){
        const pos=state.positions.filter(Boolean);
        paths.set(state.mask,{branch,mask:state.mask,positions:state.positions,
          first:Math.min(...pos),last:Math.max(...pos)});
      }
    }
    if(overall)return {kind:"together",count:together,best:overall};
    if(!max)return null;
    return detail?separate(paths,k,max):{kind:"split",max};
  }
  // Distinct tip masks suffice. A new mask strictly increases the integer
  // state, so numeric order is topological and relaxations find a minimum.
  function separate(paths,k,max){
    const full=(1<<k)-1;
    const length=new Uint8Array(full+1).fill(k+1),choice=new Uint16Array(full+1);
    const prev=new Uint16Array(full+1),supported=new Uint8Array(full+1);
    length[0]=0;
    for(const mask of paths.keys())supported[mask]=1;
    for(let state=0;state<full;state++)if(length[state]<k){
      for(const mask of paths.keys()){
        const next=state|mask;
        if(length[next]>length[state]+1){
          length[next]=length[state]+1;
          prev[next]=state;choice[next]=mask;
        }
      }
    }
    if(length[full]>k)return null;
    const cover=[];
    for(let state=full;state;state=prev[state])cover.push(paths.get(choice[state]));
    cover.sort((a,b)=>a.branch-b.branch);
    // Downward closure identifies the smallest set that no tip contains.
    // Every one-clue deletion from that set is witnessed by a real path.
    for(let mask=full;mask;mask--)if(supported[mask]){
      for(let bit=1;bit<=mask;bit<<=1)if(mask&bit)supported[mask^bit]=1;
    }
    let blocked=full;
    for(let mask=1;mask<full;mask++){
      if(!supported[mask]&&bits(mask)<bits(blocked))blocked=mask;
    }
    const witnesses=[];
    for(let i=0;i<k;i++)if(blocked&(1<<i)){
      const rest=blocked^(1<<i);
      const path=Array.from(paths.values()).find(p=>(p.mask&rest)===rest);
      witnesses.push({omit:i,path});
    }
    return {kind:"split",max,cover,blocked,witnesses};
  }
  return Object.freeze({phrases,matches,inspect,bits});
})();

function triangleExample(){
  const say=(parent,role,body)=>({parent,message:{author:{role},content:{content_type:"text",parts:[body]}}});
  return {title:"A free afternoon by the sea",current_node:"one",mapping:{
    start:say(null,"user","I have two hours after lunch. Pick two stops, with a short walk in between."),
    one:say("start","assistant","Visit the Lighthouse at 13:00. Take the quay to the Bookshop, then walk back to the station."),
    two:say("start","assistant","Read for half an hour at the Bookshop. Walk up the long hill to the Windmill for sunset."),
    three:say("start","assistant","Start with the view from the Windmill. Follow the sea wall down to the Lighthouse.")
  }};
}


// Lowercase conversions can grow (e.g. İ → i plus a combining dot).
// Translate a match back to the original string before clipping or highlighting.
function literalRange(body,folded){
  if(!folded)return null;
  const lower=body.toLowerCase(),at=lower.indexOf(folded);
  if(at<0)return null;
  const end=at+folded.length;
  if(lower.length===body.length)return [at,end];
  let from=0,offset=0,start=0;
  for(const cp of body){
    if(offset<=at)start=from;
    offset+=cp.toLowerCase().length;
    from+=cp.length;
    if(offset>=end)return [start,from];
  }
  return null;
}

function fence(body) {
  let size=3;
  for(const m of body.matchAll(/\x60+/g)) size=Math.max(size,m[0].length+1);
  const bar=String.fromCharCode(96).repeat(size);
  return bar+"text\n"+body+"\n"+bar;
}
function transcript(record,branch,format,includeTitle=false) {
  if(!Number.isInteger(branch)||branch<0||branch>=record.tips.length)throw Error("invalidBranch");
  const {rows,omitted,incomplete}=trace(record,record.tips[branch]);
  const md=format==="md";
  const literal=md?fence:(text=>text);
  const title=includeTitle&&record.title?literal(record.title)+"\n\n":"";
  const out=[(md?"# ":"")+"Conversation transcript",title+(record.orderOnly?"File order only":"Path "+(branch+1)+" of "+record.tips.length)+
    " · "+rows.length+" messages · "+omitted+" non-text parts omitted"];
  if(record.orderOnly)out.push("No parent links were available. This list may include alternative replies.");
  if(incomplete||record.bad)out.push("Warning: this path has an unresolved or repeated parent.");
  for (const row of rows) {
    out.push((md?"## ":"")+(row.role==="user"?"User":"Assistant"));
    if(row.body)out.push(literal(row.body));
    if(row.omitted)out.push("["+row.omitted+" non-text parts omitted]");
  }
  return out.join("\n\n")+"\n";
}
// Keep this boundary narrow. No archive, path, timestamps, titles, original ordinals or IDs.
const excerptLimit = Object.freeze({messages:40,chars:100000,terms:32,term:256,input:8256});
function excerptWindow(rows,first,last) {
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>rows.length)
    throw Error("clipRange");
  if(last-first+1>excerptLimit.messages)throw Error("clipMany");
  return rows.slice(first-1,last);
}
// KMP lets us count overlapping literal occurrences in linear time, even for repeated input.
function makeNeedle(text){
  const table=new Uint16Array(text.length);
  for(let i=1,j=0;i<text.length;i++){
    while(j&&text[i]!==text[j])j=table[j-1];
    if(text[i]===text[j])j++;
    table[i]=j;
  }
  return {text,table};
}
function hideSpans(body,needles,hits) {
  if(!needles.length)return body;
  const edge=new Int32Array(body.length+1);
  for(let k=0;k<needles.length;k++) {
    const {text,table}=needles[k];
    for(let i=0,j=0;i<body.length;i++) {
      while(j&&body[i]!==text[j])j=table[j-1];
      if(body[i]===text[j])j++;
      if(j===text.length) {
        edge[i+1-j]++;edge[i+1]--;hits[k]++;j=table[j-1];
      }
    }
  }
  const parts=[];
  let depth=0,start=0;
  for(let i=0;i<=body.length;i++) {
    const next=depth+edge[i];
    if(!depth&&next)parts.push(body.slice(start,i),"⟦…⟧");
    if(depth&&!next)start=i;
    depth=next;
  }
  return parts.join("")+body.slice(start);
}
function prepareExcerpt(rows,first,last,skip,terms) {
  const selected=excerptWindow(rows,first,last).filter((_,i)=>!skip.has(first+i));
  if(selected.reduce((n,row)=>n+row.body.length,0)>excerptLimit.chars)throw Error("clipLong");
  if(typeof terms!=="string"||terms.length>excerptLimit.input)throw Error("clipTerms");
  const list=terms.split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean);
  if(list.length>excerptLimit.terms||list.some(s=>s.length>excerptLimit.term))throw Error("clipTerms");
  // Don't split UTF-16 pairs, or let invisible overrides disguise what the reviewer sees.
  const unsafe=/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u;
  if(list.some(s=>unsafe.test(s)))throw Error("clipControl");
  const needles=list.map(makeNeedle),hits=list.map(()=>0),messages=[];
  for(const row of selected){
    if(!row.body.trim())continue;
    if(!["user","assistant"].includes(row.role)||unsafe.test(row.body))throw Error("clipControl");
    messages.push({role:row.role,body:hideSpans(row.body,needles,hits)});
  }
  if(!messages.length)throw Error("clipEmpty");
  return {messages,hits};
}
function excerptFile({messages},zh,format) {
  const heading=zh?"对话摘录":"Conversation excerpt";
  const who=role=>role==="assistant"?(zh?"助手":"Assistant"):(zh?"用户":"User");
  if(format==="md")return ["# "+heading,...messages.map(m=>"## "+who(m.role)+"\n\n"+fence(m.body))].join("\n\n")+"\n";
  if(format!=="html")throw Error("clipFormat");
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const blocks=messages.map(m=>'<article class="'+(m.role==="user"?"ask":"answer")+'"><h2>'+who(m.role)+
    '</h2><div dir="auto">'+escape(m.body)+'</div></article>').join("\n");
  return '<!doctype html>\n<html lang="'+(zh?"zh-CN":"en")+'"><head><meta charset="utf-8">\n'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">\n'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>'+heading+'</title>\n'+
    '<style>\n'+
    '*{box-sizing:border-box}body{margin:0;background:#fff;color:#272132;font:16px/1.55 system-ui,sans-serif}\n'+
    'main{max-width:44rem;padding:clamp(18px,4.5vw,42px);margin:auto}h1{font-size:1.35rem;line-height:1.25;letter-spacing:-.025em;margin:0 0 1em}\n'+
    'article{border-top:1px solid #ded9e5;padding:1.15em 0}h2{font-size:.86em;margin:0 0 .5em;display:flex;gap:.56em;align-items:center;color:#60418f;break-after:avoid}\n'+
    'h2:before{content:"";width:.68em;height:.68em;background:currentColor;border-radius:50%}.answer h2{color:#136359}.answer h2:before{border-radius:2px}\n'+
    'article div{white-space:pre-wrap;overflow-wrap:anywhere;unicode-bidi:plaintext;tab-size:4}\n'+
    '@media(prefers-color-scheme:dark){body{color:#eeeaf6;background:#211e27}h2{color:#d2bff2}.answer h2{color:#92dbc3}article{border-color:#48424f}}\n'+
    '@media print{body{background:white;color:black}main{padding:0;max-width:none}h2,.answer h2{color:#222}}\n'+
    '</style></head>\n<body><main><h1>'+heading+'</h1>\n'+blocks+'\n</main></body></html>\n';
}
function examples() {
  const say=(parent,role,text)=>({parent,message:{author:{role},content:{content_type:"text",parts:[text]}}});
  function book(title,node,pairs) {
    return {title,current_node:node,mapping:Object.fromEntries(pairs)};
  }
  return [
    book("Designing a night train map","route-b",[
      ["start",{parent:null,message:null}],
      ["question",say("start","user","How should the night train poster help a first-time rider?")],
      ["ideas",say("question","assistant","Lead with the departure platform, mark overnight stops, and put the next morning’s arrival beside the city name.")],
      ["option",say("ideas","user","Give me a short headline and an example itinerary.")],
      ["route-a",say("option","assistant","Follow the coast after dark\n\nHarbor 21:30 → Lantern Bay 23:40 → Sea Cliffs 06:20\n\nMark the coastal stops in blue.")],
      ["route-b",say("option","assistant","Wake up in the mountains\n\nOld Town 20:15 → Pine Valley 23:10 → Summit 07:05\n\nAdd a sunrise symbol beside the last stop.")]
    ]),
    book("雨后，怎样拍出水面的倒影？","m3",[
      ["m1",say(null,"user","雨停了，路边有个小水洼。怎么拍出倒影？")],
      ["m2",say("m1","assistant","把镜头放低。先等水面平静，再让墙上亮着的窗户落进倒影里。")],
      ["m3",say("m2","user","我想试试路灯和一辆经过的自行车。")]
    ]),
    book("A tiny CSV example","done",[
      ["root",say(null,"user","Show me a CSV row with a comma inside a field.")],
      ["done",say("root","assistant",'Keep the field in quotes.\n\n'+String.fromCharCode(96).repeat(3)+'csv\nplace,notes\nPier,"bright, breezy"\n'+String.fromCharCode(96).repeat(3))]
    ])
  ];
}

// Node exports
module.exports={LIMIT, parsePart, trace, sharedPrefix, findBranch, matching, budget, CluePaths, examples};
