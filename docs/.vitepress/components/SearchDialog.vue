<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useData, useRoute, withBase } from 'vitepress'
import { data as pages } from '../data/tagged-pages.data'
import { contextFor, excerpt, newestFirst, queryTerms, searchContent, type ContentEntry, type SearchDocument } from '../content-catalog'
import { useSearchShortcut } from '../composables/useSearchShortcut'
import { hasHomeSearch, useVisualStyle } from '../theme/visual-styles'
import InterfaceIcon from './InterfaceIcon.vue'
import SearchMatch from './SearchMatch.vue'

type SearchScope = '' | 'papers' | 'research' | 'notes' | 'videos'

const scopes: { id: SearchScope; label: string }[] = [
  { id: '', label: '全部' },
  { id: 'papers', label: '论文精读' },
  { id: 'research', label: '每日调研' },
  { id: 'notes', label: '学习笔记' },
  { id: 'videos', label: '视频' },
]

const { frontmatter } = useData()
const style = useVisualStyle()
const showNavSearch = computed(() => frontmatter.value.layout !== 'home' || !hasHomeSearch(style.value))
const shortcutLabel = useSearchShortcut()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const query = ref('')
const scope = ref<SearchScope>('')
const documents = shallowRef<SearchDocument[]>([])
const loading = ref(false)
const failed = ref(false)
const limit = ref(12)

function matchesScope(page: ContentEntry, activeScope: SearchScope): boolean {
  if (!activeScope) return true
  if (activeScope === 'notes') return !['papers', 'research', 'videos'].includes(page.section)
  return page.section === activeScope
}

const scopedPages = computed(() => pages.filter(page => matchesScope(page, scope.value)))
const rawResults = computed(() => searchContent(pages, documents.value, query.value))
const results = computed(() => scope.value ? rawResults.value.filter(r => matchesScope(r.page, scope.value)) : rawResults.value)

const scopeCounts = computed(() => {
  const source = query.value.trim() ? rawResults.value.map(r => r.page) : pages
  return Object.fromEntries(scopes.map(s => [s.id, source.filter(p => matchesScope(p, s.id)).length])) as Record<SearchScope, number>
})

const hotTopics = computed(() => {
  const counts = new Map<string, number>()
  for (const page of scopedPages.value) {
    for (const tag of page.tags) counts.set(tag, (counts.get(tag) || 0) + 1)
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, 8)
})

const recentItems = computed(() => [...scopedPages.value].sort(newestFirst).slice(0, 4))

const matchPattern = computed(() => {
  const terms = [...new Set(queryTerms(query.value))].sort((a, b) => b.length - a.length)
  if (!terms.length) return null
  // Mirror the catalog's English alias, and treat every user-entered character literally.
  const patterns = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('智能体', '(?:智能体|\\bagents?\\b)'))
  return new RegExp('(' + patterns.join('|') + ')', 'iu')
})
const route = useRoute()
let loaded = false
let trigger: HTMLElement | null = null
let oldOverflow = ''
let opened = false

