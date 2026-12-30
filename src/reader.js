"use strict";
const $=id=>document.getElementById(id);
const pageSource="<!doctype html>\n"+document.documentElement.outerHTML;
const snapshotLink=/^#(rewind|rewritten|echo|claude)(-zh)?$/.exec(location.hash);
const maskLink=/^#mask(-zh)?$/.exec(location.hash);
let zh=maskLink ? !!maskLink[1] : snapshotLink ? !!snapshotLink[2] : ["#clues-zh","#three-zh","#zh"].includes(location.hash)||/^zh/i.test(navigator.language);
const labels={
 fileOrder:["File order","文件顺序"],
 orderNote:["No parent links. Showing file order only. Alternative replies may be adjacent. Multi-clue and version checks skip this list.","缺少上级关系，仅按文件顺序显示。不同版本的回答可能相邻。多线索和版本对比会跳过这份列表。"],
 accountHelp:["Use ChatGPT conversation mappings or Claude account JSON with chat_messages. Claude text blocks take priority over legacy text. Tool and thinking blocks and attachment contents are excluded. Lists without links can be read in file order. Claude Code logs are unsupported.","支持 ChatGPT 对话树与 Claude 账号导出的 chat_messages。优先使用 Claude 的结构化文本，不显示工具块、思考块或附件正文。没有上级关系的列表可按文件顺序阅读。不支持 Claude Code 日志。"],
 versions:["Compare two exports","对比两次导出"],
 returnVersions:["← Return to comparison","← 返回导出对比"],
 snapshotLimit:["Full comparison accepts 64 MiB of JSON per side. Clear A & B and select Follow a phrase to scan larger arrays.","完整对比每侧上限 64 MiB。对话数组更大时，请清空 A 和 B，勾选「追踪旧词」再试。"],
 focusInvalid:["Enter one phrase of 1–200 characters.","请输入一条 1 至 200 个字符的线索。"],
 focusKeys:["Too many characters in conversation identifiers.","对话标识的字符总数超出扫描上限。"],
 focusEmpty:["No readable title or visible message in A contains that phrase. Choose another phrase, then open A again.","A 的可读标题和可见消息中没有找到这句话。请换个词，再打开 A。"],
 clues:["Find with several clues","多线索查找"],
 clueHeading:["Were those words on the same path?","这些线索在同一条路径上吗？"],
 clueLabel:["2–8 clues, one per line","每行一条线索，共 2 至 8 条"],
 clueHelp:["Any order, ignoring case. Use u: for a user message or a: for a reply. Titles are excluded.",
   "顺序不限，不区分大小写。用 u: 限定用户消息，a: 限定回复。标题不参与。"],
 clueTry:["Try two searches","试试这两组"],
 apartClues:["Two different stops","分开的两站"],
 sameClues:["Prompt and answer","提问和回答"],
 clueNote:["Search visible text only. Chats with incomplete or missing parent links are skipped. Review each result in context.",
   "只查可见文字。跳过上级关系缺失或有误的对话。请回到原文核对语境。"],
 runClues:["Find paths","查找路径"],
 clueLength:["Use a nonempty phrase up to 200 characters on each line.","每行填写有效词组，最多 200 个字符。"],
 clueDuplicate:["Remove the repeated clue or change its role.","请删除重复线索，或改用不同的角色限定。"],
 clueCount:["Enter 2 to 8 different clues, one per line.","请分行输入 2 至 8 条不同的线索。"],
 clueEmpty:["No complete conversation contained all clues. Check wording or role filters.","未找到含全部线索且结构完整的对话。请核对文字和角色限定。"],
 clueReady:["Enter the fragments you remember. Look for a short passage or see which paths differ.","输入还记得的片段，查找最短的相关上下文，或者对照不同路径。"],
 clueBusy:["Searching visible messages…","正在搜索可见消息…"],
 cluePrev:["Previous match","上一条匹配"],clueNext:["Next match","下一条匹配"],clueChoose:["Matching conversation","命中的对话"],
 clueRead:["Read path","阅读路径"],clueOpen:["Read passage","阅读片段"],clueClip:["Excerpt matches","摘录命中消息"],
 clueBack:["Back to clues","返回线索"],clueClear:["Clear clues","清除线索"],
 scanOne:["One phrase in a title or message","标题或正文中的一个词组"],
 scanSame:["All clues on one path","仅载入一条路径含全部线索的对话"],
 scanAny:["All clues in a chat, including split paths","载入含全部线索的对话，允许分散在不同路径"],
 scanHelp:["2–8 text clues, one per line, any order. Optional u: and a: restrict the role. Titles and conversations without reliable paths are skipped.",
   "每行一条线索，2 至 8 条，顺序不限。可用 u: 和 a: 限定角色。跳过标题以及无法确认分支的对话。"],
 scanEmpty:["No complete conversation fits these clues. Try including split paths or use a single phrase.",
   "未找到符合线索且结构完整的对话。可以允许分散在不同路径，或改用单个词组。"],
 excerpt:["Excerpt","摘录"],clipTitle:["Save an excerpt","保存对话摘录"],clipClose:["Close","关闭"],
 clipFirst:["First message #","起始消息编号"],clipLast:["Last message #","结束消息编号"],
 clipKeep:["Keep checked messages only · up to 40","仅保留勾选的消息，最多 40 条"],
 clipTerms:["Words to hide (optional)","要隐藏的词（选填）"],
 clipHint:["One phrase per line, up to 32. Exact matches are hidden first. Review other spellings below.","每行一个词组，最多 32 行。先隐藏完全一致的内容，再核对下方提示的其他写法。"],
 clipMore:["Mask variants too","一并遮盖变体"],clipExact:["Keep exact only","仅遮盖完全匹配项"],
 clipCheck:["Choose before saving","保存前请先选择"],clipChecked:["Extra masking on","已一并遮盖变体"],
 clipLiteral:["Variants may remain visible","变体可能仍然可见"],
 clipMissing:["The extra check is unavailable","无法完成额外检查"],
 clipFallback:["This browser or text cannot be checked for variants. Review the whole preview before saving with exact matches only.","当前浏览器或文本无法检查变体。请核对完整预览，再决定是否仅遮盖完全匹配的内容。"],
 clipPreview:["File preview","文件预览"],clipSave:["↓ Save excerpt","↓ 保存摘录"],
 clipPlaceholder:["The preview appears here when the selection is valid.","选好有效范围后，这里会显示文件预览。"],
 clipPrivacy:["Text only. No title, IDs or attachments. Private details can remain in the text. Check the entire preview before sharing.","仅导出正文，不附标题、编号或附件。正文仍可能包含隐私，请在分享前核对完整预览。"],
 clipFormat:["Excerpt file format","摘录文件格式"],
 clipRange:["Use message numbers on this path, from first to last.","请使用当前路径上的编号，起始编号不能大于结束编号。"],
 clipMany:["Choose a range of up to 40 messages.","请选择不超过 40 条消息的范围。"],
 clipLong:["Keep less text, up to 100,000 UTF-16 units.","请缩小范围，所选正文上限为 10 万个 UTF-16 代码单元。"],
 clipEmpty:["Keep at least one message with text.","请至少勾选一条含正文的消息。"],
 clipControl:["Remove messages or phrases with unsupported control characters or invalid Unicode.","请排除含不支持的控制字符或无效 Unicode 的消息或词组。"],
 clipNotice:["No exact match for these entries","下列词组没有完全一致的匹配项"],
 clipTermsError:["Use at most 32 phrases of 256 characters each (8,256 total).","最多 32 个词组，每个不超过 256 个字符，总计不超过 8,256 个字符。"],

archiveTitle:["Choose conversation files","选择对话文件"],
 cancelRead:["Cancel","取消"],parts:["Conversation parts","对话分卷"],
 selectAll:["Select all","全选"],selectNone:["Select none","取消全选"],
 tryZip:["Try a sample ZIP","试用 ZIP 示例"],tryPhrase:["Find “Lantern Bay”","搜索「Lantern Bay」"],
 saveZip:["↓ Sample ZIP","↓ 示例 ZIP"],
 phraseLabel:["Find before loading","先搜索再载入"],
 phraseHint:["Optional word or phrase","输入关键词，可留空"],
 phraseNote:["Search titles and visible text on every branch. Only matching conversations stay in the library. A phrase is required over 64 MiB.","检索标题和各分支的可见文本，只载入命中的对话。所选内容超过 64 MiB 时必须填写关键词。"],
 useParts:["Open selection","打开所选分卷"],scanParts:["Find and open","搜索并打开"],
 zipOne:["Choose one ZIP by itself, or select the extracted JSON files together.","请单独选择一个 ZIP，或一起选择已解压的 JSON 文件。"],
 zipEmpty:["No conversations.json or numbered conversation parts found. Open the extracted JSON directly.","未找到 conversations.json 或编号分卷。可改为直接打开已解压的对话 JSON。"],
 zipBad:["Cannot read this ZIP. Check the archive or try the extracted JSON files.","压缩包无法读取。请检查文件，或改用已解压的 JSON。"],
 zipMany:["Multiple exports or duplicate parts found. Open the JSON files of one export together.","发现多个导出目录或重名分卷，请单独打开同一次导出的 JSON 文件。"],
 zipMethod:["Choose an unencrypted ZIP stored or compressed with Deflate. If your browser lacks raw Deflate, extract the JSON first.","请选择未加密、使用存储或 Deflate 压缩的 ZIP。如浏览器不支持此格式，请先解压 JSON。"],
 zipDirectory:["The ZIP directory is too large. Extract the conversation files and choose them separately.","ZIP 文件目录过大。请先解压对话 JSON，再按需选择。"],
 zipPick:["Select at least one part.","请至少选择一个分卷。"],
 zipLimit:["Choose up to 64 parts and 512 MiB of conversation JSON per scan.","每次最多扫描 64 个分卷、512 MiB 的对话 JSON。"],
 zipFilter:["Enter a phrase to scan more than 64 MiB, or choose fewer parts.","所选超过 64 MiB，请输入关键词后扫描，或减少分卷。"],
 zipRecord:["Choose smaller files. Filtered arrays allow 200,000 records, with up to 16 million code units per record.","请使用较小文件。筛选数组最多可扫描 20 万条记录，每条约 1,600 万个字符单元。"],
 zipArray:["Large files need a top-level JSON array. Try smaller exports.","超大文件需要顶层 JSON 数组，请尝试较小的导出。"],
 zipNone:["No readable conversations matched. Try a different phrase or another part.","没有匹配的可读对话。请更换关键词或分卷。"],
 zipCanceled:["Canceled","已取消"],
 privacy:["On-device only","仅在本机处理"], offline:["↓ Save app","↓ 离线版"],
 hero:["Read your chat archive","阅读导出的对话"],intro:["Open a ChatGPT or Claude export. Find a reply across branches and save one path.","打开 ChatGPT 或 Claude 导出，跨分支查找回答并保存一条路径。"],
 example:["Try example","载入示例"], clear:["Clear","清空"], load:["Open ZIP or JSON","打开 ZIP 或 JSON"],
 library:["Conversations","对话列表"],sample:["EXAMPLE","示例"],query:["Search across branches…","跨分支搜索…"],withTitle:["Include title","包含标题"],md:["↓ Markdown","↓ Markdown"],txt:["↓ Text","↓ 纯文本"],
 compare:["Compare paths","并排比较"],reference:["Compare with","对照路径"],swap:["Swap paths","交换路径"],
 refPrev:["Previous comparison path","上一个对照分支"],refNext:["Next comparison path","下一个对照分支"],
 context:["Last shared message · preview","最后一条共同消息 · 预览"],ends:["End of path","此路径已结束"],
 only:["Markdown and Text include the full reading path. Use Excerpt for selected messages. Swap paths to save the other side.","Markdown 和文本按钮保存完整的阅读路径。只需几条消息时，可选「摘录」。要保存另一侧，请先交换路径。"],
 path:["Reading path","阅读路径"],prev:["Previous path","上一分支"],next:["Next path","下一分支"],older:["Previous results","上一页结果"],newer:["Next results","下一页结果"],
 up:["Earlier messages","较早消息"],down:["Later messages","较晚消息"],
 note:["Only visible user and assistant text on this path is exported. Files may still contain private information. Review before sharing.","只导出当前路径中可见的用户和助手文本。导出的内容仍可能含隐私信息，分享前请检查。"],
 help:["Which exports work? How is privacy handled?","支持哪些格式？如何处理隐私？"],
 scope:["Select one exported ZIP, or choose the conversation JSON files together. The ZIP reader looks for conversations.json and numbered parts. Attachments are not extracted. A successful load replaces the previous view. Duplicate records remain separate.","单独选择一份导出 ZIP，也可同时选择解压后的对话 JSON。工具查找 conversations.json 和编号分卷，不解压附件。每次成功导入替换上次内容，重复记录分开保留。"],
 limits:["Load up to 64 parts and 64 MiB of JSON. A phrase can filter up to 512 MiB of conversation arrays. Keep up to 20,000 conversations, 160,000 nodes and 35 million visible text code units. Some formats are unsupported. Independent of OpenAI and Anthropic.","每次最多载入 64 个分卷、64 MiB 对话 JSON。指定关键词后，可筛选最多 512 MiB 的对话数组。载入结果限 2 万个对话、16 万个节点和 3,500 万个可见文本字符单元。部分格式不受支持。本项目独立于 OpenAI 和 Anthropic。"],
 safety:["The app makes no data requests. Imported content stays in memory and is shown as text. The offline copy includes only the app and sample data. For sensitive archives, open the downloaded HTML in a trusted offline browser. Markdown export uses literal fenced blocks. No automatic redaction.","应用不请求外部数据。导入内容保留在内存中，按纯文本显示。离线版只含应用与示例。敏感记录建议用可信浏览器离线打开。Markdown 正文存为字面文本块，不自动脱敏。"],
 repo:["Code & feedback →","源码与反馈 →"], untitled:["Untitled conversation","未命名对话"],empty:["Open a ZIP or choose conversation JSON files.","打开 ZIP 或选择对话 JSON 文件。"],
 none:["No matching conversations.","没有匹配的对话。"],user:["You","用户"],assistant:["Assistant","助手"],current:["Current","当前"],other:["Alternate","备选"],unmarked:["Path","路径"],
 located:["From comparison","来自导出对比"],hit:["Search hit","搜索命中"], more:["Show full message","展开全文"],less:["Collapse","收起"],
 invalid:["Invalid conversation JSON.","对话 JSON 格式无效。"],shape:["Expected ChatGPT mapping or Claude chat_messages in the conversation JSON.","请选择带有 mapping 或 chat_messages 的对话 JSON。"],noData:["No readable chat messages found.","未找到可读对话。"],encoding:["Unable to read as UTF-8.","无法以 UTF-8 读取。"],
 big:["Import limits exceeded. Choose fewer files or smaller parts.","超过导入限制，请减少文件数量或使用更小的分卷。"],reading:["Reading on your device…","正在本机读取…"],
 fallback:["Current branch unavailable. Check the selected path.","缺少当前分支信息，请确认所选路径。"],broken:["Incomplete or cyclic parent links. Review the available messages.","上级节点缺失或循环，请核对现有消息。"],
 hitGone:["This match is outside the displayed path.","搜索结果在其他路径上。"],omitted:["non-text parts omitted","个非文本部分已省略"],artificial:["Synthetic sample","合成示例"]
};
const t=k=>labels[k][zh?1:0];
function el(tag,cls,text){
  const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;
}
function download(data,type,filename){
  const href=URL.createObjectURL(new Blob([data],{type}));
  const link=el("a");link.href=href;link.download=filename;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
let all=[], results=[], skipped=0, demo=false, serial=0, chat=0, branch=0, start=0, pathRows=[], hitIndex=-1;
let comparing=false, reference=1, splitStart=0, splitView=null;
const perPage=40, perView=30, perSide=15;
function status(text){
  $("status").textContent=text;$("status").hidden=!text;
}
function translate(){
  document.documentElement.lang=zh?"zh":"en";$("lang").textContent=zh?"English":"中文";
  document.querySelectorAll("[data-t]").forEach(node=>{node.textContent=t(node.dataset.t);});
  for(const key of ["query","prev","next","older","newer","path","refPrev","refNext"]){
    $(key).setAttribute("aria-label",t(key));$(key).title=t(key);
  }
  $("query").placeholder=t("query");
}
function reset(records,example=false,rejected=0,info=null,phrase="") {
  SnapUI.onReset();
  if($("clueDesk").open)forgetClues();
  $("clues").disabled=!records.length;
  clearTimeout(debounce);serial++;all=records;skipped=rejected;demo=example;
  selection=info;selectionNote();
  $("query").value=phrase;$("withTitle").checked=false;
  $("sample").hidden=!demo;status("");query();
}
function sample() {reset(parsePart(JSON.stringify(examples())).records,true);}
let selection=null,packageState=null;
const readableSize=n=>n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KiB":(n/1048576).toFixed(1)+" MiB";
function selectionNote(){
  const box=$("selectionNote"),info=selection;
  box.hidden=!info;
  if(!info){box.textContent="";return;}
  const a=info.selected,b=info.available;
  const count=zh?"已选 "+a+" / "+b+" 个分卷":a+" of "+b+" parts selected";
  const number=zh?"扫描 "+info.scanned+" 条，载入 "+all.length+" 条":info.scanned+" scanned, "+all.length+" loaded";
  const limit=zh?"搜索只覆盖已载入的对话。更换范围请重新打开文件。":"Search covers the loaded conversations. Reopen the file for another selection.";
  const gap=info.broken?(zh?" · 分支无法核对，跳过 "+info.broken+" 条":" · Skipped "+info.broken+" without reliable paths"):"";
  box.textContent=count+" · "+number+gap+((info.filtered||a!==b)?" · "+limit:"");
}
function modalMessage(text=""){
  $("failure").hidden=!text;$("failure").textContent=text;
}
function description(err,zip=false){
  return Object.hasOwn(labels,err.message)?t(err.message):t(zip?"zipBad":"encoding");
}
function currentSelection(){
  return packageState.files.filter((_,i)=>packageState.ticks[i].checked);
}
function updateDialog(){
  if(!packageState)return;
  const state=packageState,selected=currentSelection(),mode=$("phraseMode").value;
  const field=mode?$("scanClues"):$("phrase"),q=field.value.trim();
  $("phrase").hidden=!!mode;$("scanClues").hidden=!mode;
  $("phraseNote").textContent=t(mode?"scanHelp":"phraseNote");
  $("phrase").setAttribute("aria-label",t("scanOne"));
  $("scanClues").setAttribute("aria-label",t("clueLabel"));
  $("tryPhrase").textContent=t(mode?"sameClues":"tryPhrase");
  const {error,total}=ChatArchive.choice(selected,field.value,mode);
  $("size").textContent=selected.length+" / "+state.files.length+" · "+readableSize(total);
  $("pickAll").textContent=t(selected.length===state.files.length?"selectNone":"selectAll");
  $("importChecked").textContent=t(state.busy?"reading":q?"scanParts":"useParts");
  $("importChecked").disabled=!!error || state.busy;
  for(const c of [...state.ticks,$("pickAll"),$("phrase"),$("tryPhrase"),$("phraseMode"),$("scanClues")])c.disabled=state.busy;
  modalMessage(error?t(error):"");
}
function showParts({files,other},sampleZip=null){
  status("");
  const state=packageState={files,other,sampleZip,ticks:[],busy:false};
  const zipped=other!==undefined;
  $("archiveSub").textContent=zipped?
    (zh?"只解压勾选的对话文件。其余 "+other+" 个条目会跳过。":
    "Only checked conversation files are decompressed. "+other+" other ZIP entries will be skipped."):
    t("zipLimit");
  $("demoHelp").hidden=!sampleZip;
  $("phraseMode").value="";$("scanClues").value="";
  $("phrase").value="";$("phrase").placeholder=t("phraseHint");
  $("meter").hidden=true;$("progressText").textContent="";
  $("parts").setAttribute("aria-label",t("parts"));
  $("progress").setAttribute("aria-label",t("reading"));
  const list=document.createDocumentFragment();
  const fit=ChatArchive.choice(files,"x").error==="";
  const mixed=files.some(f=>f.number===-1)&&files.some(f=>f.number>=0);
  for(const f of files){
    const label=el("label"),box=el("input");box.type="checkbox";
    box.checked=fit&&!mixed;box.onchange=updateDialog;
    const title=f.name || (zh?"文件 ":"File ")+f.source;
    label.append(box,el("b",null,title),el("span","meta",readableSize(f.size)));
    list.append(label);state.ticks.push(box);
  }
  $("parts").replaceChildren(list);
  updateDialog();$("archive").showModal();$("archive").scrollTop=0;
  $("parts").scrollTop=0;
  if(fit && !mixed)$("phrase").focus({preventScroll:true});
  else state.ticks[0]?.focus({preventScroll:true});
}
function releaseDialog(){
  packageState=null;
  $("parts").replaceChildren();$("phrase").value="";$("scanClues").value="";$("phraseMode").value="";
  $("archiveSub").textContent=$("progressText").textContent=$("size").textContent="";
  modalMessage();
  if($("archive").open)$("archive").close();
}
function stopRead(){
  if(packageState){serial++;releaseDialog();}
}
$("cancelRead").onclick=stopRead;
$("archive").oncancel=e=>{e.preventDefault();stopRead();};
$("archive").onclose=()=>{if(!$("archive").open && packageState)stopRead();};
$("pickAll").onclick=()=>{
  if(!packageState||packageState.busy)return;
  const checked=packageState.ticks.some(c=>!c.checked);
  for(const box of packageState.ticks)box.checked=checked;
  updateDialog();
};
$("tryPhrase").onclick=()=>{
  if(!packageState?.sampleZip||packageState.busy)return;
  const multi=!!$("phraseMode").value;
  const field=multi?$("scanClues"):$("phrase");
  field.value=multi?"u: itinerary\na: Lantern Bay":"Lantern Bay";
  updateDialog();field.focus();
};
$("saveZip").onclick=()=>{
  if(packageState?.sampleZip)download(packageState.sampleZip,"application/zip","branch-reader-example.zip");
};
$("tryZip").onclick=()=>{
  const bytes=Uint8Array.from(atob($("sampleZip").textContent.trim()),c=>c.charCodeAt(0));
  loadFiles([new File([bytes],"example.zip",{type:"application/zip"})],bytes);
};
$("phrase").oninput=$("scanClues").oninput=updateDialog;
$("phraseMode").onchange=updateDialog;
$("phrase").onkeydown=e=>{
  if(e.key==="Enter"&&!e.isComposing){e.preventDefault();$("importChecked").click();}
};
$("importChecked").onclick=async()=>{
  const state=packageState;
  if(!state || state.busy)return;
  const mode=$("phraseMode").value;
  const files=currentSelection(),phrase=(mode?$("scanClues"):$("phrase")).value.trim();
  const run=++serial;
  state.busy=true;updateDialog();
  $("meter").hidden=false;$("progress").value=0;
  const live=()=>serial===run && state===packageState && $("archive").open;
  try{
    const result=await ChatArchive.collect(files,phrase,p=>{
      $("progress").value=p.processed/Math.max(1,p.total);
      $("progressText").textContent=readableSize(p.processed)+" / "+readableSize(p.total)+
        (zh?" · 已扫描 "+p.scanned+" 条":" · "+p.scanned+" scanned");
    },live,mode);
    if(!live())return;
    const info={filtered:!!phrase,selected:files.length,available:state.files.length,scanned:result.scanned,broken:result.broken||0};
    releaseDialog();
    reset(result.records,!!state.sampleZip,result.rejected,info,mode?"":phrase);
    if(mode)openClues(phrase);
    else $("query").focus({preventScroll:true});
  }catch(err){
    if(!live())return;
    state.busy=false;$("meter").hidden=true;
    updateDialog();modalMessage(description(err,state.other!==undefined));
    $("failure").scrollIntoView({block:"nearest"});
  }
};

async function loadFiles(input,sampleZip=null) {
  const files=Array.from(input);
  if(!files.length || !$("changes").hidden || $("archive").open || $("clip").open || $("clueDesk").open)return;
  const run=++serial;
  const zipped=files.some(f=>/\.zip$/i.test(f.name) || f.type==="application/zip");
  status(t("reading"));
  let ordinal=0;
  try{
    if(zipped){
      if(files.length!==1)throw Error("zipOne");
      const index=await ChatArchive.inspect(files[0]);
      if(serial===run)showParts(index,sampleZip);
      return;
    }
    if(files.length>LIMIT.files)throw Error("big");
    const loose=ChatArchive.loose(files);
    if(files.reduce((n,f)=>n+f.size,0)>LIMIT.bytes){
      showParts({files:loose});return;
    }
    const result=await ChatArchive.collect(loose,"",p=>{ordinal=p.source;},()=>serial===run);
    if(serial===run)reset(result.records,false,result.rejected);
  }catch(err){
    if(run!==serial)return;
    const reason=description(err,zipped);
    status((ordinal?"#"+ordinal+" · ":"")+reason+(all.length?(zh?" 已保留先前内容。":" Previous view retained."):""));
  }
}


let clueEpoch=0,clueList=[],clueSpec=null,clueAt=0,clueText="",clueSkipped=0,clueFocus=null;
const clueLetter=i=>String.fromCharCode(65+i);
const pathName=n=>(zh?"路径 ":"Path ")+(n+1);
const numbers=positions=>positions.map((n,i)=>n?i:-1).filter(i=>i>=0);
const clueChoice=(label,fn,cls="")=>{
  const button=el("button",cls,label);button.type="button";button.onclick=fn;
  return button;
};
function clueNotice(text,error=false){
  $("clueNotice").textContent=text;$("clueNotice").classList.toggle("error",error);
}
function clearCluePanel(){
  clueEpoch++;clueList=[];clueSpec=null;clueAt=0;clueText="";clueSkipped=0;
  $("cluePanel").replaceChildren();$("clueChoose").replaceChildren();
  $("clueBrowse").hidden=true;$("runClues").disabled=false;clueNotice(t("clueReady"));
}
function forgetClues(){
  clearCluePanel();$("clueInput").value="";$("clueScope").textContent="";
  if($("clueDesk").open)$("clueDesk").close();
}
function clearTrail(){
  clueFocus=null;
  $("clueTrail").hidden=true;$("clueTrail").replaceChildren();
}
function openClues(text="",preferRecord=null){
  if(!all.length||$("archive").open||$("clip").open||$("clueDesk").open)return;
  clearTimeout(debounce);
  if(lastQuery!==$("query").value)query();
  clearCluePanel();
  $("clueScope").textContent=zh?"检查已载入的 "+all.length+" 条对话，每条单独计算。":
    "Checking "+all.length+" loaded "+(all.length===1?"conversation":"conversations")+". Each is searched separately.";
  $("clueExamples").hidden=!demo||!all.some(r=>r.title==="Designing a night train map");
  $("clueInput").value=text;
  for(const key of ["clueChoose","cluePrev","clueNext"])$(key).setAttribute("aria-label",t(key));
  $("clueDesk").showModal();$("clueDesk").scrollTop=0;
  if(!text||innerWidth>670)$("clueInput").focus({preventScroll:true});
  if(text)runClues(preferRecord);
}
async function runClues(preferRecord=null,scroll=false){
  if(!$("clueDesk").open)return;
  clearCluePanel();
  let spec;
  const raw=$("clueInput").value;
  try{spec=CluePaths.phrases(raw);}
  catch(e){clueNotice(description(e),true);$("clueInput").focus();return;}
  const ticket=clueEpoch,active=()=>ticket===clueEpoch&&$("clueDesk").open&&$("clueInput").value===raw;
  const found=[];
  let skipped=0;
  $("runClues").disabled=true;clueNotice(t("clueBusy"));
  await new Promise(resolve=>setTimeout(resolve,0));
  let last=performance.now();
  for(const rec of all){
    if(!active())return;
    const r=CluePaths.inspect(rec,spec);
    if(r?.kind==="broken")skipped++;
    else if(r)found.push({rec,part:r.kind==="split",rank:r.best?r.best.last-r.best.first:-r.max});
    if(performance.now()-last>36){
      await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();
    }
  }
  if(!active())return;
  found.sort((a,b)=>Number(a.part)-Number(b.part)||a.rank-b.rank);
  clueList=found;clueSpec=spec;clueSkipped=skipped;clueText=raw;
  $("runClues").disabled=false;
  showClueResult(Math.max(0,found.findIndex(item=>item.rec===preferRecord)));
  if(scroll&&innerWidth<=670)$("clueNotice").scrollIntoView({block:"start"});
}
function showClueResult(index){
  if(!clueSpec||$("clueInput").value!==clueText)return;
  const total=clueList.length;
  const skipped=clueSkipped?(zh?" · 跳过无法核对分支的对话 "+clueSkipped:" · "+clueSkipped+" skipped for uncertain paths"):"";
  if(!total){clueNotice(t("clueEmpty")+skipped);return;}
  if(index<0||index>=total)return;
  clueAt=index;
  const count=clueList.filter(x=>!x.part).length;
  clueNotice((zh?"同一路径 "+count+" · 分散在不同路径 "+(total-count):
    count+" together · "+(total-count)+" split across paths")+skipped);
  $("clueBrowse").hidden=total===1;
  $("cluePrev").disabled=!index;$("clueNext").disabled=index+1===total;
  const start=Math.max(0,Math.min(index-25,total-50)),options=document.createDocumentFragment();
  for(let n=start;n<Math.min(start+50,total);n++){
    const item=clueList[n],name=item.rec.title||t("untitled");
    const label=(n+1)+" / "+total+" · "+(Array.from(name).length>72?Array.from(name).slice(0,71).join("")+"…":name);
    const opt=el("option",null,label);opt.value=String(n);options.append(opt);
  }
  $("clueChoose").replaceChildren(options);$("clueChoose").value=String(index);
  const rec=clueList[index].rec,spec=clueSpec,raw=clueText;
  const model=CluePaths.inspect(rec,spec,true);
  const box=$("cluePanel"),split=model.kind==="split";
  box.replaceChildren();
  const title=el("h3",null,rec.title||t("untitled"));
  title.dir="auto";box.append(title);
  if(!demo){
    const origin=el("p","meta",(zh?"文件 ":"File ")+rec.source+" · #"+rec.number+(rec.dateText?" · "+rec.dateText:""));
    origin.id="clueOrigin";box.append(origin);
  }
  const note=el("div","clueVerdict"+(split?"":" joined"));
  const paths=split?model.cover:[model.best];
  const open=(path,task="read",other=null)=>{
    if(!clueSpec||!$("clueDesk").open||$("clueInput").value!==raw||clueList[clueAt]?.rec!==rec)return;
    forgetClues();clearTimeout(debounce);
    $("query").value="";query();
    const i=results.findIndex(item=>item.record===rec);
    if(i<0)return;
    showBook(i);
    clueFocus={rec,spec,raw,path,other,which:numbers(path.positions).sort((a,b)=>path.positions[a]-path.positions[b])[0]};
    branch=path.branch;
    if(other){reference=other.branch;comparing=true;}
    drawPath();
    if(task==="clip"){
      openExcerpt(path);
      return;
    }
    const anchor=$("clueTrail").querySelector("button");
    anchor?.focus({preventScroll:true});
    $("clueTrail").scrollIntoView({block:"nearest"});
  };
  if(split){
    const n=paths.length;
    note.append(el("strong",null,zh?"至少要看 "+n+" 条路径":n+" paths needed"),
      el("p",null,zh?"每条线索都出现过。单条路径最多包含 "+model.max+" / "+spec.length+" 条。":
        "Every clue appears. A single path contains at most "+model.max+" of "+spec.length+"."));
  }else{
    const {first,last,branch}=model.best,span="#"+first+(first===last?"":"–"+last);
    note.append(el("strong",null,pathName(branch)+" · "+span),
      el("p",null,zh?model.count+" 条路径包含所有线索。最短片段共 "+(last-first+1)+" 条可见消息。":
      model.count+(model.count===1?" matching path":" matching paths")+". Shortest span covers "+
        (last-first+1)+(first===last?" visible message.":" visible messages.")));
  }
  box.append(note);
  const legend=el("ul","clueLabels");
  for(const [i,q] of spec.entries()){
    const li=el("li");
    li.append(el("b",null,clueLetter(i)));
    if(q.role)li.append(el("small",null,t(q.role)));
    const body=el("span",null,q.text);body.dir="auto";li.append(body);
    legend.append(li);
  }
  box.append(legend);
  const grid=el("div","clueGrid");
  for(const path of paths){
    const line=el("div","clueRoute"),cells=el("div","clueCells");
    line.append(el("strong",null,pathName(path.branch)));
    for(const [i,n] of path.positions.entries()){
      const cell=el("span",n?"hasClue":"",clueLetter(i)+(n?" #"+n:" —"));
      cell.title=n?(zh?"第 "+n+" 条消息":"Message #"+n):(zh?"该路径没有此线索":"Absent from this path");
      cells.append(cell);
    }
    line.append(cells);
    const button=clueChoice(t(split?"clueRead":"clueOpen"),()=>open(path));
    button.setAttribute("aria-label",button.textContent+" "+(path.branch+1));
    line.append(button);grid.append(line);
  }
  box.append(grid);
  const choice=el("div","clueChoice");
  if(split){
    // Comparing always opens two actual paths, even when the cover is larger.
    const label=paths.length===2?t("compare"):(zh?"对照前两条路径":"Compare first two paths");
    const compare=clueChoice(label,()=>open(paths[0],"compare",paths[1]),"primary");
    compare.id="clueCompare";choice.append(compare);
  }else if(model.best.last-model.best.first<40){
    const clip=clueChoice(t("clueClip"),()=>open(model.best,"clip"),"primary");
    clip.id="clueClip";choice.append(clip);
  }else{
    choice.append(el("span","meta",zh?"超过 40 条消息，请在原文中选取更短的摘录。":
      "Over 40 messages. Select a shorter excerpt in the reader."));
  }
  box.append(choice);
  if(split){
    const proof=el("details");proof.id="clueProof";
    const keys=model.witnesses.map(w=>clueLetter(w.omit)).join(" + ");
    proof.append(el("summary",null,zh?"无法共存的最小组合 · "+keys:"Smallest conflict · "+keys));
    proof.append(el("p",null,zh?"以上线索没有同时出现在任何一条路径。每次去掉其中一条，剩余部分就能在下面的路径中找到。":
      "These clues never share a path. Drop any one of them and the rest of this group appear together."));
    for(const w of model.witnesses){
      const button=clueChoice((zh?"略去 ":"Omit ")+clueLetter(w.omit)+" → "+pathName(w.path.branch),()=>open(w.path));
      proof.append(button);
    }
    box.append(proof);
  }
  box.append(el("p","meta",split?(zh?"只比较原有路径，不会拼接回答。# 表示路径内的消息编号。":
    "Each path stays separate. # marks a message number on that path."):
    (zh?"每个编号对应一条命中消息。摘录仅预选命中项，保存前可调整。":
    "Numbers mark matching messages. The excerpt starts with just those messages checked.")));
}
function drawTrail(){
  const bar=$("clueTrail"),f=clueFocus;
  bar.replaceChildren();bar.hidden=!f;
  if(!f)return;
  bar.append(clueChoice(t("clueBack"),()=>openClues(f.raw,f.rec),"back"));
  for(const p of [f.path,f.other].filter(Boolean)){
    for(const i of numbers(p.positions)){
      const link=clueChoice((f.other?pathName(p.branch)+" · ":"")+clueLetter(i)+" #"+p.positions[i],()=>{
        if(p!==f.path)[f.path,f.other]=[f.other,f.path];
        f.which=i;branch=p.branch;comparing=false;drawPath();
        $("clueTrail").querySelector("button[aria-pressed=true]")?.focus({preventScroll:true});
        $("messageList").scrollIntoView({block:"nearest"});
      });
      link.setAttribute("aria-pressed",String(!comparing&&p===f.path&&f.which===i));
      link.title=f.spec[i].text;bar.append(link);
    }
  }
  bar.append(clueChoice(t("clueClear"),()=>{clearTrail();drawPath(true);$("clues").focus();},"plain clearTrail"));
}
$("clues").onclick=()=>{clearTimeout(debounce);openClues(clueFocus?.raw||(!demo||!all.some(r=>r.title==="Designing a night train map")?"":"Pine Valley\nLantern Bay"),clueFocus?.rec);};
$("runClues").onclick=()=>runClues(null,true);
$("cluePrev").onclick=()=>showClueResult(clueAt-1);
$("clueNext").onclick=()=>showClueResult(clueAt+1);
$("clueChoose").onchange=()=>showClueResult(Number($("clueChoose").value));
$("clueInput").oninput=clearCluePanel;
$("clueInput").onkeydown=e=>{
  if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();runClues(null,true);}
};
$("apartClues").onclick=()=>{$("clueInput").value="Pine Valley\nLantern Bay";runClues(null,true);};
$("sameClues").onclick=()=>{$("clueInput").value="u: itinerary\na: Lantern Bay";runClues(null,true);};
$("closeClue").onclick=forgetClues;
$("clueDesk").onclose=()=>{if(!$("clueDesk").open)forgetClues();};

