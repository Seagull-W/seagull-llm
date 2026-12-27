<script setup lang="ts">
import '../theme/styles/tag-editions.css'
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vitepress'
import { data as pages } from '../data/tagged-pages.data'
import { contextFor, fold, isMaturity, maturities, maturityLabels, metadataScore, newestFirst, normalizeTag, queryTerms, sections, type Maturity } from '../content-catalog'
import { normalizeContentPath } from '../public-content'
import ChapterCards from './ChapterCards.vue'
import InterfaceIcon from './InterfaceIcon.vue'
import MaturityIcon from './MaturityIcon.vue'

const KnowledgeGraph = defineAsyncComponent(() => import('./KnowledgeGraph.vue'))
const view = ref<'list' | 'graph'>('list')
const selected = ref(''), query = ref(''), section = ref(''), kind = ref(''), sort = ref('recent'), topicQuery = ref('')
const maturity = ref<Maturity | ''>('')
const picker = ref<HTMLDetailsElement>()
const router = useRouter()
let indexPath: string
let restoreRouteHook: () => void

const sectionCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const page of pages) counts.set(page.section, (counts.get(page.section) || 0) + 1)
  return counts
})
const activeSections = computed(() => sections.filter(s => (sectionCounts.value.get(s.id) || 0) > 0))