async function load() {
  if (loaded || loading.value) return
  loading.value = true
  failed.value = false
  try {
    documents.value = (await import('../data/search.data')).data
    loaded = true
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

function sizeToViewport() {
  const view = window.visualViewport
  if (!view || !dialog.value) return
  dialog.value.style.setProperty('--search-visible-height', view.height + 'px')
  dialog.value.style.setProperty('--search-visible-top', view.offsetTop + 'px')
}

function open(event?: Event) {
  if (opened || !dialog.value) return
  const opener = (event instanceof CustomEvent ? event.detail : event?.currentTarget) ?? document.activeElement
  trigger = opener instanceof HTMLElement ? opener : null
  oldOverflow = document.documentElement.style.overflow
  opened = true
  sizeToViewport()
  window.visualViewport?.addEventListener('resize', sizeToViewport)
  window.visualViewport?.addEventListener('scroll', sizeToViewport)
  dialog.value.showModal()
  document.documentElement.style.overflow = 'hidden'
  input.value?.focus({ preventScroll: true })
  void load()
}

function restore() {
  if (!opened || dialog.value?.open) return
  opened = false
  window.visualViewport?.removeEventListener('resize', sizeToViewport)
  window.visualViewport?.removeEventListener('scroll', sizeToViewport)
  document.documentElement.style.overflow = oldOverflow
  if (trigger?.isConnected) trigger.focus({ preventScroll: true })
}

function close() {
  dialog.value?.close()
  restore()
}

function shortcut(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open()
  }
}

function onDialogKeydown(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  const hits = [...dialog.value!.querySelectorAll<HTMLAnchorElement>('.search-hit > a, .recent-hit')]
  if (!hits.length || !input.value) return
  const targets = [input.value, ...hits]
  const index = targets.findIndex(target => target === document.activeElement)
  const next = targets[Math.max(0, Math.min(hits.length, index + (event.key === 'ArrowDown' ? 1 : -1)))]
  event.preventDefault()
  next.focus({ preventScroll: true })
  if (next !== input.value) next.scrollIntoView({ block: 'nearest' })
}

function openFirst(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  dialog.value?.querySelector<HTMLAnchorElement>('.search-hit > a, .recent-hit')?.click()
}

function setQuery(value: string) {
  query.value = value
  input.value?.focus({ preventScroll: true })
}
function openGraphFromSearch() {
  close()
  window.dispatchEvent(new Event('seagull-graph'))
}

watch([query, scope], () => { limit.value = 12 })
watch(() => route.path, close)
onMounted(() => {
  window.addEventListener('keydown', shortcut)
  window.addEventListener('seagull-search', open)
})
onUnmounted(() => {
  close()
  window.removeEventListener('keydown', shortcut)
  window.removeEventListener('seagull-search', open)
})
</script>

<template>
  <button v-if="showNavSearch" type="button" class="site-search-trigger" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k" aria-label="搜索全部内容" @click="open">
    <InterfaceIcon name="search" /><span>搜索</span><kbd class="ui-keycap">{{ shortcutLabel }}</kbd>
  </button>
  <dialog ref="dialog" class="search-dialog" aria-label="搜索全部内容" @cancel.prevent="close" @close="restore" @click="($event.target === dialog) && close()" @keydown="onDialogKeydown">
    <header class="search-field">
      <InterfaceIcon name="search" />
      <input ref="input" v-model="query" aria-label="搜索关键词" placeholder="搜索标题、主题、论文或正文…" type="search" enterkeyhint="search" autocomplete="off" @keydown.enter="openFirst">
      <button v-if="query" type="button" class="search-clear" aria-label="清空搜索" @click="setQuery('')"><span aria-hidden="true">×</span></button>
      <button type="button" class="search-close" aria-label="关闭搜索" @click="close"><kbd class="ui-keycap">Esc</kbd></button>
    </header>

    <div class="search-scopes" role="tablist" aria-label="搜索范围">
      <button
        v-for="item in scopes"
        :key="item.id || 'all'"
        type="button"
        role="tab"
        :aria-selected="scope === item.id"
        @click="scope = item.id"
      >
        <span>{{ item.label }}</span>
        <small>{{ scopeCounts[item.id] }}</small>
      </button>
    </div>

    <div class="search-body">
      <template v-if="query.trim()">
        <p class="search-status" role="status">
          {{ loading ? '正在加载全文…' : '找到 ' + results.length + ' 项内容' }}
          <span v-if="failed"> · 全文加载失败，<button type="button" @click="load">重试</button></span>
        </p>
        <article v-for="{ page, matches } in results.slice(0, limit)" :key="page.url" class="search-hit">
          <a :href="withBase(page.url)" @click="close">
            <span class="search-context">{{ contextFor(page) }}</span>
            <span class="search-hit-title"><strong><SearchMatch :text="page.title" :pattern="matchPattern" /></strong><kbd class="ui-keycap search-enter-hint" aria-hidden="true">↵</kbd></span>
            <p><SearchMatch :text="excerpt(page.description, query)" :pattern="matchPattern" /></p>
          </a>
          <div v-if="matches.some(m => m.anchor)" class="search-passages">
            <a v-for="match in matches.filter(m => m.anchor)" :key="match.anchor" :href="withBase(page.url) + '#' + encodeURIComponent(match.anchor)" @click="close">
              <span>↳ <SearchMatch :text="match.title" :pattern="matchPattern" /></span>
              <small><SearchMatch :text="excerpt(match.text, query)" :pattern="matchPattern" /></small>
            </a>
          </div>
        </article>
        <button v-if="results.length > limit" type="button" class="search-more" @click="limit += 12">再显示 12 项</button>
        <p v-if="!results.length && !loading" class="search-no-match">没有匹配的内容，试试更短的关键词或切换上方范围。</p>
      </template>

      <div v-else class="search-empty">
        <div v-if="hotTopics.length" class="search-block">
          <p class="search-empty-label">探索主题</p>
          <div class="search-suggestions">
            <button v-for="[term, count] in hotTopics" :key="term" type="button" @click="setQuery(term)">
              <i aria-hidden="true"></i>
              <span>{{ term }}</span>
              <small>{{ count }}</small>
            </button>
          </div>
        </div>

        <div v-if="recentItems.length" class="search-block">
          <p class="search-empty-label">最近更新</p>
          <div class="recent-list">
            <a v-for="item in recentItems" :key="item.url" class="recent-hit" :href="withBase(item.url)" @click="close">
              <span class="recent-copy">
                <strong>{{ item.title }}</strong>
                <small>{{ contextFor(item) }}</small>
              </span>
              <span class="recent-arrow" aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>
    </div>

    <footer class="search-shortcuts">
      <div class="shortcut-hints">
        <span><kbd class="ui-keycap">↑</kbd><kbd class="ui-keycap">↓</kbd> 选择</span>
        <span><kbd class="ui-keycap">↵</kbd> 打开</span>
        <span><kbd class="ui-keycap">Esc</kbd> 关闭</span>
      </div>
      <div class="shortcut-links">
        <a :href="withBase('/tags')" @click="close">全部内容 →</a>
        <button type="button" class="search-graph-link" @click="openGraphFromSearch"><InterfaceIcon name="graph" />知识星图 ↗</button>
      </div>
    </footer>
  </dialog>
</template>

<style scoped>
.site-search-trigger { display:inline-flex; align-items:center; justify-content:center; min-height:40px; font-size:13px; white-space:nowrap; }
.search-dialog {
  position:fixed; inset:clamp(24px,9vh,88px) 0 auto; margin:0 auto; width:min(700px,calc(100% - 32px)); max-width:100%;
  max-height:82dvh; padding:0; overflow:hidden; white-space:normal;
  border:1px solid var(--ui-edge); border-radius:var(--ui-radius-panel); color:var(--vp-c-text-1);
  background:var(--ui-dialog-glass);
  background-image:var(--ui-aero-sheen);
  -webkit-backdrop-filter:var(--ui-aero-dialog-blur); backdrop-filter:var(--ui-aero-dialog-blur);
  box-shadow:var(--ui-sheen), var(--ui-shadow);
}
.search-dialog[open] { display:flex; flex-direction:column; }
.search-dialog::backdrop { background:rgb(9 14 20 / .28); -webkit-backdrop-filter:blur(6px); backdrop-filter:blur(6px); }

.search-field { position:relative; flex:none; display:flex; align-items:center; gap:12px; padding:12px 14px 12px 20px; border-bottom:1px solid color-mix(in srgb, var(--ui-edge) 70%, transparent); color:var(--vp-c-brand-1); }
.search-field::after {
  content:''; position:absolute; left:20px; right:20px; bottom:-1px; height:1.5px; background:var(--vp-c-brand-1);
  transform:scaleX(0); transform-origin:center; pointer-events:none;
}
.search-field:focus-within::after { transform:scaleX(1); }
.search-field input { flex:1; min-width:0; height:40px; appearance:none; border:0; border-radius:0; background:transparent; color:var(--vp-c-text-1); font:inherit; font-size:16px; outline:0; }
.search-field input::placeholder { color:var(--vp-c-text-2); opacity:.82; }
.search-field input::-webkit-search-cancel-button { -webkit-appearance:none; }
.search-field button { display:grid; place-items:center; min-width:36px; min-height:36px; border-radius:8px; color:var(--vp-c-text-2); }
.search-clear { font-size:20px; line-height:1; }
.search-field button:hover { background:var(--ui-control-hover); color:var(--vp-c-text-1); }

.search-scopes {
  flex:none; display:flex; align-items:center; gap:6px; overflow-x:auto; scrollbar-width:none;
  padding:9px 18px; border-bottom:1px solid color-mix(in srgb, var(--ui-edge) 50%, transparent);
}
.search-scopes::-webkit-scrollbar { display:none; }
.search-scopes button {
  flex:none; display:inline-flex; align-items:center; gap:5px; min-height:30px; padding:3px 11px;
  border:1px solid transparent; border-radius:999px; background:transparent;
  color:var(--vp-c-text-2); font-size:12px; line-height:1.4;
}
.search-scopes button small { font-size:11px; opacity:.68; font-variant-numeric:tabular-nums; }
.search-scopes button:hover { color:var(--vp-c-text-1); background:var(--ui-control-hover); }
.search-scopes button[aria-selected='true'] {
  color:var(--vp-c-brand-1);
  background:color-mix(in srgb, var(--vp-c-brand-1) 14%, transparent);
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 36%, transparent);
  font-weight:600;
}

