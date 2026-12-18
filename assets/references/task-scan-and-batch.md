# 全课程待完成任务扫描与一键批量

本文说明“还有多少没做”的只读扫描，以及用户明确授权后的“一键批量”流程。**扫描只读；点击 `Submit`／`Retry`／录音需按技能红线获得授权。**

## 1. 只读盘点

### 1.1 前提

- 用户已登录，当前标签是课程阅读器/课程页；如果站点跳登录页，停下请用户处理。**不要读取、保存或打印密码、验证码、token。**
- 从目标阅读器 URL 取 `courseId`：
  `/course_center/reader/student_course/<courseId>?catalogId=...&contentId=...`
- 页面上下文用 `localStorage.getItem('eltUserToken')` 设置请求头 `elt-user-token`。token 只在页面内使用，**不要写回文件、聊天或日志**。

### 1.2 读目录进度

```js
const API = 'https://zhjyapi.tsinghuaelt.com/elt-user'
const courseId = location.pathname.match(/student_course\/(\d+)/)?.[1]
const H = { 'elt-user-token': localStorage.getItem('eltUserToken') }
const catalogResp = await (await fetch(
  `${API}/course/${courseId}/catalog/list/with/progress?user_id=0&type=0`,
  { headers: H }
)).json()
// catalogResp.data 是目录树；节点有 id/title/children/progress。
```

- 目录树形如：`[{ id, title, progress, children: [...] }]`。**不要把“有 children 的目录节点”当任务**，只递归到没有 `children` 的叶子；叶子 `id` 就是 `catalogId`。
- 叶子进度：`progress` 为 0–100：
  - `Number(progress) < 100` → 未完成；
  - `progress` 缺失/非数字 → 保守当作未完成，先报给用户；
  - `progress >= 100` → 已完成。
- 如果接口返回的 `data` 不是数组或结构不符，停止并报告实际返回（不要把完整响应/敏感信息贴进聊天）。
- 纯函数实现与测试见包内 [`lib/catalog.mjs`](../../lib/catalog.mjs) 与 `tests/catalog.test.mjs`（`flattenCatalogLeaves` / `summarizeCatalog`）。

### 1.3 统计“待完成内容项”

对每个 `progress < 100` 的叶子，读取它下面的内容清单：

```js
const contentResp = await (await fetch(
  `${API}/textbook/course/${courseId}/content/${leaf.id}/list?content_type=2`,
  { headers: H }
)).json()
// 常见形状：data 数组，或 data.list 数组。
// 条目形如 { id, type, seq, answerNum, content }——注意没有 title 字段；
// content 是 JSON 字符串：{"text":"<p>...</p>"} 或 {"paragraphs":[{"content":"<p>...</p>"}]}。
// 提取 text 或第一个 paragraph 的 content，去掉 HTML 标签作为内容项标题。
```

- **不要把 `content` 当普通字符串直接原样当标题**（它是 JSON + HTML）；先解析 JSON，取 `text` 或 `paragraphs[].content`，去标签、压空白后再当短标题。`lib/catalog.mjs` 的 `contentItems` 已按此处理，并有对应的 fixture 测试。
- 对每个未完成叶子，报告：`path`（父级标题 > 叶子标题）、`progress`、`contentCount` 和内容项标题（最多列 10 个，超出说“等 N 个”）。
- 统计口径分开写，别混：
  - **未完成目录节点数** = 未完成叶子数；
  - **待处理内容项数** = 这些叶子下 content 条目数的合计；
  - 若同一 content 是否已经提交（`answerCount > 0`）要区分，再用 `answerData(contentId)` 复核，见 [提交与验分速查](submission-and-scoring.md)。
- 扫描/汇报时不要点 `Submit`、`Retry`、录音或任何写操作；可以在页面上下文 fetch（只读）并展示报告，也可以在 Memory 里列表。

### 1.4 汇报模板

