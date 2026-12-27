import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { paperStatus } from '../server/paper-status-api.ts'
import { onRequest } from '../functions/api/papers/status.ts'

const origin = 'https://seagull-llm.pages.dev'
const endpoint = origin + '/api/papers/status'

function database(withMigration = true) {
  const conn = new DatabaseSync(':memory:')
  if (withMigration) {
    conn.exec(readFileSync(new URL('../migrations/0003_paper_status.sql', import.meta.url), 'utf8'))
  }
  return {
    prepare(sql) {
      return {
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

function del(params = {}, from = origin) {
  const search = new URLSearchParams()
  if (params.field) search.set('field', params.field)
  for (const route of params.routes ?? []) search.append('route', route)
  const qs = search.toString()
  return new Request(qs ? `${endpoint}?${qs}` : endpoint, {
    method: 'DELETE',
    headers: { Origin: from },
  })
}

test('GET returns empty maps initially and validates unsupported methods / missing DB', async () => {
  const db = database()
  const getRes = await onRequest({ request: new Request(endpoint), env: { NOTES_DB: db } })
  assert.equal(getRes.status, 200)
  assert.deepEqual(await getRes.json(), { votes: {}, readStatuses: {} })

  assert.equal((await paperStatus(new Request(endpoint, { method: 'POST' }), db)).status, 405)
  assert.equal((await paperStatus(new Request(endpoint), undefined)).status, 503)
})

test('PUT validates origin, content type, route, and field values', async () => {
  const db = database()
  assert.equal((await paperStatus(put({ route: '/papers/a', vote: 'like' }, { from: 'https://evil.example' }), db)).status, 403)
  assert.equal((await paperStatus(put({ route: '/papers/a', vote: 'like' }, { contentType: 'text/plain' }), db)).status, 415)
  assert.equal((await paperStatus(put({ route: '/research/a', vote: 'like' }), db)).status, 400)
  assert.equal((await paperStatus(put({ route: '/papers/', vote: 'like' }), db)).status, 400)
  assert.equal((await paperStatus(put({ route: '/papers/a' }), db)).status, 400)
  assert.equal((await paperStatus(put({ route: '/papers/a', vote: 'love' }), db)).status, 400)
  assert.equal((await paperStatus(put({ route: '/papers/a', readStatus: 'unread' }), db)).status, 400)
})

test('PUT updates vote and readStatus independently and cleans up empty rows', async () => {
  const db = database()
  const route = '/papers/deepseek-r1'

  assert.equal((await paperStatus(put({ route: route + '/', vote: 'like' }), db)).status, 200)
  assert.equal((await paperStatus(put({ route: route + '/index.html', readStatus: 'ing' }), db)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: { [route]: 'like' },
    readStatuses: { [route]: 'ing' },
  })

  assert.equal((await paperStatus(put({ route, vote: null }), db)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: {},
    readStatuses: { [route]: 'ing' },
  })

  assert.equal((await paperStatus(put({ route, readStatus: 'done' }), db)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: {},
    readStatuses: { [route]: 'done' },
  })

  assert.equal((await paperStatus(put({ route, readStatus: null }), db)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: {},
    readStatuses: {},
  })
})

test('PUT supports batch migration and rejects invalid payloads without partial writes', async () => {
  const db = database()
  assert.equal((await paperStatus(put({ votes: ['bad'] }), db)).status, 400)
  assert.equal(
    (await paperStatus(put({ votes: { '/papers/a': 'like' }, readStatuses: { '/research/b': 'done' } }), db)).status,
    400,
  )
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: {},
    readStatuses: {},
  })

  const batchRes = await paperStatus(
    put({
      votes: { '/papers/a/': 'like', '/papers/b/index.html': 'dislike' },
      readStatuses: { '/papers/a': 'done', '/papers/c/': 'ing' },
    }),
    db,
  )
  assert.equal(batchRes.status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: { '/papers/a': 'like', '/papers/b': 'dislike' },
    readStatuses: { '/papers/a': 'done', '/papers/c': 'ing' },
  })
})

test('DELETE clears selected field/routes or entire table', async () => {
  const db = database()
  await paperStatus(
    put({
      votes: { '/papers/a': 'like', '/papers/b': 'dislike' },
      readStatuses: { '/papers/a': 'ing', '/papers/b': 'done' },
    }),
    db,
  )

  assert.equal((await paperStatus(del({ field: 'vote' }, 'https://evil.example'), db)).status, 403)
  assert.equal((await paperStatus(del({ field: 'invalid' }), db)).status, 400)
  assert.equal((await paperStatus(del({ field: 'vote', routes: ['/papers/a/'] }), db)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: { '/papers/b': 'dislike' },
    readStatuses: { '/papers/a': 'ing', '/papers/b': 'done' },
  })

  assert.equal((await paperStatus(del({ field: 'readStatus' }), db)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: { '/papers/b': 'dislike' },
    readStatuses: {},
  })

  assert.equal((await paperStatus(del(), db)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: {},
    readStatuses: {},
  })
})

test('automatically creates table if migration has not been applied yet', async () => {
  const db = database(false)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db)).json(), {
    votes: {},
    readStatuses: {},
  })

  const db2 = database(false)
  assert.equal((await paperStatus(put({ route: '/papers/auto', vote: 'like' }), db2)).status, 200)
  assert.deepEqual(await (await paperStatus(new Request(endpoint), db2)).json(), {
    votes: { '/papers/auto': 'like' },
    readStatuses: {},
  })
})
