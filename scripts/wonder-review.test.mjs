import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildComment,
  buildRequestBody,
  countPriorReviews,
  alreadyReviewedHead,
  filterDiff,
  normalizeReview,
  parseReviewText,
  priceWonder,
  sanitizeForComment,
} from './wonder-review.mjs'

const DIFF = [
  'diff --git a/src/app.ts b/src/app.ts',
  '--- a/src/app.ts',
  '+++ b/src/app.ts',
  '@@ -1 +1 @@',
  '-old',
  '+new',
  'diff --git a/package-lock.json b/package-lock.json',
  '--- a/package-lock.json',
  '+++ b/package-lock.json',
  '@@ -1 +1 @@',
  '-lockold',
  '+locknew',
  'diff --git a/content/snapshots/play.json b/content/snapshots/play.json',
  '--- a/content/snapshots/play.json',
  '+++ b/content/snapshots/play.json',
  '@@ -1 +1 @@',
  '-{"fetchedAt":1}',
  '+{"fetchedAt":2}',
].join('\n')

test('filterDiff drops lockfiles and snapshot churn, keeps code', () => {
  const { diff, dropped, truncated } = filterDiff(DIFF)
  assert.ok(diff.includes('src/app.ts'))
  assert.ok(!diff.includes('locknew'))
  assert.ok(!diff.includes('fetchedAt'))
  assert.deepEqual(dropped.sort(), [
    'content/snapshots/play.json',
    'package-lock.json',
  ])
  assert.equal(truncated, false)
})

test('filterDiff truncates at the cap and flags it', () => {
  const big = 'diff --git a/a.txt b/a.txt\n' + 'x'.repeat(5000)
  const { diff, truncated } = filterDiff(big, 1000)
  assert.equal(diff.length, 1000)
  assert.equal(truncated, true)
})

test('priceWonder prices at Wonder rates with cached split', () => {
  const p = priceWonder({
    input_tokens: 1_000_000,
    cache_read_input_tokens: 500_000,
    output_tokens: 100_000,
    output_tokens_details: { thinking_tokens: 40_000 },
  })
  // 1M*$4 + 0.5M*$0.20 + 0.1M*$20 = 4 + 0.1 + 2 = 6.1
  assert.ok(Math.abs(p.cost_usd - 6.1) < 1e-9)
  assert.equal(p.thinking_tokens, 40_000)
})

test('sanitizeForComment strips images, HTML and neutralizes mentions', () => {
  const out = sanitizeForComment(
    'look ![x](https://evil.example/?d=secret) <script>alert(1)</script> ping @octocat',
  )
  assert.ok(!out.includes('evil.example'))
  assert.ok(!out.includes('<script>'))
  assert.ok(!out.includes(' @octocat'))
})

test('parseReviewText accepts raw, fenced and embedded JSON', () => {
  const obj = { verdict: 'changes_requested', summary: 's' }
  assert.deepEqual(parseReviewText(JSON.stringify(obj)), obj)
  assert.deepEqual(parseReviewText('```json\n' + JSON.stringify(obj) + '\n```'), obj)
  assert.deepEqual(parseReviewText('pre ' + JSON.stringify(obj) + ' post'), obj)
  assert.equal(parseReviewText('no json here'), null)
})

test('normalizeReview coerces verdict and severities', () => {
  const r = normalizeReview({
    verdict: 'changes_requested',
    summary: 's',
    findings: [{ severity: 'huge', file: 'a.ts', comment: 'c', instruction: 'i' }],
    kickback_instructions: 'do x',
  })
  assert.equal(r.verdict, 'changes_requested')
  assert.equal(r.findings[0].severity, 'note')
  assert.equal(normalizeReview({}).verdict, 'no_changes_requested')
})

test('buildRequestBody carries only documented Messages fields', () => {
  const body = buildRequestBody({
    title: 't',
    body: 'b',
    diffInfo: { diff: 'd', dropped: [], truncated: false },
  })
  assert.deepEqual(Object.keys(body).sort(), [
    'max_tokens',
    'messages',
    'model',
    'output_config',
    'system',
    'thinking',
  ])
  assert.equal(body.model, 'muse-wonder-1.0')
})

test('comment marker round-trips through the counters', () => {
  const review = normalizeReview({ verdict: 'no_changes_requested', summary: 'ok' })
  const comment = buildComment(review, {
    head: 'abc123',
    round: 2,
    priced: priceWonder({ input_tokens: 10, output_tokens: 5 }),
    dropped: [],
    truncated: false,
  })
  assert.ok(comment.includes('<!-- wonder-review head=abc123 round=2'))
  const comments = [{ body: comment }, { body: 'human comment' }]
  assert.equal(countPriorReviews(comments), 1)
  assert.equal(alreadyReviewedHead(comments, 'abc123'), true)
  assert.equal(alreadyReviewedHead(comments, 'def456'), false)
})
