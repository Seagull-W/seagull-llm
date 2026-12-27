import { onMounted, readonly, ref } from 'vue'
import { normalizeContentPath } from '../public-content'

export type ResearchFeaturedOverrideMap = Record<string, boolean>

export const researchFeaturedStorageKey = 'seagull-research-featured-v1'
export const researchFeaturedMigratedKey = 'seagull-research-featured-migrated-v1'
export const researchFeaturedApiPath = '/api/research/featured'

export function normalizeResearchFeaturedKey(link: string): string {
  return normalizeContentPath(link)
}

export function parseResearchFeaturedOverrides(raw: string | null): ResearchFeaturedOverrideMap {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: ResearchFeaturedOverrideMap = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'boolean') {
        const normalized = normalizeResearchFeaturedKey(key)
        if (normalized) result[normalized] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export function resolveResearchFeatured(
  overrides: ResearchFeaturedOverrideMap,
  link: string,
  defaultFeatured = false,
): boolean {
  const key = normalizeResearchFeaturedKey(link)
  if (Object.prototype.hasOwnProperty.call(overrides, key)) {
    return overrides[key]
  }
  return Boolean(defaultFeatured)
}

export function setResearchFeatured(
  overrides: ResearchFeaturedOverrideMap,
  link: string,
  value: boolean,
  defaultFeatured = false,
): ResearchFeaturedOverrideMap {
  const key = normalizeResearchFeaturedKey(link)
  const next: ResearchFeaturedOverrideMap = { ...overrides }
  const normalizedValue = Boolean(value)
  if (normalizedValue === Boolean(defaultFeatured)) {
    delete next[key]
  } else {
    next[key] = normalizedValue
  }
  return next
}

export function toggleResearchFeatured(
  overrides: ResearchFeaturedOverrideMap,
  link: string,
  defaultFeatured = false,
): ResearchFeaturedOverrideMap {
  return setResearchFeatured(
    overrides,
    link,
    !resolveResearchFeatured(overrides, link, defaultFeatured),
    defaultFeatured,
  )
}

export function hasResearchFeaturedOverride(
  overrides: ResearchFeaturedOverrideMap,
  link: string,
  defaultFeatured = false,
): boolean {
  return resolveResearchFeatured(overrides, link, defaultFeatured) !== Boolean(defaultFeatured)
}

export function shouldMigrateLocalOverrides(
  remote: ResearchFeaturedOverrideMap,
  local: ResearchFeaturedOverrideMap,
  migrated: boolean,
): boolean {
  return !migrated && Object.keys(remote).length === 0 && Object.keys(local).length > 0
}

const overrides = ref<ResearchFeaturedOverrideMap>({})
const syncError = ref('')
const persistenceMode = ref<'cloud' | 'local'>('cloud')
let initialized = false
let storageListenerBound = false
let writeSeq = 0

function syncFromStorage() {
  try {
    overrides.value = parseResearchFeaturedOverrides(window.localStorage.getItem(researchFeaturedStorageKey))
  } catch {
    /* Storage may be unavailable. */
  }
}

function persist(next: ResearchFeaturedOverrideMap) {
  try {
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(researchFeaturedStorageKey)
    } else {
      window.localStorage.setItem(researchFeaturedStorageKey, JSON.stringify(next))
    }
  } catch {
    /* In-memory state still works when storage fails. */
  }
}

function isMigratedLocally(): boolean {
  try {
    return window.localStorage.getItem(researchFeaturedMigratedKey) === '1'
  } catch {
    return false
  }
}

function markMigratedLocally() {
  try {
    window.localStorage.setItem(researchFeaturedMigratedKey, '1')
  } catch {
    /* Storage may be unavailable. */
  }
}

