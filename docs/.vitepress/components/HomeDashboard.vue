<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter, withBase } from 'vitepress'
import { data as pages } from '../data/tagged-pages.data'
import researchCatalog from '../../research/catalog.json'
import { newestFirst, sections, type ContentEntry } from '../content-catalog'
import { useSearchShortcut } from '../composables/useSearchShortcut'
import { usePaperVotes } from '../composables/usePaperVotes'
import { useVisualStyle } from '../theme/visual-styles'
import InterfaceIcon from './InterfaceIcon.vue'
import HomeStarAtlas from './HomeStarAtlas.vue'

interface ResearchIssue {
  date: string
  slug: string
  title: string
  description: string
  route: string
  source_urls?: string[]
  featured?: boolean
  children?: { text: string; link: string }[]
}

const router = useRouter()
const style = useVisualStyle()
const shortcutLabel = useSearchShortcut()
const { getVote, setVote, getReadStatus, cycleReadStatus, sortItems } = usePaperVotes()
const paperTab = ref<'papers' | 'projects'>('papers')
const showAllPapers = ref(false)

function readStatusTitle(url: string) {
  const status = getReadStatus(url)
  if (status === 'ing') return '正在读（点击切换为 done 已读）'
  if (status === 'done') return '已读（点击清除状态恢复未读）'
  return '未读（点击标记为 ing 正在读）'
}

const studyColumns = computed(() => {
  const counts = new Map<string, number>()
  for (const page of pages) counts.set(page.section, (counts.get(page.section) || 0) + 1)
  return sections
    .filter(s => !['papers', 'research', 'videos'].includes(s.id) && (counts.get(s.id) || 0) > 0)
    .map(s => ({ ...s, count: counts.get(s.id) || 0 }))
})

const allPaperEntries = computed(() =>
  pages
    .filter(p => p.section === 'papers')
    .sort(newestFirst),
)

function isPrimaryPaper(page: ContentEntry): boolean {
  const url = page.url
  if (url.startsWith('/papers/projects/')) return false
  if (url.startsWith('/papers/engineering/') || url.startsWith('/papers/evidence/')) return false
  if (url.includes('/agentic-rl-survey/web/') && url !== '/papers/agentic-rl-survey/web/') return false
  if (url === '/papers/deepseek-r1/web') return false
  return true
}

function isPrimaryProject(page: ContentEntry): boolean {
  const url = page.url
  if (url === '/papers/post-training-guide') return true
  if (url.startsWith('/papers/projects/') && url.endsWith('/')) return true
  return false
}

const allCuratedPapers = computed(() => sortItems(allPaperEntries.value.filter(isPrimaryPaper), p => p.url))
const allCuratedProjects = computed(() => allPaperEntries.value.filter(isPrimaryProject))
const activePaperPool = computed(() => paperTab.value === 'papers' ? allCuratedPapers.value : allCuratedProjects.value)
const displayedPapers = computed(() => activePaperPool.value.slice(0, showAllPapers.value ? 8 : 4))
const hasMorePapers = computed(() => activePaperPool.value.length > 4)

const researchIssues = computed(() =>
  ([...(researchCatalog as ResearchIssue[])]).sort((a, b) => b.date.localeCompare(a.date)),
)
const leadIssue = computed(() => researchIssues.value[0])
const moreIssues = computed(() => researchIssues.value.slice(1, 5))

function openSearch(event: MouseEvent) {
  window.dispatchEvent(new CustomEvent('seagull-search', { detail: event.currentTarget }))
}
function openGraph() {
  window.dispatchEvent(new Event('seagull-graph'))
}
function goTag(tag: string) {
  void router.go(withBase('/tags#' + encodeURIComponent(tag)))
}
function goSection(id: string) {
  void router.go(withBase('/' + id + '/'))
}
</script>