.search-body { min-height:0; overflow:auto; overscroll-behavior:contain; overflow-wrap:anywhere; padding:6px 14px 12px; }
.search-status { font-size:12px; color:var(--vp-c-text-2); margin:10px 8px 6px; }
.search-hit { border-bottom:1px solid color-mix(in srgb, var(--vp-c-divider) 55%, transparent); padding:4px 0 8px; }
.search-hit:last-of-type { border:0; }
.search-hit > a { display:block; padding:10px 12px; border-inline-start:2.5px solid transparent; border-radius:8px; text-decoration:none; color:var(--vp-c-text-1); }
.search-hit a:hover, .search-hit a:focus-visible { background:var(--ui-control-hover); }
.search-hit > a:is(:hover,:focus-visible) { border-inline-start-color:var(--vp-c-brand-1); }
.search-hit > a:focus-visible { background:var(--ui-control-active); outline-offset:-2px; }
.search-hit-title { display:flex; align-items:center; gap:10px; justify-content:space-between; }
.search-enter-hint { opacity:0; transform:translateX(-4px); flex:none; }
.search-hit > a:is(:hover,:focus-visible) .search-enter-hint { opacity:.9; transform:none; }
.search-context { display:block; color:var(--vp-c-brand-1); font-size:11px; line-height:1.5; letter-spacing:.02em; }
.search-hit strong { display:block; font-size:15px; line-height:1.55; font-weight:600; }
.search-hit p { margin:3px 0 0; font-size:13px; line-height:1.7; color:var(--vp-c-text-2); }
.search-hit :deep(mark) { padding:0 3px; border-radius:3px; background:color-mix(in srgb, var(--vp-c-brand-1) 22%, transparent); color:inherit; }
.search-passages { margin:3px 8px 0 18px; padding-left:10px; border-inline-start:1px solid var(--ui-edge); }
.search-passages a { display:block; padding:6px 8px; border-radius:6px; font-size:13px; color:var(--vp-c-brand-1); text-decoration:none; }
.search-passages small { display:block; margin-top:3px; font-size:12px; line-height:1.65; color:var(--vp-c-text-2); }