async function fetchRemoteOverrides() {
  if (typeof fetch !== 'function') return
  const seqAtStart = writeSeq
  try {
    const response = await fetch(researchFeaturedApiPath, {
      method: 'GET',
      cache: 'no-store',
    })
    if (response.status === 404 || response.status === 503) {
      persistenceMode.value = 'local'
      return
    }
    if (!response.ok) {
      syncError.value = '云端精选状态读取失败，当前显示本地缓存'
      return
    }
    const payload = await response.json() as { overrides?: unknown }
    persistenceMode.value = 'cloud'
    syncError.value = ''
    if (seqAtStart !== writeSeq) return
    const remote = parseResearchFeaturedOverrides(
      payload && typeof payload === 'object' ? JSON.stringify(payload.overrides ?? {}) : null,
    )
    if (shouldMigrateLocalOverrides(remote, overrides.value, isMigratedLocally())) {
      const localSnapshot = { ...overrides.value }
      try {
        const migrateResponse = await fetch(researchFeaturedApiPath, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ overrides: localSnapshot }),
        })
        if (migrateResponse.status === 404 || migrateResponse.status === 503) {
          persistenceMode.value = 'local'
          return
        }
        if (migrateResponse.ok) {
          markMigratedLocally()
          syncError.value = ''
        } else {
          syncError.value = '本地精选状态迁移到云端失败，将在下次刷新重试'
        }
      } catch {
        syncError.value = '本地精选状态迁移到云端失败，将在下次刷新重试'
      }
      return
    }
    overrides.value = remote
    persist(remote)
    if (Object.keys(remote).length > 0) {
      markMigratedLocally()
    }
  } catch {
    syncError.value = '云端精选状态读取失败，当前显示本地缓存'
  }
}

function applyOptimisticWrite(
  next: ResearchFeaturedOverrideMap,
  request: () => Promise<Response>,
) {
  const prev = overrides.value
  const seq = ++writeSeq
  overrides.value = next
  persist(next)
  syncError.value = ''

  if (typeof fetch !== 'function' || persistenceMode.value === 'local') return

  void (async () => {
    try {
      const response = await request()
      if (response.status === 404 || response.status === 503) {
        persistenceMode.value = 'local'
        return
      }
      if (response.ok) {
        markMigratedLocally()
        return
      }
      if (seq === writeSeq) {
        overrides.value = prev
        persist(prev)
        syncError.value = '云端保存失败，请稍后重试'
      }
    } catch {
      if (seq === writeSeq) {
        overrides.value = prev
        persist(prev)
        syncError.value = '云端保存失败，请稍后重试'
      }
    }
  })()
}

export function useResearchFeatured() {
  onMounted(() => {
    if (!initialized) {
      syncFromStorage()
      initialized = true
      void fetchRemoteOverrides()
    }
    if (!storageListenerBound && typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === researchFeaturedStorageKey || event.key === null) {
          syncFromStorage()
        }
      })
      storageListenerBound = true
    }
  })

  function isFeatured(link: string, defaultFeatured = false): boolean {
    return resolveResearchFeatured(overrides.value, link, defaultFeatured)
  }

  function setFeatured(link: string, value: boolean, defaultFeatured = false) {
    const key = normalizeResearchFeaturedKey(link)
    const next = setResearchFeatured(overrides.value, link, value, defaultFeatured)
    const featured = Object.prototype.hasOwnProperty.call(next, key) ? next[key] : null
    applyOptimisticWrite(next, () =>
      fetch(researchFeaturedApiPath, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ route: key, featured }),
      }),
    )
  }

  function toggleFeatured(link: string, defaultFeatured = false) {
    const key = normalizeResearchFeaturedKey(link)
    const next = toggleResearchFeatured(overrides.value, link, defaultFeatured)
    const featured = Object.prototype.hasOwnProperty.call(next, key) ? next[key] : null
    applyOptimisticWrite(next, () =>
      fetch(researchFeaturedApiPath, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ route: key, featured }),
      }),
    )
  }

  function hasOverride(link: string, defaultFeatured = false): boolean {
    return hasResearchFeaturedOverride(overrides.value, link, defaultFeatured)
  }

  function resetFeatured(links?: readonly string[]) {
    if (!links) {
      applyOptimisticWrite({}, () =>
        fetch(researchFeaturedApiPath, { method: 'DELETE' }),
      )
      return
    }
    const keys = [...new Set(links.map(normalizeResearchFeaturedKey).filter(Boolean))]
    const next: ResearchFeaturedOverrideMap = { ...overrides.value }
    for (const key of keys) {
      delete next[key]
    }
    applyOptimisticWrite(next, async () => {
      for (const key of keys) {
        const res = await fetch(`${researchFeaturedApiPath}?route=${encodeURIComponent(key)}`, {
          method: 'DELETE',
        })
        if (!res.ok) return res
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    })
  }

  return {
    overrides: readonly(overrides),
    syncError: readonly(syncError),
    persistenceMode: readonly(persistenceMode),
    isFeatured,
    setFeatured,
    toggleFeatured,
    hasOverride,
    resetFeatured,
  }
}