function query(){
  clearTrail();
  const q=$("query").value;
  lastQuery=q;
  results=[];
  for(const record of all){
    const m=matching(record,q);
    if(m)results.push({record,hit:m.hit});
  }
  chat=0;branch=0;start=0;drawBookList();showBook(0);
}
function drawBookList(){
  const base=Math.floor(chat/perPage)*perPage;
  const count=results.length;
  $("count").textContent=(zh?"匹配 ":"Showing ")+count+" / "+all.length+(skipped?(zh?" · 跳过 ":" · Skipped ")+skipped:"");
  $("books").hidden=count<=perPage;$("older").disabled=!base;$("newer").disabled=base+perPage>=count;
  $("bookPage").textContent=(base+1)+"–"+Math.min(base+perPage,count);
  const frag=document.createDocumentFragment();
  for(let i=base;i<Math.min(base+perPage,count);i++) {
    const rec=results[i].record;
    const button=el("button","entry");
    button.append(el("strong",null,rec.title||t("untitled")));
    const howmany=rec.orderOnly?t("fileOrder"):zh?rec.tips.length+" 条路径":rec.tips.length+(rec.tips.length===1?" path":" paths");
    const place=demo?t("artificial"):(zh?"文件 ":"File ")+rec.source+" · #"+rec.number;
    button.append(el("small",null,[rec.provider,howmany,rec.dateText||place].join("  ·  ")));
    if(results[i].hit!==null)button.append(el("small","where",t(results[i].fromComparison?"located":"hit")));
    button.onclick=()=>showBook(i);frag.append(button);
  }
  $("history").replaceChildren(frag);
}
function showBook(index,keep=false){
  if(!keep)clearTrail();
  if($("clip").open)closeExcerpt();
  if(!keep) {
    comparing=false;reference=1;splitStart=0;
    clearComparison();
  }
  if(!results.length) {
    $("reading").hidden=true;$("empty").hidden=false;
    $("empty").textContent=t(all.length?"none":"empty");
    hitIndex=-1;pathRows=[];$("path").replaceChildren();$("messageList").replaceChildren();$("title").textContent="";
    $("about").textContent=$("pathTag").textContent=$("warning").textContent="";$("strip").replaceChildren();
    return;
  }
  $("reading").hidden=false;$("empty").hidden=true;
  const pageChanged=Math.floor(index/perPage)!==Math.floor(chat/perPage);
  chat=index;
  if(pageChanged){drawBookList();$("history").scrollTop=$("history").scrollLeft=0;}
  $("history").querySelector("[aria-current]")?.removeAttribute("aria-current");
  $("history").children[index%perPage].setAttribute("aria-current","true");
  const {record:r,hit}=results[index];
  $("title").textContent=r.title||t("untitled");
  const origin=demo?t("artificial"):(zh?"文件 ":"File ")+r.source+" · #"+r.number;
  $("about").textContent=[r.provider,origin,r.dateText,zh?r.visible+" 个可见节点":r.visible+" visible nodes"].filter(Boolean).join("   ·   ");
  if(!keep)branch=Math.max(0,findBranch(r,hit));
  drawPath(keep);
}
function drawPath(keep=false) {
  if($("clip").open)closeExcerpt();
  const {record:r,hit}=results[chat];
  if(clueFocus?.other&&comparing&&clueFocus.other.branch===branch&&clueFocus.path.branch===reference){
    [clueFocus.path,clueFocus.other]=[clueFocus.other,clueFocus.path];
    clueFocus.which=numbers(clueFocus.path.positions)[0];
  }
  if(clueFocus&&(clueFocus.rec!==r||clueFocus.path.branch!==branch||
    comparing&&clueFocus.other&&clueFocus.other.branch!==reference))clearTrail();
  drawTrail();
  const count=r.tips.length;
  $("compare").hidden=count<2;
  if(count<2)comparing=false;
  if(reference===branch||reference>=count)reference=branch===0?1:0;
  if(!keep)splitStart=0;
  drawOptions($("path"),r,branch);
  $("prev").disabled=!branch;$("next").disabled=branch+1>=count;
  const current=trace(r,r.tips[branch]);
  pathRows=current.rows;
  $("excerpt").disabled=!pathRows.length;
  const head=comparing ? trace(r,r.tips[reference]).rows : branch ? trace(r,r.tips[0]).rows : [];
  const common=sharedPrefix(head,pathRows);
  const suffix=branch&&!comparing ? (zh?" · 与路径 1 共享前 "+common+" 条":" · "+common+" shared with path 1") : "";
  $("pathTag").textContent=(zh?pathRows.length+" 条消息":pathRows.length+" messages")+suffix;
  const strip=el("span","strip");
  for(let i=0;i<Math.min(48,pathRows.length);i++){
    const p=Math.floor(i*pathRows.length/Math.min(48,pathRows.length));
    strip.append(el("span","tick "+(p<common?"shared":pathRows[p].role)));
  }
  $("strip").replaceChildren(strip);
  hitIndex=clueFocus?clueFocus.path.positions[clueFocus.which]-1:pathRows.findIndex(m=>m.id===hit);
  const warnings=[];
  if(r.orderOnly)warnings.push(t("orderNote"));
  else if(r.selected===null)warnings.push(t("fallback"));
  if(current.incomplete||r.bad)warnings.push(t("broken"));
  if(hit!==null && hitIndex<0)warnings.push(t("hitGone"));
  $("warning").textContent=warnings.join(" ");$("warning").hidden=!warnings.length;
  if(!keep)start=Math.floor(Math.max(0,hitIndex>=0?hitIndex:common-1)/perView)*perView;
  $("messageList").hidden=comparing;
  $("compare").setAttribute("aria-pressed",String(comparing));
  if(comparing){
    $("messageList").replaceChildren();$("messages").hidden=true;
    splitView=splitPaths(pathRows,head);
    drawComparison(r);
  }else{
    clearComparison();drawMessages();
  }
}
function drawOptions(select,r,selected,exclude=-1){
  const count=r.tips.length;
  const first=Math.max(0,Math.min(selected-40,count-80));
  const frag=document.createDocumentFragment();
  for(let i=first;i<Math.min(count,first+80);i++){
    const tip=r.tips[i],body=r.nodes.get(tip).text.body;
    const label=r.selected===null?t("unmarked"):tip===r.selected?t("current"):t("other");
    const opt=el("option",null,r.orderOnly?t("fileOrder"):label+" "+(i+1)+"/"+count+" · "+body.slice(0,52).replace(/\s+/g," "));
    opt.value=String(i);opt.disabled=i===exclude;frag.append(opt);
  }
  select.replaceChildren(frag);select.value=String(selected);
}
function messageItem(m,j,term,side=branch){
  const f=clueFocus,p=f&&(side===f.path.branch?f.path:f.other?.branch===side?f.other:null);
  const tags=p?numbers(p.positions).filter(i=>p.positions[i]===j+1):[];
  const selected=p===f?.path&&tags.includes(f?.which);
  if(tags.length)term=f.spec[selected?f.which:tags[0]].folded;
  const item=el("article","message "+m.role+(selected||m.id===results[chat].hit?" jump":""));
  const avatar=el("span","avatar",m.role==="user"?"U":"A");
  avatar.setAttribute("aria-hidden","true");
  const content=el("div"),head=el("h3","role",t(m.role));
  head.append(el("small",null,"#"+(j+1)));
  if(tags.length)head.append(el("span","tag",tags.map(clueLetter).join(" + ")));
  const body=el("div","msg");
  const draw=(long=false)=>{
    const text=m.body,bounds=literalRange(text,term),hit=bounds?bounds[0]:-1;
    const clip=text.length>6500&&!long;
    let left=clip&&hit>6000 ? Math.min(hit-1200,text.length-6500) : 0;
    let right=clip?left+6500:text.length;
    if(left>0&&text.charCodeAt(left)>=0xdc00&&text.charCodeAt(left)<=0xdfff)left--;
    if(right<text.length&&text.charCodeAt(right)>=0xdc00&&text.charCodeAt(right)<=0xdfff)right++;
    body.replaceChildren();
    if(left)body.append("…");
    if(bounds)body.append(text.slice(left,hit),el("mark",null,text.slice(hit,bounds[1])),text.slice(bounds[1],right));
    else body.append(text.slice(left,right));
    if(right<text.length)body.append("…");
    if(text.length>6500){
      const expand=el("button","plain",t(long?"less":"more"));
      expand.onclick=()=>draw(!long);body.append(expand);
    }
  };
  draw();content.append(head,body);
  if(m.omitted)content.append(el("div","meta",m.omitted+" "+t("omitted")));
  item.append(avatar,content);return item;
}
function drawMessages() {
  const end=Math.min(start+perView,pathRows.length),frag=document.createDocumentFragment();
  const term=$("query").value.trim().toLowerCase();
  for(let j=start;j<end;j++){
    frag.append(messageItem(pathRows[j],j,term));
  }
  $("messageList").replaceChildren(frag);
  $("messages").hidden=pathRows.length<=perView;
  $("range").textContent=(start+1)+"–"+end+" / "+pathRows.length;
  $("up").disabled=!start;$("down").disabled=end>=pathRows.length;
  const hit=$("messageList").querySelector(".jump");
  $("messageList").scrollTop=hit?Math.max(0,hit.offsetTop-$("messageList").offsetTop-15):0;
}
function clearComparison(){
  splitView=null;
  $("comparison").hidden=true;$("context").open=false;
  for(const id of ["reference","splitNote","contextBody","selectionTitle","selectionList","referenceTitle","referenceList","splitRange"])
    $(id).replaceChildren();
}
function drawComparison(r){
  $("comparison").hidden=false;
  drawOptions($("reference"),r,reference,branch);
  $("refPrev").disabled=adjacentReference(r.tips.length,branch,reference,-1)===null;
  $("refNext").disabled=adjacentReference(r.tips.length,branch,reference,1)===null;
  const {shared,last,left,right}=splitView;
  $("splitNote").textContent=zh?"共同消息 "+shared+" 条 · 从第 "+(shared+1)+" 条开始对照":
    shared+" shared "+(shared===1?"message":"messages")+" · Compare from #"+(shared+1);
  $("context").hidden=!last;
  if(last){
    const excerpt=last.body.length>600?last.body.slice(0,600)+"…":last.body;
    $("contextBody").textContent=t(last.role)+" · "+(excerpt||"")+
      (last.omitted?" ["+last.omitted+" "+t("omitted")+"]":"");
  }else $("contextBody").textContent="";
  $("selectionTitle").textContent=(zh?"阅读路径 ":"Reading path ")+(branch+1)+(zh?" · 导出此路径":" · Export");
  $("referenceTitle").textContent=(zh?"对照路径 ":"Reference path ")+(reference+1);
  drawSplitPage();
}
function drawSplitPage(){
  const {shared,left,right}=splitView;
  const length=Math.max(left.length,right.length);
  const term=$("query").value.trim().toLowerCase();
  for(const [list,rows] of [[$("selectionList"),left],[$("referenceList"),right]]){
    const frag=document.createDocumentFragment();
    for(let i=splitStart;i<Math.min(splitStart+perSide,rows.length);i++)
      frag.append(messageItem(rows[i],shared+i,term,rows===left?branch:reference));
    if(rows.length<=splitStart)frag.append(el("p","empty",t("ends")));
    list.replaceChildren(frag);list.scrollTop=0;
  }
  $("splitPager").hidden=length<=perSide;
  $("splitRange").textContent="#"+(shared+splitStart+1)+"–"+(shared+Math.min(length,splitStart+perSide))+" / "+(shared+length);
  $("earlier").disabled=splitStart===0;
  $("later").disabled=splitStart+perSide>=length;
}
let clipRows=null,clipSkip=new Set(),clipDraft=null,clipTimer=null;
let clipChoice=null,reviewKey=null;
function previewFrame() {
  const frame=el("iframe");
  frame.id="clipPreview";frame.hidden=true;
  frame.title=t("clipPreview");frame.setAttribute("sandbox","");
  frame.setAttribute("referrerpolicy","no-referrer");
  return frame;
}
function clearDraft(replaceHTML=false) {
  clearTimeout(clipTimer);
  clipDraft=null;
  $("clipSave").disabled=true;
  $("clipPreview").hidden=$("clipSource").hidden=true;
  // A slow frame must not finish after a change or leave the previous
  // excerpt underneath a new selection, particularly while adding a mask.
  const frame=$("clipPreview");
  frame.onload=null;
  if(!replaceHTML&&frame.hasAttribute("srcdoc"))frame.replaceWith(previewFrame());
  $("clipSource").textContent=$("clipSize").textContent=$("clipCounts").textContent="";
  reviewKey=null;
  $("clipReview").hidden=true;
  $("reviewTitle").textContent=$("reviewDetail").textContent=$("reviewWhere").textContent="";
  $("clipMore").setAttribute("aria-pressed","false");
  $("clipExact").setAttribute("aria-pressed","false");
  $("clipNotice").hidden=$("clipError").hidden=true;
  $("clipNotice").textContent=$("clipError").textContent="";
  $("clipPlaceholder").hidden=false;
}
function forgetExcerpt(){
  clearDraft();
  clipRows=null;clipChoice=null;clipSkip.clear();
  $("clipFirst").value=$("clipLast").value=$("clipTerms").value="";
  $("clipChecks").replaceChildren();$("clipScope").textContent="";
}
function closeExcerpt() {
  if($("clip").open)$("clip").close();
  forgetExcerpt();
}
function clipWarning(e) {
  const key=e.message==="clipTerms"?"clipTermsError":e.message;
  $("clipError").textContent=t(labels[key]?key:"clipRange");
  $("clipError").hidden=false;
}
function readExcerpt(){
  if(!clipRows||clipRows!==pathRows||!$("clip").open)throw Error("clipRange");
  const first=$("clipFirst").valueAsNumber, last=$("clipLast").valueAsNumber;
  const terms=$("clipTerms").value;
  const review=reviewMasks(clipRows,first,last,clipSkip,terms);
  const key=JSON.stringify([first,last,[...clipSkip],terms]);
  const choice=clipChoice?.key===key ? clipChoice.mode : null;
  const useMore=choice==="more" && !!review.more;
  const doc=useMore ? review.more : review.exact;
  const needsChoice=!!review.more || review.unavailable;
  const allowed=!needsChoice || useMore || choice==="exact";
  const format=$("clipFormat").value;
  return {doc,format,text:excerptFile(doc,zh,format),review,key,choice,allowed};
}
function showReview({review,choice,key}){
  if(!review.more && !review.unavailable)return;
  const {additional,positions,locations,unavailable}=review;
  const more=choice==="more" && !unavailable;
  const places=positions.map(n=>{
    const lines=locations.filter(item=>item.n===n).map(r=>r.from===r.to?r.from:r.from+"–"+r.to);
    if(!lines.length)return "";
    const numbers=[...new Set(lines)].join(zh?"、":", ");
    return zh?"#"+n+" 原文第 "+numbers+" 行":
      "#"+n+" · source line"+(/[,–]/.test(numbers)?"s ":" ")+numbers;
  }).filter(Boolean).join("  /  ")+(additional>locations.length?" …":"");
  reviewKey=key;
  $("clipReview").hidden=false;
  $("clipReview").classList.toggle("chosen",more);
  $("clipMore").hidden=unavailable;
  $("clipMore").setAttribute("aria-pressed",String(more));
  $("clipExact").setAttribute("aria-pressed",String(choice==="exact"));
  $("reviewTitle").textContent=t(unavailable?"clipMissing":more?"clipChecked":choice==="exact"?"clipLiteral":"clipCheck");
  $("reviewWhere").hidden=unavailable;
  $("reviewWhere").textContent=unavailable?"":(zh?"额外 "+additional+" 处":additional+" more "+(additional===1?"place":"places"))+" · "+places;
  $("reviewDetail").textContent=unavailable?t("clipFallback"):zh?
    "已检查大小写、全半角、换行及部分不可见字符。可能误遮或遗漏，请核对完整预览。":
    "Checked case, width, line breaks and some invisible characters. Other spellings can slip through. Review the full preview for missed or unintended matches.";
}
function previewExcerpt() {
  if(!$("clip").open){clearDraft();return;}
  clearDraft($("clipFormat").value==="html");
  try{
    const state=readExcerpt();
    const {doc:{messages,hits},format,text,key,allowed}=state;
    showReview(state);
    const counts=hits.length===1?(zh?"完全匹配 "+hits[0]+" 处":hits[0]+" exact match"+(hits[0]===1?"":"es")):
      hits.length?(zh?"各词完全匹配次数 ":"Exact matches in order  ")+hits.join(" / "):(zh?"未设置隐藏词":"No masking terms");
    $("clipCounts").textContent=(zh?"保留 "+messages.length+" 条正文":messages.length+" message"+(messages.length===1?"":"s"))+
      " · "+counts;
    const missing=hits.flatMap((count,i)=>count?[]:[i+1]);
    if(missing.length) {
      $("clipNotice").textContent=t("clipNotice")+" · "+missing.map(n=>"#"+n).join(", ");
      $("clipNotice").hidden=false;
    }
    $("clipSize").textContent=readableSize(new Blob([text]).size);
    function ready(){
      $("clipPlaceholder").hidden=true;
      clipDraft={text,format,key,allowed};$("clipSave").disabled=!allowed;
    }
    if(format==="html") {
      const frame=previewFrame();
      frame.onload=()=>{
        if(frame!==$("clipPreview")||!$("clip").open)return;
        frame.onload=null;frame.hidden=false;ready();
      };
      frame.srcdoc=text;
      $("clipPreview").replaceWith(frame);
    }else{
      $("clipSource").textContent=text;$("clipSource").hidden=false;
      $("clipSource").scrollTop=0;ready();
    }
  }catch(e){clearDraft();clipWarning(e);}
}
function updateChecks(){
  clipChoice=null;
  $("clipChecks").replaceChildren();
  if(!$("clip").open){clearDraft();return;}
  const first=$("clipFirst").valueAsNumber,last=$("clipLast").valueAsNumber;
  try{
    const range=excerptWindow(clipRows,first,last);
    range.forEach((msg,i)=>{
      const n=first+i,opt=el("label"),box=el("input");
      box.type="checkbox";box.autocomplete="off";box.disabled=!msg.body.trim();box.checked=!box.disabled&&!clipSkip.has(n);box.value=String(n);
      box.onchange=()=>{
        clipChoice=null;
        if(box.checked)clipSkip.delete(n);else clipSkip.add(n);
        previewExcerpt();
      };
      opt.append(box,"#"+n+" "+t(msg.role)+(box.disabled?(zh?" · 无正文":" · No text"):""));$("clipChecks").append(opt);
    });
    previewExcerpt();
  }catch(e){clearDraft();clipWarning(e);}
}
$("excerpt").onclick=()=>openExcerpt();
function openExcerpt(witness=null,terms=""){
  if(!pathRows.length||$("clip").open||$("archive").open)return;
  forgetExcerpt();clipRows=pathRows;
  $("clipTerms").value=terms;
  const size=pathRows.length;
  let target=hitIndex>=0?hitIndex:Math.min(size-1,comparing?splitView.shared+splitStart:start+perView-1);
  if(pathRows[target].role==="user"&&pathRows[target+1]?.role==="assistant")target++;
  const pair=target>0&&pathRows[target].role==="assistant"&&pathRows[target-1].role==="user";
  $("clipFirst").max=$("clipLast").max=String(size);
  $("clipFirst").value=String(pair?target:target+1);
  $("clipLast").value=String(target+1);
  if(witness){
    const retained=new Set(witness.positions);
    $("clipFirst").value=String(witness.first);$("clipLast").value=String(witness.last);
    for(let n=witness.first;n<=witness.last;n++)if(!retained.has(n))clipSkip.add(n);
  }
  $("clipScope").textContent=t("path")+" "+(branch+1)+" · #1–"+size;
  $("clipFormat").setAttribute("aria-label",t("clipFormat"));
  $("clipPreview").title=t("clipPreview");
  $("clipSource").setAttribute("aria-label",t("clipPreview"));
  $("clip").showModal();updateChecks();$("clip").scrollTop=0;
}
$("clipFirst").oninput=$("clipLast").oninput=updateChecks;
$("clipFormat").onchange=previewExcerpt;
$("clipTerms").oninput=()=>{clipChoice=null;clearDraft();clipTimer=setTimeout(previewExcerpt,140);};
for(const [id,mode] of [["clipMore","more"],["clipExact","exact"]]){
  $(id).onclick=()=>{
    if($("clipReview").hidden)return;
    clipChoice=reviewKey ? {key:reviewKey,mode} : null;
    previewExcerpt();
    if(!$(id).hidden)$(id).focus({preventScroll:true});
  };
}
$("clipSave").onclick=()=>{
  if(!clipDraft?.allowed)return;
  // A browser can restore a checkbox without firing its change handler.
  // Reconcile the visible selection before writing a single byte.
  let restored=false;
  for(const box of $("clipChecks").querySelectorAll("input")){
    const n=Number(box.value);
    if(!box.disabled && box.checked===clipSkip.has(n)){
      if(box.checked)clipSkip.delete(n);else clipSkip.add(n);
      restored=true;
    }
  }
  if(restored){clipChoice=null;previewExcerpt();return;}
  try{
    const {text,format,key,allowed}=readExcerpt();
    // A restored field can change without emitting an input event. Require a fresh preview in that case.
    if(!allowed||key!==clipDraft.key||text!==clipDraft.text||format!==clipDraft.format){previewExcerpt();return;}
    download(text,format==="md"?"text/markdown;charset=utf-8":"text/html;charset=utf-8","conversation-excerpt."+format);
  }catch(e){clearDraft();clipWarning(e);}
};
$("clipClose").onclick=closeExcerpt;
$("clip").onclose=()=>{if(!$("clip").open)forgetExcerpt();};
function changeReference(n){
  if(n==null||n===branch||!comparing)return;
  reference=n;splitStart=0;drawPath(true);
}
$("compare").onclick=()=>{
  comparing=!comparing;splitStart=0;drawPath(true);
};
$("reference").onchange=()=>changeReference(Number($("reference").value));
for(const [id,step] of [["refPrev",-1],["refNext",1]]){
  $(id).onclick=()=>changeReference(adjacentReference(results[chat].record.tips.length,branch,reference,step));
}
$("swap").onclick=()=>{[branch,reference]=[reference,branch];drawPath();};
$("earlier").onclick=()=>{splitStart-=perSide;drawSplitPage();};
$("later").onclick=()=>{splitStart+=perSide;drawSplitPage();};
$("lang").onclick=()=>{zh=!zh;translate();selectionNote();drawBookList();showBook(chat,true);SnapUI.translate();};
$("example").onclick=sample;
$("clear").onclick=()=>{SnapUI.clear();reset([]);};
$("load").onclick=()=>$("files").click();
$("files").onchange=()=>{loadFiles($("files").files);$("files").value="";};
function changePath(next){
  if(next===reference)reference=branch;
  branch=next;drawPath();
}
$("path").onchange=()=>changePath(Number($("path").value));
$("next").onclick=()=>changePath(branch+1);
$("prev").onclick=()=>changePath(branch-1);
$("older").onclick=()=>showBook((Math.floor(chat/perPage)-1)*perPage);
$("newer").onclick=()=>showBook((Math.floor(chat/perPage)+1)*perPage);
$("up").onclick=()=>{start-=perView;drawMessages();};
$("down").onclick=()=>{start+=perView;drawMessages();};
$("offline").onclick=()=>download(pageSource,"text/html;charset=utf-8","chat-export-branch-reader.html");
for (const fmt of ["md","txt"]) $(fmt).onclick=()=>{
  if(!results[chat])return;
  const doc=transcript(results[chat].record,branch,fmt,$("withTitle").checked);
  download(doc,fmt==="md"?"text/markdown;charset=utf-8":"text/plain;charset=utf-8","conversation-path-"+(branch+1)+"."+fmt);
};
let debounce,lastQuery="";
$("query").oninput=()=>{if(clueFocus)clearTrail();clearTimeout(debounce);debounce=setTimeout(query,140);};
document.addEventListener("dragover",e=>{
  if(e.dataTransfer.types.includes("Files")){e.preventDefault();document.body.classList.add("hot");}
});
document.addEventListener("dragleave",e=>{if(!e.relatedTarget)document.body.classList.remove("hot");});
document.addEventListener("drop",e=>{
  document.body.classList.remove("hot");
  if(e.dataTransfer.files.length){
    e.preventDefault();
    if(!$("changes").hidden)SnapUI.drop(e);
    else loadFiles(e.dataTransfer.files);
  }
});
/* CHANGE VIEW */
function maskExample(){
  const line=(role,body,parent)=>({parent,message:{author:{role},content:{content_type:"text",parts:[body]}}});
  const chat={title:"A pickup sign",current_node:"answer",mapping:{
    question:line("user","Can I share the pickup plan for Lantern Bay?",null),
    answer:line("assistant","The sign reads ＬＡＮＴＥＲＮ　ＢＡＹ.\nThe ticket wraps onto two lines, Lantern\nBay.\nThe receipt says Lan\u200btern Bay.\nMeet at Gate 7.","question")
  }};
  reset(parsePart(JSON.stringify([chat])).records,true);
  openExcerpt(null,"Lantern Bay");
}
translate();
if(maskLink){
  maskExample();
}else if(snapshotLink){
  sample();
  SnapUI.open(snapshotLink[1]);
}else if(["#three","#three-zh"].includes(location.hash)){
  reset(parsePart(JSON.stringify(triangleExample())).records,true);
  openClues("Lighthouse\nBookshop\nWindmill");
}else{
  sample();
  if(["#clues","#clues-zh"].includes(location.hash))$("clues").click();
}
