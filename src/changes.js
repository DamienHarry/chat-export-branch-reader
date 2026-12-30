// The comparison has its own input slots. Opening a path borrows the reader
// until the user returns, clears all data or explicitly loads a new library.
const SnapUI = (() => {
  const I = (en, cn) => (zh ? cn : en);
  const text = {
    focusTitle: [
      "Follow a phrase from A · scan up to 512 MiB per side",
      "追踪旧词 · 每侧最多扫描 512 MiB",
    ],
    focusHint: [
      "Enter a phrase, then choose A first. B is searched by conversation ID even if the words have changed. Replacing A clears B.",
      "先填旧词再打开 A。B 按对话标识查找，即使新版本改写了那句话也能找到。替换 A 会清空 B。",
    ],
    focusImport: [
      "Follow mode · 512 MiB of JSON arrays per side · keep up to 64 MiB of matches",
      "追踪模式 · 每侧可扫描 512 MiB 对话数组，最多保留 64 MiB 匹配记录。",
    ],
    focusRule: [
      "Follow mode searches titles and visible text in A, ignoring case. Only chats with a matching phrase and their candidate IDs in B enter this report. Every entry can reveal duplicate IDs. Limits per side are 512 MiB of arrays, 200,000 scanned records, 16 Mi UTF-16 units per array record and 12 million units in usable conversation identifiers. The ordinary limits still apply to retained results. A JSON object wrapping many records must fit within 64 MiB and counts in full if a record matches.",
      "追踪模式先在 A 的标题和可见文字中查找旧词，不区分大小写。只保留 A 的命中对话和 B 中标识相关的候选项，所有记录都参与重复标识检查。每侧上限为 512 MiB 对话数组、20 万条扫描记录、单条 16 Mi 个 UTF-16 单元、有效对话标识合计 1200 万个单元。保留的结果仍受完整模式上限约束。把多条对话包在同一对象中的 JSON 必须小于等于 64 MiB，命中任意一条即按整份文件计入。",
    ],
    heading: ["Where did that answer go?", "以前的回答去哪了？"],
    explain: [
      "Compare ChatGPT or Claude exports on this device. Find an answer that moved to another branch.",
      "在本机对比 ChatGPT 或 Claude 导出，找回移到其他分支的回答。",
    ],
    back: ["← Reader", "← 回阅读器"],
    try: ["ChatGPT example", "ChatGPT 示例"],
    tryClaude: ["Claude example", "Claude 示例"],
    sameKeys: ["Same title. Same ID. Different apps.", "同一标题和标识，两个不同应用。"],
    accountNote: [
      "Two fictional chats switch places in B. Match each within its own app. The Claude reply about locker 17 is still there.",
      "两条虚构的对话在 B 中交换了位置。按来源分别配对后，仍可找回 Claude 中提到 17 号柜的回答。",
    ],
    forget: ["Clear A & B", "清空 A 和 B"],
    earlier: ["Earlier export", "先前的导出"],
    later: ["Later export", "后来的导出"],
    readyTitle: ["Add one export on each side", "左右各放一份导出"],
    readyBody: [
      "Pick or drop a ZIP or a group of JSON parts onto A or B. You decide which came first. You can also explore two fictional exports without opening your files.",
      "点击 A 或 B，或把一个 ZIP、多份 JSON 分卷拖到对应位置。先后顺序由你决定，也可以直接试用两份虚构示例。",
    ],
    import: [
      "Per side · one ZIP or up to 64 JSON files · 64 MiB of conversation JSON · attachments skipped",
      "每侧一个 ZIP 或最多 64 个 JSON 文件，对话 JSON 合计上限 64 MiB，跳过附件。",
    ],
    rules: ["How matching works and what stays private", "配对规则与隐私说明"],
    joins: [
      "Use the same account for both snapshots of each app. ChatGPT uses id or conversation_id. If both exist, they must agree. Claude uses uuid. IDs never match across apps. Duplicates, malformed records, unusable current paths and ambiguous matches go to Review. Titles, dates and array order cannot establish identity.",
      "每种应用请用同一账号的两次导出。ChatGPT 按 id 或 conversation_id 配对，同时存在时两者必须一致。Claude 按 uuid 配对。不同应用的标识互不匹配。重复、损坏、无法确认当前路径或配对不明确的记录列入待核对。不按标题、时间或数组顺序推断身份。",
    ],
    messageRule: [
      "Within a pair we use ChatGPT mapping keys or Claude message UUIDs. Compare visible role, line-ending-normalized text, omitted part count and nearest visible parent. The default path follows current_node or current_leaf_message_uuid. Its first shared turns use keys, so the words may still differ.",
      "在已配对的对话中，按 ChatGPT 的 mapping 键或 Claude 的消息 UUID 识别消息。对比可见角色、统一换行后的文字、省略的部分数量和最近的可见上级。默认路径由 current_node 或 current_leaf_message_uuid 决定。开头的共有消息按键统计，文字仍可能改变。",
    ],
    coverage: [
      "Only visible user and assistant text is read. Hidden rows, tool calls, attachments, dates, layout and the content of non-text parts are outside the comparison. Titles are trimmed to 500 characters. A matching phrase on another key is a lead. It cannot prove the same message survived.",
      "只读取可见的用户与助手文字。隐藏消息、工具调用、附件、日期、排版和非文本部分的内容不在比较范围内。标题去除首尾空白并截取前 500 个字符。另一条消息出现相同文字只能提供线索。",
    ],
    scope: [
      "A missing entry means it was not found in the selected files. Partial exports can leave gaps. Totals for moved, edited and repeated messages cover paired chats only and can overlap. Limits per side include 20,000 chats, 160,000 nodes and 35 million visible UTF-16 code units.",
      "未找到仅表示当前所选文件中没有对应记录，分卷不全也会导致缺失。移出默认路径、改写、文字重现的统计仅覆盖成功配对的对话，可能重叠。每侧最多 2 万条对话、16 万个节点和 3500 万个可见 UTF-16 代码单元。",
    ],
    privacy: [
      "Files stay in tab memory. The JSON report contains counts only. Save app contains only the app and examples. Opening a turn lets you read or export that one conversation. Return to restore the earlier library. Clear in the reader discards both views.",
      "文件内容只保留在此标签页的内存里。JSON 报告只含计数，保存应用只包含程序和示例。打开某条消息后可阅读、导出所属对话，返回时恢复原来的列表。阅读器的清空按钮会清除两个视图。",
    ],
    backA: ["Earlier", "先前"],
    backB: ["Later", "后来"],
    branch: ["Default path switched", "默认路径切换"],
    changed: ["Edited on the path", "路径内有改写"],
    cut: ["Shorter path", "默认路径缩短"],
    longer: ["Longer path", "默认路径延长"],
    side: ["Other branches changed", "其他分支有变动"],
    title: ["Title changed", "标题有变动"],
    same: ["No visible change", "可见内容相同"],
    before: ["Only in A", "仅在 A 中"],
    after: ["Only in B", "仅在 B 中"],
    check: ["Review needed", "待核对"],
    paired: ["Paired conversations", "已配对的对话"],
    all: ["All conversations", "全部对话"],
    different: ["Visible differences", "有可见变化"],
    off: ["Left the default path", "移出默认路径"],
    edits: ["Rewritten turns", "有改写的消息"],
    copies: ["Same words, different key", "相同文字，标识不同"],
    only: ["On one side only", "只在一侧出现"],
    allTurns: ["All visible messages", "全部可见消息"],
    affected: ["Changes only", "只看变化"],
    hits: ["Matching messages", "包含搜索词的消息"],
    kept: ["Same visible message", "可见消息相同"],
    edited: ["Visible content changed", "可见内容改变"],
    notVisible: ["No visible text in B", "在 B 中不可见"],
    missing: ["Key absent from B", "B 中未找到此标识"],
    newVisible: ["Now visible in B", "在 B 中变为可见"],
    newKeys: ["New key in B", "B 中的新标识"],
    on: ["Joined the default path", "进入默认路径"],
    parent: ["Visible parent changed", "可见上级改变"],
    noID: [
      "No usable conversation ID. The title alone cannot identify a chat.",
      "没有可用的对话标识。只凭标题无法确认身份。",
    ],
    conflict: [
      "This entry has conflicting or invalid identifiers.",
      "本条记录的标识有冲突或格式无效。",
    ],
    duplicate: [
      "An identifier occurs more than once. Check for overlapping parts or repeated exports.",
      "同一标识出现多次，请检查分卷是否重叠或重复导入。",
    ],
    graph: [
      "A parent link is broken or cyclic. The path cannot be compared reliably.",
      "上级链接断开或形成循环，无法可靠地比较路径。",
    ],
    unreadable: [
      "No readable conversation graph or visible messages in this entry.",
      "本条记录没有可读的对话结构或可见消息。",
    ],
    order: [
      "This Claude export has no parent links. Open it in the reader to browse file order. A comparison needs a verified branch.",
      "这条 Claude 对话缺少上级链接。可在阅读器按文件顺序查看，无法确定分支并参与对比。",
    ],
    current: [
      "The export does not identify a visible endpoint for the default path.",
      "导出中没有可用的当前终点，无法确定默认路径。",
    ],
    counterpart: [
      "The corresponding ID on the other side is ambiguous or unreadable.",
      "另一侧的对应记录有歧义或无法读取。",
    ],
  };
  const L = (k) => text[k][zh ? 1 : 0];
  const slots = ["A", "B"],
    size = 18;
  const fresh = () => ({ data: null, error: "", reading: false, progress: 0 });
  let input = { A: fresh(), B: fresh() },
    comparison = null,
    synthetic = false,
    mixedDemo = false,
    flipped = false;
  let selectionAt = 0,
    filtered = [],
    filter = "all",
    search = "",
    timeout = null;
  let turns = [],
    shown = [],
    turnAt = 0,
    turnMode = "allTurns",
    saved = null,
    borrowing = false,
    wrongDrop = false;
  const current = () => filtered[selectionAt];
  const count = (n, one, many, cn) => (zh ? n + " " + cn : n + " " + (n === 1 ? one : many));
  const label = (id, value) => {
    $(id).setAttribute("aria-label", value);
    $(id).title = value;
  };
  const active = () => !$("changes").hidden;
  const busy = () => slots.some((side) => input[side].reading);
  const setOptions = (id, keys, selected) => {
    $(id).replaceChildren(
      ...keys.map((k) => {
        const node = el("option", "", L(k));
        node.value = k;
        return node;
      }),
    );
    $(id).value = selected;
  };
  const button = (caption, act, css = "") => {
    const b = el("button", css, caption);
    b.type = "button";
    b.onclick = act;
    return b;
  };
  function translate() {
    if (saved) {
      $("trailFrom").textContent =
        I("Opened from export ", "来自导出 ") +
        saved.side +
        " · " +
        (saved.orderOnly ? t("fileOrder") : I("Path ", "路径 ") + (saved.target + 1)) +
        I(" · return to restore your library", " · 返回时恢复阅读列表");
    }
    if (!active()) return;
    document.querySelectorAll("[data-s]").forEach((n) => (n.textContent = L(n.dataset.s)));
    label("focusWord", I("Phrase in the earlier export", "在先前导出中找这句话"));
    $("focusWord").placeholder = I("A phrase you remember…", "输入还记得的文字…");
    label("reverseExports", I("Swap A and B", "交换 A 和 B"));
    label("snapFilter", I("Filter conversations", "筛选对话"));
    label("turnFilter", I("Filter messages", "筛选消息"));
    label("olderPairs", I("Previous conversations", "上一页对话"));
    label("newerPairs", I("More conversations", "下一页对话"));
    label("olderTurn", I("Previous message", "上一条消息"));
    label("newerTurn", I("Next message", "下一条消息"));
    const placeholder = I("Find a title or a line…", "搜索标题或一句话…");
    $("snapSearch").placeholder = placeholder;
    label("snapSearch", placeholder);
    if (synthetic) {
      const key = current()?.a?.key || current()?.b?.key,
        id = shown[turnAt]?.id;
      buildExample();
      applyFilter(key, id);
    } else draw();
  }
  function showSources() {
    const following = $("followA").checked;
    const picked = busy() || !!(input.A.data || input.B.data);
    const needA = following && !input.A.data;
    $("focusChoice").hidden = !!comparison || (picked && !following);
    $("followA").disabled = picked;
    $("focusDetails").hidden = !following;
    $("focusWord").readOnly = picked;
    $("sourceB").disabled = needA;
    $("importHelp").textContent = L(following ? "focusImport" : "import");
    $("sampleExports").hidden = synthetic;
    $("tryClaude").hidden = synthetic || picked;
    $("accountNote").hidden = !mixedDemo;
    $("demoExports").hidden = !synthetic;
    $("forgetExports").disabled =
      !slots.some((side) => input[side].reading || input[side].error || input[side].data) &&
      !following &&
      !wrongDrop;
    $("reverseExports").disabled = following || busy() || !slots.some((side) => input[side].data);
    const errors = [];
    for (const side of slots) {
      const s = input[side],
        stats = s.data?.stats;
      $("source" + side).classList.toggle("hasFile", !!stats);
      $("source" + side).classList.toggle("hasError", !!s.error);
      $("action" + side).textContent =
        stats || s.reading ? I("Replace", "替换") : I("Choose", "选择");
      $("state" + side).textContent = s.reading
        ? I("Reading ", "读取中 ") + s.progress + "%"
        : stats
          ? [
              count(stats.records, "chat", "chats", "条对话"),
              count(stats.visible, "message", "messages", "条消息"),
              stats.parts !== 1 ? count(stats.parts, "part", "parts", "个分卷") : "",
              stats.omitted ? stats.omitted + " " + t("omitted") : "",
            ]
              .filter(Boolean)
              .join(" · ")
          : needA && side === "B"
            ? I("Open A first", "请先打开 A")
            : I("Drop ZIP or JSON here", "把 ZIP 或 JSON 拖到这里");
      if (s.error) errors.push(side + " · " + s.error());
    }
    if (wrongDrop)
      errors.push(I("Drop files on A or B to pick a side.", "请把文件拖到 A 或 B，选择导出位置。"));
    $("snapStatus").textContent = errors.join("  ");
    $("snapStatus").hidden = !errors.length;
    $("snapNotice").textContent = busy()
      ? I("Reading locally. Clear A & B to stop.", "正在本机读取，清空 A 和 B 即可停止。")
      : comparison
        ? following
          ? scopeMessage()
          : ""
        : input.A.data
          ? I("A is ready. Choose B.", "A 已就绪，请选择 B。")
          : input.B.data
            ? I("B is ready. Choose A.", "B 已就绪，请选择 A。")
            : "";
  }
  function scopeMessage() {
    const { before: a, after: b } = comparison.stats;
    return I(
      "Selected chats only. A kept " +
        a.records +
        " of " +
        a.scanned +
        " by phrase. B kept " +
        b.records +
        " of " +
        b.scanned +
        " by ID. Clear A & B to start over.",
      "仅对比筛选结果。A 扫描 " +
        a.scanned +
        " 条，按旧词选中 " +
        a.records +
        " 条。B 扫描 " +
        b.scanned +
        " 条，按标识选中 " +
        b.records +
        " 条。清空 A 和 B 可重新选择。",
    );
  }
  function blankView() {
    clearTimeout(timeout);
    comparison = null;
    selectionAt = turnAt = 0;
    filtered = [];
    turns = [];
    shown = [];
    search = "";
    $("snapSearch").value = "";
    filter = "all";
    turnMode = "allTurns";
    for (const id of [
      "pairList",
      "pairTitle",
      "pairMeta",
      "pairBadge",
      "turnDesk",
      "turnBody",
      "snapMetrics",
      "countPairs",
      "whichTurn",
      "whichPairs",
    ])
      $(id).replaceChildren();
    $("snapReview").hidden = true;
    $("snapWaiting").hidden = false;
  }
  function clear() {
    input = { A: fresh(), B: fresh() };
    synthetic = mixedDemo = flipped = wrongDrop = false;
    $("followA").checked = false;
    $("focusWord").value = "";
    saved = null;
    $("snapshotTrail").hidden = true;
    $("trailFrom").textContent = "";
    for (const side of slots) $("snapFile" + side).value = "";
    blankView();
    showSources();
  }
  function buildExample() {
    const [a, b] = (mixedDemo ? ClaudeAccount : BranchChanges).samples(zh).map((data) =>
      BranchChanges.parse(JSON.stringify(data)),
    );
    input = { A: { ...fresh(), data: flipped ? b : a }, B: { ...fresh(), data: flipped ? a : b } };
    comparison = BranchChanges.compare(input.A.data, input.B.data);
  }
  function example(where) {
    clear();
    synthetic = true;
    mixedDemo = where === "claude";
    buildExample();
    applyFilter({ rewritten: "hall", echo: "track", rewind: "board" }[where]);
  }
  async function read(which, files) {
    if (!files.length || !active()) return;
    if (synthetic) clear();
    wrongDrop = false;
    const scoped = $("followA").checked;
    if (scoped && which === "B" && !input.A.data) {
      input.B = { ...fresh(), error: () => I("Open A first.", "请先打开 A。") };
      showSources();
      return;
    }
    if (scoped && which === "A") input.B = fresh();
    const focus = scoped ? (which === "A" ? $("focusWord").value : input.A.data) : null;
    const slot = { ...fresh(), reading: true };
    input[which] = slot;
    // Never compare a failed or interrupted replacement against stale data.
    blankView();
    showSources();
    const alive = () => input[which] === slot;
    try {
      const data = await BranchChanges.read(
        files,
        (info) => {
          if (alive()) {
            slot.progress = Math.floor((100 * info.processed) / Math.max(1, info.total));
            showSources();
          }
        },
        alive,
        focus,
      );
      if (!alive()) return;
      slot.reading = false;
      slot.data = data;
    } catch (e) {
      if (!alive()) return;
      slot.reading = false;
      const zip = files.some(
        (file) => /\.zip$/i.test(file.name) || file.type === "application/zip",
      );
      // Map the reason to a fixed string. Do not interpolate the file name or
      // raw parser error, which may include text from the export.
      const code = Object.hasOwn(labels, e.message) ? e.message : zip ? "zipBad" : "encoding";
      slot.error = () => t(code);
    }
    if (input.A.data && input.B.data) {
      comparison = BranchChanges.compare(input.A.data, input.B.data);
      applyFilter();
    } else showSources();
  }
  function drop(event) {
    const side = event.target.closest?.("[data-pick]")?.dataset.pick;
    if (slots.includes(side)) read(side, Array.from(event.dataTransfer.files));
    else {
      wrongDrop = true;
      showSources();
    }
  }
  function reverse() {
    if (busy() || $("followA").checked) return;
    const key = current()?.a?.key || current()?.b?.key;
    flipped = !flipped;
    [input.A, input.B] = [input.B, input.A];
    wrongDrop = false;
    blankView();
    if (input.A.data && input.B.data) {
      comparison = BranchChanges.compare(input.A.data, input.B.data);
      applyFilter(key);
    } else showSources();
  }

  const wanted = (p, key) => {
    const stats = p.diff?.summary;
    switch (key) {
      case "all":
        return true;
      case "paired":
        return !!p.diff;
      case "different":
        return !!p.diff && p.kind !== "same";
      case "off":
        return !!stats?.movedOff;
      case "edits":
        return !!stats?.edited;
      case "copies":
        return !!stats?.repeated;
      case "only":
        return p.kind === "before" || p.kind === "after";
      default:
        return p.kind === key;
    }
  };
  const rank = (p) =>
    wanted(p, "off")
      ? 0
      : wanted(p, "edits")
        ? 1
        : wanted(p, "copies")
          ? 2
          : p.kind === "same"
            ? 6
            : p.issue
              ? 5
              : !p.diff
                ? 4
                : 3;
  const changed = (row) => row.change !== "kept" || row.off || row.on || row.parent;
  const hits = (row) =>
    !!search && [row.before, row.after].some((m) => m?.body.toLowerCase().includes(search));
  function showTurns(mode, id) {
    turnMode = mode;
    shown =
      mode === "affected" ? turns.filter(changed) : mode === "hits" ? turns.filter(hits) : turns;
    if (!shown.length) {
      shown = turns;
      turnMode = "allTurns";
    }
    turnAt = Math.max(
      0,
      shown.findIndex((m) => m.id === id),
    );
  }
  function select(index, id) {
    selectionAt = Math.min(Math.max(0, index), Math.max(0, filtered.length - 1));
    turns = BranchChanges.details(current());
    const mode =
      search && turns.some(hits)
        ? "hits"
        : current()?.diff && turns.some(changed)
          ? "affected"
          : "allTurns";
    showTurns(mode, id);
    draw();
  }
  function applyFilter(key, id) {
    clearTimeout(timeout);
    search = $("snapSearch").value.trim().toLowerCase();
    if (!comparison) return;
    const eligible = (p) =>
      !search || [p.a, p.b].some((slot) => slot?.record && matching(slot.record, search));
    filtered = comparison.pairs
      .filter((p) => wanted(p, filter) && eligible(p))
      .sort((a, b) => rank(a) - rank(b));
    const start = key ? filtered.findIndex((p) => p.a?.key === key || p.b?.key === key) : 0;
    select(start, id);
  }
  const place = (e) => (e ? I("File ", "文件 ") + e.file + " · #" + e.number : "—");
  function title(p) {
    const target = p?.b?.record || p?.a?.record;
    return target?.title || t("untitled");
  }
  function drawList() {
    const offset = Math.floor(selectionAt / size) * size,
      end = Math.min(filtered.length, offset + size);
    const frame = document.createDocumentFragment();
    for (let i = offset; i < end; i++) {
      const p = filtered[i];
      const row = button(
        "",
        () => {
          select(i);
          const chosen = $("pairList").querySelector("[aria-current]");
          if (window.matchMedia("(max-width: 780px)").matches)
            $("snapDetail").focus({ preventScroll: true });
          else chosen?.focus({ preventScroll: true });
        },
        "pairItem",
      );
      const titleText = el("strong", "", title(p));
      titleText.dir = "auto";
      const provider = p.b?.record?.provider || p.a?.record?.provider;
      const state = el("span", "", [provider, L(p.kind)].filter(Boolean).join(" · "));
      const position = (e) => (e ? e.file + "." + e.number : "–");
      const tag = el("small", "", position(p.a) + " → " + position(p.b));
      const meta = el("span", "snapPairMeta");
      meta.append(state, tag);
      row.append(titleText, meta);
      if (i === selectionAt) row.setAttribute("aria-current", "true");
      frame.append(row);
    }
    $("pairList").replaceChildren(frame);
    $("countPairs").textContent = filtered.length + " / " + comparison.pairs.length;
    $("whichPairs").textContent = offset + 1 + "–" + end;
    $("olderPairs").disabled = !offset;
    $("newerPairs").disabled = end >= filtered.length;
    $("pairNav").hidden = filtered.length <= size;
    const chosen = $("pairList").querySelector("[aria-current]"),
      list = $("pairList");
    if (chosen) {
      const rect = chosen.getBoundingClientRect(),
        view = list.getBoundingClientRect();
      if (rect.top < view.top) list.scrollTop += rect.top - view.top;
      if (rect.bottom > view.bottom) list.scrollTop += rect.bottom - view.bottom;
      if (rect.left < view.left) list.scrollLeft += rect.left - view.left;
      if (rect.right > view.right) list.scrollLeft += rect.right - view.right;
    }
  }
  function drawMetrics() {
    const stats = comparison.stats,
      m = stats.messages;
    const items = [
      ["paired", stats.matched, I("Paired chats", "配对对话")],
      ["off", m.movedOff, I("Off the path", "移出默认路径")],
      ["edits", m.edited, I("Edited", "有改写")],
      ["copies", m.repeated, I("Words repeated", "文字重现")],
      ["check", stats.counts.check, I("To review", "待核对")],
    ];
    const bar = $("snapMetrics"),
      buttons = [];
    for (const [mode, n, name] of items) {
      const b = button(
        "",
        () => {
          filter = filter === mode ? "all" : mode;
          applyFilter();
          $("snapMetrics")
            .querySelector('[data-mode="' + mode + '"]')
            ?.focus({ preventScroll: true });
        },
        "metric",
      );
      b.dataset.mode = mode;
      b.disabled = !n;
      b.setAttribute("aria-pressed", String(filter === mode));
      b.title = L(mode);
      b.append(el("strong", "", n), el("span", "", name));
      buttons.push(b);
    }
    const report = button(
      I("↓ Counts JSON", "↓ 统计 JSON"),
      () => {
        if (comparison)
          download(
            JSON.stringify(BranchChanges.report(comparison), null, 2) + "\n",
            "application/json",
            comparison.stats.format === "branch-follow/1"
              ? "branch-follow.json"
              : "branch-changes.json",
          );
      },
      "exportSummary",
    );
    report.id = "downloadCounts";
    report.title = I("Counts for both exports, before filtering", "下载筛选前的完整统计");
    bar.replaceChildren(...buttons, report);
  }
  function draw() {
    showSources();
    $("snapWaiting").hidden = !!comparison;
    $("snapReview").hidden = !comparison;
    if (!comparison) return;
    setOptions(
      "snapFilter",
      [
        "all",
        "paired",
        "different",
        "off",
        "edits",
        "copies",
        "only",
        "check",
        "branch",
        "longer",
        "cut",
        "side",
        "title",
        "same",
      ],
      filter,
    );
    drawMetrics();
    drawList();
    drawTurn();
  }
  // Render a compact slice around the first differing characters without
  // splitting surrogate pairs. Leave unrelated leading and trailing text plain.
  function bounds(a, b) {
    let left = 0,
      endA = a.length,
      endB = b.length;
    while (left < endA && left < endB && a[left] === b[left]) left++;
    if (left === endA && left === endB) return [null, null];
    if (left > 0 && (low(a, left) || low(b, left))) left--;
    while (endA > left && endB > left && a[endA - 1] === b[endB - 1]) {
      endA--;
      endB--;
    }
    if (low(a, endA) || low(b, endB)) {
      endA++;
      endB++;
    }
    return [
      [left, endA],
      [left, endB],
    ];
  }
  function low(value, i) {
    const code = value.charCodeAt(i);
    return code >= 0xdc00 && code <= 0xdfff;
  }
  function excerpt(item, range = null) {
    const node = el("p", "snapQuote");
    node.dir = "auto";
    if (!item?.body) {
      node.textContent = I("No text to display", "没有可显示的文字");
      return node;
    }
    const value = item.body;
    const mark = range || literalRange(value, search);
    let from = mark ? Math.max(0, Math.min(mark[0] - 72, value.length - 340)) : 0;
    let end = Math.min(value.length, from + 340);
    if (low(value, from)) from--;
    if (low(value, end)) end++;
    if (from) node.append("…");
    if (mark && mark[1] > mark[0]) {
      const to = Math.min(end, mark[1]);
      node.append(
        value.slice(from, mark[0]),
        el("mark", "", value.slice(mark[0], to)),
        value.slice(to, end),
      );
    } else node.append(value.slice(from, end));
    if (end < value.length) node.append("…");
    return node;
  }
  function card(side, item, at, ask, range, caption) {
    const wrap = el("div", "snapCard is" + side);
    const head = el("div", "turnHead");
    head.append(el("strong", "token", side));
    let value =
      caption || (at ? I("Default · #", "默认路径 · #") + at : I("Alternate path", "其他路径"));
    if (item) value += " · " + t(item.role);
    head.append(el("span", "", value));
    wrap.append(head);
    if (item) {
      wrap.append(excerpt(item, range));
      if (item.omitted) wrap.append(el("span", "meta", item.omitted + " " + t("omitted")));
      const jump = button(I("Read in ", "打开 ") + side + " →", ask, "readTurn");
      jump.dataset.from = side;
      wrap.append(jump);
    } else {
      wrap.append(
        el("p", "meta", I("No visible message for this key.", "此标识没有对应的可见消息。")),
      );
    }
    return wrap;
  }
  function verdict(row, p) {
    if (!p.diff) return L(p.kind);
    const terms = [
      row.off && L("off"),
      row.on && L("on"),
      row.parent && L("parent"),
      row.change !== "kept" && L(row.change),
    ].filter(Boolean);
    return terms.join(" · ") || L("kept");
  }
  function otherPath(record, id) {
    const i = findBranch(record, id);
    return i === 0 ? I("the default path", "默认路径") : I("path ", "路径 ") + (i + 1);
  }
  function infoCard(head, body, action = null, css = "") {
    const wrap = el("div", "turnInfo " + css);
    const text = el("div");
    text.append(el("h3", "", head), el("p", "", body));
    wrap.append(text);
    if (action) wrap.append(action);
    return wrap;
  }

  function route(p) {
    const d = p.diff;
    if (!d) return null;
    const line = el("div", "snapRoute");
    const prefix = I(d.shared + " shared at the start", "开头共有 " + d.shared + " 条");
    const changedEarlier =
      d.shared !== d.unchanged
        ? I(" · first change at #", " · 从第 ") + (d.unchanged + 1) + I("", " 条起有改写")
        : "";
    const description = el("span", "", prefix + changedEarlier);
    const graphic = el("span", "miniPaths");
    graphic.setAttribute("aria-hidden", "true");
    for (const [side, n] of [
      ["A", d.lengthA],
      ["B", d.lengthB],
    ]) {
      const path = el("span", "miniLine is" + side);
      path.append(el("b", "", side));
      const total = Math.max(d.lengthA, d.lengthB),
        cells = Math.min(total, 16);
      for (let j = 0; j < cells; j++) {
        const at = Math.ceil((total * (j + 1)) / cells);
        const state =
          at > n ? "" : at <= d.unchanged ? "together" : at <= d.shared ? "rewrite" : "alternative";
        path.append(el("i", state));
      }
      path.append(el("b", "", n));
      graphic.append(path);
    }
    line.append(graphic, description);
    const accessible = el(
      "span",
      "meta",
      I("Default lengths ", "默认路径长度 ") + "A " + d.lengthA + " · B " + d.lengthB,
    );
    line.append(accessible);
    return line;
  }
  function drawTurn() {
    const p = current(),
      panel = $("turnBody"),
      top = $("turnDesk");
    panel.replaceChildren();
    top.replaceChildren();
    $("pairTitle").textContent = p ? title(p) : I("No matching conversations", "没有匹配的对话");
    $("pairBadge").textContent = p ? L(p.kind) : "";
    $("pairBadge").hidden = !p;
    const provider = p?.b?.record?.provider || p?.a?.record?.provider;
    $("pairMeta").textContent = p ? (provider ? provider + " · " : "") + "A   " + place(p.a) + "    /    B   " + place(p.b) : "";
    $("turnNav").hidden = !shown.length;
    if (!p) {
      const clearSearch = button(I("Reset filters", "清除筛选"), () => {
        filter = "all";
        $("snapSearch").value = "";
        applyFilter();
      });
      panel.append(
        infoCard(
          I("Try a different search", "换个搜索词试试"),
          I("Search only covers visible text and titles.", "只搜索可见文字和对话标题。"),
          clearSearch,
        ),
      );
      return;
    }
    if (p.issue) {
      const entry = p.a || p.b;
      const action = entry.record?.orderOnly
        ? button(I("Read in file order", "按文件顺序阅读"), () => jump(p.a ? "A" : "B", null), "primary openList")
        : null;
      panel.append(infoCard(L("check"), L(p.issue), action, "pending"));
      panel.append(
        el(
          "p",
          "meta",
          I(
            "Use the file and row numbers above to inspect the source files. This entry is excluded from message counts for paired chats.",
            "可按上方文件和序号检查原始记录。该条记录不计入已配对的消息统计。",
          ),
        ),
      );
      return;
    }
    if (p.diff?.titleChanged)
      top.append(
        el(
          "p",
          "oldName",
          I("Previous title · ", "原先标题 · ") + (p.a.record.title || t("untitled")),
        ),
      );
    if (p.diff) top.append(route(p));
    else
      top.append(
        el(
          "p",
          "oneSide",
          I(
            "No matching ID in the other export. Check that you selected all parts.",
            "另一份导出中未找到对应标识，请核查是否选齐分卷。",
          ),
        ),
      );
    const row = shown[turnAt];
    if (!row) return;
    $("whichTurn").textContent = turnAt + 1 + " / " + shown.length;
    $("olderTurn").disabled = !turnAt;
    $("newerTurn").disabled = turnAt + 1 >= shown.length;
    const modes = ["allTurns"];
    if (p.diff && turns.some(changed)) modes.push("affected");
    if (search && turns.some(hits)) modes.push("hits");
    setOptions("turnFilter", modes, turnMode);
    $("turnFilter").hidden = modes.length === 1;
    const cards = el("div", "turnCards");
    if (!p.diff) cards.classList.add("single");
    // If A's original is intact on another branch, pair the two defaults
    // visually and give a direct way to open that exact key on B.
    const off = row.off && row.change === "kept";
    const next = off ? trace(p.b.record, p.b.record.selected).rows[p.diff.shared] : null;
    const edits = row.change === "edited" ? bounds(row.before.body, row.after.body) : [null, null];
    if (p.a)
      cards.append(
        card(
          "A",
          row.before,
          row.oldAt,
          () => jump("A", row.id),
          edits[0],
          row.before ? null : L(row.change),
        ),
      );
    if (next)
      cards.append(
        card(
          "B",
          next,
          p.diff.shared + 1,
          () => jump("B", next.id),
          null,
          I("New route · #", "新路径 · #") + (p.diff.shared + 1),
        ),
      );
    else if (row.copy && !row.after) {
      // Show a textual lead without ever assigning the new key to the old row.
      const other = p.b.record.nodes.get(row.copy.first);
      cards.append(
        card("B", other.text, 0, () => jump("B", other.id), null, I("Different key", "标识不同")),
      );
    } else if (p.b)
      cards.append(
        card(
          "B",
          row.after,
          row.newAt,
          () => jump("B", row.id),
          edits[1],
          row.after ? null : L(row.change),
        ),
      );
    panel.append(cards);
    const open = (title, id, cls) => {
      const b = button(title, () => jump("B", id), "primary " + cls);
      return b;
    };
    if (off) {
      const path = otherPath(p.b.record, row.id);
      const lead = I("Your earlier message is still in B", "旧消息还在 B 中");
      const how = I(
        "Same key, role and visible content on " + path + ".",
        "在" + path + " 中找到了相同标识、角色和可见内容。",
      );
      panel.append(
        infoCard(
          lead,
          how + (row.parent ? I(" Its visible parent changed.", "可见上级已改变。") : ""),
          open(I("Open original in B →", "在 B 中打开原消息 →"), row.id, "openOriginal"),
          "found",
        ),
      );
    } else if (p.diff && !(row.copy && !row.after)) {
      const explanation =
        row.change === "edited"
          ? I(
              "The same key has a different role, text or omitted part count. Highlighting spans the first through last changed characters.",
              "同一标识下的角色、文字或省略数量发生改变。高亮从第一个不同字符覆盖到最后一个。",
            )
          : row.change === "missing" || row.change === "newKeys"
            ? I(
                "Check the selected parts. Absence here cannot prove a deletion.",
                "请核查所选分卷。没有找到对应标识，无法据此判定删除。",
              )
            : row.change === "notVisible" || row.change === "newVisible"
              ? I(
                  "Both exports contain this key. Only one exposes readable text.",
                  "两份导出都有此标识，只有一侧能读到可见内容。",
                )
              : I(
                  "The same key has the same visible role, text and omitted part count.",
                  "同一标识的可见角色、文字和省略数量相同。",
                );
      panel.append(
        infoCard(verdict(row, p), explanation, null, row.change === "edited" ? "pending" : ""),
      );
    }
    if (row.copy && p.b) {
      const amount = count(row.copy.count, "match", "matches", "处匹配");
      const where = otherPath(p.b.record, row.copy.first);
      panel.append(
        infoCard(
          L("copies"),
          I(
            amount +
              " in B. Open the first on " +
              where +
              ". Equal text does not establish identity.",
            "B 中有 " + amount + "，首处在" + where + "。文字相同不能确认是同一条消息。",
          ),
          open(I("Read matching text →", "查看相同文字 →"), row.copy.first, "openMatch"),
          "found",
        ),
      );
    }
  }
  function visibility(open) {
    $("readerRoot").hidden = open;
    $("readerFoot").hidden = open;
    $("changes").hidden = !open;
  }
  function restore() {
    if (!saved) return;
    const state = saved;
    saved = null;
    $("snapshotTrail").hidden = true;
    $("trailFrom").textContent = "";
    borrowing = true;
    try {
      reset(state.all, state.demo, state.skipped, state.selection, state.query);
      if (results.length) {
        showBook(Math.min(state.chat, results.length - 1));
        if (results[chat]?.record === state.record) {
          branch = state.branch;
          comparing = state.comparing;
          reference = state.reference;
          start = state.start;
          splitStart = state.splitStart;
          drawPath(true);
        }
      }
      $("withTitle").checked = state.withTitle;
    } finally {
      borrowing = false;
    }
  }
  function jump(side, id) {
    const p = current();
    const rec = (side === "A" ? p.a : p.b).record;
    const target = findBranch(rec, id);
    if (target < 0) return;
    clearTimeout(timeout);
    saved = {
      all,
      skipped,
      selection,
      demo,
      query: $("query").value,
      chat,
      record: results[chat]?.record,
      branch,
      comparing,
      reference,
      start,
      splitStart,
      withTitle: $("withTitle").checked,
      side,
      target,
      orderOnly: rec.orderOnly,
    };
    borrowing = true;
    try {
      visibility(false);
      reset([rec], synthetic);
      results[0].hit = id;
      results[0].fromComparison = true;
      drawBookList();
      showBook(0);
      $("snapshotTrail").hidden = false;
      translate();
      $("returnVersions").focus({ preventScroll: true });
      const item = $("messageList").querySelector(".jump");
      if (item) {
        const list = $("messageList");
        list.scrollTop += item.getBoundingClientRect().top - list.getBoundingClientRect().top - 12;
      }
      window.scrollTo(0, 0);
      if (item && item.getBoundingClientRect().bottom > window.innerHeight) {
        const box = item.getBoundingClientRect();
        const lift = Math.min(box.top - 35, box.bottom - window.innerHeight + 24);
        window.scrollTo(0, Math.max(0, lift));
      }
    } finally {
      borrowing = false;
    }
  }
  function open(where) {
    if ($("archive").open || $("clip").open || $("clueDesk").open) return;
    clearTimeout(debounce);
    serial++;
    status("");
    if ($("query").value !== lastQuery) query();
    const returnTo = !!saved;
    restore();
    visibility(true);
    if (where) example(where);
    translate();
    const heading = returnTo ? $("snapDetail") : $("changesHeading");
    if (!where) heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function back() {
    for (const side of slots) if (input[side].reading) input[side] = fresh();
    showSources();
    visibility(false);
    $("versions").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function onReset() {
    if (
      !borrowing &&
      (saved || (!active() && (comparison || busy() || input.A.data || input.B.data)))
    )
      clear();
  }
  $("versions").onclick = $("returnVersions").onclick = () => open();
  $("backToReader").onclick = back;
  $("tryClaude").onclick = () => {
    example("claude");
    $("changesHeading").focus({ preventScroll: true });
  };
  $("sampleExports").onclick = () => {
    example("rewind");
    $("changesHeading").focus({ preventScroll: true });
  };
  $("forgetExports").onclick = () => {
    clear();
    $("sourceA").focus({ preventScroll: true });
  };
  $("reverseExports").onclick = reverse;
  $("followA").onchange = () => {
    if (busy() || input.A.data || input.B.data) return;
    const value = $("followA").checked;
    clear();
    $("followA").checked = value;
    showSources();
    if (value) $("focusWord").focus();
  };
  for (const side of slots) {
    const picker = $("snapFile" + side);
    $("source" + side).onclick = () => picker.click();
    picker.onchange = () => {
      const files = Array.from(picker.files);
      picker.value = "";
      read(side, files);
    };
  }
  $("snapSearch").oninput = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => applyFilter(), 160);
  };
  $("snapSearch").onkeydown = (event) => {
    if (event.key === "Enter") applyFilter();
  };
  $("snapFilter").onchange = () => {
    filter = $("snapFilter").value;
    applyFilter();
  };
  $("olderPairs").onclick = () => select((Math.floor(selectionAt / size) - 1) * size);
  $("newerPairs").onclick = () => select((Math.floor(selectionAt / size) + 1) * size);
  $("turnFilter").onchange = () => {
    showTurns($("turnFilter").value);
    drawTurn();
  };
  $("olderTurn").onclick = () => {
    if (turnAt > 0) {
      turnAt--;
      drawTurn();
    }
  };
  $("newerTurn").onclick = () => {
    if (turnAt + 1 < shown.length) {
      turnAt++;
      drawTurn();
    }
  };
  return { open, translate, onReset, drop, clear };
})();