const tags = computed(() => {
  const counts = new Map<string, number>()
  const base = section.value ? pages.filter(p => p.section === section.value) : pages
  for (const page of base) for (const tag of page.tags) counts.set(tag, (counts.get(tag) || 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
})
const kinds = [...new Set(pages.map(p => p.kind))]
const common = computed(() => tags.value.slice(0, 7))
const moreTags = computed(() => tags.value.filter(([tag]) => fold(tag).includes(fold(topicQuery.value))))
const terms = computed(() => queryTerms(query.value))
const hasActiveFilters = computed(() => !!(query.value || section.value || kind.value || selected.value || maturity.value))

const contextPages = computed(() => pages.filter(page => {
  if (section.value && page.section !== section.value) return false
  if (kind.value && page.kind !== kind.value) return false
  if (selected.value && !page.tags.includes(selected.value)) return false
  if (!terms.value.length) return true
  const text = fold([page.title, page.description, ...page.tags].join(' '))
  return terms.value.every(term => text.includes(term))
}))
const maturityCounts = computed(() => {
  const counts: Record<Maturity, number> = { seedling: 0, budding: 0, evergreen: 0 }
  for (const page of contextPages.value) counts[page.maturity]++
  return counts
})
const filtered = computed(() => contextPages.value
  .filter(page => !maturity.value || page.maturity === maturity.value)
  .sort((a, b) => sort.value === 'relevance' && terms.value.length
    ? metadataScore(b, terms.value) - metadataScore(a, terms.value) || newestFirst(a, b)
    : newestFirst(a, b)))
const cards = computed(() => filtered.value.map(page => ({
  title: page.title, link: page.url, description: page.description, label: contextFor(page),
  date: page.section === 'research' ? page.updated : undefined, maturity: page.maturity,
})))

function readUrl() {
  const url = new URL(location.href)
  if (normalizeContentPath(url.pathname) !== indexPath) return
  const requestedView = url.searchParams.get('view')
  view.value = requestedView === 'graph' ? 'graph' : 'list'
  query.value = url.searchParams.get('q') || ''
  section.value = url.searchParams.get('section') || ''
  kind.value = url.searchParams.get('type') || ''
  sort.value = url.searchParams.get('sort') || (query.value ? 'relevance' : 'recent')
  let tag = url.hash.slice(1)
  try { tag = decodeURIComponent(tag) } catch { /* A literal percent sign can occur in a pasted tag. */ }
  selected.value = normalizeTag(tag)
  const requested = url.searchParams.get('maturity')
  maturity.value = isMaturity(requested) ? requested : ''
  if ((requested !== null && (!maturity.value || !maturityCounts.value[maturity.value])) ||
      (requestedView !== null && requestedView !== 'graph')) writeUrl(true)
}
function writeUrl(replace = false) {
  if (maturity.value && !maturityCounts.value[maturity.value]) maturity.value = ''
  const url = new URL(location.href)
  const filters = [
    ['view', view.value === 'graph' ? 'graph' : ''], ['q', query.value],
    ['section', section.value], ['type', kind.value], ['maturity', maturity.value],
    ['sort', sort.value === 'recent' && !query.value ? '' : sort.value],
  ]
  for (const [key, value] of filters) value ? url.searchParams.set(key, value) : url.searchParams.delete(key)
  url.hash = selected.value ? encodeURIComponent(selected.value) : ''
  if (url.href === location.href) return
  history[replace ? 'replaceState' : 'pushState'](history.state, '', url)
}
function selectView(mode: 'list' | 'graph') {
  view.value = mode
  writeUrl()
}
function openFullscreenGraph() {
  window.dispatchEvent(new Event('seagull-graph'))
}
function selectSection(id: string) {
  section.value = section.value === id ? '' : id
  writeUrl()
}
function selectKind(next: string) {
  kind.value = kind.value === next ? '' : next
  writeUrl()
}
function selectTag(tag: string) {
  selected.value = selected.value === tag ? '' : tag
  if (picker.value) picker.value.open = false
  topicQuery.value = ''
  writeUrl()
}
function selectMaturity(level: Maturity) {
  maturity.value = maturity.value === level ? '' : level
  writeUrl()
}
function selectSort(mode: 'recent' | 'relevance') {
  sort.value = mode
  writeUrl()
}
function reset() {
  query.value = ''
  section.value = ''
  kind.value = ''
  selected.value = ''
  maturity.value = ''
  sort.value = 'recent'
  topicQuery.value = ''
  if (picker.value) picker.value.open = false
  writeUrl()
}
function search() { sort.value = query.value ? 'relevance' : 'recent'; writeUrl(true) }
function clearQuery() { query.value = ''; search() }

onMounted(() => {
  indexPath = normalizeContentPath(location.pathname)
  readUrl()
  window.addEventListener('popstate', readUrl)
  window.addEventListener('hashchange', readUrl)
  const previous = router.onAfterRouteChange
  const afterNavigation = previous ?? router.onAfterRouteChanged
  const syncUrl = async (to: string) => { await afterNavigation?.(to); readUrl() }
  router.onAfterRouteChange = syncUrl
  restoreRouteHook = () => {
    if (router.onAfterRouteChange === syncUrl) router.onAfterRouteChange = previous
  }
})
onUnmounted(() => {
  restoreRouteHook()
  window.removeEventListener('popstate', readUrl)
  window.removeEventListener('hashchange', readUrl)
})
</script>

<template>
  <section class="tag-index" aria-label="浏览全部内容">
    <div class="catalog-shell">
      <div class="catalog-command">
        <label class="tag-search">
          <InterfaceIcon name="search" />
          <span class="sr-only">查找标题、摘要或主题</span>
          <input v-model="query" type="search" placeholder="查找标题、摘要或主题…" @input="search" />
          <button v-if="query" type="button" class="search-clear-btn" aria-label="清空搜索" @click="clearQuery">×</button>
        </label>

        <div class="command-actions">
          <div class="catalog-view" role="group" aria-label="浏览视图">
            <button type="button" :aria-pressed="view === 'list'" @click="selectView('list')">列表</button>
            <button type="button" :aria-pressed="view === 'graph'" @click="selectView('graph')">图谱</button>
          </div>
          <button type="button" class="atlas-launch" @click="openFullscreenGraph">
            <InterfaceIcon name="graph" /><span>全屏星图</span><span aria-hidden="true">↗</span>
          </button>
        </div>
      </div>

      <nav class="section-ribbon" aria-label="按栏目筛选">
        <button type="button" class="section-pill" :aria-pressed="!section" @click="section = ''; writeUrl()">
          <span>全部栏目</span><small>{{ pages.length }}</small>
        </button>
        <button
          v-for="s in activeSections"
          :key="s.id"
          type="button"
          class="section-pill"
          :aria-pressed="section === s.id"
          @click="selectSection(s.id)"
        >
          <span>{{ s.title }}</span><small>{{ sectionCounts.get(s.id) }}</small>
        </button>
      </nav>

      <div class="facet-row">
        <div class="tag-filters" aria-label="主题筛选">
          <button type="button" :aria-pressed="!selected" @click="selected = ''; writeUrl()">全部主题</button>
          <button v-for="[tag, count] in common" :key="tag" type="button" :aria-pressed="selected === tag" @click="selectTag(tag)">
            <span>{{ tag }}</span><small>{{ count }}</small>
          </button>
          <button v-if="selected && !common.some(([t]) => t === selected)" type="button" aria-pressed="true" @click="selectTag(selected)">
            {{ selected }} ×
          </button>
          <details ref="picker" class="topic-picker">
            <summary>更多主题</summary>
            <div class="topic-panel">
              <input v-model="topicQuery" type="search" aria-label="查找主题" placeholder="输入主题名称…">
              <div class="topic-options">
                <button v-for="[tag, count] in moreTags" :key="tag" type="button" :aria-pressed="selected === tag" @click="selectTag(tag)">
                  {{ tag }} <span>{{ count }}</span>
                </button>
                <p v-if="!moreTags.length">没有匹配的主题</p>
              </div>
            </div>
          </details>
        </div>

        <div class="facet-secondary">
          <div class="kind-filters" role="group" aria-label="内容类型">
            <button v-for="k in kinds" :key="k" type="button" :aria-pressed="kind === k" @click="selectKind(k)">{{ k }}</button>
          </div>
          <div class="maturity-filters" role="group" aria-label="成熟度">
            <button
              v-for="level in maturities"
              :key="level"
              type="button"
              :value="level"
              :aria-pressed="maturity === level"
              :disabled="maturityCounts[level] === 0"
              @click="selectMaturity(level)"
            >
              <MaturityIcon :maturity="level" />{{ maturityLabels[level] }} <span class="maturity-count">{{ maturityCounts[level] }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="catalog-summary">
      <p role="status">
        <strong>{{ filtered.length }}</strong> 项内容
        <span v-if="section"> · {{ sections.find(s => s.id === section)?.title }}</span>
        <span v-if="selected"> · #{{ selected }}</span>
        <span v-if="kind"> · {{ kind }}</span>
      </p>
      <button v-if="hasActiveFilters" type="button" class="reset-btn" @click="reset">清除筛选</button>
      <div v-if="view === 'list'" class="sort-switch" role="group" aria-label="排序方式">
        <button type="button" :aria-pressed="sort === 'recent'" @click="selectSort('recent')">最近更新</button>
        <button type="button" :disabled="!query.trim()" :aria-pressed="sort === 'relevance'" @click="selectSort('relevance')">相关度</button>
      </div>
    </div>

    <p v-if="!filtered.length" class="tag-empty">没有找到匹配的内容。试试其他关键词，或清除筛选。</p>
    <ChapterCards v-else-if="view === 'list'" :items="cards" />
    <ClientOnly v-else>
      <KnowledgeGraph :pages="filtered" show-fullscreen-button @tag="selectTag" @section="selectSection" @expand="openFullscreenGraph" />
    </ClientOnly>
  </section>
</template>

<style scoped>
.tag-index { display:flex; flex-direction:column; gap:18px; }
.catalog-shell {
  display:flex; flex-direction:column; gap:14px;
  padding:16px 18px; border:1px solid color-mix(in srgb, var(--vp-c-divider) 80%, transparent);
  border-radius:12px; background:color-mix(in srgb, var(--vp-c-bg-soft) 45%, var(--vp-c-bg-alt));
}
.catalog-command { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; }
.tag-search {
  flex:1 1 280px; min-width:0; display:flex; align-items:center; gap:10px; min-height:44px;
  padding:0 14px; border:1px solid var(--ui-edge); border-radius:var(--ui-radius-pill);
  background:var(--ui-control-bg); color:var(--vp-c-text-2);
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm);
  transition:border-color 160ms ease, box-shadow 160ms ease;
}
.tag-search:focus-within {
  border-color:var(--vp-c-brand-1);
  box-shadow:0 0 0 3px color-mix(in srgb, var(--vp-c-brand-1) 14%, transparent);
}
.tag-search input {
  flex:1; min-width:0; height:40px; border:0; background:transparent; outline:0;
  color:var(--vp-c-text-1); font:14.5px var(--vp-font-family-base);
}
.tag-search input::placeholder { color:var(--vp-c-text-3); }
.tag-search input::-webkit-search-cancel-button { -webkit-appearance:none; }
.search-clear-btn {
  display:grid; place-items:center; width:26px; height:26px; border-radius:50%;
  color:var(--vp-c-text-2); font-size:16px; line-height:1;
}
.search-clear-btn:hover { background:var(--vp-c-bg-soft); color:var(--vp-c-text-1); }

.command-actions { display:flex; align-items:center; gap:8px; flex:none; }
.catalog-view {
  display:inline-flex; padding:3px; border:1px solid var(--ui-edge);
  border-radius:var(--ui-radius-pill); background:var(--ui-control-bg);
  box-shadow:var(--ui-sheen);
}
.catalog-view button {
  min-height:32px; padding:3px 13px; border-radius:999px; font-size:12.5px;
  color:var(--vp-c-text-2); transition:background-color 150ms ease, color 150ms ease;
}
.catalog-view button[aria-pressed='true'] {
  background:color-mix(in srgb, var(--vp-c-brand-1) 14%, transparent);
  color:var(--vp-c-brand-1); font-weight:600;
}
.atlas-launch {
  display:inline-flex; align-items:center; gap:6px; min-height:38px; padding:0 13px;
  border:1px solid color-mix(in srgb, var(--vp-c-brand-1) 36%, var(--ui-edge));
  border-radius:var(--ui-radius-pill); background:color-mix(in srgb, var(--vp-c-brand-1) 10%, var(--ui-control-bg));
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm);
  color:var(--vp-c-brand-1); font-size:12.5px; font-weight:550; white-space:nowrap;
  transition:background-color 150ms ease, border-color 150ms ease;
}
.atlas-launch:hover {
  background:color-mix(in srgb, var(--vp-c-brand-1) 16%, var(--vp-c-bg-alt));
  border-color:var(--vp-c-brand-1);
}

.section-ribbon {
  display:flex; flex-wrap:wrap; gap:6px 8px; align-items:center;
  padding-top:2px;
}
.section-pill {
  display:inline-flex; align-items:center; gap:5px; min-height:32px; padding:4px 12px;
  border:1px solid transparent; border-radius:var(--ui-radius-pill);
  background:var(--ui-control-bg);
  box-shadow:var(--ui-sheen);
  color:var(--vp-c-text-2); font-size:12.5px; line-height:1.4;
  transition:background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}
.section-pill small { font-size:11px; opacity:.66; font-variant-numeric:tabular-nums; }
.section-pill:hover { color:var(--vp-c-text-1); border-color:var(--vp-c-divider); }
.section-pill[aria-pressed='true'] {
  color:var(--vp-c-brand-1); font-weight:600;
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 52%, transparent);
  background:color-mix(in srgb, var(--vp-c-brand-1) 13%, var(--vp-c-bg-alt));
}

