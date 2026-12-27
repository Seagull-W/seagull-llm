const createTableSql = `CREATE TABLE IF NOT EXISTS research_featured (
  route TEXT PRIMARY KEY,
  featured INTEGER NOT NULL CHECK (featured IN (0, 1)),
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
  if (!normalized.startsWith('/research/')) return null
  if (normalized.length <= '/research/'.length || normalized.length > maxRouteLength) return null
  if (/[\u0000-\u001f\u007f]/.test(normalized)) return null
  return normalized
}

function isMissingTableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /no such table:\s*research_featured/i.test(message)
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

export async function researchFeatured(request: Request, db: D1Database | undefined): Promise<Response> {
  if (!db) return json({ error: '数据库尚未配置' }, 503)

  const url = new URL(request.url)

  if (request.method === 'GET') {
    const overrides = await withTable(db, async () => {
      const { results } = await db
        .prepare('SELECT route, featured FROM research_featured')
        .all<{ route: string; featured: number }>()
      const map: Record<string, boolean> = {}
      for (const row of results) {
        const route = normalizeRoute(row.route)
        if (route && (row.featured === 0 || row.featured === 1)) {
          map[route] = row.featured === 1
        }
      }
      return map
    })
    return json({ overrides })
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

    if (Object.prototype.hasOwnProperty.call(payload, 'overrides')) {
      const rawOverrides = (payload as { overrides?: unknown }).overrides
      if (!rawOverrides || typeof rawOverrides !== 'object' || Array.isArray(rawOverrides)) {
        return json({ error: 'overrides 必须为对象' }, 400)
      }
      const normalizedMap: Record<string, boolean> = {}
      for (const [rawRoute, value] of Object.entries(rawOverrides)) {
        const normalizedRoute = normalizeRoute(rawRoute)
        if (!normalizedRoute || typeof value !== 'boolean') {
          return json({ error: 'overrides 包含无效项' }, 400)
        }
        normalizedMap[normalizedRoute] = value
      }
      const entries = Object.entries(normalizedMap)
      if (entries.length > 0) {
        const updatedAt = new Date().toISOString()
        await withTable(db, async () => {
          for (const [normalizedRoute, value] of entries) {
            await db
              .prepare(
                'INSERT INTO research_featured(route, featured, updated_at) VALUES(?1, ?2, ?3) ON CONFLICT(route) DO UPDATE SET featured = excluded.featured, updated_at = excluded.updated_at',
              )
              .bind(normalizedRoute, value ? 1 : 0, updatedAt)
              .run()
          }
        })
      }
      return json({ overrides: normalizedMap })
    }

    const { route, featured } = payload as { route?: unknown; featured?: unknown }
    const normalizedRoute = normalizeRoute(route)
    if (!normalizedRoute) return json({ error: '调研路径无效' }, 400)
    if (featured !== null && typeof featured !== 'boolean') {
      return json({ error: 'featured 必须为布尔值或 null' }, 400)
    }

    await withTable(db, async () => {
      if (featured === null) {
        await db.prepare('DELETE FROM research_featured WHERE route = ?1').bind(normalizedRoute).run()
      } else {
        await db
          .prepare(
            'INSERT INTO research_featured(route, featured, updated_at) VALUES(?1, ?2, ?3) ON CONFLICT(route) DO UPDATE SET featured = excluded.featured, updated_at = excluded.updated_at',
          )
          .bind(normalizedRoute, featured ? 1 : 0, new Date().toISOString())
          .run()
      }
    })
    return json({ route: normalizedRoute, featured })
  }

  if (request.method === 'DELETE') {
    if (request.headers.get('Origin') !== url.origin) return json({ error: '来源无效' }, 403)
    const routeParam = url.searchParams.get('route')
    if (routeParam !== null) {
      const normalizedRoute = normalizeRoute(routeParam)
      if (!normalizedRoute) return json({ error: '调研路径无效' }, 400)
      await withTable(db, async () => {
        await db.prepare('DELETE FROM research_featured WHERE route = ?1').bind(normalizedRoute).run()
      })
    } else {
      await withTable(db, async () => {
        await db.prepare('DELETE FROM research_featured').run()
      })
    }
    return json({ ok: true })
  }

  return json({ error: '不支持的请求方法' }, 405)
}
