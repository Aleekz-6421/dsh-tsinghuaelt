# 清华社英语在线（tsinghuaelt.com）答题与提交

用于在用户已登录的 Edge 浏览器里操作 **清华社英语在线（智慧版）学生端**的课程阅读页：扫描待完成任务、定位单元和题目、填写题目、核对得分，并在获得授权后提交。

## 红线与授权

- **填写 ≠ 允许提交。** 只有用户明确说“提交 / 交卷 / 确认提交”时才点 `Submit`；如果用户只说“填一下 / 看看能不能填”，填完就停，并汇报未提交。
- 登录、密码、短信验证码由用户本人完成；不要读取或保存密码。
- **口语题默认空白录音**：用户已授权“一键批量/提交”时，口语题会自动录约 3 秒静音/环境音（空白录音）并提交，不替你说话。用户如果想自己录，应提前说“口语题我自己录”；这时到口语题先停下，等用户手动录完再继续。若用户只说“填一下/看看”没有授权提交，则不开始录音，先列出语音题并问用户要自己录还是按空白录音提交。
- 页面 `localStorage.eltUserToken` 是登录凭证。只在页面内用它发请求，不写进文件、回复或日志。
- 不要修改其他窗口、标签页或用户正在学习的页面；只操作目标“学习详情”标签。切到前台前先告诉用户一声（遵守 `computer-use` 技能）。
- **Retry 和再次提交同样要授权。** `Retry` 不是“改正”，而是重新作答一次；`Retry → Submit` 会让作答次数再 +1。开始前向用户说明并约定：首次未满分时是否允许自动重试、最多几次。未约定时，提交后 `rightRate < 100` 先把分数、错题和原因汇报给用户，等同意再 Retry；不要为了 100 分自动反复重交。若进入时 `answerCount > 0`，先报告已有记录并确认是否要覆盖，不要直接 Retry。
- **不要刷新/重载页面。** 未提交的填写只在当前 SPA 状态里；提交前刷新可能全部清空。

## 任务盘点与一键批量（先扫描，再授权）

用户问“还有多少题没做 / 哪些单元没完成”、或说“把未完成的全做了 / 一键批量”时：

1. **只读盘点**：在当前已登录的课程阅读器页面取 `courseId`，用页面 `localStorage.eltUserToken` 作 `elt-user-token` 调
   `GET ${API}/course/${courseId}/catalog/list/with/progress?user_id=0&type=0`；
   递归取没有 `children` 的叶子节点，`Number(progress) < 100`（或 progress 缺失）为未完成；再对各未完成叶子调
   `GET ${API}/textbook/course/${courseId}/content/${catalogId}/list?content_type=2` 得到内容项数/标题；条目的 `content` 是 JSON 字符串（`text` 或 `paragraphs[].content`，HTML），没有 `title` 字段时要从中提取纯文本。
   这一步只 fetch、不点 Submit/Retry、不录音、不提交。
2. **先汇报**：未完成叶子数、总叶子数、涉及内容项数，每项 `path — progress — 内容数/标题`；并说明哪些是已提交、哪些是未做/待进入确认。
3. **只问数量** → 报告完停止。用户明确说“把未完成都做了 / 一键批量 / 按清单全做”后，才按清单逐项：阅读/作答 → `Submit` → 回读 `answerData` → 重拉目录进度确认。**默认不自动重试**：首次未满分先报告错题等确认；`Retry`、覆盖已有 `answerCount > 0` 记录都要单独授权（或事先明确允许及上限）。口语题按上面的默认空白录音政策；用户要自己录则提前停下等录音。遇到未知题型、页面结构变化、连续 3 次无进展立即停下报告。
4. 目录 `progress` 字段、content 列表的形状以页面接口实际返回为准；如果结构与预期不同，停下并报告，不要猜。纯函数解析在 [`lib/catalog.mjs`](../lib/catalog.mjs)，测试见 `tests/catalog.test.mjs`。完整步骤与汇报模板见 [全课程待完成任务扫描与一键批量](references/task-scan-and-batch.md)。

## 前置

先加载并遵守 `computer-use` 技能，使用 `cua_run_code` 里的 `cua` 控制桌面。核心对象是目标 Edge 窗口的 `Window` 句柄（例如 `w`）。如果 CUA 不可用或用户未授权，停止并说明。

## 页面模型

