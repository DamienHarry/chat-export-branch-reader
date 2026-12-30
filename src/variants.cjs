"use strict";
// An optional second view over the original text of a validated excerpt.
// Ranges are UTF-16 offsets in the source, never in the masked preview.
const reviewMasks = (() => {
  const hasSegments = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function";
  const segmenter = hasSegments ? new Intl.Segmenter("und", {granularity:"grapheme"}) : null;
  const ascii = /^[\x00-\x7f]*$/;
  const invisible = /[\u00ad\u200b-\u200f\u2060\ufeff]/gu;
  const limit = 400000;
  const unavailable = Symbol();

  function clusters(input, visit) {
    if (ascii.test(input)) {
      for (let i=0; i<input.length; i++) visit(input[i],i,i+1);
      return;
    }
    if (!segmenter) throw unavailable;
    // Some runtimes copy the entire string for each SegmentData object.
    // Keep the final cluster of each window for the next pass. Neither a
    // surrogate nor a combining sequence may end at an artificial boundary.
    for (let base=0, width=2048; base<input.length;) {
      let stop = Math.min(base+width,input.length);
      if (stop<input.length && /[\ud800-\udbff]/.test(input[stop-1])) stop++;
      let next = base;
      for (const {segment,index} of segmenter.segment(input.slice(base,stop))) {
        const start=base+index, end=start+segment.length;
        if (end===stop && stop<input.length) break;
        visit(segment,start,end);
        next=end;
      }
      width = next===base ? width*2 : 2048;
      base=next;
    }
  }

  // Keep accents, use compatibility forms (e.g. full-width Latin) and
  // fold case per cluster. This is a bounded heuristic, not transliteration.
  function project(input) {
    const text=[], starts=[], ends=[];
    clusters(input,(cluster,start,end)=>{
      const value=cluster.replace(invisible,"").normalize("NFKC")
        .toLowerCase().replaceAll("ß","ss").replaceAll("ς","σ");
      for (const ch of value) {
        const next=/\s/u.test(ch) ? " " : ch;
        if (next===" " && text.at(-1)===" ") {
          ends[ends.length-1]=end;
          continue;
        }
        if (ends.length+next.length>limit) throw unavailable;
        text.push(next);
        for (let k=0;k<next.length;k++) { starts.push(start); ends.push(end); }
      }
    });
    return {text:text.join(""),starts,ends};
  }

  // Store the farthest end for each start, so even millions of overlapping
  // matches need no list of individual hits. The literal pass is never lost.
  function ranges(body,needles,map=null) {
    const value=map ? map.text : body;
    const to=new Uint32Array(body.length);
    for (const {text,table} of needles) {
      for (let i=0,j=0;i<value.length;i++) {
        while (j && value[i]!==text[j]) j=table[j-1];
        if (value[i]===text[j]) j++;
        if (j===text.length) {
          const first=i+1-j;
          const start=map ? map.starts[first] : first;
          const stop=map ? map.ends[i] : i+1;
          to[start]=Math.max(to[start],stop);
          j=table[j-1];
        }
      }
    }
    return to;
  }

  function combine(body,literal,expanded,locate) {
    const chunks=[];
    let from=0,end=0,exactEnd=0,additional=0,extra=false,covered=false;
    let line=1, began=0;
    for (let i=0;i<=body.length;i++) {
      exactEnd=Math.max(exactEnd,literal[i]||0);
      end=Math.max(end,exactEnd,expanded[i]||0);
      const hide=i<end, more=hide && i>=exactEnd;
      if (hide && !covered) chunks.push(body.slice(from,i),"⟦…⟧");
      if (!hide && covered) from=i;
      if (more && !extra) { additional++; began=line; }
      if (!more && extra) locate(began,line);
      if (body[i]==="\n") line++;
      extra=more;
      covered=hide;
    }
    return {body:chunks.join("")+body.slice(from),additional};
  }

  return function review(rows,first,last,skip,terms) {
    // Reuse all size, role and control-character checks. Never truncate a
    // selection or silently substitute a reduced check for a complete one.
    const exact=prepareExcerpt(rows,first,last,skip,terms);
    const none={exact,more:null,additional:0,positions:[],locations:[],unavailable:false};
    if (!exact.hits.length) return none;
    const list=[...new Set(terms.split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean))];
    const needles=list.map(makeNeedle);
    const positions=[], locations=[], messages=[];
    let additional=0;
    try {
      const variants=[...new Set(list.map(term=>project(term).text.trim()).filter(Boolean))].map(makeNeedle);
      for (let n=first;n<=last;n++) {
        if (skip.has(n)) continue;
        const {body,role}=rows[n-1];
        if (!body.trim()) continue;
        const result=combine(body,ranges(body,needles),ranges(body,variants,project(body)),(from,to)=>{
          if (locations.length<6) locations.push({n,from,to});
        });
        messages.push({role,body:result.body});
        if (result.additional) positions.push(n);
        additional+=result.additional;
      }
    } catch (e) {
      if (e!==unavailable) throw e;
      return {...none,unavailable:true};
    }
    return additional ? {exact,more:{messages,hits:exact.hits},additional,positions,locations,unavailable:false} : none;
  };
})();
