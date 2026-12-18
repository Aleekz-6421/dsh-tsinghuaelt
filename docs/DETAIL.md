# 清华英语在线助手 · 详情

## 1. 能力范围

`dsh-tsinghuaelt` 是一个 **Host-only DSH 插件技能**，面向已登录的 **清华社英语在线（智慧版，tsinghuaelt.com）** 学生端：

- 扫描课程目录进度，统计未完成目录节点与内容项（只读）；
- 用户同意后，按清单“一键批量”逐项处理；
- 在“流式”阅读页里识别 `.unit-exercise-preview` 任务卡，按题型填写、用页面接口验分、按授权提交或 Retry。

它不是独立爬虫、题库或自动答题器：不伪造完成状态，不绕过登录、验证码或平台权限。

## 2. 前置与授权

- 用户已用 Edge 登录 tsinghuaelt.com，并打开目标课程阅读器 / 学习详情页。
- DSH 有可用的 `computer-use`（CUA）工具；技能通过真实窗口观察和输入操作。
- **只读 ≠ 提交**：扫描只读取接口，不 `Submit`、不 `Retry`、不录音。
- 只有用户明确说“提交 / 交卷 / 确认提交”才点 `Submit`；`Retry`、再次提交、覆盖已有作答次数都要明确授权。口语题在已授权批量/提交时默认录约 3 秒静音/环境音作为**空白录音**；用户要自己录请提前说。
- 用户只说“填一下 / 看看”时填完停住、汇报未提交；用户说“把未完成全做 / 一键批量”时按清单执行一次授权范围内的提交；默认不自动重试。
- 登录密码、验证码由用户手动完成，插件不读取；`localStorage.eltUserToken` 只在页面内使用，不入库、不写日志。

## 3. 典型流程

### 3.1 只读盘点

```
确认已登录 → 取 courseId → GET catalog/list/with/progress?user_id=0&type=0
→ 递归到叶子 → progress<100 的节点为未完成
→ 对每个未完成叶子 GET textbook/course/{courseId}/content/{catalogId}/list?content_type=2
→ 汇报：未完成叶子数 / 总叶子数 / 内容项数 / 路径 / progress
```

详见 [task-scan-and-batch.md](../assets/references/task-scan-and-batch.md)。

### 3.2 单元作答

1. 读取 `answerData(contentId)` 的 `answerCount`、`rightRate`、`answerStatus`、`questionVOList`。
2. 按题型填写（见下），用真实点击/键盘事件输入；填空必须点击并失焦。
3. `Submit` 后回读接口；客观题 `rightRate: 100`、主观题逐子题验收。
4. 未满分时：先汇报；只有事先授权才 Retry（会清空整题且作答次数 +1）。

### 3.3 一键批量

用户看过只读扫描结果后明确说“一键批量 / 把未完成都做了”时：

- 以扫描得到的待完成叶子为 todo；
- 逐叶子打开内容项，按题型完成并提交，回读 `answerData`；
- 每完成一个叶子重拉 `catalog/list/with/progress` 看进度是否推进；
- 连续 3 次无推进、未知题型、接口结构变更 → 停下报告；
- 最终再扫一遍，报告剩余；不能把“点过了”当作“完成了”。

## 4. 扫描接口与数据

- `catalog/list/with/progress?user_id=0&type=0`：返回目录树，节点包括 `id`、`title`、`children`、`progress`（0–100）。
- 叶子节点（没有 `children`）的 `id` 是 `catalogId`；`progress<100` 或缺失视为未完成。
- `textbook/course/{courseId}/content/{catalogId}/list?content_type=2`：返回该叶子的 content 条目（`data` 或 `data.list`）；条目有 `id`、`type`、`content` 等，`content` 是 JSON 字符串（`text` 或 `paragraphs`，HTML），标题要从其中提取。
- `question/echo/content/{contentId}/answer?content_type=2&biz_id={courseId}`：返回题目与作答记录（`questionVOList`、`questionAnswerItemVOList`、`answerCount`、`rightRate`）。
- 扫描解析的纯函数在 [`lib/catalog.mjs`](../lib/catalog.mjs)（`flattenCatalogLeaves` / `summarizeCatalog` / `contentItems`）。

## 5. 题型与填写要点

| 题型 | 关键操作 |
|---|---|
| 单选 `choice_single` | `input[type=radio]`，用 JS click；提交前核对 `RadioButton selected=true` |
| 拖拽匹配 `matching_onetoonedrag` | 合成 HTML5 `DragEvent` + `DataTransfer`；按文字找源和目标区 |
| 填空 / 选词 / 排序 `fill_base` | `[contenteditable="true"].zty-exercise-item-fill-blank-do`；真实点击 + `typeText` + 失焦 |
| 组合题 `combined_basic` | `questionVOList[0].children` 的每个 id 都应有作答记录 |
| 简答 `essay_questions_answers` | 原生 textarea，真实输入后失焦；`rightRate: -1` 不代表完成 |
| 口语 `oral_simple_speak` | 默认录约 3 秒静音/环境音（空白录音）后提交；如用户提前说“我自己录”，停下等手动录音。`.oral-brief-course-do` 的录音按钮；等待 → 停止 → 核对每题 `wavetime>0` |
| 词汇使用表 | 一行多个空（Yes/No + 造句）；用本单元文字定位正确卡片后逐空输入 |

> 不要只看页面是否有字或 `Retry` 是否出现；以接口里的 `answerCount`、`rightRate`、`userAnswer` 为准。

## 6. 常见问题

**问：为什么扫描结果和页面目录不一样？**
用 `progress` 叶子数与内容项数两个口径分别列；先确认没有把有 `children` 的目录节点当任务。接口结构变化时停下并报告，不猜。

**问：能不能直接开始批量而不报告？**
先只读扫描并汇报，再按用户的明确授权开始。用户说“一键批量”表示已授权对当前清单完成；口语题默认按 3 秒空白录音处理（要自己录须提前说明）。`Retry`、已有作答覆盖仍需明确同意。

**问：`rightRate: -1` 是满分吗？**
不是。它表示主观题/口语等不自动判分，必须逐子题核对（例如口语每个 `wavetime > 0`、简答非空、词汇表每个空有答案）。

**问：口语题会真的替我说话吗？**
不会。默认只录约 3 秒静音/环境音作为空白录音并提交，`wavetime > 0` 就算有录音。想自己录请提前说“口语题我自己录”，技能会停下让你手动录。

**问：`Retry` 算重做吗？**
是。会清空整题并让作答次数 +1；是否 Retry、最多几次要在开始前约定。

**问：可以伪造完成或绕过计时吗？**
不可以。不绕过权限、不直接改后端数据；只走页面与页面自身接口。

## 7. 隐私与安全

| 数据 | 处理 |
|---|---|
| 登录 token `eltUserToken` | 只在当前页面上下文设置请求头；不写进文件、日志、消息 |
| 课程/内容/任务 ID | 用于定位和重放流程；不进入文档样例 |
| 页面正文、题干、答案 | 仅在当前会话；不发送到第三方；不保存整页 DOM/cookie |
| 遥测 | 无；无自建服务器，无第三方统计 |

详见 [SECURITY.md](../SECURITY.md)。

## 8. 合规

仅用于本人已授权课程的学习与自查。请遵守课程/学校与平台的使用规定；插件不保证答案正确或符合教师标准，不应用来替他人作答、绕过监考/规则或损害评分公平。平台改版或出现反作弊提示时请立即停止。
