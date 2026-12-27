import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { researchFeatured } from '../server/research-featured-api.ts'
import { onRequest } from '../functions/api/research/featured.ts'

const origin = 'https://seagull-llm.pages.dev'
const endpoint = origin + '/api/research/featured'

function database(withMigration = true) {
  const conn = new DatabaseSync(':memory:')
  if (withMigration) {
    conn.exec(readFileSync(new URL('../migrations/0002_research_featured.sql', import.meta.url), 'utf8'))
  }
  return {
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) {
          this.values = values
          return this
        },
        all() {
          return { results: conn.prepare(sql).all(...this.values) }
        },
        run() {
          const info = conn.prepare(sql).run(...this.values)
          return { success: true, meta: { changes: Number(info.changes ?? 0) } }
        },
      }
      return statement
    },
  }
}

function put(body, { from = origin, contentType = 'application/json' } = {}) {
  return new Request(endpoint, {
    method: 'PUT',
    headers: { Origin: from, 'Content-Type': contentType },
    body: JSON.stringify(body),
  })
}

function del(route, from = origin) {
  const url = route === undefined ? endpoint : `${endpoint}?route=${encodeURIComponent(route)}`
  return new Request(url, {
    method: 'DELETE',
    headers: { Origin: from },
  })
}

test('GET returns empty overrides initially and validates unsupported methods', async () => {
  const db = database()
  const getRes = await onRequest({ request: new Request(endpoint), env: { NOTES_DB: db } })
  assert.equal(getRes.status, 200)
  assert.deepEqual(await getRes.json(), { overrides: {} })

  const postRes = await researchFeatured(new Request(endpoint, { method: 'POST' }), db)
  assert.equal(postRes.status, 405)

  const noDbRes = await researchFeatured(new Request(endpoint), undefined)
  assert.equal(noDbRes.status, 503)
})

test('PUT validates origin, content type, route, and featured value', async () => {
  const db = database()
  assert.equal((await researchFeatured(put({ route: '/research/a', featured: true }, { from: 'https://evil.example' }), db)).status, 403)
  assert.equal((await researchFeatured(put({ route: '/research/a', featured: true }, { contentType: 'text/plain' }), db)).status, 415)
  assert.equal((await researchFeatured(put({ route: '/papers/a', featured: true }), db)).status, 400)
  assert.equal((await researchFeatured(put({ route: '/research/', featured: true }), db)).status, 400)
  assert.equal((await researchFeatured(put({ route: '/research/a', featured: 'yes' }), db)).status, 400)
})

test('PUT upserts true/false overrides and null deletes the override', async () => {
  const db = database()
  const route = '/research/2026-12-27-looped-lm-fixed-point-collapse'

  const setTrue = await researchFeatured(put({ route: route + '/', featured: true }), db)
  assert.equal(setTrue.status, 200)
  assert.deepEqual(await setTrue.json(), { route, featured: true })
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), {
    overrides: { [route]: true },
  })

  const setFalse = await researchFeatured(put({ route: route + '.html', featured: false }), db)
  assert.equal(setFalse.status, 200)
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), {
    overrides: { [route]: false },
  })

  const clear = await researchFeatured(put({ route, featured: null }), db)
  assert.equal(clear.status, 200)
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), {
    overrides: {},
  })
})

test('DELETE removes a single route override or clears all overrides', async () => {
  const db = database()
  await researchFeatured(put({ route: '/research/a', featured: true }), db)
  await researchFeatured(put({ route: '/research/b', featured: false }), db)

  assert.equal((await researchFeatured(del('/research/a', 'https://evil.example'), db)).status, 403)
  assert.equal((await researchFeatured(del('/research/a/'), db)).status, 200)
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), {
    overrides: { '/research/b': false },
  })

  assert.equal((await researchFeatured(del(), db)).status, 200)
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), {
    overrides: {},
  })
})

test('automatically creates table if migration has not been applied yet', async () => {
  const db = database(false)
  const initial = await researchFeatured(new Request(endpoint), db)
  assert.equal(initial.status, 200)
  assert.deepEqual(await initial.json(), { overrides: {} })

  const db2 = database(false)
  const written = await researchFeatured(put({ route: '/research/auto-init', featured: true }), db2)
  assert.equal(written.status, 200)
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db2)).json(), {
    overrides: { '/research/auto-init': true },
  })
})

test('PUT supports batch overrides migration and rejects invalid payloads without partial writes', async () => {
  const db = database()
  const invalidType = await researchFeatured(put({ overrides: ['bad'] }), db)
  assert.equal(invalidType.status, 400)

  const invalidEntry = await researchFeatured(
    put({ overrides: { '/research/valid': true, '/papers/invalid': false } }),
    db,
  )
  assert.equal(invalidEntry.status, 400)
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), { overrides: {} })

  const batchRes = await researchFeatured(
    put({
      overrides: {
        '/research/alpha/': true,
        '/research/beta.html': false,
      },
    }),
    db,
  )
  assert.equal(batchRes.status, 200)
  assert.deepEqual(await batchRes.json(), {
    overrides: {
      '/research/alpha': true,
      '/research/beta': false,
    },
  })
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), {
    overrides: {
      '/research/alpha': true,
      '/research/beta': false,
    },
  })

  const updateRes = await researchFeatured(put({ overrides: { '/research/alpha': false } }), db)
  assert.equal(updateRes.status, 200)
  assert.deepEqual(await (await researchFeatured(new Request(endpoint), db)).json(), {
    overrides: {
      '/research/alpha': false,
      '/research/beta': false,
    },
  })
})