<template>
  <div class="home-dashboard" :data-index="style.iconSet">
    <!-- 1. 知识星图：直接浮于背景图之上的星体脉络 -->
    <section id="home-atlas" class="home-atlas-open" aria-labelledby="home-atlas-title">
      <header class="atlas-open-head">
        <h2 id="home-atlas-title">知识星图</h2>
        <div class="stage-actions">
          <button type="button" class="stage-pill is-glass" aria-haspopup="dialog" @click="openSearch">
            <InterfaceIcon name="search" /><span>搜索</span><kbd class="ui-keycap">{{ shortcutLabel }}</kbd>
          </button>
          <a class="stage-pill is-glass" :href="withBase('/tags')">全部内容 <span aria-hidden="true">→</span></a>
          <button type="button" class="stage-pill is-glass is-accent" aria-haspopup="dialog" @click="openGraph">
            <InterfaceIcon name="graph" /><span>全屏星图</span><span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>

      <ClientOnly>
        <HomeStarAtlas :pages="pages" @expand="openGraph" @tag="goTag" @section="goSection" />
      </ClientOnly>

      <nav v-if="studyColumns.length" class="column-strip is-floating" aria-label="学习笔记栏目直达">
        <span class="strip-label">学习笔记</span>
        <a v-for="col in studyColumns" :key="col.id" class="column-chip" :href="withBase('/' + col.id + '/')">
          <span>{{ col.title }}</span>
          <small>{{ col.count }}</small>
        </a>
      </nav>
    </section>

    <!-- 2. 论文精读 & 每日调研：并列呈现核心阅读与最新调研 -->
    <section id="home-readings" class="home-readings-grid" aria-label="论文精读与每日调研">
      <div id="home-papers" class="home-stage readings-panel">
        <header class="stage-head">
          <div class="stage-title-group">
            <h2>论文精读</h2>
            <div class="inline-tabs" role="tablist" aria-label="论文与项目切换">
              <button type="button" role="tab" :aria-selected="paperTab === 'papers'" @click="paperTab = 'papers'; showAllPapers = false">核心论文</button>
              <button type="button" role="tab" :aria-selected="paperTab === 'projects'" @click="paperTab = 'projects'; showAllPapers = false">开源项目</button>
            </div>
          </div>
          <a class="stage-more" :href="withBase('/papers/')">全部精读 <span aria-hidden="true">→</span></a>
        </header>

        <ol class="reading-ledger">
          <li
            v-for="(item, idx) in displayedPapers"
            :key="item.url"
            :class="{
              'is-liked': paperTab === 'papers' && getVote(item.url) === 'like',
              'is-disliked': paperTab === 'papers' && getVote(item.url) === 'dislike',
            }"
          >
            <a :href="withBase(item.url)">
              <span class="ledger-no" aria-hidden="true">{{ String(idx + 1).padStart(2, '0') }}</span>
              <span class="ledger-body">
                <span class="ledger-title">
                  <span class="ledger-title-text">
                    <span
                      v-if="paperTab === 'papers' && getReadStatus(item.url)"
                      class="ledger-read-badge"
                      :class="'is-' + getReadStatus(item.url)"
                      :title="getReadStatus(item.url) === 'ing' ? '正在读' : '已读'"
                    >{{ getReadStatus(item.url) }}</span>
                    <strong>{{ item.title }}</strong>
                  </span>
                  <span class="ledger-arrow" aria-hidden="true">→</span>
                </span>
                <p v-if="item.description">{{ item.description }}</p>
                <span v-if="item.tags.length" class="ledger-tags">
                  <span v-for="tag in item.tags.slice(0, 3)" :key="tag">{{ tag }}</span>
                </span>
              </span>
            </a>
            <div v-if="paperTab === 'papers'" class="ledger-votes" role="group" :aria-label="item.title + ' 评分与阅读状态'">
              <button
                type="button"
                class="ledger-vote-btn is-like"
                :class="{ 'is-active': getVote(item.url) === 'like' }"
                :aria-pressed="getVote(item.url) === 'like'"
                :aria-label="'点赞 ' + item.title"
                title="点赞（提前排序）"
                @click="setVote(item.url, 'like')"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.75 7.25v6.5H2.5a.75.75 0 0 1-.75-.75V8a.75.75 0 0 1 .75-.75h2.25Zm0 0 2.5-4.75a1.25 1.25 0 0 1 2.35.6V6.25h2.9a1.25 1.25 0 0 1 1.23 1.48l-.8 4.5a1.5 1.5 0 0 1-1.48 1.24H4.75" /></svg>
              </button>
              <button
                type="button"
                class="ledger-vote-btn is-dislike"
                :class="{ 'is-active': getVote(item.url) === 'dislike' }"
                :aria-pressed="getVote(item.url) === 'dislike'"
                :aria-label="'踩 ' + item.title"
                title="踩（靠后并浅色忽略）"
                @click="setVote(item.url, 'dislike')"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.75 8.75v-6.5H2.5a.75.75 0 0 0-.75.75V8c0 .41.34.75.75.75h2.25Zm0 0 2.5 4.75a1.25 1.25 0 0 0 2.35-.6V9.75h2.9a1.25 1.25 0 0 0 1.23-1.48l-.8-4.5a1.5 1.5 0 0 0-1.48-1.24H4.75" /></svg>
              </button>
              <button
                type="button"
                class="ledger-vote-btn is-read-status"
                :class="getReadStatus(item.url) ? 'is-' + getReadStatus(item.url) : ''"
                :aria-label="item.title + '：' + readStatusTitle(item.url)"
                :title="readStatusTitle(item.url)"
                @click="cycleReadStatus(item.url)"
              >
                <span v-if="getReadStatus(item.url)" class="ledger-vote-status-text">{{ getReadStatus(item.url) }}</span>
                <svg v-else width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.25A1.75 1.75 0 0 1 4.25 1.5H8v12H4.25A1.75 1.75 0 0 0 2.5 15V3.25Zm11 0A1.75 1.75 0 0 0 11.75 1.5H8v12h3.75A1.75 1.75 0 0 1 13.5 15V3.25Z" /></svg>
              </button>
            </div>
          </li>
        </ol>
        <button v-if="hasMorePapers" type="button" class="ledger-expand" @click="showAllPapers = !showAllPapers">
          {{ showAllPapers ? '收起条目' : `展开更多 (${Math.min(activePaperPool.length, 8) - 4} 篇)` }}
        </button>
      </div>

      <div id="home-research" class="home-stage research-panel">
        <header class="stage-head">
          <div class="stage-title-group">
            <h2>每日调研</h2>
            <span class="issue-badge">共 {{ researchIssues.length }} 期</span>
          </div>
          <a class="stage-more" :href="withBase('/research/')">调研归档 <span aria-hidden="true">→</span></a>
        </header>

        <article v-if="leadIssue" class="research-lead">
          <a :href="withBase(leadIssue.route)">
            <div class="research-meta">
              <span class="lead-pill">最新一期</span>
              <time :datetime="leadIssue.date">{{ leadIssue.date.replaceAll('-', '.') }}</time>
              <span v-if="leadIssue.source_urls?.length">{{ leadIssue.source_urls.length }} 篇一手来源</span>
            </div>
            <h3>{{ leadIssue.title }}</h3>
            <p>{{ leadIssue.description }}</p>
            <span class="lead-cta">阅读本期调研 <span aria-hidden="true">→</span></span>
          </a>
        </article>

        <ul v-if="moreIssues.length" class="research-list">
          <li v-for="issue in moreIssues" :key="issue.route">
            <a :href="withBase(issue.route)">
              <div class="research-meta">
                <time :datetime="issue.date">{{ issue.date.replaceAll('-', '.') }}</time>
                <span v-if="issue.source_urls?.length">{{ issue.source_urls.length }} 篇来源</span>
                <span v-if="issue.children?.length">全 {{ issue.children.length }} 章</span>
              </div>
              <h4>{{ issue.title }}</h4>
              <p v-if="issue.description">{{ issue.description }}</p>
            </a>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.home-dashboard {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: clamp(28px, 4vw, 44px);
}
.home-dashboard a { text-decoration: none; font-weight: 400; }
.home-dashboard h2, .home-dashboard h3, .home-dashboard h4 { margin: 0; padding: 0; border: 0; }
.home-dashboard p { margin: 0; }

