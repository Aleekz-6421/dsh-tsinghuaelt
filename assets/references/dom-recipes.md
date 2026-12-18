# DOM 配方与辅助代码

这些代码在 `cua_run_code` 的页面上下文里用（经地址栏 `javascript:` URL 或直接 JS 注入）。删掉不必要空白，控制 URL 长度；先读页面状态再操作。

## Probe 浮层（读大 JSON）

```js
let p=document.getElementById('dshProbe');
if(!p){p=document.createElement('pre');p.id='dshProbe';p.style='position:fixed;left:2px;top:2px;z-index:2147483647;background:#fff;color:#000;font:12px monospace;max-width:98vw;max-height:92vh;overflow:auto;white-space:pre-wrap;padding:4px;border:1px solid red;';document.documentElement.appendChild(p)}
p.style.display='block';
p.textContent='DSHPROBE:'+JSON.stringify(out)+':ENDDSH';
```

读取：`getAccessibilityTree` → `Document` 的 ` = "..."` 值里截取 `DSHPROBE:` 与 `:ENDDSH` 之间。读完清理：`document.getElementById('dshProbe')?.remove(); document.title='学习详情'`。短结果可以直接 `document.title='TAG '+x`，从目标窗口所属 app 的 `getWindows()` 里找标题含“学习详情”的那一条读 `title`（不要假定是 `[0]`；Edge 可能有两个 app 入口/多个窗口）。

## 枚举卡片与状态（页面内）

```js
let cards=[...document.querySelectorAll('.unit-exercise-preview')];
let out=cards.map((c,i)=>({
  i,
  t:c.innerText.replace(/\s+/g,' ').trim().slice(0,80),
  btn:[...c.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(Boolean).slice(0,8),
  at:(c.innerText.match(/作答次数：\d+/)||[''])[0],
  ed:c.querySelectorAll('.zty-exercise-item-fill-blank-do').length,
  ta:[...c.querySelectorAll('textarea')].map(t=>t.value.length)
}));
```

提交 / Retry 后 DOM 顺序可能变（甚至混入其他单元的旧卡片）。**按唯一短语查找**：

```js
let cards=[...document.querySelectorAll('.unit-exercise-preview')];
let card=cards.find(c=>c.innerText.includes('TASK_UNIQUE_TEXT')); // 换成该任务的唯一句子
let btn=[...card.querySelectorAll('button')].find(b=>b.textContent.trim()==='Submit'); // 或 'Retry'
btn.click();
```

## 坐标换算：辅助功能树 → 截图

`getAccessibilityTree({details:true})` 的 `bounds=[x,y,w,h]` 是屏幕坐标；`getScreenshot()` 是缩放过的窗口图（尺寸会随窗口大小/缩放变化）。用根节点 `Window` 的 bounds 换算，换算前重新取树：

```js
const nodes=parseNodes(tree);                           // 每行解析 role/name/bounds/raw
const root=nodes.find(n=>n.role==='Window').bounds;     // [rx,ry,rw,rh]
const shot=await w.getScreenshot();
const toShot=b=>[Math.round((b[0]-root[0])*shot.width/root[2]),
                 Math.round((b[1]-root[1])*shot.height/root[3])];
```

然后 `await w.click([cx,cy])`（截图坐标）。若 `WINDOW_CHANGED`、`WINDOW_MINIMIZED` 或树变了，重新读树/截图再算；不要用旧坐标。最小化时按 `computer-use` 的规则处理。

## 填空真实输入流程（`contenteditable`）

空是 `span.zty-exercise-item-fill-blank-do[contenteditable="true"]` 或 `Group selectionWritable=true`（UIA）。**不要只设置文字**。逐空：

1. JS：`e.scrollIntoView({block:'center'}); e.focus()`，或从辅助功能树读到它的 bounds 并换算中心。
2. `w.click([x,y])`。
3. `w.typeText(value)`（中文/英文/数字都行）。
4. 下一个空：重复 1–3（这一步会让上一个空失焦，平台记录答案）。
5. 全部填完：点一下卡片外空白 / 非输入元件（不要在最后一个空还聚焦时就用 JS 点 Submit），等 300–500 ms。

排序题按页面给出的序号填入每个空（每个空一个编号）。填完可看 `docValue` 里 `(1) ... (2) ...` 之类的回显。

## 拖拽匹配（HTML5 DnD 合成）

```js
let card=[...document.querySelectorAll('.unit-exercise-preview')].find(c=>c.innerText.includes('TASK_UNIQUE_TEXT'));
let zone=[...card.querySelectorAll('.drop-zone-item-wrapper')].find(z=>z.textContent.includes('TARGET_ITEM_TEXT'));
let src=[...card.querySelectorAll('.drag-item')].find(e=>e.textContent.includes('SOURCE_ITEM_TEXT'));
let dst=zone.querySelector('.answer-container');
let dt=new DataTransfer();
for(let [t,el] of [['dragstart',src],['dragenter',dst],['dragover',dst],['drop',dst],['dragend',src]])
  el.dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:dt}));
await new Promise(r=>setTimeout(r,250));
```

用文字找 `src`/`zone`，不要用 `.drag-item` 的全局下标（页面里会有别的匹配题）。成功标志：zone 的 `innerText` 含解释项，右侧对应 `.drag-item` 为空/消失；`card.querySelectorAll('.drag-item')` 数量减少。

## 录音（`oral_simple_speak`）

默认（用户已授权批量/提交）：每道口语题录约 3 秒静音/环境音，作为空白录音提交。若用户说“口语题我自己录”，不要自动录音，停下让用户手动录。

```js
(async()=>{
  let ds=()=>[...document.querySelectorAll('.oral-brief-course-do')];
  let sleep=ms=>new Promise(r=>setTimeout(r,ms));
  for(let i=0;i<3;i++){
    ds()[i].querySelector('img').click();   // record.png → recording.gif
    await sleep(3000);
    ds()[i].querySelector('img').click();   // 停止，约 1 秒后出现 record.png + play-y.png
    await sleep(1200);
  }
  document.title='REC_ALL_DONE:'+ds().map(d=>[...d.querySelectorAll('img')].map(x=>x.src.split('/').pop()).join('+')).join(',');
})()
```

`REC_ALL_DONE` 正常应类似 `record.png+play-y.png,record.png+play-y.png,record.png+play-y.png`。随后找含“分屏作答”的 `.unit-exercise-preview` 的 `Submit`。接口里看 `wavetime`（实际毫秒），几个题都要大于 0。点 `Retry` 会清空录音。

## 调试残留与噪音

- `document.title` 可能被调试代码改成 `SUBMIT_...`/`REC_ALL_DONE...`；最后恢复为 `学习详情`。
- 临时全局变量/监听器、`#dshProbe` 等调试节点只属于本次会话；结束前清理，不要留下会持续增长或干扰页面的东西。不要刷新页面（会丢未提交答案）。
- 地址栏 `javascript:` URL 若未被执行，观察是否 omnibox 还包含 `javascript:`；再按 Enter，不要盲目增按。
- 页面自己会发 `/user/heartbeat`；不要拿它当提交成功证据。以 `answerData(contentId)` 的 `answerCount` / `rightRate` 为准。
