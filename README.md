# Chat Export Branch Reader

**Where did that answer go?** Compare ChatGPT or Claude account exports, recover a reply from another branch and see which words changed. One offline HTML file. Your conversations stay on your device.

[**Try ChatGPT**](https://damienharry.github.io/chat-export-branch-reader/#rewind) · [**Try Claude and ChatGPT**](https://damienharry.github.io/chat-export-branch-reader/#claude) · [**Find a missed name**](https://damienharry.github.io/chat-export-branch-reader/#mask) · [Open your files](https://damienharry.github.io/chat-export-branch-reader/) · [Command line](#check-two-exports-from-a-terminal) · [中文说明](#chinese-guide)

**Download v1.2.0** · [Offline HTML](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.2.0/chat-export-branch-reader.html) · [Standalone CLI](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.2.0/compare.cjs) · [SHA-256](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.2.0/SHA256SUMS.txt) · [Release notes](https://github.com/DamienHarry/chat-export-branch-reader/releases/tag/v1.2.0)

[![Both exports contain 11 visible messages. The newer one opens on Pine Valley, but the original Lantern Bay answer is still on path 2.](rewind.png)](https://damienharry.github.io/chat-export-branch-reader/#rewind)

**Offline use** · [Open the app](https://damienharry.github.io/chat-export-branch-reader/) and choose **Save app**. Or [download the source ZIP](https://github.com/DamienHarry/chat-export-branch-reader/archive/refs/heads/main.zip), extract it and open `index.html`. The standalone command lives in [dist/compare.cjs](dist/compare.cjs).

[ChatGPT-only release · v1.1.0](https://github.com/DamienHarry/chat-export-branch-reader/releases/tag/v1.1.0) · [All releases](https://github.com/DamienHarry/chat-export-branch-reader/releases) · [Issues](https://github.com/DamienHarry/chat-export-branch-reader/issues)

## Eleven messages in each export. Three different surprises.

1. [**The last train**](https://damienharry.github.io/chat-export-branch-reader/#rewind) switches from Lantern Bay at 23:40 to Pine Valley at 23:10. Choose **Open original in B**. Path 2 still contains the earlier answer. Select **Return to comparison** to continue.
2. [**Doors open**](https://damienharry.github.io/chat-export-branch-reader/#rewritten) changes from 18:30 to 19:30 on the same message key. The changed digit is highlighted.
3. [**Platform number**](https://damienharry.github.io/chat-export-branch-reader/#echo) repeats the same sentence on a new key. The reader can show where the words reappear. The new key leaves the message identity uncertain.

Try the fictional files yourself with [A](examples/before.json) and [B](examples/after.json). The two “Station notes” have the same title but different IDs, so each stands alone. [Check the expected counts](examples/branch-changes.json).

For your own history, choose **Compare two exports**. Pick one ZIP or a group of JSON parts on each side. Use the same account for each app on both sides. Keep A earlier and B later. The app never infers chronology from filenames or dates.

**Looking for a line from a very large archive?** Before choosing files, enable **Follow a phrase from A**. Type `18:30` for the example. The reader finds those words in A, then looks for the same conversation ID in B even if that line changed. This mode can scan up to 512 MiB of JSON arrays per side. Its [report](examples/branch-follow.json) only covers the selected conversations. [Matching rules, large examples and report fields](COMPARISON.md).

## Same title, same ID, two different apps

[Open the mixed example](https://damienharry.github.io/chat-export-branch-reader/#claude). Two chats called **Print pickup** deliberately share a conversation ID. Their positions switch in B. The ChatGPT conversation about the red print is unchanged. In the Claude conversation, the default reply switches from locker **17** to locker **42**. Choose **Open original in B** to read the earlier answer, then **Return to comparison**.

[![Two Print pickup chats are paired within their own apps. The earlier reply about locker 17 is on the second Claude branch.](account-en.png)](https://damienharry.github.io/chat-export-branch-reader/#claude)

[Earlier JSON](examples/account/before.json) · [Later JSON](examples/account/after.json) · [Expected counts](examples/account/counts.json) · [How matching works](COMPARISON.md#chatgpt-and-claude-in-one-library)

The reader identifies the source format of each record. Use two exports from the same account **within each app**. When the JSON has no parent links, **Read in file order** shows the original list with a warning. Adjacent replies may be alternatives. The reader does not use their order to certify a shared path or a match across exports.

## Find the alternate answer in 30 seconds

[![A single conversation with two routes and a search result on the alternate path.](compare.png)](https://damienharry.github.io/chat-export-branch-reader/)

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

## Did I read those places together?

Open [the two-stop example](https://damienharry.github.io/chat-export-branch-reader/#clues), or choose **Find with several clues** in the built-in library. No export required.

Enter one clue per line. Try these pairs in order.

1. **Different replies.** Both `Pine Valley` and `Lantern Bay` appear in message #4. Select **Compare paths** to see each stop on its own side.
2. **One path.** `u: itinerary` and `a: Lantern Bay` match only path 2. Its shortest passage is #3–4. **Excerpt matches** checks those two messages.
3. **One answer.** `a: coastal stops` and `a: Lantern Bay` both match #4 on path 2. Select **Read passage** and use A and B to inspect each match.

Now try [the three-stop example](https://damienharry.github.io/chat-export-branch-reader/#three). Each pair of **Lighthouse**, **Bookshop** and **Windmill** occurs together. All three never do. Expand **Smallest conflict** and choose **Omit B**. Path 3 contains the lighthouse and the windmill. The same [fictional JSON](examples/three-branches.json) works offline.

[![Three clues fit two per path. Omission buttons open a real path for each pair.](clues.png)](https://damienharry.github.io/chat-export-branch-reader/#three)

- Use 2–8 distinct clues. Each line matches a literal substring of a single visible message, in any order. Several clues can match one message. Leading and trailing spaces are trimmed. Both text and query use JavaScript lowercase conversion without Unicode normalization. The limit is 200 UTF-16 units per clue and 1,800 in the field.
- `u:` limits a clue to user text and `a:` to assistant text. Use `*: a: value` to search for the literal `a: value` in either role. A repeated clue with the same role is rejected. Title text, hidden messages, unrelated conversations and conversations with broken parent links are excluded.
- A shared path shows the shortest inclusive span of visible messages. Ties favor the earliest ending position, then the first path in the reader. A path may include the current endpoint even when it has descendants. For a span of at most 40 messages, the excerpt checks one matching message per clue, leaving intervening messages unchecked. Review context before sharing.
- A split result shows the **fewest paths** needed to find every clue and one **smallest group** that cannot share a path. Multiple solutions may exist. The reader never joins alternative answers into a transcript. These results describe visible exported text only.
- For ZIPs or large split files, choose **All clues on one path** before importing, or include split paths as well. A match keeps the whole conversation. In the reader, multi-clue search checks the entire loaded library, independent of the ordinary title search. Clear the trail when finished.

## Share just the question and one answer

1. With the coastal route on the reading side, choose **Excerpt**. Keep messages **#3–4**. Uncheck individual messages to leave them out.
2. Type `Lantern Bay` and `Sea Cliffs` on separate lines. Both counts should be **1**. The preview keeps the route and replaces each place with `⟦…⟧`.
3. Review the whole preview, including any text below the visible area. Save a self-contained, script-free **HTML** page or fenced **Markdown**. The original messages remain unchanged.

![Excerpt preview with two stops hidden in the selected answer](excerpt-en.png)

The excerpt uses a generic filename. It includes just the retained text and role labels, even with **Include title** checked for a full export. It leaves out archive metadata, path and message numbers, IDs, timestamps, attachments and the comparison side. Text can still contain names, links, IDs or other identifying details. **There is no automatic anonymization.** Use invented text for public examples.

- The first pass is literal and case-sensitive within each message. Each nonblank line is trimmed. Exact match counts follow input order. Overlapping or touching matches share a mask. When other spellings turn up, [review them](#one-name-four-spellings) before saving.
- Choose a span of up to 40 messages. Retained bodies may total 100,000 UTF-16 units. Enter up to 32 phrases of 256 units each, 8,256 units including separators. Unsupported control characters, directional overrides or malformed Unicode block export. Messages without text are skipped.
- Closing the dialog clears the phrases and preview from the app. This cannot control the browser, clipboard, extensions, keyboard history or files you downloaded.

## One name, four spellings

[Try the pickup plan](https://damienharry.github.io/chat-export-branch-reader/#mask). You have hidden `Lantern Bay`. Can you still tell where to meet?

1. The exact match is gone. The sign uses full-width letters, the ticket wraps the name across two lines and the receipt has a zero-width space. The review shows **three more places** and the source lines in message #2.
2. Choose **Mask variants too**. The preview keeps Gate 7. Switch to Markdown to check the actual text. To see the difference, choose **Keep exact only**. That option deliberately leaves the other spellings visible.
3. Review **all** retained text. Save the excerpt once the preview is right. Editing a phrase or changing the selected messages resets your decision.

[![The second pass hides all four spellings. The meeting point at Gate 7 stays visible.](variants-en.png)](https://damienharry.github.io/chat-export-branch-reader/#mask)

<details>
<summary>What the second pass checks and where it can fail</summary>

- It searches each retained message separately, with Unicode compatibility normalization (NFKC), lowercase by grapheme, extra handling for ß and final sigma, and collapsed whitespace. It skips soft hyphens, U+200B–U+200F, U+2060 and U+FEFF. It keeps accents. It cannot infer aliases, translations, lookalikes from other scripts or an intentional misspelling.
- The two sets of ranges are combined on the **original**. Replacements are never searched again. An expanded match masks a whole source grapheme, so short phrases can hide unrelated text, including a whole emoji. The extra count measures contiguous stretches newly covered. It is independent of the exact match counts. The first six locations use the original line numbers within each message. Wrapping on screen does not add lines.
- Non-ASCII review needs `Intl.Segmenter`. If unavailable or if a message expands beyond 400,000 UTF-16 units during the check, only an explicit exact-only save is offered. Never rely on this check to remove every private detail. The choices apply to **Excerpt** only. The full Markdown and Text buttons still export unmasked text.

</details>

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
- Input can be a UTF-8 array of conversations, one ChatGPT `mapping` or Claude `chat_messages` conversation, or an object containing a `conversations` array. HTML and attachment contents are unsupported.
- ChatGPT conversations use a tree of nodes linked by `parent`. The reader starts at the nearest visible message at or above `current_node`, then offers other visible endpoints. Without a valid current path, review the chosen path manually.
- Claude account exports use `uuid`, `chat_messages`, `parent_message_uuid` and `current_leaf_message_uuid`. Only human and assistant text is shown. Structured text blocks take priority over legacy text. Thinking blocks, tool results and attachment bodies are excluded. Lists without parent links support ordinary reading and search. Claude Code logs and live API responses are outside this format.
- Search is a case-insensitive substring match. A title match opens the default path. Otherwise the first matching visible message in input order leads to a path that contains it. Results are grouped by conversation.
- For ChatGPT, text comes from string parts of user and assistant `text` or `multimodal_text` messages. Messages marked hidden, tool recipients and other roles and content types are skipped. Non-text parts in supported messages are counted. Unknown formats can omit content.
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

## <a name="chinese-guide"></a>中文说明

[打开阅读器](https://damienharry.github.io/chat-export-branch-reader/#zh) · [同时试用两种导出](https://damienharry.github.io/chat-export-branch-reader/#claude-zh) · [所有版本](https://github.com/DamienHarry/chat-export-branch-reader/releases)

**下载 v1.2.0** · [离线网页](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.2.0/chat-export-branch-reader.html) · [命令行单文件](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.2.0/compare.cjs) · [SHA-256 校验值](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.2.0/SHA256SUMS.txt) · [更新说明](https://github.com/DamienHarry/chat-export-branch-reader/releases/tag/v1.2.0)

下载后直接打开 HTML 文件，点「中文」切换语言。在线使用时也可以点「离线版」保存网页。也可下载[完整源码](https://github.com/DamienHarry/chat-export-branch-reader/archive/refs/heads/main.zip)，解压后打开 `index.html`。

### 两次导出都有 11 条消息，原来的回复去哪了？

[![两次导出各有 11 条消息。默认答案变成了松谷，灯塔湾的旧回答仍在路径 2 上。](rewind-zh.png)](https://damienharry.github.io/chat-export-branch-reader/#rewind-zh)

1. 打开[末班车示例](https://damienharry.github.io/chat-export-branch-reader/#rewind-zh)。新版默认显示松谷 23:10。点「在 B 中打开原消息」，会跳到路径 2 的第 4 条，那里还写着灯塔湾 23:40。
2. 点「返回导出对比」，选择[开门时间](https://damienharry.github.io/chat-export-branch-reader/#rewritten-zh)。同一条消息从 18:30 变为 19:30，变化的数字会高亮。
3. [站台编号](https://damienharry.github.io/chat-export-branch-reader/#echo-zh)里两句文字完全一样，但标识不同，只能确认这句话再次出现了。两份「车站备忘」只有标题相同，也会分开列出。

手动试用可选[旧样例](examples/before-zh.json)和[新样例](examples/after-zh.json)。换成自己的数据时，点「对比两次导出」，A 和 B 各选同一账号的一次完整导出，支持一个 ZIP 或多个 JSON 分卷。先后顺序由你指定。找不到标识也可能是分卷不全。遇到重复标识、不明确的默认路径或损坏的关系，请按文件号和记录号核对。

文件较大时，先勾选「追踪旧词」并输入 `18:30`，再依次打开 A、B。只在 A 搜索标题和可见消息，B 按对话标识追踪，因此能找到已经改写为 19:30 的回答。每侧最多扫描 512 MiB 对话数组，最多保留 64 MiB 匹配内容。统计文件只覆盖选中的记录，不含搜索词或原文。用自己的聊天记录试验前，可先阅读[样例生成和核对说明](COMPARISON.md#chinese)。

### 相同标题、相同标识，来自两个不同的应用

[试用混合示例](https://damienharry.github.io/chat-export-branch-reader/#claude-zh)。两条「取版画」故意使用相同的对话标识，第二次导出时交换了顺序。ChatGPT 里红色版画的回复没变。Claude 打开后显示 42 号柜，点「在 B 中打开原消息」，就能在另一条路径上看到 17 号柜。两种来源分别配对。

[![两条取版画记录分开核对，原来的 17 号柜回答仍在 Claude 的另一条路径上](account-zh.png)](https://damienharry.github.io/chat-export-branch-reader/#claude-zh)

[旧样例](examples/account/before-zh.json) · [新样例](examples/account/after-zh.json) · [预期统计](examples/account/counts.json)

Claude 账号导出中，阅读器按 `chat_messages` 的父子关系追踪回答。结构化文本优先于旧版正文，跳过思考块、工具输出和附件正文。没有上级关系时可「按文件顺序阅读」，相邻的回答可能是不同版本，无法据此确认同一分支或跨导出配对。不支持 Claude Code 日志。

从上面的「命令行单文件」下载 `compare.cjs`。源码根目录下的同名脚本还需要 `src` 文件夹。进入下载文件所在的文件夹，运行 `node compare.cjs --demo --rows`，可看到两条对话成功配对，只有一条切换了默认路径。需要 Node.js 22 或更高版本。

### 只打开一次导出

在本机搜索 ChatGPT 或 Claude 导出的对话。即使改写问题或重新生成回答后出现多个分支，也能单独阅读和保存其中一条路径。

1. [打开阅读器](https://damienharry.github.io/chat-export-branch-reader/)，选「试用 ZIP 示例」，或拖入[练习用的 ZIP](examples/branch-reader-example.zip)。保持两个分卷勾选，输入 `Lantern Bay`，选「搜索并打开」。扫描 3 条虚构对话后，只载入命中的 1 条，并定位到第 2 条路径的海岸路线。
2. 处理自己的记录时，拖入一个导出 ZIP，勾选对话分卷。也可以一次选中多个已解压的 JSON 文件。阅读器只解压勾选的对话文件，跳过附件。每次成功导入会替换上次内容，不会自动去重。
3. 选择「并排比较」，会从第一条不同的消息开始显示。可展开最后一条共同消息，或「交换路径」来更改导出对象。核对缺失提示后，再导出 Markdown 或纯文本。导出包含该路径上的全部可读消息，默认不含标题。附件、工具调用及部分特殊格式会被略过。
4. 只需其中一问一答时，选「摘录」并勾选第 3、4 条。将 `Lantern Bay` 和 `Sea Cliffs` 分两行输入，确认两项各命中一次。向下查看完整预览，再保存独立的静态 HTML 页面或 Markdown 文件。原始对话保持不变。
5. 摘录只包含勾选的正文和角色，即便完整导出勾选了「包含标题」，摘录也不会附加原始标题、消息编号、时间、附件或对照分支。**它不会自动识别隐私**。正文里的身份线索仍可能保留，请逐条核对。敏感资料建议离线处理，公开反馈请使用虚构内容。

### 两个地名都记得，它们在同一个回答里吗？

打开[多线索示例](https://damienharry.github.io/chat-export-branch-reader/#clues-zh)，也可以在初始示例中点击「多线索查找」。两个地名都位于第 4 条消息。点「并排比较」就能看到，`Pine Valley` 出现在山线，`Lantern Bay` 出现在海线。两条回答共享前三条消息。导出始终只取阅读侧的路径。

[![两个地名分散在两条回答，任一路径最多有一个地名](clues-zh.png)](https://damienharry.github.io/chat-export-branch-reader/#clues-zh)

- 选「提问和回答」，或分别输入 `u: itinerary` 和 `a: Lantern Bay`。第 2 条路径上的第 3 至 4 条消息是最短片段。改用 `a: coastal stops` 和 `a: Lantern Bay`，两条线索就会落在同一条回答里。
- 再试[三个地点](https://damienharry.github.io/chat-export-branch-reader/#three-zh)。灯塔、书店、风车两两都出现过，却没有回答同时提到三处。展开「无法共存的最小组合」，选「略去 B」查看第 3 条路径。离线时可打开[虚构 JSON](examples/three-branches.json)，逐行查找 `Lighthouse`、`Bookshop` 和 `Windmill`。
- 每行一个词组，共 2 至 8 个。单个词组须在一条消息内出现，顺序不限。使用小写转换匹配，不做 Unicode 规范化。`u:` 限定提问，`a:` 限定回答，`*: a: 示例` 可按原文搜索 `a: 示例`。请勿重复输入同角色的相同词组。单条最多 200 个 UTF-16 代码单元，输入总量最多 1,800 个。
- 多线索查找覆盖所有已载入对话，单独核对每条对话，跳过标题、隐藏消息和父节点有误的对话。导入 ZIP 或大型分卷时，可先选「仅载入一条路径含全部线索的对话」，也可允许线索分散在多条路径上。命中后保留整条对话。
- 同一路径有多种答案时，优先选最短片段，再选结束位置较早、路径编号较小的片段。跨度在 40 条以内可直接摘录，每条线索只预选一条命中消息，中间无关消息默认不选。分散时会给出能覆盖全部线索的最少路径，以及一个无法共存的最小组合。结果只反映导出文件中的可见文字。

### 摘录和遮盖

[试一试同一地名的四种写法](https://damienharry.github.io/chat-export-branch-reader/#mask-zh)。输入 `Lantern Bay` 后，提问中的地名被遮住，但回复里还有全角字母、跨行地名和含零宽空格的写法。查看第 2 条消息的原文行号，选「一并遮盖变体」，确认 7 号门的信息仍在。选「仅遮盖完全匹配项」会保留其他写法。改词或重新勾选消息后需要再次选择。

[![四处地名都被遮盖，7 号门仍然保留](variants-zh.png)](https://damienharry.github.io/chat-export-branch-reader/#mask-zh)

复查按单条消息处理全半角、大小写、连续空白及部分不可见字符，标出前 6 处新增遮盖范围的原文行号。它可能误遮整个表情或遗漏别名、同形字等其他写法。浏览器缺少 `Intl.Segmenter` 或复查展开过长时，页面会提示只能做精确匹配。保存前请通读预览。**遮盖仅适用于摘录**，完整路径的 Markdown 和 Text 导出仍含原文。

![预览第 3、4 条消息，将两个地名替换为占位符](excerpt-zh.png)

摘录时，每行词组去掉首尾空白，在单条消息内区分大小写进行字面匹配。不同的 Unicode 写法或换行也可能导致未命中。命中次数按输入顺序显示，重叠或相邻的匹配合并遮盖。最多选取连续 40 条消息，再逐条取消勾选。所选正文总计最多 10 万个 UTF-16 代码单元。最多输入 32 个词组，每个上限 256 个代码单元，含分隔符总计不超过 8,256。无正文的消息会跳过，部分控制字符和无效 Unicode 会阻止导出。关闭摘录窗口会清空工具中的词组和预览，无法清除输入法、剪贴板、浏览器扩展或下载记录。

![勾选对话分卷，先搜索再载入](import-zh.png)

支持普通 ZIP 和 ZIP64，所选文件须未加密并采用存储或 Deflate 压缩。阅读器识别同一目录的 `conversations.json`、`conversation.json` 以及 `conversations-000.json` 等编号分卷。若多个目录都有对话或浏览器不支持解压，请先手动解压一组 JSON。

每次最多扫描 64 个分卷、512 MiB 未压缩的 JSON。总量超过 64 MiB 时需先输入关键词。单文件超过 64 MiB 时，最外层必须是数组。单词组搜索包含标题和各条路径上的可见文本，命中后保留整条对话。载入上限为 64 MiB、2 万条对话、16 万个节点及 3,500 万个可见文本 UTF-16 代码单元。筛选数组还有单条大小和记录数限制，见上表。取消会保留上次内容。要扩大搜索范围，请重新选择文件。

## Check two exports from a terminal

Use Node.js 22 or newer. Run the commands from a source checkout or put the [standalone compare.cjs](https://github.com/DamienHarry/chat-export-branch-reader/releases/download/v1.2.0/compare.cjs) in an empty folder. The root `compare.cjs` needs the source tree. No package installation or network connection is needed.

```sh
node compare.cjs --demo --rows
```

The two built-in snapshots have two paired chats. In the JSON, `counts.branch` and `counts.same` are both 1. The demo rejects file arguments. Use `--check` to exit 1 for the changed path, or `--follow` to read a phrase from standard input. To compare files from the checkout or your own archive, try these commands. The default report contains counts. Add `--rows` to see the one-based file and conversation positions for each outcome.

```sh
node compare.cjs examples/before.json examples/after.json --rows
node compare.cjs older.zip newer.zip --check
node compare.cjs --before part-1.json --before part-2.json --after newer.zip
```

Use `--follow` to read a phrase from standard input. For example, `echo 18:30 | node compare.cjs examples/before.json examples/after.json --follow --rows` finds one edited answer. Keep personal searches out of shell history by redirecting input from a private local file or using the browser instead.

With `--check`, exit 0 means every conversation within the selected scope paired and the visible comparison found no difference. Exit 1 means a change or an unresolved entry. Invalid input and read failures exit 2 in either mode. Node 18 also works for ZIPs up to 64 MiB. Redirect standard output if you want a report file. Neither mode prints titles, IDs, filenames, dates or messages, but the counts and optional positions may themselves be sensitive.

## Development

Use Node.js 18 or later and run `node --test test.cjs snapshots.test.cjs account.test.cjs` from the project folder. No package installation is needed. The tests compare both language samples against the published counts, exercise split imports and delayed replacements, and cover the actual embedded parser, including a reverse-ordered 12,000-node chain and 100 generated trees. They also check path reconstruction across 250 generated comparisons, streaming boundaries across 300 generated arrays, ZIP member selection, checksums and cancellation. A separate per-character oracle checks masking across 750 generated selections.

Multi-clue tests compare 900 generated forests against enumeration and exercise 12,000 alternatives sharing a 12,000-message prefix. The engine tracks the latest match for each clue at every prefix. Only the detail view computes a minimum cover over up to 256 clue subsets and checks which subsets no single path can contain.

Edit the files under [src](src/). The CLI and browser share the same parser, ZIP reader and comparison code. The standalone page pins its three script blocks in its Content Security Policy. Review the change, then run `node build.cjs --write` to generate `index.html` and refresh the hashes. Commit both source and generated output. Run `node build.cjs --check`, `node pin.cjs --check` and the tests before submitting. These hashes constrain inline execution in the page. They cannot establish that the downloaded file itself is trustworthy.

Run `node build-cli.cjs --out built.cjs` to generate the standalone CLI at a new location. Verify an existing copy with `node build-cli.cjs --check dist/compare.cjs` from its matching source revision. This compares every byte without executing the target. To update the tracked copy, inspect the new build and replace `dist/compare.cjs` with it. Run `python3 -B examples/check_account.py` for an independent check of two shuffled ZIPs with deliberately colliding IDs.

For an optional UI check, install Python Playwright with a browser, then run `python3 -B browser_test.py`, `python3 -B browser_snapshots.py`, `python3 -B browser_account.py` and `python3 -B browser_masks.py`. Set `TEST_ENGINE` to `chromium`, `firefox` or `webkit`. The check uses fictional conversations and blocks external requests.

When reporting a bug, describe the browser, expected path and actual result. Use **invented text and IDs** in a minimal example. Add a regression test for changes to matching or export.

[MIT license](LICENSE) · Independent project, unaffiliated with OpenAI or Anthropic.

[Automated tests](https://github.com/DamienHarry/chat-export-branch-reader/actions/workflows/verify.yml) · [Browse more tools by task](https://damienharry.github.io/DamienHarry/tools.html)
