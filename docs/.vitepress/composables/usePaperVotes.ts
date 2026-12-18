import { onMounted, readonly, ref } from 'vue'
import { normalizeContentPath } from '../public-content'

export type PaperVote = 'like' | 'dislike'
export type PaperVoteMap = Record<string, PaperVote>
export type PaperReadStatus = 'ing' | 'done'
export type PaperReadStatusMap = Record<string, PaperReadStatus>

export const paperVotesStorageKey = 'seagull-paper-votes-v1'
export const paperReadStatusStorageKey = 'seagull-paper-read-status-v1'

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
let initialized = false
let storageListenerBound = false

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

export function usePaperVotes() {
  onMounted(() => {
    if (!initialized) {
      syncFromStorage()
      syncReadStatusesFromStorage()
      initialized = true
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
    const next = togglePaperVote(votes.value, link, target)
    votes.value = next
    persist(next)
  }

  function resetVotes(links?: readonly string[]) {
    if (!links) {
      votes.value = {}
      persist({})
      return
    }
    const next: PaperVoteMap = { ...votes.value }
    for (const link of links) {
      delete next[normalizePaperVoteKey(link)]
    }
    votes.value = next
    persist(next)
  }

  function getReadStatus(link: string): PaperReadStatus | undefined {
    return readStatuses.value[normalizePaperVoteKey(link)]
  }

  function cycleReadStatus(link: string) {
    const next = cyclePaperReadStatus(readStatuses.value, link)
    readStatuses.value = next
    persistReadStatuses(next)
  }

  function resetReadStatuses(links?: readonly string[]) {
    if (!links) {
      readStatuses.value = {}
      persistReadStatuses({})
      return
    }
    const next: PaperReadStatusMap = { ...readStatuses.value }
    for (const link of links) {
      delete next[normalizePaperVoteKey(link)]
    }
    readStatuses.value = next
    persistReadStatuses(next)
  }

  function sortItems<T>(items: readonly T[], getLink: (item: T) => string): T[] {
    return sortByPaperVotes(items, getLink, votes.value)
  }

  return {
    votes: readonly(votes),
    readStatuses: readonly(readStatuses),
    getVote,
    setVote,
    resetVotes,
    getReadStatus,
    cycleReadStatus,
    resetReadStatuses,
    sortItems,
  }
}
