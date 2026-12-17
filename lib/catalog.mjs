/**
 * Pure helpers for the 清华社英语在线 / catalog/list/with/progress response.
 *
 * The reader's catalog is a tree: internal nodes carry `children`, and leaf
 * nodes carry `progress` (0–100). A leaf whose progress is below 100 (or whose
 * progress is absent/non-numeric) is treated as pending; this follows the
 * catalog/list/with/progress contract used by the student reader.
 *
 * These helpers are DOM-free and side-effect-free so they can be exercised
 * with node:test fixtures without touching a logged-in session.
 */

/** Coerce a progress value to a finite number, or null when absent/invalid. */
export function progressOf(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * Flatten a catalog tree to leaves, preserving document order.
 * @param {unknown} nodes
 * @param {string[]} trail titles of ancestors
 * @returns {{catalogId: string|null, title: string, path: string, progress: number|null}[]}
 */
export function flattenCatalogLeaves(nodes, trail = []) {
  const out = []
  if (!Array.isArray(nodes)) return out
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue
    const title = String(node.title ?? node.name ?? '').trim()
    const rawId = node.id ?? node.catalogId ?? null
    if (!title && rawId === null) continue
    const here = title ? [...trail, title] : trail
    const children = Array.isArray(node.children) ? node.children : []
    if (children.length > 0) {
      out.push(...flattenCatalogLeaves(children, here))
      continue
    }
    out.push({
      catalogId: rawId === null || rawId === undefined ? null : String(rawId),
      title: title || '(untitled)',
      path: here.join(' > '),
      progress: progressOf(node.progress),
    })
  }
  return out
}

/** A leaf is pending when progress is missing or below 100. */
export function isPendingLeaf(leaf) {
  return leaf.progress === null || leaf.progress < 100
}

/**
 * Summarize a catalog response/tree for a read-only inventory report.
 * `nodes` is the `data` array from /course/{courseId}/catalog/list/with/progress.
 */
export function summarizeCatalog(nodes) {
  const leaves = flattenCatalogLeaves(nodes)
  const pending = leaves.filter(isPendingLeaf)
  return {
    totalLeaves: leaves.length,
    completeLeaves: leaves.length - pending.length,
    pendingLeaves: pending.length,
    pending: pending.map(leaf => ({
      catalogId: leaf.catalogId,
      title: leaf.title,
      path: leaf.path,
      progress: leaf.progress,
    })),
  }
}

/**
 * Normalise the content list response used to enumerate a leaf's contents:
 *   GET /textbook/course/{courseId}/content/{catalogId}/list?content_type=2
 * Observed shapes: an array at `data`, or an array at `data.list`.
 * Items may have `{id, type, seq, answerNum, content}` where `content` is a
 * JSON string (e.g. {"text":"<p>...</p>"} or {"paragraphs":[{"content":"..."}]}).
 * They do not necessarily carry a `title` field, so derive a short plain-text
 * label from `title`/`name`, or from the rendered text inside `content`.
 * @returns {{contentId: string|number|null, title: string}[]}
 */
function plainText(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function contentText(item) {
  if (typeof item?.content !== 'string') return ''
  const raw = item.content.trim()
  if (!raw) return ''
  try {
    const parsed = JSON.parse(raw)
    if (typeof parsed === 'string') return parsed
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.text === 'string') return parsed.text
      if (Array.isArray(parsed.paragraphs)) {
        const para = parsed.paragraphs.find(p => p && typeof p.content === 'string' && p.content.trim())
        if (para) return para.content
      }
    }
  } catch {
    return raw
  }
  return ''
}

export function contentItems(payload) {
  const data = payload && typeof payload === 'object' && 'data' in payload ? payload.data : payload
  const list = Array.isArray(data) ? data : (data && Array.isArray(data.list) ? data.list : [])
  return list.map(item => {
    const explicit = item?.title ?? item?.name
    const title = plainText(explicit ?? contentText(item)).slice(0, 160)
    return {
      contentId: item?.id ?? item?.contentId ?? null,
      title,
    }
  })
}

/** Build the reader URL used to open one content item. */
export function readerUrl(courseId, catalogId, contentId, origin = 'https://www.tsinghuaelt.com') {
  const qs = new URLSearchParams({ catalogId: String(catalogId), contentId: String(contentId) })
  return `${origin}/course_center/reader/student_course/${courseId}?${qs}`
}
