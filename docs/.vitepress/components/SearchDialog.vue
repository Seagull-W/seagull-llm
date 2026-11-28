<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useData, useRoute, withBase } from 'vitepress'
import { data as pages } from '../data/tagged-pages.data'
import { contextFor, excerpt, queryTerms, searchContent, type SearchDocument } from '../content-catalog'
import { useSearchShortcut } from '../composables/useSearchShortcut'
import { hasHomeSearch, useVisualStyle } from '../theme/visual-styles'
import InterfaceIcon from './InterfaceIcon.vue'
import SearchMatch from './SearchMatch.vue'

const { frontmatter } = useData()
const style = useVisualStyle()
const showNavSearch = computed(() => frontmatter.value.layout !== 'home' || !hasHomeSearch(style.value))
const shortcutLabel = useSearchShortcut()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const query = ref('')
const documents = shallowRef<SearchDocument[]>([])
const loading = ref(false)
const failed = ref(false)
const limit = ref(12)
const results = computed(() => searchContent(pages, documents.value, query.value))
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
  const hits = [...dialog.value!.querySelectorAll<HTMLAnchorElement>('.search-hit > a')]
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
  dialog.value?.querySelector<HTMLAnchorElement>('.search-hit > a')?.click()
}

function setQuery(value: string) {
  query.value = value
  input.value?.focus({ preventScroll: true })
}
function openGraphFromSearch() {
  close()
  window.dispatchEvent(new Event('seagull-graph'))
}

watch(query, () => { limit.value = 12 })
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
      <input ref="input" v-model="query" aria-label="搜索关键词" placeholder="搜索标题、主题或正文…" type="search" enterkeyhint="search" autocomplete="off" @keydown.enter="openFirst">
      <button v-if="query" type="button" class="search-clear" aria-label="清空搜索" @click="setQuery('')"><span aria-hidden="true">×</span></button>
      <button type="button" class="search-close" aria-label="关闭搜索" @click="close"><kbd class="ui-keycap">Esc</kbd></button>
    </header>
    <div class="search-body">
      <template v-if="query.trim()">
        <p class="search-status" role="status">{{ loading ? '正在加载全文…' : '找到 ' + results.length + ' 项内容' }}<span v-if="failed"> · 全文加载失败，<button @click="load">重试</button></span></p>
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
        <p v-if="!results.length && !loading" class="search-empty">没有匹配的内容，试试更短的关键词。</p>
      </template>
      <div v-else class="search-empty">
        <p class="search-empty-label">探索主题</p>
        <div class="search-suggestions"><button v-for="term in ['强化学习', '智能体', '奖励建模', 'Linux']" :key="term" type="button" @click="setQuery(term)"><i aria-hidden="true"></i>{{ term }}</button></div>
        <div class="search-quick-links">
          <a :href="withBase('/tags')" @click="close">按栏目和主题浏览全部内容 <span aria-hidden="true">→</span></a>
          <button type="button" class="search-graph-link" @click="openGraphFromSearch"><InterfaceIcon name="graph" />打开全屏知识星图 <span aria-hidden="true">↗</span></button>
        </div>
      </div>
    </div>
    <footer class="search-shortcuts"><span><kbd class="ui-keycap">↑</kbd><kbd class="ui-keycap">↓</kbd> 选择文章</span><span><kbd class="ui-keycap">Enter</kbd> 打开</span><span><kbd class="ui-keycap">Esc</kbd> 关闭</span></footer>
  </dialog>
</template>

