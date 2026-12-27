type PaperVote = 'like' | 'dislike'
type PaperReadStatus = 'ing' | 'done'

const createTableSql = `CREATE TABLE IF NOT EXISTS paper_status (
  route TEXT PRIMARY KEY,
  vote TEXT CHECK (vote IS NULL OR vote IN ('like', 'dislike')),
  read_status TEXT CHECK (read_status IS NULL OR read_status IN ('ing', 'done')),
  updated_at TEXT NOT NULL
)`

const maxBodyBytes = 65536
const maxRouteLength = 512

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

function normalizeRoute(input: unknown): string | null {
  if (typeof input !== 'string') return null
  if (/[\u0000-\u001f\u007f]/.test(input)) return null
  let decoded: string
  try {
    decoded = decodeURIComponent(input.split(/[?#]/)[0])
  } catch {
    return null
  }
  const normalized = decoded.replace(/\.(?:html|md)$/, '').replace(/\/index$/, '').replace(/\/$/, '')
  if (!normalized.startsWith('/papers/')) return null
  if (normalized.length <= '/papers/'.length || normalized.length > maxRouteLength) return null
  if (/[\u0000-\u001f\u007f]/.test(normalized)) return null
  return normalized
}

function isVote(value: unknown): value is PaperVote {
  return value === 'like' || value === 'dislike'
}

function isReadStatus(value: unknown): value is PaperReadStatus {
  return value === 'ing' || value === 'done'
}

function isMissingTableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /no such table:\s*paper_status/i.test(message)
}

async function withTable<T>(db: D1Database, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    if (!isMissingTableError(error)) throw error
    await db.prepare(createTableSql).run()
    return await fn()
  }
}

async function readJsonBody(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const reader = request.body?.getReader()
  if (!reader) return { ok: false, response: json({ error: '缺少请求体' }, 400) }
  const decoder = new TextDecoder()
  let size = 0
  let raw = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBodyBytes) {
      await reader.cancel()
      return { ok: false, response: json({ error: '请求体过大' }, 413) }
    }
    raw += decoder.decode(value, { stream: true })
  }
  try {
    return { ok: true, data: JSON.parse(raw + decoder.decode()) }
  } catch {
    return { ok: false, response: json({ error: 'JSON 格式无效' }, 400) }
  }
}

async function upsertPaperFields(
  db: D1Database,
  route: string,
  fields: { hasVote: boolean; vote: PaperVote | null; hasReadStatus: boolean; readStatus: PaperReadStatus | null },
  updatedAt: string,
) {
  const { hasVote, vote, hasReadStatus, readStatus } = fields
  if (hasVote && hasReadStatus) {
    if (vote === null && readStatus === null) {
      await db.prepare('DELETE FROM paper_status WHERE route = ?1').bind(route).run()
      return
    }
    await db
      .prepare(
        'INSERT INTO paper_status(route, vote, read_status, updated_at) VALUES(?1, ?2, ?3, ?4) ON CONFLICT(route) DO UPDATE SET vote = excluded.vote, read_status = excluded.read_status, updated_at = excluded.updated_at',
      )
      .bind(route, vote, readStatus, updatedAt)
      .run()
    return
  }

  if (hasVote) {
    if (vote === null) {
      await db.prepare('UPDATE paper_status SET vote = NULL, updated_at = ?2 WHERE route = ?1').bind(route, updatedAt).run()
      await db.prepare('DELETE FROM paper_status WHERE route = ?1 AND vote IS NULL AND read_status IS NULL').bind(route).run()
    } else {
      await db
        .prepare(
          'INSERT INTO paper_status(route, vote, read_status, updated_at) VALUES(?1, ?2, NULL, ?3) ON CONFLICT(route) DO UPDATE SET vote = excluded.vote, updated_at = excluded.updated_at',
        )
        .bind(route, vote, updatedAt)
        .run()
    }
    return
  }

  if (hasReadStatus) {
    if (readStatus === null) {
      await db.prepare('UPDATE paper_status SET read_status = NULL, updated_at = ?2 WHERE route = ?1').bind(route, updatedAt).run()
      await db.prepare('DELETE FROM paper_status WHERE route = ?1 AND vote IS NULL AND read_status IS NULL').bind(route).run()
    } else {
      await db
        .prepare(
          'INSERT INTO paper_status(route, vote, read_status, updated_at) VALUES(?1, NULL, ?2, ?3) ON CONFLICT(route) DO UPDATE SET read_status = excluded.read_status, updated_at = excluded.updated_at',
        )
        .bind(route, readStatus, updatedAt)
        .run()
    }
  }
}

