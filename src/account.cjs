"use strict";

// Claude account exports can contain both a flattened "text" and structured
// blocks for the same turn. Read a single representation. In particular never
// fall back to a flattened copy of a tool result or a hidden reasoning block.
const ClaudeAccount = (() => {
  const roots = new Set([
    "00000000-0000-4000-8000-000000000000",
    "00000000-0000-0000-0000-000000000000",
  ]);
  const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const shape = (v) => plain(v) && Object.hasOwn(v, "chat_messages");
  const key = (id) => typeof id === "string" && id.length > 0 && id.length <= 512 &&
    id.trim() === id && !roots.has(id) && !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(id);
  const isRoot = (id) => id == null || roots.has(id);
  function message(m) {
    if (m.sender !== "human" && m.sender !== "assistant") return null;
    if (m.is_hidden || m.is_visually_hidden_from_conversation) return null;
    const role = m.sender === "human" ? "user" : "assistant";
    const lines = [];
    let omitted = 0;
    const blocks = m.content;
    if (blocks == null || (Array.isArray(blocks) && blocks.length === 0)) {
      if (typeof m.text === "string") lines.push(m.text);
    } else if (Array.isArray(blocks)) {
      for (const b of blocks) {
        if (plain(b) && b.type === "text" && typeof b.text === "string" && !b.is_hidden)
          lines.push(b.text);
        else omitted++;
      }
    } else {
      // An unknown representation may supersede the legacy text field.
      omitted++;
    }
    for (const list of [m.attachments, m.files]) if (Array.isArray(list)) omitted += list.length;
    const body = lines.join("\n").replace(/\r\n?/g, "\n");
    if (!body.trim() && !omitted) return null;
    return {role, body, omitted};
  }
  function isoDay(c) {
    for (const s of [c.updated_at, c.created_at]) {
      if (typeof s !== "string" || s.length > 48 ||
          !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)) continue;
      const t = Date.parse(s);
      if (Number.isFinite(t) && t > 0 && t < 253402300800000)
        return new Date(t).toISOString().slice(0, 10);
    }
    return "";
  }
  function index(c, numbers, limit) {
    const turns = c.chat_messages;
    if (Object.hasOwn(c, "mapping") || !Array.isArray(turns) || !turns.length) return null;
    if ((numbers.nodes += turns.length) > limit.nodes) throw Error("big");
    if (!turns.every(plain)) return null;
    // In exports without links, array positions are for display only.
    // Reading order must never be used to infer parents, co-occurrence or identity.
    const linked = turns.some((m) => !isRoot(m.parent_message_uuid));
    const orderOnly = !linked && (turns.length > 1 || !Object.hasOwn(turns[0], "parent_message_uuid"));
    const nodes = new Map(), parents = new Set();
    let visible = 0, bad = 0;
    for (let i = 0; i < turns.length; i++) {
      const m = turns[i];
      const id = orderOnly ? String(i) : m.uuid;
      if (!key(id) || nodes.has(id)) return null;
      const raw = m.parent_message_uuid;
      const parent = isRoot(raw) ? null : raw;
      if (parent !== null && !key(parent)) return null;
      if (!orderOnly && !Object.hasOwn(m, "parent_message_uuid")) bad++;
      const text = message(m);
      if (text) {
        if ((numbers.chars += text.body.length) > limit.chars) throw Error("big");
        visible++;
      }
      nodes.set(id, {id, parent, text});
      if (parent !== null) parents.add(parent);
    }
    const title = typeof c.name === "string" ? c.name.trim().slice(0, 500) : "";
    return {nodes, parents, title, visible, bad, orderOnly, dateText: isoDay(c),
      tip: orderOnly ? null : c.current_leaf_message_uuid, provider: "Claude"};
  }
  // Deliberately reuse a title and conversation ID across providers.
  // The later array is in a different order, as are its Claude messages.
  function samples(zh = false) {
    const t = (en, cn) => zh ? cn : en;
    const title = t("Print pickup", "取版画");
    const id = "a0000000-0000-4000-8000-000000000001";
    const q = "10000000-0000-4000-8000-000000000001";
    const east = "10000000-0000-4000-8000-000000000002";
    const west = "10000000-0000-4000-8000-000000000003";
    const ask = {
      uuid: q, sender: "human", parent_message_uuid: null,
      text: t("Where can I pick up the blue print?", "蓝色版画去哪里取？"),
    };
    const earlier = {
      uuid: east, sender: "assistant", parent_message_uuid: q,
      content: [{type: "text", text: t("Locker 17 by the east stairs.", "东侧楼梯旁，17 号柜。")}],
    };
    const later = {
      uuid: west, sender: "assistant", parent_message_uuid: q,
      content: [{type: "text", text: t("Locker 42 by the west desk.", "西侧前台旁，42 号柜。")}],
    };
    const account = (after) => ({
      uuid: id, name: title, current_leaf_message_uuid: after ? west : east,
      chat_messages: after ? [later, ask, earlier] : [ask, earlier, later],
    });
    const turn = (role, text, parent) => ({
      parent, message: {author: {role}, content: {content_type: "text", parts: [text]}},
    });
    const other = () => ({
      id, title, current_node: east,
      mapping: {
        [q]: turn("user", t("Which print is ready?", "哪张版画可以取了？"), null),
        [east]: turn("assistant", t("The red print is ready at the studio.", "红色版画可以去工作室取了。"), q),
      },
    });
    return [[account(false), other()], [other(), account(true)]];
  }
  return Object.freeze({shape, key, index, samples});
})();

// Node exports
module.exports = ClaudeAccount;