<style scoped>
.site-search-trigger { display:inline-flex; align-items:center; justify-content:center; min-height:40px; font-size:13px; white-space:nowrap; }
.search-dialog {
  position:fixed; inset:clamp(28px,10vh,100px) 0 auto; margin:0 auto; width:min(680px,calc(100% - 40px)); max-width:100%;
  max-height:80dvh; padding:0; overflow:hidden; white-space:normal;
  border:1px solid var(--ui-edge); border-radius:var(--ui-radius-panel); color:var(--vp-c-text-1);
  background:var(--ui-surface-glass); -webkit-backdrop-filter:blur(20px) saturate(1.2); backdrop-filter:blur(20px) saturate(1.2);
  box-shadow:var(--ui-sheen), var(--ui-shadow);
}
.search-dialog[open] { display:flex; flex-direction:column; }
.search-dialog::backdrop { background:rgb(11 22 30 / .46); -webkit-backdrop-filter:blur(10px); backdrop-filter:blur(10px); }
.search-field { position:relative; flex:none; display:flex; align-items:center; gap:10px; padding:10px 14px 10px 20px; border-bottom:1px solid var(--ui-edge); color:var(--vp-c-brand-1); }
.search-field::after {
  content:''; position:absolute; left:0; right:0; bottom:-1px; height:2px; background:var(--vp-c-brand-1);
  transform:scaleX(0); transform-origin:center; pointer-events:none;
}
.search-field:focus-within::after { transform:scaleX(1); }
.search-field input { flex:1; min-width:0; height:42px; appearance:none; border:0; border-radius:0; background:transparent; color:var(--vp-c-text-1); font:inherit; font-size:16px; outline:0; }
.search-field input::placeholder { color:var(--vp-c-text-2); }
.search-field input::-webkit-search-cancel-button { -webkit-appearance:none; }
.search-field button { display:grid; place-items:center; min-width:40px; min-height:40px; border-radius:var(--ui-radius-sm); color:var(--vp-c-text-2); }
.search-clear { font-size:22px; line-height:1; }
.search-field button:hover { background:var(--ui-control-hover); color:var(--vp-c-text-1); }
.search-body { min-height:0; overflow:auto; overscroll-behavior:contain; overflow-wrap:anywhere; padding-inline:14px; }
.search-status { font-size:12px; color:var(--vp-c-text-2); margin:12px 8px 6px; }
.search-hit { border-bottom:1px solid color-mix(in srgb, var(--vp-c-divider) 70%, transparent); padding:4px 0 8px; }
.search-hit:last-of-type { border:0; }
.search-hit > a { display:block; padding:10px 12px; border-inline-start:3px solid transparent; border-radius:var(--ui-radius); }
.search-hit a:hover, .search-hit a:focus-visible { background:var(--ui-control-hover); }
.search-hit > a:is(:hover,:focus-visible) { border-inline-start-color:var(--vp-c-brand-1); }
.search-hit > a:focus-visible { background:var(--ui-control-active); outline-offset:-2px; }
.search-hit-title { display:flex; align-items:center; gap:10px; justify-content:space-between; }
.search-enter-hint { opacity:0; transform:translateX(-4px); flex:none; }
.search-hit > a:is(:hover,:focus-visible) .search-enter-hint { opacity:.9; transform:none; }
.search-context { display:block; color:var(--vp-c-brand-1); font-size:11px; line-height:1.5; letter-spacing:.02em; }
.search-hit strong { display:block; font-size:16px; line-height:1.55; font-weight:600; }
.search-hit p { margin:3px 0 0; font-size:13px; line-height:1.7; color:var(--vp-c-text-2); }
.search-hit :deep(mark) { padding:0 3px; border-radius:3px; background:color-mix(in srgb, var(--vp-c-brand-1) 20%, transparent); color:inherit; }
.search-passages { margin:3px 8px 0 18px; padding-left:10px; border-inline-start:1px solid var(--ui-edge); }
.search-passages a { display:block; padding:6px 8px; border-radius:var(--ui-radius-sm); font-size:13px; color:var(--vp-c-brand-1); }
.search-passages small { display:block; margin-top:3px; font-size:12px; line-height:1.7; color:var(--vp-c-text-2); }
.search-empty { padding:18px 8px 20px; color:var(--vp-c-text-2); font-size:13px; line-height:1.7; }
.search-empty-label { margin:0; font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:var(--vp-c-text-3); }
.search-suggestions { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0 16px; }
.search-suggestions button {
  display:inline-flex; align-items:center; gap:7px; min-height:36px; padding:5px 14px;
  color:var(--vp-c-text-1); background:var(--ui-control-bg); border:1px solid var(--ui-edge);
  border-radius:var(--ui-radius-pill); box-shadow:var(--ui-sheen);
}
.search-suggestions button i { width:6px; height:6px; border-radius:50%; background:var(--vp-c-brand-1); opacity:.72; }
.search-suggestions button:is(:hover,:focus-visible) { background:var(--ui-control-hover); border-color:var(--vp-c-brand-1); }
.search-suggestions button:is(:hover,:focus-visible) i { opacity:1; }
.search-suggestions button:active { background:var(--ui-control-active); }
.search-quick-links {
  display:flex; flex-wrap:wrap; align-items:center; gap:8px 18px;
  padding-top:12px; border-top:1px solid color-mix(in srgb, var(--ui-edge) 65%, transparent);
}
.search-empty a,.search-graph-link,.search-status button,.search-more { color:var(--vp-c-brand-1); }
.search-empty a,.search-graph-link { display:inline-flex; align-items:center; gap:6px; min-height:36px; font-size:13px; }
.search-empty a:hover,.search-graph-link:hover { text-decoration:underline; text-underline-offset:.22em; }
.search-more { display:block; margin:10px auto; padding:8px 16px; }
.search-shortcuts { flex:none; display:flex; flex-wrap:wrap; align-items:center; gap:16px; padding:9px 20px; border-top:1px solid var(--ui-edge); background:color-mix(in srgb, var(--ui-control-bg) 52%, transparent); color:var(--vp-c-text-2); font-size:11px; }
.search-shortcuts span { display:inline-flex; align-items:center; gap:4px; }
@media (prefers-reduced-motion:no-preference) {
  .search-field::after { transition:transform 260ms var(--ui-ease-out); }
  .search-hit > a { transition:background-color 150ms var(--ui-ease-out), border-color 160ms var(--ui-ease-out); }
  .search-enter-hint { transition:opacity 160ms var(--ui-ease-out), transform 180ms var(--ui-ease-out); }
  .search-suggestions button, .search-field button { transition:background-color 150ms var(--ui-ease-out), border-color 150ms var(--ui-ease-out), transform 180ms var(--ui-ease-spring); }
  .search-suggestions button:hover { transform:translateY(-1.5px); }
  .search-suggestions button:active { transform:scale(.97); }
  @supports (transition-behavior:allow-discrete) {
    .search-dialog:not([open]), .search-dialog:not([open])::backdrop {
      opacity:0; pointer-events:none;
      transition:opacity 130ms var(--ui-ease-out), display 130ms allow-discrete, overlay 130ms allow-discrete;
    }
  }
}
@media (max-width:767px) {
  .search-dialog { inset:var(--search-visible-top,0px) 0 auto; width:100%; max-height:var(--search-visible-height,100dvh); border-inline:0; border-top:0; border-radius:0 0 var(--ui-radius-panel) var(--ui-radius-panel); }
  .search-field { gap:5px; padding:calc(4px + env(safe-area-inset-top)) 8px 4px 14px; }
  .search-body { padding-inline:8px; }
  .search-shortcuts { padding:6px 14px max(6px,env(safe-area-inset-bottom)); gap:12px; }
}
</style>
