import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

const bundled = await build({
  entryPoints: ['docs/.vitepress/composables/useResearchFeatured.ts'],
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
  normalizeResearchFeaturedKey,
  parseResearchFeaturedOverrides,
  resolveResearchFeatured,
  setResearchFeatured,
  toggleResearchFeatured,
  hasResearchFeaturedOverride,
  shouldMigrateLocalOverrides,
} = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)

test('normalizeResearchFeaturedKey normalizes slashes, index files, query, and hash', () => {
  const expected = '/research/2026-12-27-looped-lm-fixed-point-collapse'
  assert.equal(normalizeResearchFeaturedKey(expected + '/'), expected)
  assert.equal(normalizeResearchFeaturedKey(expected + '/index.html'), expected)
  assert.equal(normalizeResearchFeaturedKey(expected + '/index.md'), expected)
  assert.equal(normalizeResearchFeaturedKey(expected + '#section'), expected)
  assert.equal(normalizeResearchFeaturedKey(expected + '?tab=1'), expected)
})

test('parseResearchFeaturedOverrides handles invalid input and retains only booleans', () => {
  assert.deepEqual(parseResearchFeaturedOverrides(null), {})
  assert.deepEqual(parseResearchFeaturedOverrides(''), {})
  assert.deepEqual(parseResearchFeaturedOverrides('{not-json'), {})
  assert.deepEqual(parseResearchFeaturedOverrides('[true]'), {})
  assert.deepEqual(
    parseResearchFeaturedOverrides(JSON.stringify({
      '/research/a/': true,
      '/research/b/index.html': false,
      '/research/c/': 'true',
      '/research/d/': 1,
      '/research/e/': null,
    })),
    {
      '/research/a': true,
      '/research/b': false,
    },
  )
})

test('resolveResearchFeatured prefers explicit override and falls back to default', () => {
  const overrides = {
    '/research/a': true,
    '/research/b': false,
  }
  assert.equal(resolveResearchFeatured(overrides, '/research/a/', false), true)
  assert.equal(resolveResearchFeatured(overrides, '/research/b/index.html', true), false)
  assert.equal(resolveResearchFeatured(overrides, '/research/c', true), true)
  assert.equal(resolveResearchFeatured(overrides, '/research/c', false), false)
})

test('setResearchFeatured and toggleResearchFeatured store diffs and prune defaults without mutating input', () => {
  const initial = {}

  const featA = toggleResearchFeatured(initial, '/research/a/', false)
  assert.deepEqual(featA, { '/research/a': true })
  assert.deepEqual(initial, {})
  assert.equal(hasResearchFeaturedOverride(featA, '/research/a', false), true)

  const unfeatA = toggleResearchFeatured(featA, '/research/a/index.html', false)
  assert.deepEqual(unfeatA, {})
  assert.equal(hasResearchFeaturedOverride(unfeatA, '/research/a', false), false)

  const unfeatDefaultB = toggleResearchFeatured(initial, '/research/b/', true)
  assert.deepEqual(unfeatDefaultB, { '/research/b': false })
  assert.equal(hasResearchFeaturedOverride(unfeatDefaultB, '/research/b', true), true)

  const restoreDefaultB = setResearchFeatured(unfeatDefaultB, '/research/b#top', true, true)
  assert.deepEqual(restoreDefaultB, {})
  assert.equal(hasResearchFeaturedOverride(restoreDefaultB, '/research/b', true), false)
})

test('shouldMigrateLocalOverrides triggers only when remote is empty, local has entries, and not yet migrated', () => {
  assert.equal(shouldMigrateLocalOverrides({}, { '/research/a': true }, false), true)
  assert.equal(shouldMigrateLocalOverrides({}, { '/research/a': true }, true), false)
  assert.equal(shouldMigrateLocalOverrides({ '/research/b': false }, { '/research/a': true }, false), false)
  assert.equal(shouldMigrateLocalOverrides({}, {}, false), false)
})