- 学生端阅读页 URL 通常为
  `https://www.tsinghuaelt.com/course_center/reader/student_course/<courseId>?catalogId=<catalogId>&contentId=<contentId>`。
  左侧栏切换章节时地址栏里的 `contentId` 可能保持旧值；**不要用 URL 判断当前题**，以页面文字 / DOM 中实际加载的卡片为准。
- 页面是 Vue 3 SPA，默认“流式”模式把所有内容按顺序放在滚动容器 `.textbook-preview-content` 里；滚动到底会懒加载更多任务。右边有“目录”树；每个可作答任务是一个 `.unit-exercise-preview` 卡片，内部有 `.exercise-item`。
- 提交后卡片显示 `作答次数：N`、`Retry`，以及 `Suggested answer` / `Key`（客观题显示标准答案）。`Retry` 会清空该卡片的可编辑区，需要把整题重新填一遍。
- 页面会在 `document` 里保留过其它单元或旧卡片。**按卡片文字的唯一短语查找，不要用固定下标。**
- 答案接口里存在 `rightRate`、`answerCount`、`answerStatus`。`rightRate: 100` 是全对；`-1` 表示主观题不自动判分。`answerStatus`: `1` 正确、`2` 部分正确、`3` 错误/未答、`-1` 不判分。

## 0. 开工清单（单元级）

1. **确认范围与授权**：哪个课程 / 哪个 Unit、是否整个 Unit、是否包含口语录音（默认 3 秒空白录音；用户要自己录须提前说）；用户是否授权 `Submit`、允许自动 Retry 几次。用户指定某个 Unit 时，按该 Unit 的**全部有题 contentId** 处理，不要只做首屏可见的题。
2. **列清单**：从目录接口（或把 `.textbook-preview-content` 滚到底、确认不再懒加载）取得该 Unit 的 contentId、标题、题型；对每个 contentId 取基线 `answerCount/rightRate`。
3. **建 todo / 本地清单**：逐项处理，包含懒加载出来的任务；遇到未见过的新题型或无法判断的题，停下报告，不要猜。
4. **每题完成即验**：提交后回读 `answerCount`、`rightRate`、`answerStatus`，不要只看“有 Retry”或“DOM 有字”。
5. **用同一份清单收尾**：逐项标“已提交 / 未做 / 未验证”，不要只报首屏题。

## 1. 找对窗口与 JS 执行通道

1. 用 `cua.listApps()` / `cua.getApp('MSEdge')` 找标题含“学习详情”“清华社英语在线”的 Edge 窗口。可能同时有 `MSEdge` 与 `MSEdge.profile.Default` 两个入口；要用那个标题里有“学习详情”的窗口。窗口被最小化或 `USER_ACTIVE` 时，按 `computer-use` 的规则先说明、再激活，并重新读取窗口几何与页面状态。
2. 需要执行页面内 JS 时，通过地址栏运行 `javascript:` URL：
   ```js
   await w.pressKey('l', ['ctrl'])        // 地址栏；若 USER_ACTIVE，等 2.5–3 秒再重试
   await w.typeText('javascript:(()=>{ ... })()')
   await w.pressKey('Enter')
   ```
   代码要压缩、单行、以 IIFE 包裹；返回 Promise 的 async IIFE 也可以。若 Enter 后地址栏还停在 `javascript:...` 且页面没变，再按一次 Enter（最多两次），不要盲目连按。
3. 取结果：短字符串写 `document.title='TAG '+value`，从目标窗口所属 app 的 `getWindows()` 里找标题含“学习详情”的条目读 `title`（不要假定 `[0]`）；要展示大块 JSON 时插入隐藏再显示的浮层 `#dshProbe`（样式和示例见 [DOM 配方](references/dom-recipes.md)），再用 `getAccessibilityTree` 的 `Document` 文本读取 `DSHPROBE:...:ENDDSH`。结束时务必删除 `#dshProbe`、把 `document.title` 恢复为 `学习详情`。
4. 地址栏输入前请确保没有其它输入干扰。`typeText` 的失败提示 `USER_ACTIVE` 往往只是需要等待静默，不要连续猛点。`WINDOW_MINIMIZED` / `WINDOW_CHANGED` 时重新截图和读取窗口几何。

## 2. 先查状态，再动题

入口是页面的登录态接口（在页面上下文 fetch）：

```js
const courseId = location.pathname.match(/student_course\/(\d+)/)[1]
const H = { 'elt-user-token': localStorage.getItem('eltUserToken') }
const API = 'https://zhjyapi.tsinghuaelt.com/elt-user'
const answerData = async (cid) => (await (await fetch(
  `${API}/question/echo/content/${cid}/answer?content_type=2&biz_id=${courseId}`,
  { headers: H }
)).json()).data
```

