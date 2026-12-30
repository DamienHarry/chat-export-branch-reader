"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, mkdtempSync, writeFileSync, rmSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const vm = require("node:vm");
const build = require("./build.cjs");
const B = require("./src/snapshots.cjs");
const { LIMIT, trace, findBranch } = require("./src/engine.cjs");
const { load, options } = require("./compare.cjs");

const here = (...bits) => join(__dirname, ...bits);
const content = (path) => readFileSync(here(path), "utf8");
const snapshot = (...rows) => B.parse(JSON.stringify(rows));
const specimen = (id = "c") => ({ ...B.samples()[0][0], id });
const pair = (a, b) => B.compare(snapshot(a), snapshot(b)).pairs[0];
const file = (body, name = "part.json") => Object.assign(new Blob([body]), { name });
const zip = here("examples", "branch-reader-example.zip");
const run = (...args) =>
  spawnSync(process.execPath, [here("compare.cjs"), ...args], { cwd: __dirname, encoding: "utf8" });

test("the checked-in HTML runs the same comparison as Node, including CRLF checkouts", () => {
  const page = build();
  assert.equal(page, content("index.html").replace(/\r\n?/g, "\n"));
  assert.doesNotMatch(page, /@@[\w.]+@@|^\/\/ Node (?:imports|exports)/m);
  const source = page.split('<script id="engine">')[1].split("</script>")[0];
  const compare = vm.runInNewContext(source + ";BranchChanges", { TextEncoder });
  const samples = B.samples();
  for (const zh of [false, true]) {
    const sample = B.samples(zh);
    for (const [i, name] of ["before", "after"].entries())
      assert.deepEqual(
        JSON.parse(content("examples/" + name + (zh ? "-zh" : "") + ".json")),
        sample[i],
      );
    const apiReport = (api) =>
      JSON.stringify(
        api.report(api.compare(...sample.map((s) => api.parse(JSON.stringify(s)))), true),
      );
    assert.equal(apiReport(B), apiReport(compare));
  }
  assert.equal(samples[0].length, 4);
});
test("unchanged total counts can conceal an earlier answer on the other branch", () => {
  const result = B.compare(...B.samples(true).map((s) => snapshot(...s)));
  const s = result.stats;
  assert.deepEqual(s.before, s.after);
  assert.equal(s.before.visible, 11);
  assert.equal(s.matched, 3);
  assert.deepEqual(
    result.pairs.map((row) => row.kind),
    ["branch", "changed", "branch", "before", "after"],
  );
  assert.deepEqual(s.messages, {
    kept: 7,
    edited: 1,
    notVisible: 0,
    missing: 1,
    newVisible: 0,
    newKeys: 1,
    movedOff: 1,
    movedOn: 1,
    newParent: 0,
    repeated: 1,
  });
  const [night, time, copy, old, newer] = result.pairs;
  assert.equal(night.diff.shared, 3);
  assert.equal(night.diff.unchanged, 3);
  const off = B.details(night)[0];
  assert.equal(off.oldAt, 4);
  assert.equal(off.newAt, 0);
  assert.equal(off.off, true);
  assert.equal(off.change, "kept");
  const record = night.b.record;
  const branch = findBranch(record, off.id);
  assert.ok(branch > 0);
  assert.match(trace(record, record.tips[branch]).rows[off.oldAt - 1].body, /23:40/);
  assert.match(trace(record, record.tips[0]).rows.at(-1).body, /23:10/);
  const edited = B.details(time)[0];
  assert.equal(edited.change, "edited");
  assert.match(edited.before.body, /18:30/);
  assert.match(edited.after.body, /19:30/);
  assert.deepEqual(B.details(copy)[0].copy, { count: 1, first: "rebuilt" });
  assert.equal(old.a.record.title, newer.b.record.title);
  assert.equal(old.b, null);
  assert.equal(newer.a, null);
  assert.equal(B.details(old).length, 2);
  assert.equal(B.details(newer).length, 2);
});
test("conversation_id aliases id exactly, and keys are neither folded nor matched by title", () => {
  let a = specimen("Straße"),
    b = specimen();
  b.conversation_id = a.id;
  delete b.id;
  assert.equal(pair(a, b).kind, "same");
  b.id = a.id;
  assert.equal(pair(a, b).kind, "same");
  b.id = b.conversation_id = "STRASSE";
  assert.deepEqual(
    B.compare(snapshot(a), snapshot(b)).pairs.map((row) => row.kind),
    ["before", "after"],
  );
  for (const id of ["__proto__", "constructor", "toString", "🌊"]) {
    const row = pair(specimen(id), specimen(id));
    assert.equal(row.kind, "same");
  }
});
test("a rejected or conflicting copy reserves all possible keys, across parts too", async () => {
  const good = specimen(),
    other = specimen("other");
  const dirty = await B.read([
    file(JSON.stringify([good, other])),
    file(JSON.stringify([{ id: "c", conversation_id: "other" }])),
  ]);
  const clean = snapshot(good, other);
  for (const [left, right] of [
    [clean, dirty],
    [dirty, clean],
  ]) {
    const { stats, pairs } = B.compare(left, right);
    assert.equal(stats.matched, 0);
    assert.equal(stats.counts.check, 5);
    assert.ok(pairs.every((p) => p.issue && !(p.a && p.b) && !p.diff));
    assert.ok(pairs.every((p) => !B.details(p).length));
  }
  const unreadable = snapshot(good, { id: "c" });
  assert.equal(unreadable.stats.review, 2);
  assert.equal(B.compare(unreadable, snapshot(good)).stats.matched, 0);
  assert.equal(B.compare(snapshot({ id: "c" }), snapshot(good)).pairs[0].issue, "unreadable");
  assert.equal(B.compare(snapshot({ id: "c" }), snapshot(good)).pairs[1].issue, "counterpart");
});
test("missing, padded, invalid and ambiguous identifiers are review cases", () => {
  for (const id of [null, undefined, 7, "", "\u0000", " abc", "a\n", "\uD800", "a".repeat(513)]) {
    const item = specimen();
    item.id = id;
    assert.equal(pair(item, item).issue, "noID");
  }
  for (const conversation_id of ["different", " padded", 7]) {
    assert.equal(pair({ ...specimen(), conversation_id }, specimen()).issue, "conflict");
  }
  assert.equal(B.compare(snapshot(), snapshot()).stats.matched, 0);
  assert.equal(B.compare(snapshot(), snapshot(specimen())).stats.counts.after, 1);
});
test("broken or missing current paths stay unresolved, even with an exact title and text match", () => {
  const example = specimen();
  assert.equal(pair({ ...example, current_node: "unknown" }, example).issue, "current");
  for (const parent of ["unknown", "coast", true]) {
    const a = specimen();
    a.mapping.coast.parent = parent;
    assert.equal(pair(a, example).issue, "graph");
  }
  const invisible = specimen();
  invisible.mapping.internal = { parent: "coast", message: { author: { role: "tool" } } };
  invisible.current_node = "internal";
  assert.equal(pair(invisible, example).kind, "same");
});
test("a visible prefix distinguishes current extensions, cuts, edits and alternate-only changes", () => {
  const a = specimen(),
    b = specimen();
  a.current_node = "prompt";
  assert.equal(pair(a, b).kind, "longer");
  assert.equal(pair(b, a).kind, "cut");
  a.current_node = "coast";
  b.title = "Another title";
  assert.equal(pair(a, b).kind, "title");
  b.mapping.pine.message.content.parts = ["Only the side text changes"];
  let row = pair(a, b);
  assert.equal(row.kind, "side");
  assert.equal(row.diff.titleChanged, true);
  b.mapping.coast.message.author.role = "user";
  row = pair(a, b);
  assert.equal(row.kind, "changed");
  assert.equal(row.diff.shared, 4);
  assert.equal(row.diff.unchanged, 3);
  assert.equal(row.diff.summary.edited, 2);
  assert.equal(B.compare(snapshot(a), snapshot(b)).stats.renamed, 1);
});
test("turn identity uses mapping keys and the previous visible parent", () => {
  const a = specimen(),
    b = specimen();
  b.mapping.hidden = { parent: "prompt" };
  b.mapping.pine.parent = "hidden";
  assert.equal(pair(a, b).kind, "same");
  b.mapping.hidden.parent = "q";
  const changed = pair(a, b);
  assert.equal(changed.kind, "side");
  assert.equal(changed.diff.summary.newParent, 1);
  assert.equal(B.details(changed)[0].id, "pine");
  assert.equal(B.details(changed)[0].parent, true);
});
test("repeats require a full role and text match with zero omitted parts", () => {
  const a = specimen(),
    b = specimen();
  b.mapping["new"] = b.mapping.coast;
  delete b.mapping.coast;
  b.current_node = "new";
  b.mapping.duplicate = structuredClone(b.mapping.new);
  let [row] = B.details(pair(a, b));
  assert.equal(row.change, "missing");
  assert.equal(row.copy.count, 2);
  b.mapping.new.message.author.role = "user";
  b.mapping.duplicate.message.content.parts[0] += " ";
  assert.equal(B.details(pair(a, b))[0].copy, null);
  b.mapping.new.message.author.role = "assistant";
  a.mapping.coast.message.content.parts.push({ asset_pointer: "private://photo" });
  b.mapping.new.message.content.parts.push({ asset_pointer: "private://photo" });
  assert.equal(B.details(pair(a, b))[0].copy, null);
  const report = B.compare(snapshot(a), snapshot(b)).stats;
  assert.equal(report.before.omitted, 1);
  assert.equal(report.after.omitted, 1);
});
test("text absence, hidden content and missing keys have independent counts", () => {
  const a = specimen(),
    b = specimen();
  b.mapping.pine.message.metadata = { is_visually_hidden_from_conversation: true };
  const forward = pair(a, b),
    back = pair(b, a);
  assert.equal(forward.diff.summary.notVisible, 1);
  assert.equal(back.diff.summary.newVisible, 1);
  assert.equal(forward.diff.summary.missing, 0);
  assert.equal(B.details(forward)[0].after, null);
  assert.equal(B.details(back)[0].before, null);
  delete b.mapping.pine;
  assert.equal(pair(a, b).diff.summary.missing, 1);
  assert.equal(pair(b, a).diff.summary.newKeys, 1);
});

