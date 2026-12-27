import { onMounted, readonly, ref } from 'vue'
import { normalizeContentPath } from '../public-content'

export type PaperVote = 'like' | 'dislike'
export type PaperVoteMap = Record<string, PaperVote>
export type PaperReadStatus = 'ing' | 'done'
export type PaperReadStatusMap = Record<string, PaperReadStatus>

export const paperVotesStorageKey = 'seagull-paper-votes-v1'
export const paperReadStatusStorageKey = 'seagull-paper-read-status-v1'
export const paperStatusMigratedKey = 'seagull-paper-status-migrated-v1'
export const paperStatusApiPath = '/api/papers/status'

export function normalizePaperVoteKey(link: string): string {
  return normalizeContentPath(link)
}

export function parsePaperVotes(raw: string | null): PaperVoteMap {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: PaperVoteMap = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (value === 'like' || value === 'dislike') {
        const normalized = normalizePaperVoteKey(key)
        if (normalized) result[normalized] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export function togglePaperVote(votes: PaperVoteMap, link: string, target: PaperVote): PaperVoteMap {
  const key = normalizePaperVoteKey(link)
  const next: PaperVoteMap = { ...votes }
  if (next[key] === target) {
    delete next[key]
  } else {
    next[key] = target
  }
  return next
}

export function parsePaperReadStatuses(raw: string | null): PaperReadStatusMap {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: PaperReadStatusMap = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (value === 'ing' || value === 'done') {
        const normalized = normalizePaperVoteKey(key)
        if (normalized) result[normalized] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export function cyclePaperReadStatus(statuses: PaperReadStatusMap, link: string): PaperReadStatusMap {
  const key = normalizePaperVoteKey(link)
  const next: PaperReadStatusMap = { ...statuses }
  const current = next[key]
  if (!current) {
    next[key] = 'ing'
  } else if (current === 'ing') {
    next[key] = 'done'
  } else {
    delete next[key]
  }
  return next
}

export function shouldMigrateLocalPaperStatus(
  remoteVotes: PaperVoteMap,
  remoteReadStatuses: PaperReadStatusMap,
  localVotes: PaperVoteMap,
  localReadStatuses: PaperReadStatusMap,
  migrated: boolean,
): boolean {
  return (
    !migrated &&
    Object.keys(remoteVotes).length === 0 &&
    Object.keys(remoteReadStatuses).length === 0 &&
    (Object.keys(localVotes).length > 0 || Object.keys(localReadStatuses).length > 0)
  )
}

export function votePriority(vote: PaperVote | undefined): number {
  if (vote === 'like') return 0
  if (vote === 'dislike') return 2
  return 1
}

export function sortByPaperVotes<T>(
  items: readonly T[],
  getLink: (item: T) => string,
  votes: PaperVoteMap,
): T[] {
  return items
    .map((item, index) => ({
      item,
      index,
      priority: votePriority(votes[normalizePaperVoteKey(getLink(item))]),
    }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map(entry => entry.item)
}

const votes = ref<PaperVoteMap>({})
const readStatuses = ref<PaperReadStatusMap>({})
const syncError = ref('')
const persistenceMode = ref<'cloud' | 'local'>('cloud')
let initialized = false
let storageListenerBound = false
let writeSeq = 0

function syncFromStorage() {
  try {
    votes.value = parsePaperVotes(window.localStorage.getItem(paperVotesStorageKey))
  } catch {
    /* Storage may be unavailable. */
  }
}

function syncReadStatusesFromStorage() {
  try {
    readStatuses.value = parsePaperReadStatuses(window.localStorage.getItem(paperReadStatusStorageKey))
  } catch {
    /* Storage may be unavailable. */
  }
}

function persist(next: PaperVoteMap) {
  try {
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(paperVotesStorageKey)
    } else {
      window.localStorage.setItem(paperVotesStorageKey, JSON.stringify(next))
    }
  } catch {
    /* In-memory state still works when storage fails. */
  }
}

function persistReadStatuses(next: PaperReadStatusMap) {
  try {
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(paperReadStatusStorageKey)
    } else {
      window.localStorage.setItem(paperReadStatusStorageKey, JSON.stringify(next))
    }
  } catch {
    /* In-memory state still works when storage fails. */
  }
}

function isMigratedLocally(): boolean {
  try {
    return window.localStorage.getItem(paperStatusMigratedKey) === '1'
  } catch {
    return false
  }
}

function markMigratedLocally() {
  try {
    window.localStorage.setItem(paperStatusMigratedKey, '1')
  } catch {
    /* Storage may be unavailable. */
  }
}

async function fetchRemotePaperStatus() {
  if (typeof fetch !== 'function') return
  const seqAtStart = writeSeq
  try {
    const response = await fetch(paperStatusApiPath, {
      method: 'GET',
      cache: 'no-store',
    })
    if (response.status === 404 || response.status === 503) {
      persistenceMode.value = 'local'
      return
    }
    if (!response.ok) {
      syncError.value = '云端论文状态读取失败，当前显示本地缓存'
      return
    }
    const payload = await response.json() as { votes?: unknown; readStatuses?: unknown }
    persistenceMode.value = 'cloud'
    syncError.value = ''
    if (seqAtStart !== writeSeq) return

    const remoteVotes = parsePaperVotes(
      payload && typeof payload === 'object' ? JSON.stringify(payload.votes ?? {}) : null,
    )
    const remoteReadStatuses = parsePaperReadStatuses(
      payload && typeof payload === 'object' ? JSON.stringify(payload.readStatuses ?? {}) : null,
    )

    if (shouldMigrateLocalPaperStatus(remoteVotes, remoteReadStatuses, votes.value, readStatuses.value, isMigratedLocally())) {
      const localVotes = { ...votes.value }
      const localReadStatuses = { ...readStatuses.value }
      try {
        const migrateResponse = await fetch(paperStatusApiPath, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ votes: localVotes, readStatuses: localReadStatuses }),
        })
        if (migrateResponse.status === 404 || migrateResponse.status === 503) {
          persistenceMode.value = 'local'
          return
        }
        if (migrateResponse.ok) {
          markMigratedLocally()
          syncError.value = ''
        } else {
          syncError.value = '本地论文状态迁移到云端失败，将在下次刷新重试'
        }
      } catch {
        syncError.value = '本地论文状态迁移到云端失败，将在下次刷新重试'
      }
      return
    }

    votes.value = remoteVotes
    readStatuses.value = remoteReadStatuses
    persist(remoteVotes)
    persistReadStatuses(remoteReadStatuses)
    if (Object.keys(remoteVotes).length > 0 || Object.keys(remoteReadStatuses).length > 0) {
      markMigratedLocally()
    }
  } catch {
    syncError.value = '云端论文状态读取失败，当前显示本地缓存'
  }
}

function applyOptimisticWrite(
  nextVotes: PaperVoteMap,
  nextReadStatuses: PaperReadStatusMap,
  request: () => Promise<Response>,
) {
  const prevVotes = votes.value
  const prevReadStatuses = readStatuses.value
  const seq = ++writeSeq
  votes.value = nextVotes
  readStatuses.value = nextReadStatuses
  persist(nextVotes)
  persistReadStatuses(nextReadStatuses)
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
        votes.value = prevVotes
        readStatuses.value = prevReadStatuses
        persist(prevVotes)
        persistReadStatuses(prevReadStatuses)
        syncError.value = '云端保存失败，请稍后重试'
      }
    } catch {
      if (seq === writeSeq) {
        votes.value = prevVotes
        readStatuses.value = prevReadStatuses
        persist(prevVotes)
        persistReadStatuses(prevReadStatuses)
        syncError.value = '云端保存失败，请稍后重试'
      }
    }
  })()
}

