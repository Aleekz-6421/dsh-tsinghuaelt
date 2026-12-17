import test from 'node:test'
import assert from 'node:assert/strict'
import {
  progressOf,
  flattenCatalogLeaves,
  isPendingLeaf,
  summarizeCatalog,
  contentItems,
  readerUrl,
} from '../lib/catalog.mjs'

const sample = [
  {
    id: 'unit-a',
    title: 'Example Unit A',
    progress: 100,
    children: [
      { id: 101, title: 'Reading A', progress: 100, children: [] },
      { id: 102, title: 'Reading A Tasks', progress: 100, children: [] },
    ],
  },
  {
    id: 'unit-b',
    title: 'Example Unit B',
    progress: 50,
    children: [
      { id: 201, title: 'Reading B', progress: 100, children: [] },
      { id: 202, title: 'Reading B Tasks', progress: 50, children: [] },
      { id: 203, title: 'Reading C Tasks', children: [] },
    ],
  },
]

test('progressOf coerces numeric values and preserves missing as null', () => {
  assert.equal(progressOf(100), 100)
  assert.equal(progressOf('50'), 50)
  assert.equal(progressOf(0), 0)
  assert.equal(progressOf(undefined), null)
  assert.equal(progressOf(''), null)
  assert.equal(progressOf('not-a-number'), null)
})

test('flattenCatalogLeaves returns only leaves in document order with a readable path', () => {
  const leaves = flattenCatalogLeaves(sample)
  assert.equal(leaves.length, 5)
  assert.deepEqual(leaves.map(l => l.catalogId), ['101', '102', '201', '202', '203'])
  assert.equal(leaves[0].path, 'Example Unit A > Reading A')
  assert.equal(leaves[4].progress, null)
  assert.equal(isPendingLeaf(leaves[0]), false)
  assert.equal(isPendingLeaf(leaves[3]), true)
  assert.equal(isPendingLeaf(leaves[4]), true)
})

test('summarizeCatalog counts pending leaves and keeps their ids/titles', () => {
  const summary = summarizeCatalog(sample)
  assert.equal(summary.totalLeaves, 5)
  assert.equal(summary.completeLeaves, 3)
  assert.equal(summary.pendingLeaves, 2)
  assert.deepEqual(summary.pending.map(p => p.catalogId), ['202', '203'])
  assert.equal(summary.pending[0].progress, 50)
  assert.equal(summary.pending[1].progress, null)
})

test('empty or malformed catalogs are treated as empty, never throw', () => {
  assert.deepEqual(summarizeCatalog(undefined), {
    totalLeaves: 0, completeLeaves: 0, pendingLeaves: 0, pending: [],
  })
  assert.deepEqual(flattenCatalogLeaves([null, {}, { title: 'Only title' }]), [
    { catalogId: null, title: 'Only title', path: 'Only title', progress: null },
  ])
})

test('contentItems accepts the observed data shapes', () => {
  assert.deepEqual(contentItems({ code: 200, data: [{ id: 1, title: 'A' }] }), [
    { contentId: 1, title: 'A' },
  ])
  assert.deepEqual(contentItems({ code: 200, data: { list: [{ id: 2, title: 'B' }] } }), [
    { contentId: 2, title: 'B' },
  ])
  assert.deepEqual(contentItems({ list: [{ id: 3 }] }), [{ contentId: 3, title: '' }])
  assert.deepEqual(contentItems({ code: 500 }), [])
})

test('contentItems derives a plain-text label from JSON content when no title exists', () => {
  const payload = {
    code: 200,
    data: [
      { id: 11, type: 2, seq: 1, content: JSON.stringify({ text: '<p>Reading A</p>' }) },
      { id: 12, type: 6, content: JSON.stringify({ text: '<p>Paragraph &amp; notes</p>' }) },
      { id: 13, type: 13, content: JSON.stringify({ paragraphs: [{ content: '<p>First paragraph</p>' }] }) },
      { id: 14, content: 'not-json plain label' },
    ],
  }
  assert.deepEqual(contentItems(payload), [
    { contentId: 11, title: 'Reading A' },
    { contentId: 12, title: 'Paragraph & notes' },
    { contentId: 13, title: 'First paragraph' },
    { contentId: 14, title: 'not-json plain label' },
  ])
})

test('readerUrl builds the student reader route', () => {
  assert.equal(
    readerUrl('900', '1001', '2002'),
    'https://www.tsinghuaelt.com/course_center/reader/student_course/900?catalogId=1001&contentId=2002'
  )
})
