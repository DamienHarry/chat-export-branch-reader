"use strict";
// Node imports
const { parsePart, trace, LIMIT, sharedPrefix, budget, matching } = require("./engine.cjs");
const ChatArchive = require("./archive.cjs");
const ClaudeAccount = require("./account.cjs");
// Browser code
// Pair conversations by unambiguous provider-specific IDs, then turns by their node keys.
// Titles, dates, equal-looking messages and array order never establish identity.
const BranchChanges = (() => {
  const validKey = (x) =>
    typeof x === "string" &&
    x.length > 0 &&
    x.length <= 512 &&
    x.trim() === x &&
    !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(x);
  const fail = (code) => {
    throw Error(code);
  };
  const classes = [
    "branch",
    "changed",
    "cut",
    "longer",
    "side",
    "title",
    "same",
    "before",
    "after",
    "check",
  ];

  // A phrase is used on A only. Filter B by the keys of the selected
  // conversations so a rewritten or removed phrase cannot hide its match.
  function collector(focus = null) {
    const entries = [],
      index = new Map();
    const first = typeof focus === "string";
    let seen = 0,
      units = 0;
    const track =
      focus === null
        ? null
        : {
            first,
            keys: new Set(),
            token: first ? {} : focus?.track?.token,
          };
    const phrase = first ? focus.trim() : "";
    if (first && (!phrase || phrase.length > 200 || /[\u0000-\u001f\u007f]/.test(phrase)))
      fail("focusInvalid");
    if (track && !first && !focus?.track?.first) fail("focusInvalid");
    function observe(raw, file, number) {
      if (++seen > (track ? ChatArchive.MAX.records : LIMIT.chats))
        fail(track ? "zipRecord" : "big");
      // A leading NUL cannot be a valid ChatGPT ID. Keep provider namespaces
      // apart even in follow mode and when an unreadable row reserves a key.
      const account = ClaudeAccount.shape(raw);
      const mixed = account && Object.hasOwn(raw, "mapping");
      const given = account && !mixed ? [] : [raw?.id, raw?.conversation_id].filter((x) => x != null);
      const keys = [...new Set(given.filter(validKey))];
      if ((account || (!raw?.mapping && raw?.uuid != null)) && ClaudeAccount.key(raw.uuid))
        keys.push("\0" + raw.uuid);
      const issue = !keys.length
        ? "noID"
        : mixed || keys.length !== 1 || !given.every(validKey)
          ? "conflict"
          : null;
      const entry = { file, number, key: issue ? null : keys[0], issue, record: null };
      if (track) entry.candidates = keys;
      else entries.push(entry);
      // Even a malformed entry reserves every possible key.
      for (const key of keys) {
        if (track && (units += key.length) > 12000000) fail("focusKeys");
        if (index.has(key)) index.set(key, null);
        else index.set(key, entry);
      }
      return entry;
    }
    function accept(entry) {
      const keep = first
        ? entry.record && matching(entry.record, phrase)
        : entry.candidates.some((key) => focus.track.keys.has(key));
      if (keep) {
        if (entries.length >= LIMIT.chats) fail("big");
        entries.push(entry);
        for (const key of entry.candidates) track.keys.add(key);
      } else entry.record = null;
      delete entry.candidates;
      return !!keep;
    }
    function finish(parts) {
      if (first && !entries.length) fail("focusEmpty");
      let visible = 0,
        review = 0,
        omitted = 0;
      for (const e of entries) {
        const r = e.record;
        e.issue =
          e.issue ||
          (index.get(e.key) !== e
            ? "duplicate"
            : !r
              ? "unreadable"
              : r.bad
                ? "graph"
                : r.orderOnly
                  ? "order"
                  : r.selected === null
                    ? "current"
                    : null);
        if (e.issue) review++;
        if (r) {
          visible += r.visible;
          for (const node of r.nodes.values()) if (node.text) omitted += node.text.omitted;
        }
      }
      const stats = { parts, records: entries.length, visible, review, omitted };
      if (track) {
        stats.scanned = seen;
        // Retain only selected keys. Conflicts with excluded records still
        // show up as null and must not acquire matches after filtering.
        const selected = new Map();
        for (const key of track.keys) selected.set(key, index.get(key));
        return { entries, index: selected, stats, track };
      }
      return { entries, index, stats };
    }
    return { observe, accept, finish };
  }
  function parse(raw) {
    if (
      typeof raw !== "string" ||
      raw.length > LIMIT.bytes ||
      new TextEncoder().encode(raw).length > LIMIT.bytes
    )
      fail("big");
    const c = collector();
    parsePart(raw, 1, budget(), c.observe);
    return c.finish(1);
  }
  async function read(sources, progress = () => {}, active = () => true, focus = null) {
    if (!sources.length || sources.length > LIMIT.files) fail("zipLimit");
    const zip = sources.some((f) => /\.zip$/i.test(f.name) || f.type === "application/zip");
    if (zip && sources.length !== 1) fail("zipOne");
    const files = zip ? (await ChatArchive.inspect(sources[0])).files : ChatArchive.loose(sources);
    if (!active()) fail("zipCanceled");
    const scoped = focus !== null;
    if (
      !scoped &&
      (files.length > LIMIT.files || files.reduce((n, f) => n + f.size, 0) > LIMIT.bytes)
    )
      fail("snapshotLimit");
    const c = collector(focus);
    await ChatArchive.collect(
      files,
      "",
      progress,
      active,
      "",
      scoped ? null : c.observe,
      scoped ? c : null,
    );
    if (!active()) fail("zipCanceled");
    return c.finish(files.length);
  }

  function current(r) {
    if (!r || r.selected === null || r.bad) return [];
    return trace(r, r.selected).rows;
  }
  function equal(a, b) {
    return a.role === b.role && a.body === b.body && a.omitted === b.omitted;
  }
  function ancestors(r) {
    const order = current(r);
    return { order, slots: new Map(order.map((m, i) => [m.id, i + 1])) };
  }
  // Exact repeats are a reading aid only. Use a nested map so no message
  // content can collide with a role delimiter or a special object property.
  function repeats(r) {
    const index = new Map();
    if (r)
      for (const n of r.nodes.values()) {
        const t = n.text;
        if (!t || t.omitted || !t.body.trim()) continue;
        if (!index.has(t.role)) index.set(t.role, new Map());
        const store = index.get(t.role);
        let group = store.get(t.body);
        if (!group) {
          group = { count: 0, first: n.id };
          store.set(t.body, group);
        }
        group.count++;
      }
    return (item) => (item && !item.omitted ? index.get(item.role)?.get(item.body) || null : null);
  }
  const empty = () => ({
    kept: 0,
    edited: 0,
    notVisible: 0,
    missing: 0,
    newVisible: 0,
    newKeys: 0,
    movedOff: 0,
    movedOn: 0,
    newParent: 0,
    repeated: 0,
  });
  function turns(a, b, keep = false) {
    const x = ancestors(a),
      y = ancestors(b);
    const common = sharedPrefix(x.order, y.order);
    let sharedWords = 0;
    while (sharedWords < common && equal(x.order[sharedWords], y.order[sharedWords])) sharedWords++;
    const route =
      common < Math.min(x.order.length, y.order.length)
        ? "branch"
        : x.order.length < y.order.length
          ? "longer"
          : x.order.length > y.order.length
            ? "cut"
            : "same";
    const summary = empty(),
      rows = [];
    const match = repeats(b);
    function add(id, left, right) {
      const before = left?.text || null,
        after = right?.text || null;
      if (!before && !after) return;
      const oldAt = x.slots.get(id) || 0,
        newAt = y.slots.get(id) || 0;
      const change = before
        ? after
          ? equal(before, after)
            ? "kept"
            : "edited"
          : right
            ? "notVisible"
            : "missing"
        : left
          ? "newVisible"
          : "newKeys";
      summary[change]++;
      const off = !!(oldAt && after && !newAt);
      const on = !!(newAt && before && !oldAt);
      const parent = !!(before && after && left.previous !== right.previous);
      if (off) summary.movedOff++;
      if (on) summary.movedOn++;
      if (parent) summary.newParent++;
      const copy = before && change !== "kept" ? match(before) : null;
      if (copy) summary.repeated++;
      if (keep) rows.push({ id, before, after, oldAt, newAt, change, off, on, parent, copy });
    }
    if (a) for (const left of a.nodes.values()) add(left.id, left, b?.nodes.get(left.id));
    if (b)
      for (const right of b.nodes.values())
        if (!a?.nodes.has(right.id)) add(right.id, undefined, right);
    const titleChanged = !!(a && b && a.title !== b.title);
    const kind =
      route !== "same"
        ? route
        : sharedWords < common
          ? "changed"
          : summary.kept !== a?.visible || summary.kept !== b?.visible || summary.newParent
            ? "side"
            : titleChanged
              ? "title"
              : "same";
    return {
      kind,
      summary,
      titleChanged,
      shared: common,
      unchanged: sharedWords,
      lengthA: x.order.length,
      lengthB: y.order.length,
      rows,
    };
  }
  function compare(older, newer) {
    if (
      (older.track || newer.track) &&
      (!older.track?.first || newer.track?.first || older.track.token !== newer.track?.token)
    )
      fail("focusInvalid");
    const pairs = [],
      used = new Set();
    const counts = Object.fromEntries(classes.map((name) => [name, 0]));
    const totals = empty();
    let matched = 0,
      renamed = 0;
    function emit(a, b, issue = null) {
      const diff = a && b && !issue ? turns(a.record, b.record) : null;
      const kind = issue ? "check" : diff ? diff.kind : a ? "before" : "after";
      if (diff) {
        matched++;
        if (diff.titleChanged) renamed++;
        for (const key of Object.keys(totals)) totals[key] += diff.summary[key];
      }
      counts[kind]++;
      pairs.push({ a, b, issue, kind, diff });
    }
    // Do not pair even two look-alike records unless both IDs are unique and
    // both current paths are well-defined. Leave ambiguous entries separate.
    for (const a of older.entries) {
      const b = a.key !== null ? newer.index.get(a.key) : undefined;
      if (a.issue) emit(a, null, a.issue);
      else if (b === undefined) emit(a, null);
      else if (!b || b.issue) emit(a, null, b ? "counterpart" : "duplicate");
      else {
        used.add(b);
        emit(a, b);
      }
    }
    for (const b of newer.entries)
      if (!used.has(b)) {
        emit(null, b, b.issue || (older.index.has(b.key) ? "counterpart" : null));
      }
    const stats = {
      format: older.track ? "branch-follow/1" : "branch-changes/1",
      before: { ...older.stats },
      after: { ...newer.stats },
      matched,
      renamed,
      counts,
      messages: totals,
    };
    return { stats, pairs };
  }
  // No chat title, message, node ID, filename or timestamp enters this file.
  function report(result, details = false) {
    if (!details) return result.stats;
    const position = (e) => (e ? [e.file, e.number] : null);
    return {
      ...result.stats,
      rows: result.pairs.map((row) => ({
        a: position(row.a),
        b: position(row.b),
        kind: row.kind,
        issue: row.issue,
        ...(row.diff
          ? {
              shared: row.diff.shared,
              unchanged: row.diff.unchanged,
              lengthA: row.diff.lengthA,
              lengthB: row.diff.lengthB,
              titleChanged: row.diff.titleChanged,
              messages: row.diff.summary,
            }
          : {}),
      })),
    };
  }
  function details(row) {
    if (!row || row.issue) return [];
    const rows = turns(row.a?.record, row.b?.record, true).rows;
    const rank = (v) =>
      v.off
        ? 0
        : v.before && v.change !== "kept"
          ? 1
          : v.parent
            ? 2
            : v.on
              ? 3
              : v.change !== "kept"
                ? 4
                : v.oldAt || v.newAt
                  ? 5
                  : 6;
    return rows.sort(
      (a, b) =>
        rank(a) - rank(b) || (a.oldAt || a.newAt || Infinity) - (b.oldAt || b.newAt || Infinity),
    );
  }
  // Fictional examples in both languages. Mapping keys persist across
  // versions except where a visually identical line was regenerated.
  function samples(zh = false) {
    const t = (en, cn) => (zh ? cn : en);
    const say = (parent, role, line) => ({
      parent,
      message: { author: { role }, content: { content_type: "text", parts: [line] } },
    });
    const ask = (line) => say(null, "user", line);
    const tell = (line, parent = "q") => say(parent, "assistant", line);
    function pair(after) {
      const night = {
        id: "board",
        title: t("The last train", "末班车路线"),
        current_node: after ? "pine" : "coast",
        mapping: {
          q: ask(
            t(
              "Two routes, one poster. Which stop should I feature?",
              "两条路线共用一张海报，哪一站最适合放大？",
            ),
          ),
          idea: tell(t("Use the stop with the best view after dark.", "挑夜景最好的那一站。")),
          prompt: say(
            "idea",
            "user",
            t("Write a one-line caption for the night train.", "帮我给夜班列车写一句文案。"),
          ),
          coast: tell(
            t(
              "Lantern Bay · 23:40. Watch the lighthouse from the left window.",
              "灯塔湾 23:40，从左侧车窗看海上的灯光。",
            ),
            "prompt",
          ),
          pine: tell(
            t(
              "Pine Valley · 23:10. Catch the moon rising above the hills.",
              "松谷 23:10，看月亮从山那边升起来。",
            ),
            "prompt",
          ),
        },
      };
      const time = {
        conversation_id: "hall",
        title: t("Doors open", "开门时间"),
        current_node: "reply",
        mapping: {
          q: ask(t("When do the station doors open?", "候车厅几点开门？")),
          reply: tell(
            t("Doors open at ", "候车厅于 ") + (after ? "19:30" : "18:30") + t(".", " 开门。"),
          ),
        },
      };
      const platform = {
        id: "track",
        title: t("Platform number", "站台编号"),
        current_node: after ? "rebuilt" : "old",
        mapping: {
          q: ask(t("Which platform for the coast?", "海岸线在哪个站台上车？")),
          [after ? "rebuilt" : "old"]: tell(
            t("The coast train leaves from platform 6.", "海岸线列车从 6 号站台发车。"),
          ),
        },
      };
      const notes = {
        id: after ? "umbrella" : "bikes",
        title: t("Station notes", "车站备忘"),
        current_node: "reply",
        mapping: {
          q: ask(
            after
              ? t("Where is lost and found?", "失物招领处在哪里？")
              : t("Can I store my bike?", "自行车可以寄存吗？"),
          ),
          reply: tell(
            after
              ? t("At the east gate.", "在东门。")
              : t("There are bike lockers by the steps.", "台阶旁有自行车寄存柜。"),
          ),
        },
      };
      return after ? [platform, notes, night, time] : [night, time, platform, notes];
    }
    return [pair(false), pair(true)];
  }
  return { parse, read, compare, report, details, classes, samples };
})();

// Node exports
module.exports = BranchChanges;