.home-stage {
  border-radius: var(--ui-radius-panel);
  border: 1px solid var(--ui-edge);
  background: var(--ui-surface-glass);
  background-image: var(--ui-aero-sheen);
  -webkit-backdrop-filter: var(--ui-aero-blur);
  backdrop-filter: var(--ui-aero-blur);
  box-shadow: var(--ui-sheen), var(--ui-shadow-sm);
  padding: clamp(18px, 2.4vw, 28px);
}
.home-dashboard[data-index='grace'] .home-stage {
  color: var(--vp-c-text-1);
}

.stage-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 18px;
  margin-bottom: 16px;
}
.stage-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 14px;
  min-width: 0;
}
.stage-title-group h2 {
  font-size: clamp(20px, 2vw, 24px);
  font-weight: 650;
  line-height: 1.35;
  color: var(--vp-c-text-1);
}
.home-dashboard[data-index='paper'] .stage-title-group h2,
.home-dashboard[data-index='cinema'] .stage-title-group h2 {
  font-family: 'Seagull Academic Serif', 'Noto Serif SC', SimSun, serif;
}
.home-dashboard[data-index='pixel'] .stage-title-group h2 { font-family: var(--mh-serif); }
.home-dashboard[data-index='grace'] .stage-title-group h2 { font-family: var(--grace-serif); letter-spacing: .04em; }