- `answerData(contentId)` 返回 `questionVOList`（题目，含 `type`/`typeCn`、`children`）和 `questionAnswerItemVOList`（每题作答记录：`userAnswer`、`answerStatus`、`rightRate`）。
- `answerCount` 是已提交次数；`rightRate` 是百分制总正确率。`questionAnswerItemVOList` 是**已提交**的作答记录：作答次数为 0 时通常为空——没有可供读取的“草稿态”接口。不要拿提交前的空列表误判“没填上”，也不要在提交前断言已经登记；提交后回读才是依据。
- 要得到某单元的 `contentId`：在页面执行目录接口
  `GET ${API}/course/${courseId}/catalog/list/with/progress?user_id=0&type=0`（带 `elt-user-token`），找目标 Unit 的节点，递归遍历，叶子节点的 `contentIconList[].id` 就是 contentId；`type: 14` 是有题目的任务，`type: 11` 是阅读材料。
- 也可用 `performance.getEntriesByType('resource')` 里形如 `/question/echo/content/<id>/answer` 的条目收集已经打开过的 contentId。
- **不要把接口里的 `answer` / `analysis` 当标准答案**：学生身份下它们通常为空；提交后页面才会显示 `Key` 或 `Suggested answer`。正确率来自提交后的 `rightRate` / `answerStatus`。

## 3. 答题：题型与填写方式

先读原文材料再作答。可用 `document.querySelector('.textbook-preview-content').innerText`（或 `docValue`）获取课文；专业问答可独立重读全文或用另一个代理复核。提交前至少确认：每题有明确答案、填空题词形正确、匹配/排序符合全文逻辑。

### 单选 `choice_single`
`input[type=radio]` 分布在 `.exercise-item` 内，通常每题 4 个。用 JS `inputs[idx].click()`；提交前用辅助功能树确认 `RadioButton selected=true`。

### 拖拽匹配 `matching_onetoonedrag`
真实鼠标 drag 在这套 window-message CUA 里不可靠；用 HTML5 事件模拟：对 `.drag-item` 源和 `.drop-zone-item-wrapper .answer-container` 目标依次派发 `dragstart → dragenter → dragover → drop → dragend`，共用同一个 `new DataTransfer()`，中间 `await sleep(250)`。按题目短语找目标区，按解释文字找源，别依赖索引。

### 填空、选词、排序 `fill_base` / `zty-exercise-item-fill-blank-do`
- 可编辑空是 `[contenteditable="true"].zty-exercise-item-fill-blank-do`（不是 `<input>`）。
- **必须在真实焦点下输入**：先滚动到该空 → 用辅助功能树 `details:true` 的边界映射出截图像素坐标 → `w.click([x, y])` → `w.typeText(值)`。逐个空这样做；点击下一个空会自然让前一个空失焦，全部填完后再点一下卡片外的空白区域失焦，然后才提交。
- 不要只用 `innerText=...`、`document.execCommand('insertText')` 或 JS 选区 + `typeText` 就认为填好了：DOM 看起来有字，但站点的作答状态可能没记录，提交会被拒绝或判未作答。重试后空是空白的，仍要用“点击 + 键盘输入”。
- 排序题：把原编号按正确顺序依次填进空；平台 `Key` 会显示每个空的编号。
- **没有可靠的提交前草稿接口**：不要只看到界面有字或 `filled` 类就认为平台已记录。确保每个空都真实点击、键入、失焦；提交后立刻回读 `userAnswer`，按 `questionId` / `idx` 对齐**所有**子题和所有空（不要固定看 `[0]`）。若提交被拒（`answerCount` 没变）且页面提示未完成，回到未登记的空重新输入；若已提交但 `userAnswer` 缺空，则必须经用户同意后 Retry 整题重做。

### 简答 `essay_questions_answers`
通常是页面里的原生 `textarea`（`placeholder="请输入答案内容"`）。用 JS 聚焦并全选，`w.typeText(完整答案)`（真实键盘输入）→ 点击别处失焦 → 再 Submit。提交后显示 `Suggested answer / Answers will vary`，`rightRate` 为 `-1` 是正常的。