```
清华英语在线还有 N 个未完成目录节点（共 M 个叶子），涉及 K 个内容项：
1. Unit ... > Text ...（进度 0%）— 4 项：...
2. ...
其中自动评分题 X 项、主观题 Y 项（无法判断就写“待进入后确认”）。
是否现在按这个清单一键批量完成？如允许自动重试/重交，请说明最多几次；默认首次未满分先停下汇报。
```

## 2. 一键批量：用户一句话授权后按清单逐项做

### 2.1 授权口径

- 只问“还有多少/看看有没有没做” → 只做第 1 节只读扫描，报告后停止。
- 用户明确说“把未完成的都做了 / 一键批量 / 照着清单全做” → 对**第 1 节已报告的清单**逐项执行；若扫描发现新的目录/未知题型，再汇报再确认。
- `Submit`、`Retry` 和录音仍按 SKILL 的红线：
  - 用户说“一键批量”时可视为授权首次提交；**自动重试**默认关闭：首次 `rightRate < 100` 先汇报错因，等用户同意再 Retry（若用户预先明确“允许自动重试、最多 N 次”，则按上限执行并记录）。
  - 口语题：一键批量/提交授权默认包含“约 3 秒静音/环境音”的空白录音；用户若提前说“口语题我自己录”，到该题停下等用户手动录，再继续。只读扫描不录音。
  - `answerCount > 0` 的已有记录在批量开始前报告，未经同意不要 Retry 覆盖。
- 这是“一次授权后按清单连续做完”，不是“一次点击跳过确认”：未验证题型、页面改版、未预期弹窗一律停止并汇报。

### 2.2 批量循环（安全模式）

1. **冻结清单**：用第 1 节得到按目录顺序的 `pending` 叶子 + contents；写入内存 todo（可写本地临时清单，不要写进插件目录/仓库）。
2. 对每个待完成叶子：
   - 若 `progress < 100`，取 content 列表（第 1.3 节）。按原顺序处理，已确认 `answerCount` 已满足验收标准的项跳过并在报告标注。
   - 对每个 contentId：用
     `location.href = /course_center/reader/student_course/${courseId}?catalogId=${leaf.id}&contentId=${contentId}`
     打开（或页面内点击目录）。等页面加载完、确认实际加载的卡片属于该内容项。
   - **阅读材料**（`contentIconList` 中为 type 11 / 无答题卡）：以页面提供的完成方式为准，例如滚动读完/点击“完成”；如果页面没有可验证的完成状态，就如实报告“未验证”，不要刷完成。
   - **题目**（type 14 / `.unit-exercise-preview`）：沿用 SKILL 的按题型填写 → `Submit` → 回读 `answerData(contentId)`：
     - 自动评分题目标 `rightRate: 100`；
     - 主观题 `rightRate: -1` 还要按 [提交与验分速查](submission-and-scoring.md) 逐子题验内容/录音数，不能只凭 `answerCount+1`；
     - 任何题 `rightRate < 100`：停下，把分数、错题和原因报告给用户；只有预先获得重试授权时才 Retry（`Retry` 会清空整题并让作答次数 +1）。
   - 每处理完一个 content 后重新拉 `catalog/list/with/progress`：该叶子 `progress` 应变成 100，或至少 `pending` 数量下降。**连续 3 次无推进就停止**，不要原地重试。
3. 一个叶子完成后继续下一个；全清单做完后**重新扫描**。
4. 收尾汇报：总节点数、完成数、未完成数；每个未完成项原因；哪些经过 Retry、哪些是主观/口语；最终扫描时间与来源。

### 2.3 题型范围

当前技能覆盖：

- 单选 `choice_single`
- 拖拽匹配 `matching_onetoonedrag`
- 填空/排序/选词 `fill_base`
- 组合题 `combined_basic`
- 简答 `essay_questions_answers`
- 口语简答 `oral_simple_speak`
- 词汇使用表

**其他 Unit 的 content 数量、标题与题型可能不同**；若扫描出的叶子结构与预期不同，先停在该叶子的第一项，报告后再决定是否继续。页面改版或出现未知结构时，不猜选择器、不猜答案。

## 3. 参考

- [提交与验分速查](submission-and-scoring.md)
- [DOM 与 CUA 配方](dom-recipes.md)