.stage-title-group p {
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
.stage-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.stage-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 4px 13px;
  border: 1px solid var(--ui-edge);
  border-radius: var(--ui-radius-pill);
  background: var(--ui-control-bg);
  background-image: var(--ui-aero-sheen);
  box-shadow: var(--ui-sheen), var(--ui-shadow-sm);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  white-space: nowrap;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, transform 160ms ease;
}
.stage-pill:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  background: var(--ui-control-hover);
  transform: translateY(-1px);
}
.stage-pill.is-accent {
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 46%, transparent);
  background: color-mix(in srgb, var(--vp-c-brand-1) 12%, transparent);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}
.stage-pill.is-accent:hover {
  background: color-mix(in srgb, var(--vp-c-brand-1) 20%, transparent);
}
.stage-more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--vp-c-brand-1);
  white-space: nowrap;
}
.stage-more:hover { text-decoration: underline; text-underline-offset: .2em; }

/* 1. Star Atlas section with theme-tinted Aero rounded glass viewport */
.home-atlas-open {
  position: relative;
  padding: 4px 0 8px;
}
.atlas-open-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  margin-bottom: 12px;
}
.atlas-open-head h2 {
  font-size: clamp(19px, 1.9vw, 23px);
  font-weight: 650;
  line-height: 1.3;
  color: var(--vp-c-text-1);
  text-shadow: 0 1px 12px color-mix(in srgb, var(--vp-c-bg) 88%, transparent);
}
.home-dashboard[data-index='paper'] .atlas-open-head h2,
.home-dashboard[data-index='cinema'] .atlas-open-head h2 {
  font-family: 'Seagull Academic Serif', 'Noto Serif SC', SimSun, serif;
}
.home-dashboard[data-index='pixel'] .atlas-open-head h2 {
  font-family: var(--mh-serif);
  color: #f4ead6;
  text-shadow: 0 2px 14px rgba(10, 8, 10, 0.88);
}
.home-dashboard[data-index='grace'] .atlas-open-head h2 {
  font-family: var(--grace-serif);
  letter-spacing: .04em;
  color: #f4ebd6;
  text-shadow: 0 2px 14px rgba(10, 10, 12, 0.88);
}
.home-dashboard[data-index='grace'] .strip-label,
.home-dashboard[data-index='pixel'] .strip-label {
  color: rgba(244, 236, 218, 0.90);
  text-shadow: 0 1px 10px rgba(8, 8, 10, 0.90);
}

.stage-pill.is-glass {
  background: color-mix(in srgb, var(--vp-c-bg) 62%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.stage-pill.is-glass.is-accent {
  background: color-mix(in srgb, var(--vp-c-brand-1) 16%, color-mix(in srgb, var(--vp-c-bg) 64%, transparent));
}

.column-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin-top: 12px;
}
.column-strip.is-floating {
  padding-top: 4px;
}
.strip-label {
  font-size: 12px;
  color: var(--vp-c-text-2);
  margin-inline-end: 4px;
  white-space: nowrap;
  text-shadow: 0 1px 10px color-mix(in srgb, var(--vp-c-bg) 88%, transparent);
}
.column-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--vp-c-divider) 72%, transparent);
  background: color-mix(in srgb, var(--vp-c-bg) 64%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  transition: border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}
.column-chip small { font-size: 11px; opacity: .65; font-variant-numeric: tabular-nums; }
.column-chip:hover {
  color: var(--vp-c-brand-1);
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 50%, transparent);
  background: color-mix(in srgb, var(--vp-c-brand-1) 8%, transparent);
}