### 口语简答 `oral_simple_speak`
- **默认策略**：用户已授权一键批量/提交时，录约 **3 秒静音/环境音**（空白录音）并提交，不替你说话。若用户提前说“口语题我自己录”，到本题就停下，等用户手动录完后再继续。
- 每个小题在 `.oral-brief-course-do` 内，初始有一张 `record.png` 图标。
- 开始/停止：`document.querySelectorAll('.oral-brief-course-do')[i].querySelector('img').click()`。开始后图标变成 `recording.gif`；等待 **3 秒** 后再对同一容器执行 `.click()` 停止；约 1 秒后会出现 `record.png + play-y.png`（有录音）。
- 一次 async JS 可以批量做完各题：每题的 `click` → `await 3000ms` → 再 `click` → `await 1200ms`。结束后检查每题的 `<img>` 列表都有 `play-y.png`，再找包含“分屏作答”的卡片点 `Submit`。
- 接口 `userAnswer` JSON 中的 `wavetime` 是实际波形毫秒数；`rightRate: -1` 表示不自动评分，不要求 100。
- 点 `Retry` 会清掉已录的录音；确认都要重录。只录了一两题也能提交，但完整的作业应让每题都有录音。

### 表格/词汇表 `fill_base`（Vocabulary Usage Record Table）
一行有 2 个可编辑空：`Yes/No` 列 + 造句列。用“点击 + 键盘输入”依次填完全部空，再失焦、提交。注意页面里可能同时有别的单元的同名表，用本单元特有的词句定位正确的卡片。

## 4. 提交、验分与 Retry

1. 先取基线 `const before=await answerData(contentId)`，记下 `before.answerCount`；确认用户已授权这次 Submit（若约定过自动 Retry，记下上限）。通过卡片文字找到唯一 `.unit-exercise-preview`，再找其中 `button` 文本恰好为 `Submit` 的按钮，`btn.click()`；等待 1.5–2.5 秒。
2. 等待约 1–2 秒后重新取 `answerData(contentId)`：`answerCount` 应增加，`rightRate` 应更新（或主观题 `-1`）。页面应出现 `Retry`、`作答次数：N`、`Key` / `Suggested answer`。
3. 点击后若计数和分数没变：先短等 2–3 秒再读一次，并看是否有“请完成所有习题后再提交（已完成 X题，未完成 Y题）”之类的提示，排除延迟/缓存/弹窗后再判断。只有确认被拒才回到未登记的空，用“真实点击 + 键盘输入”重新填并失焦，再提交；不要因为一次超时就反复点 Submit。
4. 自动评分题 `rightRate < 100`：看 `.zty-exercise-item-fill-blank-done-wrong` / 题目 `answerStatus` 找错题，先向用户汇报分数和错因。若用户已预先授权自动重试（并有次数上限）再点该卡片 `Retry`；否则等用户确认。**Retry 会清空整题**，必须把所有空按正确值重填、逐个失焦，再 Submit；这同样计入作答次数（先确认用户接受）。
5. 主观题 `rightRate === -1` **只表示不自动判分，不等于完整或通过**：
   - 口语：按 `questionId` 逐个子题核对 `userAnswer` 都有 `wavetime > 0`，数量齐全（只录一部分题也可能成功提交，不能只看 `answerCount`）；
   - 简答：每段文本存在且非空；
   - 词汇表：`userAnswer` 的 JSON 包含每一个空的 idx。
   页面显示 `Suggested answer Answers will vary` 只说明已经提交，不说明题全做完了。

## 5. 收尾

- 删除自己加的 `#dshProbe` 浮层等调试节点、把 `document.title` 恢复为 `学习详情`；不要刷新页面。
- 把页面滚回当前单元（用户看的目标位置）或顶部；汇报：每题 / 每类、是否已提交、`rightRate`、`作答次数`、哪些题经过了 Retry、哪些是主观题；未核实的事项明确说“未验证”。
- 不把登录 token 或完整作答明细（非必要）泄露到回复里。

## 参考

- [DOM 配方与辅助代码](references/dom-recipes.md) — 任务枚举、坐标换算、拖拽/录音/提交 JS、probe 浮层、失败重试。
- [提交与验分速查](references/submission-and-scoring.md) — 状态码、`rightRate`、按题型验收标准、常见失败。
- [全课程待完成任务扫描与一键批量](references/task-scan-and-batch.md) — 目录进度接口、未完成叶子/内容项统计、汇报模板与批量循环。
- [详情页](../docs/DETAIL.md) — 面向使用者的能力范围与隐私说明。
