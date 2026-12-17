# 提交与验分速查

## 接口

所有接口在页面上下文调用，并带 `elt-user-token: localStorage.getItem('eltUserToken')`：

```js
const H={ 'elt-user-token': localStorage.getItem('eltUserToken') };
const API='https://zhjyapi.tsinghuaelt.com/elt-user';
const cid=...; const courseId=...;
let j=await (await fetch(`${API}/question/echo/content/${cid}/answer?content_type=2&biz_id=${courseId}`,{headers:H})).json();
let d=j.data;
```

`d` 的关键字段：

| 字段 | 含义 |
|---|---|
| `answerCount` | 已提交（作答）次数；每次 Submit 成功 +1；Retry 后再次 Submit 也会增加 |
| `rightRate` | 总正确率（0–100）；`-1` 表示主观/不自动判分（简答、口语、词汇表为 `-1`） |
| `questionVOList` | 题目定义；`type` 如 `choice_single`、`matching_onetoonedrag`、`fill_base`、`combined_basic`、`essay_questions_answers`、`oral_simple_speak`；`children` 是组合题子题 |
| `questionAnswerItemVOList` | 已提交的作答记录：`questionId`、`userAnswer`、`answerStatus`、`rightRate`。未提交时通常为空，没有可读的草稿态接口 |
| `answer` / `analysis` | 学生端通常为空；不要依赖它拿标准答案 |

`answerStatus` 常见取值：`1` 正确，`2` 部分正确，`3` 错误 / 未作答，`-1` 不判分 / 主观题。**空的 `userAnswer` 通常表示该空根本没被记录**，即使页面 DOM 看起来有文字。按 `questionId` 对齐记录与题目；`combined_basic` 要看 `children` 的每个 id，不要固定看第一条。**提交前不能靠这个接口确认草稿**：它一般只反映已提交的数据；不要因为列表为空就反复提交，也不要因为 DOM 有字就断定已经登记。

其他 API（同样带 header）：

- 目录：`GET ${API}/course/${courseId}/catalog/list/with/progress?user_id=0&type=0` → `data` 是树；叶子节点的 `contentIconList[].id` 是 contentId，`type:14` 为任务，`11` 为材料。
- 某个目录的内容：`GET ${API}/textbook/course/${courseId}/content/${catalogId}/list?content_type=2`
- 不要尝试猜答案接口或绕过权限；就使用页面本身已使用的接口。

## 页面状态

- `作答次数：0` + `Submit` = 尚未提交。
- 提交后：`作答次数：N` + `Retry`；客观题可能出现 `Key` / `【作答情况】`；主观题显示 `Suggested answer Answers will vary`。
- 点击 Submit 后完全没变化 → 检查是否弹出了类似 `请完成所有习题后再提交（已完成 X题，未完成 Y题）` 的提示。多半是填空题没被登记（见下），不是“系统坏了”。不要连续点。
- 错误提示 `429` 表示限流；停下，不要重试轰炸。
- 提交成功时页面可能弹 `提交成功`。每次 `Retry → Submit` 都会让 `answerCount` 再 +1，因此再次提交也要有用户授权或事先约定的次数上限。

## 不同题型的验收

| 题型 | 提交后的字段/检查 |
|---|---|
| 单选 `choice_single`（子题列表） | 每个 `questionAnswerItemVOList` 的记录 `answerStatus:1`、`rightRate:100`；`rightRate:100` |
| 匹配 `matching_onetoonedrag` | 一条记录，`answerStatus:1`、`rightRate:100`；`userAnswer` 是 `[{idx,answer:[...]}]` JSON |
| 排序/选词/选词填空 `fill_base` | 一条记录；`userAnswer` 是 `[{idx,answer:"..."}]` 的 JSON 数组；所有 idx 都应出现在里面；`answerStatus:1` |
| `combined_basic`（组合题，含多个子题） | `questionVOList[0].children` 的每个 `id` 都应有一条 `questionAnswerItemVOList`；`answerStatus:1` 每条；总 `rightRate:100` |
| 简答 `essay_questions_answers` | `rightRate:-1`；每道简答的 `userAnswer` 有文本（可能包成 `{answer:"..."}`）；`answerStatus:-1`。不能因 -1 就认为完整 |
| 口语 `oral_simple_speak` | `rightRate:-1`；按 `questionId` 逐个子题看 `userAnswer` 都有 `wavetime`（ms）且 `wavetime>0`；数量齐全才算完整。只录部分子题也可能 `answerCount+1` 且 `rightRate:-1` |
| 词汇表 `fill_base` 表格 | `rightRate:-1`；`userAnswer` 的 JSON 包含每个空的回答（逐 idx 核对）；可用 `.zty-exercise-item-fill-blank-done-right` 等页面徽标辅助看 |

## 提交与修正经验

- **填空类可能部分登记**：页面看起来填满了，但提交后可能只记录了前几空。每个空都要真实点击、键入并失焦；提交后按 `questionId` / `idx` 逐空核对 `userAnswer`。发现缺空或错空时，先向用户报告；只有在用户授权 Retry 后才清空整题、重新填写并提交。
- **自动评分题低分**：`rightRate < 100` 时，用 `answerStatus` 和页面错题标记找出错题与错因；不要为了 100 分自动反复重交。
- **主观题并不自动判分**：`rightRate: -1` 只表示不自动评分；还要逐子题核对内容。口语只录了部分题也可能提交成功（`answerCount+1` 且 `rightRate:-1`），必须按 `questionId` 核对每个 `wavetime > 0`。
- **整体验收**：自动评分题最终 `rightRate` 为 100；主观题逐子题核对 `userAnswer` 有内容且数量齐全，不能仅凭页面上的 `Retry` 出现就认为已经完整作答。