.search-empty { padding:12px 6px 8px; display:flex; flex-direction:column; gap:18px; }
.search-no-match { padding:24px 8px; margin:0; color:var(--vp-c-text-2); font-size:13px; text-align:center; }
.search-empty-label { margin:0 0 10px; font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:var(--vp-c-text-3); }
.search-suggestions { display:flex; flex-wrap:wrap; gap:8px; }
.search-suggestions button {
  display:inline-flex; align-items:center; gap:6px; min-height:32px; padding:4px 12px;
  color:var(--vp-c-text-1);
  background:var(--ui-control-bg);
  border:1px solid var(--ui-edge);
  border-radius:var(--ui-radius-pill); font-size:12.5px; line-height:1.4;
  box-shadow:var(--ui-sheen);
}
.search-suggestions button i { width:5px; height:5px; border-radius:50%; background:var(--vp-c-brand-1); opacity:.8; }
.search-suggestions button small { font-size:11px; color:var(--vp-c-text-3); font-variant-numeric:tabular-nums; }
.search-suggestions button:is(:hover,:focus-visible) {
  background:color-mix(in srgb, var(--vp-c-brand-1) 14%, transparent);
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 52%, transparent);
  color:var(--vp-c-text-1);
}
.search-suggestions button:is(:hover,:focus-visible) i { opacity:1; }

