# Chat Export Branch Reader

**Find an answer you remember, even if it was on a different branch.** Open one or more ChatGPT export JSON files, compare regenerated answers side by side and save a single conversation path as Markdown or plain text.

[**Try the interactive example**](https://damienharry.github.io/chat-export-branch-reader/) · [v1.0.0 HTML](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.0.0/chat-export-branch-reader.html) · [Current source ZIP](https://github.com/DamienHarry/chat-export-branch-reader/archive/refs/heads/main.zip) · [中文说明](#中文说明) · [Issues](https://github.com/DamienHarry/chat-export-branch-reader/issues)

[![Three messages lead to two possible routes. Searching for Lantern Bay finds the alternate coastal answer.](compare.png)](https://damienharry.github.io/chat-export-branch-reader/)

**Offline use** — Choose **Save app** on the live demo or extract the current ZIP and open `index.html`. The original v1.0.0 HTML predates side-by-side comparison. The [v1.0.0 release](https://github.com/DamienHarry/chat-export-branch-reader/releases/tag/v1.0.0) includes the license and [SHA-256 checksum](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.0.0/SHA256SUMS.txt).

## Find the alternate answer in 30 seconds

Open the example, or extract the ZIP and open `index.html` in a recent browser. The three built-in conversations are fictional.

1. Open **Designing a night train map**. The current answer suggests a trip to the mountains.
2. Search for **Lantern Bay**. The reader opens the coastal route on path 2. The first three messages are shared with path 1.
3. Select **Compare paths**. Expand **Last shared message** to see the prompt. Path 2 starts at Harbor and path 1 starts in Old Town. Both answers are message #4.
4. Choose **Markdown** or **Text**. The file includes the common messages and the coastal answer, leaving out the mountains. Titles are excluded by default.

| Search for | What to look for |
| --- | --- |
| `Lantern Bay` | A match on the alternative branch |
| `自行车` | A Chinese message in the second conversation |
| `breezy` | A CSV example whose backticks survive Markdown export |

## How comparison works

Two paths share a prefix when the same visible node IDs occur in the same order. Even if two answers have identical text, separately generated nodes remain distinct. [See the example tree](example.svg).

Choose an alternative with **Compare with** or its arrow buttons. **Swap paths** changes the path to read and export. Up to 15 messages per side appear at a time, with a shared pager and separate scroll areas. The shorter side ends without adding synthetic messages. On phones the two views stack. For the complete shared context, switch **Compare paths** off. Always check the warning if parent links are missing.

## Read your own archive

Extract the archive first. Select **Open JSON files** or drag in the conversation files. If you have several parts such as `conversations-000.json` and `conversations-001.json`, select them together. A successful import replaces the previous set. Files stay separate, including duplicate records. The file number and record position help locate the original.

- Input can be a UTF-8 array of conversations, a single conversation with a `mapping`, or an object containing a `conversations` array. ZIP, HTML and attachment contents are unsupported.
- A conversation is a tree of nodes linked by `parent`. The reader starts at the nearest visible message at or above `current_node`, then offers other visible endpoints. Without a valid current path, review the chosen path manually.
- Search is a case-insensitive substring match. A title match opens the default path. Otherwise the first matching visible message in mapping order leads to a path that contains it. Results are grouped by conversation.
- Text comes from string parts of user and assistant `text` or `multimodal_text` messages. Messages marked hidden, tool recipients and other roles and content types are skipped. Non-text parts in supported messages are counted. Unknown formats can omit content.
- Paths with missing or repeated parents are flagged. The interface pages long histories and clips long previews. The transcript uses the entire selected path, including messages outside the preview.
- Per import the limits are 64 files, 64 MiB total, 20,000 conversations, 160,000 nodes and 35 million visible text UTF-16 code units. Large files can use substantially more memory than their size on disk.

## Privacy and sharing

Opening the hosted demo contacts GitHub Pages. The app processes files in browser memory, uses no analytics or external scripts, and does not upload the archive or save it to browser storage. For sensitive work, open a downloaded copy offline in a trusted browser. **Save app** includes the application and sample data only.

Imported messages are shown as text. Markdown export wraps message bodies in literal code blocks so links, images and nested code appear as examples. **Exports can contain personal information.** Review the transcript before sharing. No automatic redaction is performed.

## 中文说明

需要并排比较时，请从在线示例选择「离线版」，或使用当前 ZIP。也可[下载旧版 v1.0.0](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.0.0/chat-export-branch-reader.html)后，用浏览器直接打开。也可以先用内置示例试用。

在本机搜索 ChatGPT 导出的对话。即使改写问题或重新生成回答后出现多个分支，也能单独阅读和保存其中一条路径。

1. [在线试用](https://damienharry.github.io/chat-export-branch-reader/)或[下载 ZIP](https://github.com/DamienHarry/chat-export-branch-reader/archive/refs/heads/main.zip)，解压后打开 `index.html`。示例中搜索 `Lantern Bay`，可以找到第 2 条路径的海岸路线。
2. 处理自己的记录时，先解压原始归档，一次选中所有包含 `mapping` 的对话 JSON 分卷。每次成功导入会替换上次内容，不会自动去重。
3. 选择「并排比较」，会从第一条不同的消息开始显示。可展开最后一条共同消息，或「交换路径」来更改导出对象。核对缺失提示后，再导出 Markdown 或纯文本。导出包含该路径上的全部可读消息，默认不含标题。附件、工具调用及部分特殊格式会被略过。
4. 敏感资料建议离线处理。导出不会自动脱敏，请在分享前核对全文。请勿把真实对话或原始归档贴到公开的 Issue 里。

## Development

Use Node.js 18 or later and run `node --test test.cjs` from the project folder. No package installation is needed. The tests exercise the actual embedded parser, including a reverse-ordered 12,000-node chain and 100 generated trees. They also check path reconstruction across 250 generated comparisons.

When reporting a bug, describe the browser, expected path and actual result. Use **invented text and IDs** in a minimal example. Add a regression test for changes to matching or export.

[MIT license](LICENSE) · Independent project, unaffiliated with OpenAI.

[Automated tests](https://github.com/DamienHarry/chat-export-branch-reader/actions/workflows/verify.yml) · [Browse more tools by task](https://damienharry.github.io/DamienHarry/tools.html)