function buildDeleteUrl(field: 'vote' | 'readStatus', links?: readonly string[]): string {
  const params = new URLSearchParams({ field })
  if (links) {
    for (const key of new Set(links.map(normalizePaperVoteKey).filter(Boolean))) {
      params.append('route', key)
    }
  }
  return `${paperStatusApiPath}?${params.toString()}`
}

export function usePaperVotes() {
  onMounted(() => {
    if (!initialized) {
      syncFromStorage()
      syncReadStatusesFromStorage()
      initialized = true
      void fetchRemotePaperStatus()
    }
    if (!storageListenerBound && typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === paperVotesStorageKey || event.key === null) {
          syncFromStorage()
        }
        if (event.key === paperReadStatusStorageKey || event.key === null) {
          syncReadStatusesFromStorage()
        }
      })
      storageListenerBound = true
    }
  })

  function getVote(link: string): PaperVote | undefined {
    return votes.value[normalizePaperVoteKey(link)]
  }

  function setVote(link: string, target: PaperVote) {
    const key = normalizePaperVoteKey(link)
    const next = togglePaperVote(votes.value, link, target)
    const vote = Object.prototype.hasOwnProperty.call(next, key) ? next[key] : null
    applyOptimisticWrite(next, readStatuses.value, () =>
      fetch(paperStatusApiPath, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ route: key, vote }),
      }),
    )
  }

  function resetVotes(links?: readonly string[]) {
    if (!links) {
      applyOptimisticWrite({}, readStatuses.value, () =>
        fetch(buildDeleteUrl('vote'), { method: 'DELETE' }),
      )
      return
    }
    const next: PaperVoteMap = { ...votes.value }
    for (const link of links) {
      delete next[normalizePaperVoteKey(link)]
    }
    applyOptimisticWrite(next, readStatuses.value, () =>
      fetch(buildDeleteUrl('vote', links), { method: 'DELETE' }),
    )
  }

  function getReadStatus(link: string): PaperReadStatus | undefined {
    return readStatuses.value[normalizePaperVoteKey(link)]
  }

  function cycleReadStatus(link: string) {
    const key = normalizePaperVoteKey(link)
    const next = cyclePaperReadStatus(readStatuses.value, link)
    const readStatus = Object.prototype.hasOwnProperty.call(next, key) ? next[key] : null
    applyOptimisticWrite(votes.value, next, () =>
      fetch(paperStatusApiPath, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ route: key, readStatus }),
      }),
    )
  }

  function resetReadStatuses(links?: readonly string[]) {
    if (!links) {
      applyOptimisticWrite(votes.value, {}, () =>
        fetch(buildDeleteUrl('readStatus'), { method: 'DELETE' }),
      )
      return
    }
    const next: PaperReadStatusMap = { ...readStatuses.value }
    for (const link of links) {
      delete next[normalizePaperVoteKey(link)]
    }
    applyOptimisticWrite(votes.value, next, () =>
      fetch(buildDeleteUrl('readStatus', links), { method: 'DELETE' }),
    )
  }

  function sortItems<T>(items: readonly T[], getLink: (item: T) => string): T[] {
    return sortByPaperVotes(items, getLink, votes.value)
  }

  return {
    votes: readonly(votes),
    readStatuses: readonly(readStatuses),
    syncError: readonly(syncError),
    persistenceMode: readonly(persistenceMode),
    getVote,
    setVote,
    resetVotes,
    getReadStatus,
    cycleReadStatus,
    resetReadStatuses,
    sortItems,
  }
}