.recent-list { display:grid; gap:2px; }
.recent-hit {
  display:flex; align-items:center; justify-content:space-between; gap:12px;
  padding:9px 10px; border-radius:8px; text-decoration:none; color:var(--vp-c-text-1);
}
.recent-hit:is(:hover,:focus-visible) { background:var(--ui-control-hover); }
.recent-copy { min-width:0; display:flex; flex-direction:column; gap:2px; }
.recent-copy strong { font-size:14px; font-weight:550; line-height:1.45; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.recent-copy small { font-size:11.5px; color:var(--vp-c-text-2); }
.recent-arrow { flex:none; font-size:13px; color:var(--vp-c-brand-1); opacity:.65; }
.recent-hit:is(:hover,:focus-visible) .recent-arrow { opacity:1; transform:translate(1.5px,-1.5px); }

.search-status button, .search-more { color:var(--vp-c-brand-1); }
.search-more { display:block; margin:10px auto; padding:8px 16px; border-radius:999px; font-size:13px; }
.search-more:hover { background:var(--ui-control-hover); }

.search-shortcuts {
  flex:none; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px 16px;
  padding:10px 18px; border-top:1px solid color-mix(in srgb, var(--ui-edge) 58%, transparent);
  background:color-mix(in srgb, var(--vp-c-bg-alt) 26%, transparent);
  color:var(--vp-c-text-2); font-size:11.5px;
}
.shortcut-hints, .shortcut-links { display:flex; flex-wrap:wrap; align-items:center; gap:12px; }
.shortcut-hints span { display:inline-flex; align-items:center; gap:4px; }
.shortcut-links a, .search-graph-link {
  display:inline-flex; align-items:center; gap:5px; color:var(--vp-c-brand-1);
  text-decoration:none; font-size:12px; font-weight:500; padding:3px 6px; border-radius:6px;
}
.shortcut-links a:hover, .search-graph-link:hover { background:var(--ui-control-hover); }

@media (prefers-reduced-motion:no-preference) {
  .search-field::after { transition:transform 260ms var(--ui-ease-out); }
  .search-hit > a, .recent-hit, .search-scopes button { transition:background-color 150ms var(--ui-ease-out), border-color 160ms var(--ui-ease-out), color 150ms var(--ui-ease-out); }
  .search-enter-hint, .recent-arrow { transition:opacity 160ms var(--ui-ease-out), transform 180ms var(--ui-ease-out); }
  .search-suggestions button, .search-field button { transition:background-color 150ms var(--ui-ease-out), border-color 150ms var(--ui-ease-out), transform 180ms var(--ui-ease-spring); }
  .search-suggestions button:hover { transform:translateY(-1px); }
}
@media (max-width:639px) {
  .search-dialog { inset:calc(var(--search-visible-top,0px) + 10px) 10px auto; width:auto; max-height:calc(var(--search-visible-height,100dvh) - 20px); border-radius:14px; }
  .search-field { padding:8px 10px 8px 14px; }
  .search-scopes { padding:8px 12px; }
  .shortcut-hints { display:none; }
}
</style>