/* 2. Papers & Daily Research spread */
.home-readings-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: clamp(20px, 2.8vw, 32px);
  align-items: start;
}
.inline-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 2px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--vp-c-text-1) 6%, transparent);
}
.inline-tabs button {
  padding: 3px 11px;
  min-height: 28px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--vp-c-text-2);
  transition: background-color 150ms ease, color 150ms ease;
}
.inline-tabs button[aria-selected='true'] {
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-brand-1);
  font-weight: 600;
  box-shadow: 0 1px 4px rgb(0 0 0 / .1);
}
.issue-badge {
  font-size: 12px;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.reading-ledger {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.reading-ledger li {
  margin: 0;
  border-top: 1px solid color-mix(in srgb, var(--vp-c-divider) 70%, transparent);
  display: flex;
  align-items: flex-start;
  gap: 6px;
  transition: opacity 150ms ease;
}
.reading-ledger li:first-child { border-top: 0; }
.reading-ledger li.is-liked .ledger-no {
  color: var(--vp-c-brand-1);
  font-weight: 600;
}
.reading-ledger li.is-disliked {
  opacity: .48;
  filter: saturate(.35);
}
.reading-ledger li.is-disliked:is(:hover, :focus-within) {
  opacity: .78;
}
.reading-ledger li.is-disliked .ledger-title strong,
.reading-ledger li.is-disliked .ledger-body p {
  color: var(--vp-c-text-3);
}
.reading-ledger a {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  column-gap: 12px;
  padding: 14px 10px;
  margin-inline: -10px 0;
  border-radius: 8px;
  color: var(--vp-c-text-1);
  transition: background-color 150ms ease;
}
.ledger-votes {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
  padding-top: 13px;
}
.ledger-vote-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--vp-c-divider) 80%, transparent);
  background: var(--ui-control-bg);
  color: var(--vp-c-text-3);
  cursor: pointer;
  transition: border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}
