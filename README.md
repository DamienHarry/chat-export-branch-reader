# Chat Export Branch Reader

**Find an answer you remember, even if it was on a different branch.** Search a ChatGPT export ZIP or JSON on your computer. Compare regenerated answers side by side and save a single path as Markdown or plain text.

[**Try the interactive example**](https://damienharry.github.io/chat-export-branch-reader/) · [v1.0.0 HTML](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.0.0/chat-export-branch-reader.html) · [Current source ZIP](https://github.com/DamienHarry/chat-export-branch-reader/archive/refs/heads/main.zip) · [中文说明](#中文说明) · [Issues](https://github.com/DamienHarry/chat-export-branch-reader/issues)

[![Three messages lead to two possible routes. Searching for Lantern Bay finds the alternate coastal answer.](compare.png)](https://damienharry.github.io/chat-export-branch-reader/)

**Offline use** — Choose **Save app** on the live demo or extract the current ZIP and open `index.html`. The original v1.0.0 HTML predates ZIP import and side-by-side comparison. The [v1.0.0 release](https://github.com/DamienHarry/chat-export-branch-reader/releases/tag/v1.0.0) includes the license and [SHA-256 checksum](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.0.0/SHA256SUMS.txt).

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

## Find one conversation in a large export

1. Choose **Try a sample ZIP**, or drag in [the practice ZIP](examples/branch-reader-example.zip). Keep both conversation parts checked.
2. Enter `Lantern Bay` in **Find before loading** and choose **Find and open**. The reader scans three fictional conversations and loads just one. A separate metadata file stays compressed.
3. Compare both paths and save the coastal one. Searching again in the library covers the loaded conversation. Reopen the ZIP to search the entire export.

![Two conversation files selected with a search for Lantern Bay](import-en.png)

## How comparison works

Two paths share a prefix when the same visible node IDs occur in the same order. Even if two answers have identical text, separately generated nodes remain distinct. [See the example tree](example.svg).

Choose an alternative with **Compare with** or its arrow buttons. **Swap paths** changes the path to read and export. Up to 15 messages per side appear at a time, with a shared pager and separate scroll areas. The shorter side ends without adding synthetic messages. On phones the two views stack. For the complete shared context, switch **Compare paths** off. Always check the warning if parent links are missing.

## Read your own archive

Choose **Open ZIP or JSON** or drop one export ZIP on the page. The reader checks the archive directory and decompresses only the conversation files you select. If you already extracted the archive, select one or more JSON files together. A successful import replaces the previous set. Files stay separate, including duplicate records. The file number and record position help locate the original.

- ZIP and ZIP64 support covers a single unencrypted archive using Store or Deflate. Look for `conversations.json`, `conversation.json` or numbered parts such as `conversations-000.json`, all in one directory. If there are duplicate names or multiple folders of conversations, extract one set first. Browsers without raw Deflate support can open the extracted files.
- Input can be a UTF-8 array of conversations, a single conversation with a `mapping`, or an object containing a `conversations` array. HTML and attachment contents are unsupported.
- A conversation is a tree of nodes linked by `parent`. The reader starts at the nearest visible message at or above `current_node`, then offers other visible endpoints. Without a valid current path, review the chosen path manually.
- Search is a case-insensitive substring match. A title match opens the default path. Otherwise the first matching visible message in mapping order leads to a path that contains it. Results are grouped by conversation.
- Text comes from string parts of user and assistant `text` or `multimodal_text` messages. Messages marked hidden, tool recipients and other roles and content types are skipped. Non-text parts in supported messages are counted. Unknown formats can omit content.
- Paths with missing or repeated parents are flagged. The interface pages long histories and clips long previews. The transcript uses the entire selected path, including messages outside the preview.
### Limits

| Step | Limit |
| --- | --- |
| Inspect a ZIP | 16 MiB directory, 100,000 entries, 512 conversation files |
| Select parts | Up to 64 files and 512 MiB of uncompressed JSON per scan. Over 64 MiB, enter a search phrase. |
| Filter an array | Up to 200,000 records across files and 16,777,216 UTF-16 code units per item. Each file over 64 MiB must be a top-level array. |
| Load results | 64 MiB of JSON, 20,000 conversations, 160,000 nodes and 35 million UTF-16 code units of visible text. Wrapper objects count at their full size if any record matches. |

A scan still reads the selected files from start to finish. Filtering an array lets the reader discard nonmatching records as it goes. A match keeps the whole conversation, including other branches. Canceling leaves the previous library intact. For large exports on smaller devices, select fewer parts or use a more specific phrase. Memory use can exceed the file size.

## Privacy and sharing

Opening the hosted demo contacts GitHub Pages. The app processes files in browser memory, uses no analytics or external scripts, and does not upload the archive or save it to browser storage. For sensitive work, open a downloaded copy offline in a trusted browser. **Save app** includes the application and sample data only.

Imported messages are shown as text. Markdown export wraps message bodies in literal code blocks so links, images and nested code appear as examples. **Exports can contain personal information.** Review the transcript before sharing. No automatic redaction is performed.

## 中文说明

请从在线示例选择「离线版」，或下载当前源码并打开 `index.html`。[旧版 v1.0.0](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.0.0/chat-export-branch-reader.html) 尚不支持 ZIP 导入和并排比较。

在本机搜索 ChatGPT 导出的对话。即使改写问题或重新生成回答后出现多个分支，也能单独阅读和保存其中一条路径。

1. [打开阅读器](https://damienharry.github.io/chat-export-branch-reader/)，选「试用 ZIP 示例」，或拖入[练习用的 ZIP](examples/branch-reader-example.zip)。保持两个分卷勾选，输入 `Lantern Bay`，选「搜索并打开」。扫描 3 条虚构对话后，只载入命中的 1 条，并定位到第 2 条路径的海岸路线。
2. 处理自己的记录时，拖入一个导出 ZIP，勾选对话分卷。也可以一次选中多个已解压的 JSON 文件。阅读器只解压勾选的对话文件，跳过附件。每次成功导入会替换上次内容，不会自动去重。
3. 选择「并排比较」，会从第一条不同的消息开始显示。可展开最后一条共同消息，或「交换路径」来更改导出对象。核对缺失提示后，再导出 Markdown 或纯文本。导出包含该路径上的全部可读消息，默认不含标题。附件、工具调用及部分特殊格式会被略过。
4. 敏感资料建议离线处理。导出不会自动脱敏，请在分享前核对全文。请勿把真实对话或原始归档贴到公开的 Issue 里。

![勾选对话分卷，先搜索再载入](import-zh.png)

支持普通 ZIP 和 ZIP64，所选文件须未加密并采用存储或 Deflate 压缩。阅读器识别同一目录的 `conversations.json`、`conversation.json` 以及 `conversations-000.json` 等编号分卷。若多个目录都有对话或浏览器不支持解压，请先手动解压一组 JSON。

每次最多扫描 64 个分卷、512 MiB 未压缩的 JSON。总量超过 64 MiB 时需先输入关键词。单文件超过 64 MiB 时，最外层必须是数组。扫描范围包含标题和各条路径上的可见文本，命中后保留整条对话。载入上限为 64 MiB、2 万条对话、16 万个节点及 3,500 万个可见文本 UTF-16 代码单元。筛选数组还有单条大小和记录数限制，见上表。取消会保留上次内容。要扩大搜索范围，请重新选择文件。

## Development

Use Node.js 18 or later and run `node --test test.cjs` from the project folder. No package installation is needed. The tests exercise the actual embedded parser, including a reverse-ordered 12,000-node chain and 100 generated trees. They also check path reconstruction across 250 generated comparisons, streaming boundaries across 300 generated arrays, ZIP member selection, checksums and cancellation.

For an optional UI check, install Python Playwright with a browser, then run `python3 browser_test.py`. Set `TEST_ENGINE` to `chromium`, `firefox` or `webkit`. The check uses fictional conversations and blocks external requests.

When reporting a bug, describe the browser, expected path and actual result. Use **invented text and IDs** in a minimal example. Add a regression test for changes to matching or export.

[MIT license](LICENSE) · Independent project, unaffiliated with OpenAI.

[Automated tests](https://github.com/DamienHarry/chat-export-branch-reader/actions/workflows/verify.yml) · [Browse more tools by task](https://damienharry.github.io/DamienHarry/tools.html)
