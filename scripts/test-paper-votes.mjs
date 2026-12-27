import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

const bundled = await build({
  entryPoints: ['docs/.vitepress/composables/usePaperVotes.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  plugins: [{
    name: 'vue-stub',
    setup(build) {
      build.onResolve({ filter: /^vue$/ }, () => ({ path: 'vue', namespace: 'vue-stub' }))
      build.onLoad({ filter: /.*/, namespace: 'vue-stub' }, () => ({
        contents: 'export const ref = v => ({ value: v }); export const readonly = v => v; export const onMounted = () => {}',
      }))
    },
  }],
})

const {
  normalizePaperVoteKey,
  parsePaperVotes,
  togglePaperVote,
  parsePaperReadStatuses,
  cyclePaperReadStatus,
  shouldMigrateLocalPaperStatus,
  votePriority,
  sortByPaperVotes,
} = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)

test('normalizePaperVoteKey normalizes slashes, index files, and hashes', () => {
  const expected = '/papers/deepseek-r1'
  assert.equal(normalizePaperVoteKey('/papers/deepseek-r1/'), expected)
  assert.equal(normalizePaperVoteKey('/papers/deepseek-r1/index.html'), expected)
  assert.equal(normalizePaperVoteKey('/papers/deepseek-r1/index.md'), expected)
  assert.equal(normalizePaperVoteKey('/papers/deepseek-r1/#overview'), expected)
  assert.equal(normalizePaperVoteKey('/papers/deepseek-r1/?tab=1'), expected)
})

test('parsePaperVotes handles invalid input and normalizes valid entries', () => {
  assert.deepEqual(parsePaperVotes(null), {})
  assert.deepEqual(parsePaperVotes(''), {})
  assert.deepEqual(parsePaperVotes('{not-json'), {})
  assert.deepEqual(parsePaperVotes('["like"]'), {})
  assert.deepEqual(
    parsePaperVotes(JSON.stringify({
      '/papers/deepseek-r1/': 'like',
      '/papers/echo-chamber/index.html': 'dislike',
      '/papers/ripo/': 'invalid',
      '/papers/mem1/': 123,
    })),
    {
      '/papers/deepseek-r1': 'like',
      '/papers/echo-chamber': 'dislike',
    },
  )
})

test('togglePaperVote toggles on/off and switches between like and dislike', () => {
  let state = {}
  state = togglePaperVote(state, '/papers/deepseek-r1/', 'like')
  assert.deepEqual(state, { '/papers/deepseek-r1': 'like' })

  state = togglePaperVote(state, '/papers/deepseek-r1/', 'like')
  assert.deepEqual(state, {})

  state = togglePaperVote(state, '/papers/deepseek-r1/', 'dislike')
  assert.deepEqual(state, { '/papers/deepseek-r1': 'dislike' })

  state = togglePaperVote(state, '/papers/deepseek-r1/index.html', 'like')
  assert.deepEqual(state, { '/papers/deepseek-r1': 'like' })

  state = togglePaperVote(state, '/papers/deepseek-r1', 'dislike')
  assert.deepEqual(state, { '/papers/deepseek-r1': 'dislike' })

  state = togglePaperVote(state, '/papers/deepseek-r1/', 'dislike')
  assert.deepEqual(state, {})
})

test('sortByPaperVotes puts liked first, neutral middle, disliked last, preserving order', () => {
  const papers = [
    { id: 'a', link: '/papers/a/' },
    { id: 'b', link: '/papers/b/' },
    { id: 'c', link: '/papers/c/' },
    { id: 'd', link: '/papers/d/' },
    { id: 'e', link: '/papers/e/' },
  ]
  const votes = {
    '/papers/a': 'dislike',
    '/papers/c': 'like',
    '/papers/e': 'like',
    '/papers/b': 'dislike',
  }

  assert.equal(votePriority('like'), 0)
  assert.equal(votePriority(undefined), 1)
  assert.equal(votePriority('dislike'), 2)

  const sorted = sortByPaperVotes(papers, item => item.link, votes)
  assert.deepEqual(sorted.map(item => item.id), ['c', 'e', 'd', 'a', 'b'])
  // Original array must not be mutated
  assert.deepEqual(papers.map(item => item.id), ['a', 'b', 'c', 'd', 'e'])
})

test('parsePaperReadStatuses handles invalid input and normalizes valid entries', () => {
  assert.deepEqual(parsePaperReadStatuses(null), {})
  assert.deepEqual(parsePaperReadStatuses(''), {})
  assert.deepEqual(parsePaperReadStatuses('{bad-json'), {})
  assert.deepEqual(parsePaperReadStatuses('["ing"]'), {})
  assert.deepEqual(
    parsePaperReadStatuses(JSON.stringify({
      '/papers/deepseek-r1/': 'ing',
      '/papers/echo-chamber/index.html': 'done',
      '/papers/ripo/': 'unread',
      '/papers/mem1/': 42,
    })),
    {
      '/papers/deepseek-r1': 'ing',
      '/papers/echo-chamber': 'done',
    },
  )
})

test('cyclePaperReadStatus cycles unread -> ing -> done -> unread cleanly', () => {
  const initial = {}
  const step1 = cyclePaperReadStatus(initial, '/papers/deepseek-r1/')
  assert.deepEqual(step1, { '/papers/deepseek-r1': 'ing' })
  assert.deepEqual(initial, {})

  const step2 = cyclePaperReadStatus(step1, '/papers/deepseek-r1/index.html')
  assert.deepEqual(step2, { '/papers/deepseek-r1': 'done' })

  const step3 = cyclePaperReadStatus(step2, '/papers/deepseek-r1')
  assert.deepEqual(step3, {})
})

test('shouldMigrateLocalPaperStatus triggers only when remote is empty, local has entries, and not yet migrated', () => {
  assert.equal(shouldMigrateLocalPaperStatus({}, {}, { '/papers/a': 'like' }, {}, false), true)
  assert.equal(shouldMigrateLocalPaperStatus({}, {}, {}, { '/papers/a': 'ing' }, false), true)
  assert.equal(shouldMigrateLocalPaperStatus({}, {}, { '/papers/a': 'like' }, { '/papers/a': 'done' }, true), false)
  assert.equal(shouldMigrateLocalPaperStatus({ '/papers/b': 'dislike' }, {}, { '/papers/a': 'like' }, {}, false), false)
  assert.equal(shouldMigrateLocalPaperStatus({}, { '/papers/b': 'done' }, { '/papers/a': 'like' }, {}, false), false)
  assert.equal(shouldMigrateLocalPaperStatus({}, {}, {}, {}, false), false)
})