export async function paperStatus(request: Request, db: D1Database | undefined): Promise<Response> {
  if (!db) return json({ error: '数据库尚未配置' }, 503)

  const url = new URL(request.url)

  if (request.method === 'GET') {
    const data = await withTable(db, async () => {
      const { results } = await db
        .prepare('SELECT route, vote, read_status FROM paper_status')
        .all<{ route: string; vote: string | null; read_status: string | null }>()
      const votes: Record<string, PaperVote> = {}
      const readStatuses: Record<string, PaperReadStatus> = {}
      for (const row of results) {
        const route = normalizeRoute(row.route)
        if (!route) continue
        if (isVote(row.vote)) votes[route] = row.vote
        if (isReadStatus(row.read_status)) readStatuses[route] = row.read_status
      }
      return { votes, readStatuses }
    })
    return json(data)
  }

  if (request.method === 'PUT') {
    if (request.headers.get('Origin') !== url.origin) return json({ error: '来源无效' }, 403)
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: '需要 JSON' }, 415)
    }
    const body = await readJsonBody(request)
    if (!body.ok) return body.response
    const payload = body.data
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return json({ error: '请求参数无效' }, 400)
    }

    const record = payload as Record<string, unknown>
    const hasVotesBatch = Object.prototype.hasOwnProperty.call(record, 'votes')
    const hasReadBatch = Object.prototype.hasOwnProperty.call(record, 'readStatuses')

    if (hasVotesBatch || hasReadBatch) {
      const normalizedVotes: Record<string, PaperVote> = {}
      const normalizedReadStatuses: Record<string, PaperReadStatus> = {}

      if (hasVotesBatch) {
        const rawVotes = record.votes
        if (!rawVotes || typeof rawVotes !== 'object' || Array.isArray(rawVotes)) {
          return json({ error: 'votes 必须为对象' }, 400)
        }
        for (const [rawRoute, value] of Object.entries(rawVotes)) {
          const normalizedRoute = normalizeRoute(rawRoute)
          if (!normalizedRoute || !isVote(value)) {
            return json({ error: 'votes 包含无效项' }, 400)
          }
          normalizedVotes[normalizedRoute] = value
        }
      }

      if (hasReadBatch) {
        const rawReadStatuses = record.readStatuses
        if (!rawReadStatuses || typeof rawReadStatuses !== 'object' || Array.isArray(rawReadStatuses)) {
          return json({ error: 'readStatuses 必须为对象' }, 400)
        }
        for (const [rawRoute, value] of Object.entries(rawReadStatuses)) {
          const normalizedRoute = normalizeRoute(rawRoute)
          if (!normalizedRoute || !isReadStatus(value)) {
            return json({ error: 'readStatuses 包含无效项' }, 400)
          }
          normalizedReadStatuses[normalizedRoute] = value
        }
      }

      const routes = new Set<string>([
        ...Object.keys(normalizedVotes),
        ...Object.keys(normalizedReadStatuses),
      ])

      if (routes.size > 0) {
        const updatedAt = new Date().toISOString()
        await withTable(db, async () => {
          for (const route of routes) {
            const hasVote = Object.prototype.hasOwnProperty.call(normalizedVotes, route)
            const hasReadStatus = Object.prototype.hasOwnProperty.call(normalizedReadStatuses, route)
            await upsertPaperFields(
              db,
              route,
              {
                hasVote,
                vote: hasVote ? normalizedVotes[route] : null,
                hasReadStatus,
                readStatus: hasReadStatus ? normalizedReadStatuses[route] : null,
              },
              updatedAt,
            )
          }
        })
      }

      return json({ votes: normalizedVotes, readStatuses: normalizedReadStatuses })
    }

    const normalizedRoute = normalizeRoute(record.route)
    if (!normalizedRoute) return json({ error: '论文路径无效' }, 400)

    const hasVote = Object.prototype.hasOwnProperty.call(record, 'vote')
    const hasReadStatus = Object.prototype.hasOwnProperty.call(record, 'readStatus')
    if (!hasVote && !hasReadStatus) {
      return json({ error: '缺少 vote 或 readStatus' }, 400)
    }

    const vote = hasVote ? record.vote : null
    if (hasVote && vote !== null && !isVote(vote)) {
      return json({ error: 'vote 必须为 like、dislike 或 null' }, 400)
    }
    const readStatus = hasReadStatus ? record.readStatus : null
    if (hasReadStatus && readStatus !== null && !isReadStatus(readStatus)) {
      return json({ error: 'readStatus 必须为 ing、done 或 null' }, 400)
    }

    await withTable(db, async () => {
      await upsertPaperFields(
        db,
        normalizedRoute,
        {
          hasVote,
          vote: vote as PaperVote | null,
          hasReadStatus,
          readStatus: readStatus as PaperReadStatus | null,
        },
        new Date().toISOString(),
      )
    })

    return json({
      route: normalizedRoute,
      ...(hasVote ? { vote } : {}),
      ...(hasReadStatus ? { readStatus } : {}),
    })
  }

  if (request.method === 'DELETE') {
    if (request.headers.get('Origin') !== url.origin) return json({ error: '来源无效' }, 403)
    const field = url.searchParams.get('field')
    if (field !== null && field !== 'vote' && field !== 'readStatus') {
      return json({ error: 'field 参数无效' }, 400)
    }

    const rawRoutes = url.searchParams.getAll('route')
    const routes: string[] = []
    for (const rawRoute of rawRoutes) {
      const normalizedRoute = normalizeRoute(rawRoute)
      if (!normalizedRoute) return json({ error: '论文路径无效' }, 400)
      if (!routes.includes(normalizedRoute)) routes.push(normalizedRoute)
    }

    const updatedAt = new Date().toISOString()
    await withTable(db, async () => {
      if (field === null) {
        if (routes.length === 0) {
          await db.prepare('DELETE FROM paper_status').run()
        } else {
          for (const route of routes) {
            await db.prepare('DELETE FROM paper_status WHERE route = ?1').bind(route).run()
          }
        }
        return
      }

      const column = field === 'vote' ? 'vote' : 'read_status'
      if (routes.length === 0) {
        await db.prepare(`UPDATE paper_status SET ${column} = NULL, updated_at = ?1`).bind(updatedAt).run()
      } else {
        for (const route of routes) {
          await db.prepare(`UPDATE paper_status SET ${column} = NULL, updated_at = ?2 WHERE route = ?1`).bind(route, updatedAt).run()
        }
      }
      await db.prepare('DELETE FROM paper_status WHERE vote IS NULL AND read_status IS NULL').run()
    })

    return json({ ok: true })
  }

  return json({ error: '不支持的请求方法' }, 405)
}