.ledger-vote-btn.is-like:is(:hover, :focus-visible),
.ledger-vote-btn.is-like.is-active {
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 52%, transparent);
  background: color-mix(in srgb, var(--vp-c-brand-1) 14%, var(--ui-control-bg));
  color: var(--vp-c-brand-1);
}
.ledger-vote-btn.is-dislike:is(:hover, :focus-visible),
.ledger-vote-btn.is-dislike.is-active {
  border-color: color-mix(in srgb, var(--vp-c-text-2) 42%, transparent);
  background: color-mix(in srgb, var(--vp-c-text-2) 12%, var(--ui-control-bg));
  color: var(--vp-c-text-1);
}
.ledger-vote-btn.is-read-status:is(.is-ing, .is-done) {
  width: auto;
  min-width: 26px;
  padding: 0 7px;
}
.ledger-vote-status-text {
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
}
.ledger-read-badge {
  display: inline-flex;
  align-items: center;
  vertical-align: 1px;
  margin-inline-end: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  line-height: 1.4;
  font-weight: 600;
  letter-spacing: .02em;
}
.ledger-read-badge.is-ing,
.ledger-vote-btn.is-read-status.is-ing {
  border: 1px solid color-mix(in srgb, #d97706 45%, transparent);
  background: color-mix(in srgb, #d97706 14%, var(--ui-control-bg));
  color: #b45309;
}
.ledger-read-badge.is-done,
.ledger-vote-btn.is-read-status.is-done {
  border: 1px solid color-mix(in srgb, #059669 45%, transparent);
  background: color-mix(in srgb, #059669 14%, var(--ui-control-bg));
  color: #047857;
}
:global(.dark) .ledger-read-badge.is-ing,
:global(.dark) .ledger-vote-btn.is-read-status.is-ing {
  color: #fbbf24;
}
:global(.dark) .ledger-read-badge.is-done,
:global(.dark) .ledger-vote-btn.is-read-status.is-done {
  color: #34d399;
}
.ledger-vote-btn.is-read-status:not(.is-ing):not(.is-done):is(:hover, :focus-visible) {
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 42%, transparent);
  color: var(--vp-c-text-1);
}
.ledger-title-text { min-width: 0; }
.reading-ledger a:is(:hover, :focus-visible) {
  background: color-mix(in srgb, var(--vp-c-brand-1) 7%, var(--vp-c-bg-soft));
}
.ledger-no {
  padding-top: 2px;
  font: italic 13px/1.4 Georgia, serif;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}
.ledger-body { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.ledger-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.ledger-title strong {
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.48;
  color: var(--vp-c-text-1);
  text-wrap: pretty;
}
.reading-ledger a:is(:hover, :focus-visible) .ledger-title strong { color: var(--vp-c-brand-1); }
.ledger-arrow {
  flex: none;
  color: var(--vp-c-brand-1);
  opacity: .55;
  transition: transform 160ms ease, opacity 160ms ease;
}
.reading-ledger a:is(:hover, :focus-visible) .ledger-arrow { opacity: 1; transform: translateX(3px); }
.ledger-body p {
  font-size: 13px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ledger-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 2px;
}
.ledger-tags span {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  color: var(--vp-c-text-2);
  background: color-mix(in srgb, var(--vp-c-text-1) 5%, transparent);
}
.ledger-expand {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  color: var(--vp-c-brand-1);
  background: color-mix(in srgb, var(--vp-c-brand-1) 9%, transparent);
  transition: background-color 150ms ease;
}
.ledger-expand:hover { background: color-mix(in srgb, var(--vp-c-brand-1) 16%, transparent); }

/* Research panel */
.research-lead a {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 18px;
  border-radius: var(--ui-radius);
  border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 28%, var(--ui-edge));
  background: color-mix(in srgb, var(--vp-c-brand-1) 8%, var(--ui-surface-glass));
  background-image: var(--ui-aero-sheen);
  box-shadow: var(--ui-sheen), var(--ui-shadow-sm);
  color: var(--vp-c-text-1);
  transition: border-color 160ms ease, background-color 160ms ease, transform 180ms var(--ui-ease-out);
}
.research-lead a:is(:hover, :focus-visible) {
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 60%, var(--ui-edge));
  background: color-mix(in srgb, var(--vp-c-brand-1) 12%, var(--ui-surface-glass));
  transform: translateY(-1px);
}
.research-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  font-size: 12px;
  color: var(--vp-c-text-2);
  font-variant-numeric: tabular-nums;
}
.lead-pill {
  padding: 2px 10px;
  border-radius: var(--ui-radius-pill);
  background: linear-gradient(180deg, color-mix(in srgb, var(--vp-c-brand-3, var(--vp-c-brand-2)) 78%, #fff 22%) 0%, var(--vp-c-brand-1) 100%);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / .48), 0 3px 10px -3px color-mix(in srgb, var(--vp-c-brand-1) 50%, transparent);
  color: var(--vp-button-brand-text, #fff);
  font-size: 11px;
  font-weight: 600;
}
.research-lead h3 {
  font-size: 17.5px;
  font-weight: 650;
  line-height: 1.48;
  color: var(--vp-c-text-1);
  text-wrap: pretty;
}
.research-lead a:hover h3 { color: var(--vp-c-brand-1); }
.research-lead p {
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--vp-c-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.lead-cta {
  margin-top: 4px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}

.research-list {
  list-style: none;
  margin: 14px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.research-list li {
  margin: 0;
  border-top: 1px solid color-mix(in srgb, var(--vp-c-divider) 70%, transparent);
}
.research-list a {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 14px 10px;
  margin-inline: -10px;
  border-radius: 8px;
  color: var(--vp-c-text-1);
  transition: background-color 150ms ease;
}
.research-list a:is(:hover, :focus-visible) {
  background: color-mix(in srgb, var(--vp-c-brand-1) 7%, var(--vp-c-bg-soft));
}
.research-list h4 {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--vp-c-text-1);
}
.research-list a:hover h4 { color: var(--vp-c-brand-1); }
.research-list p {
  font-size: 13px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (max-width: 899px) {
  .home-readings-grid { grid-template-columns: 1fr; }
}
@media (max-width: 639px) {
  .home-stage { padding: 16px 14px; }
  .stage-actions { width: 100%; }
  .stage-pill kbd { display: none; }
  .column-strip { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
  .column-strip::-webkit-scrollbar { display: none; }
  .column-chip { flex: none; }
}
</style>
