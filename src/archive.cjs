"use strict";
// Node imports
const {LIMIT,parsePart,matching,budget,CluePaths}=require("./engine.cjs");
const {Duplex}=require("node:stream");
const {createInflateRaw}=require("node:zlib");
class DecompressionStream {
  constructor(mode) {
    if(mode!=="deflate-raw")throw Error("zipMethod");
    return Duplex.toWeb(createInflateRaw());
  }
}
// Browser code
// Read only ZIP metadata and explicitly selected conversation members.
// All ranges are local File/Blob slices. Nothing is written to disk.
const ChatArchive=(()=>{
  const MiB=1024*1024;
  const MAX=Object.freeze({scan:512*MiB,part:16*MiB,records:200000,dir:16*MiB,entries:100000,candidates:512});
  const fail=(code="zipBad")=>{throw Error(code);};
  function ensure(ok,code) {if(!ok)fail(code);}
  function view(bytes){return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);}
  const u16=(v,i)=>v.getUint16(i,true);
  const u32=(v,i)=>v.getUint32(i,true);
  function u64(v,i) {
    const n=u32(v,i)+4294967296*u32(v,i+4);
    ensure(Number.isSafeInteger(n));return n;
  }
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let b=0;b<8;b++)n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n>>>0;
  });
  function checksum(sum,data) {
    for(let i=0;i<data.length;i++)sum=crcTable[(sum^data[i])&255]^(sum>>>8);
    return sum;
  }
  async function read(file,offset,length) {
    ensure(offset>=0 && length>=0 && length<=MAX.dir && offset+length<=file.size);
    const bytes=new Uint8Array(await file.slice(offset,offset+length).arrayBuffer());
    ensure(bytes.length===length);return bytes;
  }
  async function directory(file){
    ensure(Number.isSafeInteger(file.size) && file.size>=22);
    // Most exports have no ZIP comment. Read just the final record first.
    let start=file.size-22,tail=view(await read(file,start,22)),p=0;
    if(u32(tail,0)!==0x06054b50 || u16(tail,20)!==0){
      start=Math.max(0,file.size-65557);
      tail=view(await read(file,start,file.size-start));
      p=tail.byteLength-22;
      while(p>=0 && (u32(tail,p)!==0x06054b50 || p+22+u16(tail,p+20)!==tail.byteLength))p--;
      ensure(p>=0);
    }
    ensure(u32(tail,p+4)===0 && u16(tail,p+8)===u16(tail,p+10));
    let end=start+p,count=u16(tail,p+10),length=u32(tail,p+12),offset=u32(tail,p+16);
    if(count===65535 || length===0xffffffff || offset===0xffffffff || offset+length!==end){
      const locator=view(await read(file,end-20,20));
      ensure(u32(locator,0)===0x07064b50 && u32(locator,4)===0 && u32(locator,16)===1);
      const at=u64(locator,8),wide=view(await read(file,at,56));
      ensure(u32(wide,0)===0x06064b50 && u64(wide,4)>=44 && at+12+u64(wide,4)===end-20);
      ensure(u32(wide,16)===0 && u32(wide,20)===0 && u64(wide,24)===u64(wide,32));
      count=u64(wide,32);length=u64(wide,40);offset=u64(wide,48);end=at;
    }
    ensure(count<=MAX.entries && length<=MAX.dir,"zipDirectory");
    ensure(offset+length===end);
    return {bytes:await read(file,offset,length),count,offset};
  }
  function sizes(v,p) {
    const numbers=[u32(v,p+24),u32(v,p+20),u32(v,p+42)];
    if(!numbers.includes(0xffffffff))return numbers;
    let start=p+46+u16(v,p+28);
    const end=start+u16(v,p+30);
    while(start+4<=end){
      const id=u16(v,start),n=u16(v,start+2);
      start+=4;ensure(start+n<=end);
      if(id===1){
        let i=start;
        return numbers.map(value=>{
          if(value!==0xffffffff)return value;
          ensure(i+8<=start+n);
          i+=8;return u64(v,i-8);
        });
      }
      start+=n;
    }
    fail();
  }
  // Check the independent size and CRC fields before passing a member to
  // the native decoder. Some decoders tolerate excess bytes after Deflate.
  async function checkMember(file,local,start,boundary,size,packed,crc){
    const narrow=u32(local,18),plain=u32(local,22),localCRC=u32(local,14);
    const sentinel=0xffffffff;
    const wide=narrow===sentinel||plain===sentinel;
    if(u16(local,6)&8){
      // Streaming writers put final values in a descriptor after the member.
      ensure(!localCRC||localCRC===crc);
      ensure(!narrow||narrow===sentinel||narrow===packed);
      ensure(!plain||plain===sentinel||plain===size);
      const pos=start+packed, length=wide?20:12;
      ensure(pos+length<=boundary);
      const desc=view(await read(file,pos,length));
      const valid=(v,at)=>u32(v,at)===crc && u32(v,at+4)===packed &&
        (wide?u32(v,at+8)===0 && u32(v,at+12)===size && u32(v,at+16)===0:u32(v,at+8)===size);
      if(valid(desc,0))return;
      ensure(u32(desc,0)===0x08074b50 && pos+length+4<=boundary);
      ensure(valid(view(await read(file,pos+4,length)),0));
      return;
    }
    ensure(localCRC===crc);
    if(!wide){ensure(narrow===packed && plain===size);return;}
    const n=u16(local,28);
    const extra=view(await read(file,start-n,n));
    for(let p=0;p+4<=n;){
      const kind=u16(extra,p),len=u16(extra,p+2);
      p+=4;ensure(p+len<=n);
      if(kind===1){
        let k=p;
        const final=field=>{
          if(field!==sentinel)return field;
          ensure(k+8<=p+len);
          k+=8;
          return u64(extra,k-8);
        };
        ensure(final(plain)===size && final(narrow)===packed);
        return;
      }
      p+=len;
    }
    fail();
  }

  async function memberStream(file,entry,end) {
    const {at,method,flags,packed,size,raw,crc}=entry;
    ensure((flags&~0x080e)===0 && (method===0||method===8),"zipMethod");
    ensure(packed<=MAX.scan+MiB && (method!==0||packed===size));
    const local=view(await read(file,at,30));
    ensure(u32(local,0)===0x04034b50 && u16(local,6)===flags && u16(local,8)===method);
    const n=u16(local,26),a=at+30+n+u16(local,28);
    ensure(n===raw.length && a+packed<=end);
    const label=await read(file,at+30,n);
    ensure(label.every((v,i)=>v===raw[i]));
    await checkMember(file,local,a,end,size,packed,crc);
    const stream=file.slice(a,a+packed).stream();
    if(!method)return stream;
    try {return stream.pipeThrough(new DecompressionStream("deflate-raw"));}
    catch{fail("zipMethod");}
  }
  async function inspect(file) {
    const {bytes,count,offset}=await directory(file);
    const v=view(bytes);
    let p=0;
    const roots=new Set(),names=new Set(),files=[];
    for(let j=0;j<count;j++){
      ensure(p+46<=bytes.length && u32(v,p)===0x02014b50 && u16(v,p+34)===0);
      const len=u16(v,p+28),next=p+46+len+u16(v,p+30)+u16(v,p+32);
      ensure(next<=bytes.length);
      if(len>=16 && len<=1024) {
        const raw=bytes.slice(p+46,p+46+len);
        const name=new TextDecoder().decode(raw);
        const fields=name.split("/"),leaf=fields.pop();
        const found=/^conversations?(?:[-_](\d{1,9}))?\.json$/i.exec(leaf);
        if(found && !fields.includes("__MACOSX") &&
           !fields.some(s=>!s || s==="." || s===".." || /[\\:\x00-\x1f\uFFFD]/.test(s))){
          ensure(files.length<MAX.candidates,"zipDirectory");
          roots.add(fields.join("/"));
          ensure(!names.has(leaf.toLowerCase()) && roots.size===1,"zipMany");
          names.add(leaf.toLowerCase());
          const [size,packed,at]=sizes(v,p);
          const crc=u32(v,p+16),flags=u16(v,p+8),method=u16(v,p+10);
          ensure(at+30<=offset && at+30+packed<=offset);
          const entry={at,packed,size,raw,flags,method,crc};
          files.push({name:leaf,size,crc,number:found[1]===undefined?-1:Number(found[1]),
            stream:()=>memberStream(file,entry,offset)});
        }
      }
      p=next;
    }
    ensure(p===bytes.length);ensure(files.length,"zipEmpty");
    files.sort((a,b)=>a.number-b.number || a.name.localeCompare(b.name,"en"));
    files.forEach((f,i)=>f.source=i+1);
    return {files,other:count-files.length};
  }
  function loose(files) {
    return files.map((file,index)=>({size:file.size,source:index+1,stream:()=>file.stream()}));
  }

  // Split only at the outer array's commas, across arbitrary UTF-8 and JSON
  // boundaries. JSON.parse is still responsible for each complete record.
  function arrayReader(consume) {
    let phase=0,pieces=[],held=0,depth=0,quote=false,escaped=false,canEnd=true;
    const ws=c=>c===" " || c==="\n" || c==="\r" || c==="\t";
    const keep=s=>{
      held+=s.length;ensure(held<=MAX.part,"zipRecord");
      if(s)pieces.push(s);
      if(pieces.length>1024)pieces=[pieces.join("")];
    };
    function push(text){
      let begin=0;
      for(let i=0;i<text.length;i++){
        const ch=text[i];
        if(phase===0){
          if(ws(ch))continue;
          ensure(ch==="[","zipArray");
          phase=1;begin=i+1;continue;
        }
        if(phase===3){ensure(ws(ch),"invalid");continue;}
        if(phase===1){
          if(ws(ch))continue;
          if(ch==="]"){ensure(canEnd,"invalid");phase=3;continue;}
          phase=2;begin=i;
        }
        if(quote){
          if(escaped)escaped=false;
          else if(ch==="\\")escaped=true;
          else if(ch==='"')quote=false;
        }else if(ch==='"')quote=true;
        else if(ch==="{"||ch==="["){depth++;ensure(depth<=1024,"invalid");}
        else if(depth===0 && (ch===","||ch==="]")){
          keep(text.slice(begin,i));
          ensure(held>0,"invalid");
          consume(pieces.join(""));
          pieces=[];held=0;canEnd=false;
          phase=ch==="]"?3:1;
          begin=i+1;
        }else if(ch==="]" || ch==="}"){
          depth--;ensure(depth>=0,"invalid");
        }
      }
      if(phase===2)keep(text.slice(begin));
    }
    return {push,finish:()=>ensure(phase===3,"invalid")};
  }

  function choice(files,phrase,mode="",subset=false) {
    const total=files.reduce((a,b)=>a+b.size,0);
    let error="";
    if(!files.length)error="zipPick";
    else if(files.length>LIMIT.files || total>MAX.scan)error="zipLimit";
    else if(mode){
      if(!["together","any"].includes(mode))error="clueCount";
      else try{CluePaths.phrases(phrase);}catch(e){error=e.message;}
    }else if(total>LIMIT.bytes && !phrase.trim() && !subset)error="zipFilter";
    return {total,error};
  }

  async function collect(files,phrase="",progress=()=>{},active=()=>true,mode="",observe=null,follow=null) {
    if ((observe||follow) && (phrase || mode) || observe && follow) fail("shape");
    const q=phrase.trim();
    const {total,error}=choice(files,phrase,mode,!!follow);
    if(error)fail(error);
    const terms=mode?CluePaths.phrases(q):null;
    let broken=0;
    const wanted=record=>{
      if(!terms)return matching(record,q);
      const result=CluePaths.inspect(record,terms);
      if(result?.kind==="broken"){broken++;return false;}
      return result?.kind==="together"||mode==="any"&&result?.kind==="split";
    };
    const counts=budget(),records=[],observed=observe?budget():null;
    let processed=0,rejected=0,scanned=0,retainedBytes=0,previous=0;
    function report(source){
      ensure(active(),"zipCanceled");
      progress({source,processed,total,scanned,kept:records.length});
    }
    function keep(record,weight){
      counts.nodes+=record.nodes.size;
      for(const node of record.nodes.values())if(node.text)counts.chars+=node.text.body.length;
      retainedBytes+=weight;
      ensure(retainedBytes<=LIMIT.bytes && records.length<LIMIT.chats &&
        counts.nodes<=LIMIT.nodes && counts.chars<=LIMIT.chars,"big");
      records.push(record);
    }
    // Subset comparisons must inspect every ID, including unusable rows,
    // before discarding unrelated text. Keep positions in the original array.
    function followPart(json,source,offset,weight){
      const entries=[];
      const parsed=parsePart(json,source,budget(),(raw,file,number)=>{
        const slot=follow.observe(raw,file,number+offset);
        entries.push(slot);
        return slot;
      });
      scanned+=entries.length;rejected+=parsed.rejected;
      ensure(scanned<=MAX.records,"zipRecord");
      let charged=false;
      for(const slot of entries){
        if(slot.record)slot.record.number=slot.number;
        if(follow.accept(slot) && slot.record){
          keep(slot.record,charged?0:weight());
          charged=true;
        }
      }
    }
    for(const file of files) {
      const source=file.source;
      report(source);
      let ordinal=0;
      const parser=arrayReader(raw=>{
        if(follow){
          followPart("["+raw+"]",source,ordinal++,()=>new TextEncoder().encode(raw).length);
          return;
        }
        scanned++;ordinal++;ensure(scanned<=MAX.records,"zipRecord");
        const {records:batch,rejected:bad}=parsePart("["+raw+"]",source);
        rejected+=bad;
        if(batch.length && wanted(batch[0])){
          batch[0].number=ordinal;
          keep(batch[0],new TextEncoder().encode(raw).length);
        }
      });
      let buffering=!q&&!follow,detecting=!buffering,body=[],used=0,crc=0xffffffff;
      const decoder=new TextDecoder("utf-8",{fatal:true});
      function receive(text){
        if(detecting){
          const first=text.search(/[^\r\n\t ]/);
          if(first<0)return;
          detecting=false;
          buffering=text[first]!=="[";
          if(buffering)ensure(file.size<=LIMIT.bytes,"zipArray");
        }
        if(buffering)body.push(text);
        else parser.push(text);
      }
      const stream=await file.stream();
      const reader=stream.getReader();
      try{
        while(true){
          ensure(active(),"zipCanceled");
          const {done,value}=await reader.read();
          if(done)break;
          used+=value.byteLength;
          ensure(used<=file.size,"zipBad");
          for(let i=0;i<value.length;i+=131072){
            const data=value.subarray(i,i+131072);
            if(file.crc!==undefined)crc=checksum(crc,data);
            processed+=data.length;
            receive(decoder.decode(data,{stream:true}));
            const now=Date.now();
            if(now-previous>45){
              report(source);previous=now;
              await new Promise(resolve=>setTimeout(resolve,0));
              ensure(active(),"zipCanceled");
            }
          }
        }
        receive(decoder.decode());
        ensure(used===file.size && (file.crc===undefined || (crc^0xffffffff)>>>0===file.crc),"zipBad");
        if(!buffering)parser.finish();
        else if(follow)followPart(body.join(""),source,0,()=>file.size);
        else{
          const result=parsePart(body.join(""),source,observed||budget(),observe);
          rejected+=result.rejected;
          scanned+=result.rejected+result.records.length;
          ensure(scanned<=MAX.records,"zipRecord");
          let weight=file.size;
          for(const record of result.records){
            if(q && !wanted(record))continue;
            keep(record,weight);
            weight=0;
          }
        }
      }finally{
        await reader.cancel().catch(()=>{});
      }
      report(source);
    }
    if(!records.length && !observe && !follow)fail(terms?"scanEmpty":q?"zipNone":"noData");
    return {records,rejected,scanned,processed,...(terms?{broken}:{})};
  }
  return Object.freeze({inspect,loose,choice,collect,MAX,arrayReader});
})();

// Node exports
module.exports=ChatArchive;
