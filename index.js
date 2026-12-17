/**
 * Profile-installed skill provider for the Tsinghua University Press
 * English Online (清华社英语在线) student course reader.
 *
 * The provider contributes one model-invocable skill. Its body and
 * references live under ./assets and are read on demand.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const SKILL_NAME = 'dsh-tsinghuaelt'
const PROVIDER_NAME = 'dsh-tsinghuaelt'
const DESCRIPTION = '操作清华社英语在线（智慧版，tsinghuaelt.com）学生端：先扫描待完成任务并汇报未完成目录/内容项，用户同意后一键批量完成；覆盖单选、选词填空、拖拽匹配、排序、简答、口语录音和词汇表，用页面接口核对 rightRate 后提交。默认只填不交，重交/Retry 同样需授权。用户提到“清华英语在线”“清华社英语在线”“tsinghuaelt”“还有哪些题没做”“扫描待完成任务”“一键批量”“帮我提交英语平台作业”“查看作答次数/分数”时使用。'

const RESOURCE_BASE = {
  kind: 'directory',
  path: fileURLToPath(new URL('./assets/', import.meta.url)),
}
const BODY_URL = new URL('./assets/SKILL.md', import.meta.url)
const SUMMARY = {
  name: SKILL_NAME,
  description: DESCRIPTION,
  invocation: { modelInvocable: true, userInvocable: true },
  provider: PROVIDER_NAME,
  source: 'plugin',
  resourceBase: RESOURCE_BASE,
}
const CANDIDATE = {
  ...SUMMARY,
  rank: 600,
  locator: BODY_URL,
}

const provider = {
  name: PROVIDER_NAME,
  list: async () => [CANDIDATE],
  get: async () => ({
    ...SUMMARY,
    content: await readFile(BODY_URL, 'utf8'),
  }),
}

export const name = 'dsh-tsinghuaelt'
export const inject = ['skills']

export function apply(ctx) {
  ctx.skills.registerProvider(() => provider)
}