.facet-row {
  display:flex; flex-direction:column; gap:10px;
  padding-top:10px; border-top:1px solid color-mix(in srgb, var(--vp-c-divider) 65%, transparent);
}
.tag-filters { display:flex; flex-wrap:wrap; gap:6px; align-items:center; position:relative; }
.tag-filters > button, .topic-picker summary {
  display:inline-flex; align-items:center; gap:5px; min-height:30px; padding:3px 11px;
  border:1px solid color-mix(in srgb, var(--vp-c-divider) 75%, transparent);
  border-radius:999px; background:transparent; font-size:12.5px; color:var(--vp-c-text-2); cursor:pointer;
  transition:background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}
.tag-filters > button small { font-size:11px; opacity:.65; font-variant-numeric:tabular-nums; }
.tag-filters > button:hover, .topic-picker summary:hover { background:var(--vp-c-bg-alt); color:var(--vp-c-text-1); }
.tag-filters > button[aria-pressed='true'] {
  color:var(--vp-c-brand-1); font-weight:600;
  background:color-mix(in srgb, var(--vp-c-brand-1) 12%, transparent);
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 48%, transparent);
}
.topic-picker { margin:0; }
.topic-picker summary { border-style:dashed; color:var(--vp-c-brand-1); }
.topic-panel {
  position:absolute; left:0; z-index:12; width:min(420px, 86vw); margin-top:8px; padding:14px;
  border:1px solid var(--vp-c-divider); border-radius:12px;
  background:var(--vp-c-bg-alt); box-shadow:0 16px 40px rgb(0 0 0 / .22);
}
.topic-panel input {
  width:100%; min-height:38px; padding:6px 12px; border:1px solid var(--vp-c-divider);
  border-radius:8px; background:var(--vp-c-bg); color:var(--vp-c-text-1); font-size:13.5px;
}
.topic-options { display:flex; flex-wrap:wrap; gap:6px; max-height:220px; overflow:auto; margin-top:10px; overscroll-behavior:contain; }
.topic-options button {
  padding:4px 10px; min-height:30px; border:1px solid var(--vp-c-divider); border-radius:999px;
  font-size:12px; color:var(--vp-c-text-2); background:transparent;
}
.topic-options button:hover { background:var(--vp-c-bg-soft); color:var(--vp-c-text-1); }
.topic-options button[aria-pressed='true'] { border-color:var(--vp-c-brand-1); color:var(--vp-c-brand-1); background:var(--vp-c-bg-soft); }
.topic-options span { margin-left:4px; opacity:.65; font-size:11px; }

