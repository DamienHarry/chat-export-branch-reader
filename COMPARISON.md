# Can I still read my earlier answer?

[Open the demo](https://damienharry.github.io/chat-export-branch-reader/#rewind) · [中文复现](#chinese) · [Back to the reader](README.md)

A chat export can open on a different branch even when every answer is still present. In the [earlier](examples/before.json) and [later](examples/after.json) samples, the first three messages on the last-train route share their keys. At the fourth message, A ends at `coast` and B ends at `pine`. B still contains `coast` under the same question. Choose **Open original in B** to read it in context. No file is modified.

## What can be compared

Use two exports from the same account for each app. A and B are the order you supply. File order, titles, message text and timestamps never decide whether two chats are the same.

1. **Identify conversations.** For ChatGPT the reader accepts a nonempty string in `id` or `conversation_id`, up to 512 UTF-16 code units, with no surrounding whitespace, control characters or unpaired surrogates. If both fields are present and non-null they must agree. It counts occurrences across every part. A rejected or unrelated record can still make an ID ambiguous.
2. **Validate the graph.** Walk the parent links. Broken links, loops, missing visible endpoints and unreadable entries require review. A hidden endpoint can lead to its nearest visible ancestor. The ordinary single-export reader can fall back to another path. Comparisons require a known default.
3. **Follow visible turns.** Use the property name in `mapping` for ChatGPT and the UUID of a linked message for Claude. The visible projection compares role, text after line-ending normalization, number of omitted parts and nearest visible parent. Consecutive string parts are joined with line feeds. Titles are trimmed and limited to the first 500 UTF-16 code units. Changes beyond that boundary are outside the report.
4. **Check another path.** A stable visible key may leave the current path without disappearing. The reader opens a reachable endpoint containing that key. If the same key is missing or edited, an exact role-and-text match at a different key is a separate lead. Omitted parts disqualify that hint. More than one candidate can exist.

### ChatGPT and Claude in one library

[Try the two-app example](https://damienharry.github.io/chat-export-branch-reader/#claude). Both snapshots contain the same two conversation IDs when read as plain strings. One is a Claude account record and the other is a ChatGPT conversation. The reader keys each ID by its export format. Even an exact ID match across those formats is insufficient. Use the same account within each app. The reader cannot verify which account created an export.

| Field | ChatGPT | Claude account |
| --- | --- | --- |
| Conversation | `id` or `conversation_id` | `uuid` |
| Title | `title` | `name` |
| Turn key | Property in `mapping` | `chat_messages[].uuid` |
| Parent | `parent` | `parent_message_uuid` |
| Selected endpoint | `current_node` | `current_leaf_message_uuid` |

A Claude record can supply a nonempty array of structured `content` blocks. Only explicit `text` blocks from `human` and `assistant` messages are displayed. A missing, null or empty block list falls back to plain `text`. A populated list never falls back, even if it contains only tool results. References in `attachments` and `files` and skipped blocks count as omitted parts. That count describes entries, so the same file might count twice. Messages without supported roles or marked hidden do not provide text. As with any export, plain text can itself contain private details.

Parent IDs can point to messages later in the array. A null parent or a root marker (all zeroes, or `00000000-0000-4000-8000-000000000000`) starts a path. Linked turns need distinct, valid UUID strings. An omitted parent field in an otherwise linked graph needs review. A list with no links can be read and searched in file order. The reader does not treat list order as evidence of a shared branch. A lone message with explicit root and selected UUID can be compared.

For a list with valid conversation ID but no links, the report gives `kind: "check"` and `issue: "order"`. Use **Read in file order** to see that record, then return to the comparison. Unknown current endpoints are also excluded from paired counts.

Run `node dist/compare.cjs --demo --rows`. Compare the output with [the expected report](examples/account/counts.json). To replay the independent test, use `python3 -B examples/check_account.py --pairs 2000`. This creates two temporary ZIPs and verifies 4,000 pairs against paths walked in Python. The IDs and texts are synthetic.

### Boundaries

- The reader handles visible user and assistant text. Hidden or tool messages, non-public recipients, media contents, timestamps and visual formatting are outside this comparison. The omitted count cannot identify a particular attachment.
- An absent key means absent from these selected files. Missing parts, changed export formats and account mismatches can leave gaps. A result cannot prove deletion, authorship or a server-side change.
- Inputs must be valid UTF-8 JSON. Use unique property names inside each JSON object. As with `JSON.parse`, a repeated property within one object resolves to its last value. Duplicate conversation records in arrays or separate parts are checked independently.
- The ZIP reader processes named conversation members from a single root, ordered by part number and then filename. Loose JSON files use the order presented by the browser or CLI. File and record numbers begin at one. Keys are compared exactly, including case.

## Counts you can verify

Run these from the project root with Node.js 22 or later. There are no external packages.

```sh
node compare.cjs examples/before.json examples/after.json
node compare.cjs examples/before.json examples/after.json --rows
echo 18:30 | node compare.cjs examples/before.json examples/after.json --follow
```

[Full report](examples/branch-changes.json) · [Selected report](examples/branch-follow.json)

Each sample contains four conversations and 11 visible turns. Three conversations pair. Each side contributes one unrelated memo. The paired subset accounts for nine turns on each side. Seven are unchanged by key and content, one is edited, and the old platform reply has a new key with the same words.

| Field | What to count |
| --- | --- |
| `before`, `after` | Parts, included records, visible turns, entries needing review on that side and omitted parts. Follow mode adds `scanned`. |
| `matched`, `renamed` | Successfully paired conversations and the subset with different stored titles. |
| `counts` | Each paired conversation has one primary outcome. Every unpaired or unresolved record gets one row. |
| `messages` | Counts across paired conversations only. These values are computed before any list search or screen filters. |
| `rows` | Optional one-based `[file, record]` positions, status, reason, lengths, prefix counts and per-pair counts. Missing sides are `null`. |

When default key paths differ, the primary outcome is `branch`, `longer` or `cut`. If the key paths match, visible edits on the path take priority over other visible graph changes, then a title change, then `same`. A graph or identity issue is `check`. A conversation ID present on only one side can produce `before` or `after`. Unresolved rows from opposite sides are kept separate.

For a pair, `shared` is the initial run of identical visible keys. `unchanged` is the leading part of that run with equal visible content. Other edits and movements are still counted even if a path outcome takes priority.

- A-side visible turns are `kept + edited + notVisible + missing`.
- B-side visible turns are `kept + edited + newVisible + newKeys`.
- `notVisible` and `newVisible` describe a key that exists on both sides with only one visible rendition. `missing` and `newKeys` mean no such key was found on the opposite side.
- `movedOff`, `movedOn`, `newParent` and `repeated` are independent flags. They can overlap with one another and with the categories above. `repeated` counts earlier messages that have a lead, once each.

The full browser download is `branch-changes.json` with format `branch-changes/1`. Follow mode downloads `branch-follow.json` with format `branch-follow/1`. The reports omit message text, search phrases, titles, IDs, filenames and timestamps. The size and structure of an archive can still be sensitive. Review the output before sharing. Exporting text or an excerpt from the reader is a separate action that can include private content.

## Follow old words that disappeared

Searching both exports for `18:30` would exclude the edited answer. **Follow a phrase from A** selects readable conversations by case-insensitive literal text or title on A, then searches all records in B by the candidate conversation IDs. It also checks for ID conflicts in filtered-out entries. Choose A first. Replacing A requires a new B scan. Clear A and B to change the phrase or run a complete comparison.

Each side can scan up to 64 files and 512 MiB of uncompressed JSON arrays. Each array item is limited to 16,777,216 UTF-16 code units. The scan accepts up to 200,000 records and a cumulative 12 million UTF-16 code units of usable conversation IDs per side. The ordinary [retained data limits](README.md#limits) apply. An object wrapping an array must fit in 64 MiB and consumes its full byte count when it contributes a match. Searching a ZIP still scans every identified conversation part. Very large inputs may exceed the memory available on a phone.

`--follow` reads a single UTF-8 phrase from standard input, limited to 200 UTF-16 code units after trimming. Use the local UI or redirect input from a private file for sensitive phrases. Avoid entering private searches into shell history.

| CLI exit | Meaning |
| --- | --- |
| 0 | A valid report. With `--check`, every included row paired and showed the same visible projection. |
| 1 | `--check` found a difference or a row requiring review within the selected scope. |
| 2 | Usage, input, decoding, size or archive failure, or no earlier phrase match. No report is printed. |

### Generate larger examples

Optional Python 3.9+ script. The output directory must be new. The generated ZIPs contain highly repetitive invented text and expand to the chosen size. Keep these test files separate from real archives.

```sh
python3 examples/make_large_pair.py trial
echo 18:30 | node compare.cjs trial/A.zip trial/B.zip --follow --rows
```

The default is 80 MiB of uncompressed conversation JSON per side. Each archive has 640 records. The only match moves from part 2, row 4 to part 2, row 623. It changes to 19:30. A full comparison at this size will ask you to narrow the scan. Try `--mib 4` for a small example or `--mib 512` to exercise the scan boundary. The latter generates 4,090 records per side and moves the later match to row 4,073. The compressed file size is much smaller.

## <a name="chinese"></a>中文复现

[试用两种来源](https://damienharry.github.io/chat-export-branch-reader/#claude-zh)。对话标识相同，来源不同，仍然各自配对。同一来源请使用同一账号的前后两份导出。Claude 账号记录以 `uuid` 标识对话，以每条消息的 `uuid` 和 `parent_message_uuid` 连接分支，`current_leaf_message_uuid` 指定默认终点。读取结构化内容时只显示明确的文本块。没有上级关系的列表只能按文件顺序浏览，报告中的 `order` 提醒需要人工核对。

运行 `node dist/compare.cjs --demo --rows`，与[示例报告](examples/account/counts.json)对照。`python3 -B examples/check_account.py --pairs 2000` 会生成两份合成 ZIP，以独立实现验证 4,000 对对话。

先用[旧样例](examples/before-zh.json)和[新样例](examples/after-zh.json)试一次完整对比。每份 4 条对话、11 条可见消息，其中 3 条对话能配对。配对范围内每侧有 9 条可见消息，7 条标识与内容一致，1 条被改写，另 1 条在新标识下出现相同文字。两份同名备忘单独列出。

点「清空 A 和 B」，勾选「追踪旧词」，输入 `18:30`。先打开 A，再打开 B。新导出已经没有这句话，仍能通过对话标识找到改成 19:30 的那条消息。只有旧导出命中的对话和新导出中标识相关的候选记录会进入统计。重复、冲突、图结构损坏或默认路径缺失时，请按文件号和记录号返回原文件检查。单个 JSON 对象内的重复属性沿用 JSON 解析器的最后一个值。

在源码目录运行 `python3 examples/make_large_pair.py trial`，可生成一对虚构 ZIP。输出文件夹必须事先不存在。每份解压后有 80 MiB 对话 JSON。程序应扫描每侧 640 条记录，追踪到第 2 个分卷里从第 4 条移至第 623 条的对话。完整统计格式为 `branch-changes/1`，筛选统计格式为 `branch-follow/1`。筛选通过时不能推断其他对话也没有变化。

两种统计都省略正文、搜索词、标题、标识、文件名和日期。消息数与位置仍可能敏感，分享前请检查。在阅读器里另行保存的 Markdown、纯文本或摘录都可能带有原文。
