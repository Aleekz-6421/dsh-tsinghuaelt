import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    if (entry === '.git' || entry === 'node_modules') continue
    const full = path.join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

test('package metadata is release-ready', () => {
  assert.equal(pkg.name, 'dsh-tsinghuaelt')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.license, 'MIT')
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
  assert.ok(pkg.description.length > 20)
  assert.ok(pkg.repository?.url.includes('Aleekz-6421/dsh-tsinghuaelt'))
  assert.ok(pkg.engines?.dsh)
  assert.ok(pkg.files.includes('docs'))
  assert.ok(pkg.files.includes('LICENSE'))
  assert.equal(pkg.scripts?.test, 'node --test')
  assert.ok(existsSync(path.join(root, 'LICENSE')))
  assert.ok(existsSync(path.join(root, 'CHANGELOG.md')))
  assert.ok(existsSync(path.join(root, 'SECURITY.md')))
  assert.ok(existsSync(path.join(root, 'docs', 'DETAIL.md')))
})

test('DSH skill provider registers and serves SKILL.md', async () => {
  const mod = await import('../index.js')
  assert.deepEqual(mod.inject, ['skills'])
  let provider
  mod.apply({ skills: { registerProvider(make) { provider = make() } } })
  assert.equal(provider.name, 'dsh-tsinghuaelt')
  const listed = await provider.list()
  assert.equal(listed.length, 1)
  assert.equal(listed[0].name, 'dsh-tsinghuaelt')
  assert.equal(listed[0].source, 'plugin')
  assert.equal(listed[0].invocation.modelInvocable, true)
  assert.ok(listed[0].description.includes('扫描'))
  assert.ok(listed[0].description.includes('一键批量'))
  assert.ok(existsSync(listed[0].resourceBase.path))
  const skill = await provider.get()
  assert.ok(skill.content.includes('任务盘点与一键批量'))
  assert.ok(skill.content.includes('references/task-scan-and-batch.md'))
  assert.ok(skill.content.length > 5000)
})

test('locale detail metadata points at an existing doc', () => {
  const zh = JSON.parse(readFileSync(path.join(root, 'locale', 'zh.json'), 'utf8'))
  const en = JSON.parse(readFileSync(path.join(root, 'locale', 'en.json'), 'utf8'))
  for (const loc of [zh, en]) {
    assert.ok(loc.meta.title)
    assert.ok(loc.meta.description.includes('dsh-tsinghuaelt') || loc.meta.description.includes('清华'))
    if (loc.meta.detail) assert.ok(existsSync(path.join(root, loc.meta.detail)))
  }
  assert.equal(zh.meta.detail, 'docs/DETAIL.md')
})

test('all relative markdown links resolve', () => {
  const missing = []
  const linkRe = /\]\(([^)]+)\)/g
  for (const file of walk(root).filter(f => f.endsWith('.md'))) {
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(linkRe)) {
      const target = m[1].trim().replace(/^<|>$/g, '').split('#')[0]
      if (!target || /^(https?:|mailto:)/.test(target)) continue
      const resolved = path.resolve(path.dirname(file), decodeURIComponent(target))
      if (!existsSync(resolved)) missing.push(`${path.relative(root, file)} -> ${target}`)
    }
  }
  assert.deepEqual(missing, [])
})

test('repository files contain no obvious local paths or credentials', () => {
  const badPatterns = [
    /[A-Za-z]:[\\/]Users[\\/]/i,
    /\/Users\/[A-Za-z]/,
    /AppData[\\/]/i,
    /\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{20,}/,
    /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/,
    /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/,
  ]
  const hits = []
  for (const file of walk(root).filter(f => !f.endsWith('.svg'))) {
    const text = readFileSync(file, 'utf8')
    for (const re of badPatterns) if (re.test(text)) hits.push(`${path.relative(root, file)} :: ${re}`)
  }
  assert.deepEqual(hits, [])
})