test("no message, ID, filename, attachment, title or hidden text enters a report", async () => {
  const a = specimen("SECRET-ID");
  a.title = "SECRET-TITLE";
  a.mapping.coast.message.content.parts = ["SECRET-TEXT", { asset_pointer: "SECRET-ASSET" }];
  a.mapping["SECRET-NODE"] = {
    parent: "q",
    message: {
      author: { role: "tool" },
      content: { content_type: "text", parts: ["SECRET-TOOL"] },
    },
  };
  const p = await B.read([file(JSON.stringify([a]), "SECRET-PATH.json")]);
  const r = B.compare(p, p);
  assert.doesNotMatch(JSON.stringify(B.report(r)), /SECRET/);
  assert.doesNotMatch(JSON.stringify(B.report(r, true)), /SECRET/);
  assert.doesNotMatch(JSON.stringify(B.details(r.pairs[0])), /SECRET-(TOOL|ASSET)/);
  assert.ok(!Object.hasOwn(B.report(r), "rows"));
  assert.deepEqual(B.report(r, true).rows[0].a, [1, 1]);
  assert.deepEqual(B.report(r, true).rows[0].b, [1, 1]);
});
test("one ZIP per side, numbered multi-part input and rejected entries work without a browser", async () => {
  const archive = await load([zip]);
  assert.deepEqual(archive.stats, { parts: 2, records: 3, visible: 10, review: 3, omitted: 0 });
  assert.equal(B.compare(archive, archive).stats.counts.check, 6);
  const p = await B.read([
    file("\ufeff[]"),
    file(JSON.stringify({ conversations: [null, specimen()] })),
  ]);
  const compared = B.compare(p, snapshot(specimen()));
  assert.equal(p.stats.parts, 2);
  assert.deepEqual(B.report(compared, true).rows[1].a, [2, 2]);
  assert.deepEqual(B.report(compared, true).rows[1].b, [1, 1]);
  assert.equal(compared.stats.counts.check, 1);
  assert.equal(compared.stats.matched, 1);
});
test("limits, cancellation, malformed JSON and a failed second part cannot produce partial matches", async () => {
  const small = file("[]");
  const large = {
    name: "large.json",
    size: LIMIT.bytes,
    stream: () => assert.fail("read before size checks"),
  };
  await assert.rejects(B.read([small, large]), /snapshotLimit/);
  await assert.rejects(B.read(Array(65).fill(small)), /zipLimit/);
  await assert.rejects(B.read([file("", "group.ZIP"), small]), /zipOne/);
  await assert.rejects(B.read([file("[]"), file("{")]), /invalid/);
  await assert.rejects(B.read([file("[]"), file(new Uint8Array([255]))]));
  await assert.rejects(
    B.read(
      [file("[]")],
      () => {},
      () => false,
    ),
    /zipCanceled/,
  );
  let live = true;
  await assert.rejects(
    B.read(
      [small, small],
      (p) => {
        if (p.processed) live = false;
      },
      () => live,
    ),
    /zipCanceled/,
  );
  await assert.rejects(
    B.read([file(JSON.stringify(Array(LIMIT.chats).fill(null))), file("[{}]")]),
    /big/,
  );
  await assert.rejects(load([zip, "missing-file.json"]), /zipOne/);
  assert.throws(() => B.parse("{}"), /shape/);
});
test("CLI prints counts by default and returns 1 only in check mode for changes or review", () => {
  const a = "examples/before.json",
    b = "examples/after.json";
  for (const args of [
    [a, b],
    ["--before", a, "--after", b],
  ]) {
    const plain = run(...args);
    assert.equal(plain.status, 0, plain.stderr);
    assert.ok(!Object.hasOwn(JSON.parse(plain.stdout), "rows"));
    const check = run(...args, "--rows", "--check");
    assert.equal(check.status, 1, check.stderr);
    assert.equal(check.stderr, "");
    assert.equal(JSON.parse(check.stdout).rows.length, 5);
    assert.doesNotMatch(check.stdout, /Lantern|Valley|poster|board|platform|examples|before\.json/);
  }
  assert.equal(run(a, a, "--check").status, 0);
  assert.equal(run(zip, zip, "--check").status, 1);
  assert.equal(run("--help").status, 0);
  assert.throws(() => options(["--after", "--rows", "--before", a]), /usage/);
  assert.throws(() => options([a, b, "--rows", "--rows"]), /usage/);
  assert.throws(() => options([a, "--before", a, "--after", b]), /usage/);
});
test("CLI exits 2 for invalid input without printing names or parser snippets", () => {
  const folder = mkdtempSync(join(tmpdir(), "branch-reader-"));
  try {
    const bad = join(folder, "SECRET-FILENAME.json");
    writeFileSync(bad, '[{"SECRET-INCOMPLETE":');
    for (const args of [
      [bad, bad],
      [bad, bad + "-absent"],
      [bad + "-absent", bad],
      [folder, folder],
      [bad, "--invalid"],
    ]) {
      const res = run(...args);
      assert.equal(res.status, 2);
      assert.equal(res.stdout, "");
      assert.doesNotMatch(res.stderr, /SECRET|branch-reader-|Error:/);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
test("a long reversed chain with many sibling endpoints shares its prefix without recursion", () => {
  const mapping = Object.create(null),
    count = 11000;
  const template = specimen().mapping.q;
  for (let i = count; i > 0; i--) {
    mapping["n" + i] = { ...template, parent: i === 1 ? null : "n" + (i - 1) };
    if (i <= 1800) mapping["s" + i] = { ...template, parent: "n" + count };
  }
  const a = { id: "chain", mapping, current_node: "s1" };
  const b = { ...a, current_node: "s1800" };
  const row = pair(a, b);
  assert.equal(row.kind, "branch");
  assert.equal(row.diff.shared, count);
  assert.equal(row.diff.summary.kept, count + 1800);
  assert.equal(row.diff.summary.movedOn, 1);
  assert.equal(row.diff.summary.movedOff, 1);
  assert.equal(B.details(row)[0].id, "s1");
});

function subset(sources, focus) {
  return B.read(sources, undefined, undefined, focus);
}
const packet = (...rows) => file(JSON.stringify(rows));
test("a follow-up scan can find a replacement even when the original phrase has vanished", async () => {
  const [before, after] = B.samples();
  const left = await subset([packet(...before)], "18:30");
  const right = await subset([packet(...after)], left);
  const result = B.compare(left, right),
    out = B.report(result, true);
  assert.equal(out.format, "branch-follow/1");
  assert.equal(out.before.scanned, 4);
  assert.equal(out.after.scanned, 4);
  assert.equal(out.before.records, 1);
  assert.equal(out.after.records, 1);
  assert.equal(out.counts.changed, 1);
  assert.equal(out.counts.after, 0);
  assert.equal(left.index.size, 1);
  assert.equal(right.index.size, 1);
  assert.deepEqual(out.rows[0].a, [1, 2]);
  assert.deepEqual(out.rows[0].b, [1, 4]);
  assert.match(B.details(result.pairs[0])[0].after.body, /19:30/);
  assert.doesNotMatch(JSON.stringify(out), /18:30|19:30|Doors|hall/);
  await assert.rejects(subset([packet(...after)], "18:30"), /focusEmpty/);
});
test("following an old phrase never matches unrelated conversations in B by that phrase", async () => {
  const [before] = B.samples();
  const left = await subset([packet(...before)], "lantern bay");
  const right = await subset([packet(specimen("same-text-other-id"))], left);
  const result = B.compare(left, right);
  assert.equal(result.stats.counts.before, 1);
  assert.equal(result.stats.counts.after, 0);
  assert.equal(result.stats.after.scanned, 1);
  assert.equal(result.stats.after.records, 0);
  assert.deepEqual([...right.index], []);
  const noRecords = await subset([file("[]")], left);
  assert.equal(B.compare(left, noRecords).stats.counts.before, 1);
});
test("a rejected, unselected or conflicting ID blocks pairing across chunks and files", async () => {
  const [before, after] = B.samples();
  for (const conflict of [
    { id: "board" },
    {
      ...specimen("board"),
      title: "Different",
      mapping: { q: specimen().mapping.q },
      current_node: "q",
    },
    { id: "c", conversation_id: "board" },
  ]) {
    const left = await subset([packet(conflict), packet(...before)], "Lantern Bay");
    const right = await subset([packet(...after)], left);
    assert.equal(left.stats.records, 1);
    assert.equal(left.stats.scanned, 5);
    assert.equal(left.entries[0].issue, "duplicate");
    assert.equal(B.compare(left, right).stats.counts.check, 2);
    const clean = await subset([packet(...before)], "Lantern Bay");
    const dirty = await subset([packet(...after), packet(conflict)], clean);
    const output = B.compare(clean, dirty).stats;
    assert.equal(output.matched, 0);
    assert.equal(output.counts.check, 3);
    assert.equal(output.counts.before, 0);
  }
});
test("focus groups are directional and cannot be inadvertently mixed with full views", async () => {
  const sample = packet(specimen());
  const a = await subset([sample], "night");
  const b = await subset([sample], a);
  const another = await subset([sample], "night");
  const full = await B.read([sample]);
  assert.equal(B.compare(a, b).stats.counts.same, 1);
  for (const pair of [
    [a, a],
    [b, a],
    [a, full],
    [full, b],
    [full, a],
    [another, b],
  ])
    assert.throws(() => B.compare(...pair), /focusInvalid/);
  for (const bad of [full, b, {}, false, " ", "a\nb", "a".repeat(201)])
    await assert.rejects(subset([sample], bad), /focusInvalid/);
  const big = file("[]");
  Object.defineProperty(big, "size", { value: 512 * 1024 * 1024 + 1 });
  await assert.rejects(subset([big], "bay"), /zipLimit/);
});
test("follow mode preserves array positions and UTF-8 in one-byte chunks and wrapped objects", async () => {
  const [before, after] = B.samples(true);
  const bytes = Buffer.from("\ufeff" + JSON.stringify([{}, ...before]));
  const stream = () =>
    new ReadableStream({
      start(c) {
        for (const octet of bytes) c.enqueue(Uint8Array.of(octet));
        c.close();
      },
    });
  const left = await subset([{ name: "a.json", stream, size: bytes.length }], "灯塔湾");
  const right = await subset([file(JSON.stringify({ conversations: after }))], left);
  const report = B.report(B.compare(left, right), true);
  assert.equal(report.messages.movedOff, 1);
  assert.deepEqual(report.rows[0].a, [1, 2]);
  assert.deepEqual(report.rows[0].b, [1, 3]);
  await assert.rejects(subset([packet(...before), file("[{},")], "灯塔湾"), /invalid/);
});
test("a phrase piped on stdin stays out of CLI reports, diagnostics and argv", () => {
  const cli = (input, ...args) =>
    spawnSync(
      process.execPath,
      [here("compare.cjs"), "examples/before.json", "examples/after.json", "--follow", ...args],
      { cwd: __dirname, encoding: "utf8", input },
    );
  const found = cli("18:30\r\n", "--rows", "--check");
  assert.equal(found.status, 1, found.stderr);
  const output = JSON.parse(found.stdout);
  assert.equal(output.format, "branch-follow/1");
  assert.equal(output.messages.edited, 1);
  assert.doesNotMatch(found.stdout + found.stderr, /18:30|19:30/);
  for (const input of [
    "",
    "SECRET-PHRASE",
    "SECRET-PHRASE\nLINE2",
    "x".repeat(1025),
    Buffer.from([255]),
  ]) {
    const error = cli(input);
    assert.equal(error.status, 2);
    assert.equal(error.stdout, "");
    assert.doesNotMatch(error.stderr, /SECRET-PHRASE/);
  }
});

test("the published count reports are reproducible in both languages", async () => {
  for (const zh of [false, true]) {
    const [left, right] = B.samples(zh);
    const all = B.compare(snapshot(...left), snapshot(...right));
    assert.deepEqual(B.report(all), JSON.parse(content("examples/branch-changes.json")));
    const earlier = await subset([packet(...left)], "18:30");
    const later = await subset([packet(...right)], earlier);
    assert.deepEqual(
      B.report(B.compare(earlier, later)),
      JSON.parse(content("examples/branch-follow.json")),
    );
  }
});
test("following a phrase is equivalent to an ID join on the chosen records, even with unrelated repeats", async () => {
  let seed = 719;
  const next = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let run = 0; run < 35; run++) {
    const left = [],
      right = [];
    for (let i = 0; i < 42; i++) {
      const a = specimen("c" + i),
        b = specimen("c" + i);
      if (!i || next() < 0.4) a.mapping.pine.message.content.parts[0] += " trigger";
      if (next() < 0.5) b.current_node = "pine";
      if (next() < 0.5) b.mapping.coast.message.content.parts = ["trigger"];
      left.push(a);
      if (next() < 0.78) right.unshift(b);
    }
    const complete = B.compare(snapshot(...left), snapshot(...right));
    const wanted = new Set(
      left
        .filter((a) => a.mapping.pine.message.content.parts[0].includes("trigger"))
        .map((a) => a.id),
    );
    const expected = complete.pairs
      .filter((p) => wanted.has(p.a.key))
      .map((p) => [p.a.key, p.kind, p.diff]);
    const a = await subset([packet(...left.slice(0, 8)), packet(...left.slice(8))], "trigger");
    const b = await subset([packet(...right.slice(0, 11)), packet(...right.slice(11))], a);
    const joined = B.compare(a, b);
    assert.equal(joined.stats.after.scanned, right.length);
    assert.equal(joined.stats.before.scanned, left.length);
    assert.equal(joined.stats.after.records, right.filter((x) => wanted.has(x.id)).length);
    assert.deepEqual(
      joined.pairs.map((p) => [p.a.key, p.kind, p.diff]),
      expected,
    );
  }
});