.facet-secondary { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px 16px; }
.kind-filters, .maturity-filters { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.kind-filters button, .maturity-filters button {
  display:inline-flex; align-items:center; gap:4px; min-height:28px; padding:2px 10px;
  border:1px solid transparent; border-radius:999px; font-size:12px; color:var(--vp-c-text-2);
  background:color-mix(in srgb, var(--vp-c-text-1) 4%, transparent);
}
.kind-filters button:hover, .maturity-filters button:enabled:hover { color:var(--vp-c-text-1); background:var(--vp-c-bg-soft); }
.kind-filters button[aria-pressed='true'], .maturity-filters button[aria-pressed='true'] {
  color:var(--vp-c-brand-1); border-color:color-mix(in srgb, var(--vp-c-brand-1) 45%, transparent);
  background:color-mix(in srgb, var(--vp-c-brand-1) 11%, transparent); font-weight:600;
}
.maturity-filters button:disabled { opacity:.42; cursor:default; }
.maturity-count { font-size:11px; opacity:.72; font-variant-numeric:tabular-nums; }

.catalog-summary {
  display:flex; flex-wrap:wrap; gap:8px 14px; align-items:center;
  padding:8px 14px; border:1px solid var(--ui-edge); border-radius:var(--ui-radius);
  background:var(--ui-surface-glass); background-image:var(--ui-aero-sheen);
  -webkit-backdrop-filter:var(--ui-aero-blur); backdrop-filter:var(--ui-aero-blur);
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm); font-size:13px; color:var(--vp-c-text-2);
}
.vp-doc .catalog-summary p { margin:0; font-size:13px; }
.catalog-summary strong { color:var(--vp-c-text-1); font-variant-numeric:tabular-nums; }
.reset-btn {
  padding:3px 10px; min-height:28px; border-radius:999px; font-size:12px;
  color:var(--vp-c-brand-1); background:color-mix(in srgb, var(--vp-c-brand-1) 10%, transparent);
}
.reset-btn:hover { background:color-mix(in srgb, var(--vp-c-brand-1) 18%, transparent); }
.sort-switch { margin-inline-start:auto; display:inline-flex; gap:4px; }
.sort-switch button {
  min-height:30px; padding:2px 10px; border-radius:999px; font-size:12px; color:var(--vp-c-text-2);
}
.sort-switch button[aria-pressed='true'] { color:var(--vp-c-brand-1); background:var(--vp-c-bg-soft); font-weight:600; }
.sort-switch button:disabled { opacity:.4; cursor:default; }
.tag-empty {
  padding:24px 18px; border:1px solid var(--ui-edge); border-radius:var(--ui-radius-panel);
  background:var(--ui-surface-glass); -webkit-backdrop-filter:var(--ui-aero-blur); backdrop-filter:var(--ui-aero-blur);
  color:var(--vp-c-text-2); text-align:center;
}

@media (max-width:639px) {
  .catalog-shell { padding:12px; gap:12px; }
  .command-actions { width:100%; justify-content:space-between; }
  .section-ribbon { flex-wrap:nowrap; overflow-x:auto; scrollbar-width:none; padding-bottom:2px; }
  .section-ribbon::-webkit-scrollbar { display:none; }
  .section-pill { flex:none; }
}
</style>
