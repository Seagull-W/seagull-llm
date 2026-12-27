<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { maturityLabels, type Maturity } from '../content-catalog'
import { usePaperVotes } from '../composables/usePaperVotes'
import { useVisualStyle } from '../theme/visual-styles'
import MaturityIcon from './MaturityIcon.vue'

const props = defineProps<{
  items: {
    title: string
    link: string
    description: string
    label?: string
    date?: string
    authorship?: 'human' | 'ai'
    maturity?: Maturity
    featured?: boolean
  }[]
  voteable?: boolean
  featureable?: boolean
}>()

const emit = defineEmits<{ toggleFeatured: [link: string] }>()

const visual = useVisualStyle()
const { getVote, setVote, resetVotes, getReadStatus, cycleReadStatus, resetReadStatuses, sortItems, syncError } = usePaperVotes()
const hasCardActions = computed(() => Boolean(props.voteable || props.featureable))

const displayedItems = computed(() =>
  props.voteable ? sortItems(props.items, item => item.link) : props.items,
)

const likedCount = computed(() =>
  props.voteable ? props.items.filter(item => getVote(item.link) === 'like').length : 0,
)

const dislikedCount = computed(() =>
  props.voteable ? props.items.filter(item => getVote(item.link) === 'dislike').length : 0,
)

const ingCount = computed(() =>
  props.voteable ? props.items.filter(item => getReadStatus(item.link) === 'ing').length : 0,
)

const doneCount = computed(() =>
  props.voteable ? props.items.filter(item => getReadStatus(item.link) === 'done').length : 0,
)

const statusSummaryParts = computed(() => {
  const parts: string[] = []
  if (likedCount.value > 0) parts.push(`已赞 ${likedCount.value} 篇（已提前）`)
  if (dislikedCount.value > 0) parts.push(`已踩 ${dislikedCount.value} 篇（已置后忽略）`)
  if (ingCount.value > 0) parts.push(`ing ${ingCount.value} 篇`)
  if (doneCount.value > 0) parts.push(`done ${doneCount.value} 篇`)
  return parts
})

function readStatusButtonLabel(link: string) {
  const status = getReadStatus(link)
  if (status === 'ing') return 'ing'
  if (status === 'done') return 'done'
  return '未读'
}

function readStatusActionTitle(link: string) {
  const status = getReadStatus(link)
  if (status === 'ing') return '当前：正在读（点击切换为 done 已读）'
  if (status === 'done') return '当前：已读（点击清除状态恢复未读）'
  return '当前：未读（点击标记为 ing 正在读）'
}
</script>

<template>
  <div v-if="voteable && (statusSummaryParts.length > 0 || syncError)" class="chapter-vote-summary" :class="{ 'has-error': Boolean(syncError) }" role="status" aria-live="polite">
    <span v-if="syncError" class="chapter-vote-error">{{ syncError }}</span>
    <span v-else class="chapter-vote-summary-text">{{ statusSummaryParts.join(' · ') }}</span>
    <span v-if="statusSummaryParts.length > 0" class="chapter-vote-summary-actions">
      <button v-if="likedCount > 0 || dislikedCount > 0" type="button" class="chapter-vote-reset" @click="resetVotes(items.map(item => item.link))">重置赞踩</button>
      <button v-if="ingCount > 0 || doneCount > 0" type="button" class="chapter-vote-reset" @click="resetReadStatuses(items.map(item => item.link))">重置阅读状态</button>
    </span>
  </div>
  <nav class="chapter-cards" :class="{ 'is-two-col': displayedItems.length >= 6 }" aria-label="文章列表" :data-index="visual.iconSet">
    <template v-if="hasCardActions">
      <div
        v-for="(item, i) in displayedItems"
        :key="item.link"
        class="chapter-card is-interactive"
        :class="{
          'is-voteable': voteable,
          'is-liked': voteable && getVote(item.link) === 'like',
          'is-disliked': voteable && getVote(item.link) === 'dislike',
          'is-featured': featureable && item.featured,
        }"
      >
        <span class="chapter-no" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
        <div class="chapter-body">
          <a class="chapter-card-link" :href="withBase(item.link)">
            <span v-if="item.label || item.date || item.maturity || item.authorship || item.featured" class="chapter-card-meta">
              <span v-if="item.label && item.label !== item.date" class="chapter-meta-pill">{{ item.label }}</span>
              <time v-if="item.date" :datetime="item.date">{{ item.date }}</time>
              <span v-if="item.authorship" class="chapter-card-authorship" :data-authorship="item.authorship" :title="item.authorship === 'human' ? '人工调研' : 'AI 调研'">
                <svg v-if="item.authorship === 'human'" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="4.75" r="2.75" /><path d="M2.75 13.75c0-2.6 2.35-4.25 5.25-4.25s5.25 1.65 5.25 4.25" /></svg>
                <svg v-else width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.25L9.55 6.45L14.75 8L9.55 9.55L8 14.75L6.45 9.55L1.25 8L6.45 6.45Z" /></svg>
                {{ item.authorship === 'human' ? '人工' : 'AI' }}
              </span>
              <span v-if="item.maturity" class="chapter-card-maturity">
                <MaturityIcon :maturity="item.maturity" />{{ maturityLabels[item.maturity] }}
              </span>
              <span v-if="item.featured" class="chapter-card-featured">精选</span>
            </span>
            <span class="chapter-card-title">
              <span class="chapter-card-title-text">
                <span
                  v-if="voteable && getReadStatus(item.link)"
                  class="chapter-read-badge"
                  :class="'is-' + getReadStatus(item.link)"
                  :title="getReadStatus(item.link) === 'ing' ? '正在读' : '已读'"
                >{{ getReadStatus(item.link) }}</span>
                <span>{{ item.title }}</span>
              </span>
              <span class="chapter-card-arrow" aria-hidden="true">→</span>
            </span>
            <span v-if="item.description" class="chapter-card-description">{{ item.description }}</span>
          </a>
          <div class="chapter-card-actions" role="group" :aria-label="item.title + (voteable && featureable ? ' 评分、阅读状态与精选' : voteable ? ' 评分与阅读状态' : ' 精选状态')">
            <template v-if="voteable">
              <button
                type="button"
                class="chapter-vote-btn is-like"
                :class="{ 'is-active': getVote(item.link) === 'like' }"
                :aria-pressed="getVote(item.link) === 'like'"
                title="点赞（提前排序）"
                @click="setVote(item.link, 'like')"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.75 7.25v6.5H2.5a.75.75 0 0 1-.75-.75V8a.75.75 0 0 1 .75-.75h2.25Zm0 0 2.5-4.75a1.25 1.25 0 0 1 2.35.6V6.25h2.9a1.25 1.25 0 0 1 1.23 1.48l-.8 4.5a1.5 1.5 0 0 1-1.48 1.24H4.75" /></svg>
                <span>{{ getVote(item.link) === 'like' ? '已赞' : '赞' }}</span>
              </button>
              <button
                type="button"
                class="chapter-vote-btn is-dislike"
                :class="{ 'is-active': getVote(item.link) === 'dislike' }"
                :aria-pressed="getVote(item.link) === 'dislike'"
                title="踩（靠后并浅色忽略）"
                @click="setVote(item.link, 'dislike')"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.75 8.75v-6.5H2.5a.75.75 0 0 0-.75.75V8c0 .41.34.75.75.75h2.25Zm0 0 2.5 4.75a1.25 1.25 0 0 0 2.35-.6V9.75h2.9a1.25 1.25 0 0 0 1.23-1.48l-.8-4.5a1.5 1.5 0 0 0-1.48-1.24H4.75" /></svg>
                <span>{{ getVote(item.link) === 'dislike' ? '已忽略' : '踩' }}</span>
              </button>
              <button
                type="button"
                class="chapter-vote-btn is-read-status"
                :class="getReadStatus(item.link) ? 'is-' + getReadStatus(item.link) : ''"
                :aria-label="item.title + '：' + readStatusActionTitle(item.link)"
                :title="readStatusActionTitle(item.link)"
                @click="cycleReadStatus(item.link)"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.25A1.75 1.75 0 0 1 4.25 1.5H8v12H4.25A1.75 1.75 0 0 0 2.5 15V3.25Zm11 0A1.75 1.75 0 0 0 11.75 1.5H8v12h3.75A1.75 1.75 0 0 1 13.5 15V3.25Z" /></svg>
                <span>{{ readStatusButtonLabel(item.link) }}</span>
              </button>
            </template>
            <button
              v-if="featureable"
              type="button"
              class="chapter-vote-btn is-feature"
              :class="{ 'is-active': item.featured }"
              :aria-pressed="Boolean(item.featured)"
              :aria-label="item.title + (item.featured ? '：已设为精选，点击取消精选' : '：点击设为精选')"
              :title="item.featured ? '点击取消精选' : '点击设为精选'"
              @click="emit('toggleFeatured', item.link)"
            >
              <svg width="13" height="13" viewBox="0 0 16 16" :fill="item.featured ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5 9.95 5.45l4.35.63-3.15 3.07.74 4.35L8 11.45 4.11 13.5l.74-4.35L1.7 6.08l4.35-.63L8 1.5Z" /></svg>
              <span>{{ item.featured ? '已精选' : '设为精选' }}</span>
            </button>
          </div>
        </div>
      </div>
    </template>
    <template v-else>
      <a v-for="(item,i) in displayedItems" :key="item.link" class="chapter-card" :href="withBase(item.link)">
        <span class="chapter-no" aria-hidden="true">{{ String(i + 1).padStart(2,'0') }}</span>
        <span class="chapter-body">
          <span v-if="item.label || item.date || item.maturity || item.authorship || item.featured" class="chapter-card-meta">
            <span v-if="item.label && item.label !== item.date" class="chapter-meta-pill">{{ item.label }}</span>
            <time v-if="item.date" :datetime="item.date">{{ item.date }}</time>
            <span v-if="item.authorship" class="chapter-card-authorship" :data-authorship="item.authorship" :title="item.authorship === 'human' ? '人工调研' : 'AI 调研'">
              <svg v-if="item.authorship === 'human'" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="4.75" r="2.75" /><path d="M2.75 13.75c0-2.6 2.35-4.25 5.25-4.25s5.25 1.65 5.25 4.25" /></svg>
              <svg v-else width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.25L9.55 6.45L14.75 8L9.55 9.55L8 14.75L6.45 9.55L1.25 8L6.45 6.45Z" /></svg>
              {{ item.authorship === 'human' ? '人工' : 'AI' }}
            </span>
            <span v-if="item.maturity" class="chapter-card-maturity">
              <MaturityIcon :maturity="item.maturity" />{{ maturityLabels[item.maturity] }}
            </span>
            <span v-if="item.featured" class="chapter-card-featured">精选</span>
          </span>
          <span class="chapter-card-title">
            <span>{{ item.title }}</span>
            <span class="chapter-card-arrow" aria-hidden="true">→</span>
          </span>
          <span v-if="item.description" class="chapter-card-description">{{ item.description }}</span>
        </span>
      </a>
    </template>
  </nav>
</template>

<style scoped>
.chapter-cards { display:grid; grid-template-columns:minmax(0,1fr); gap:14px; margin:0 0 28px; }
@media (min-width:760px) {
  .chapter-cards.is-two-col { grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:1fr; gap:16px; }
}
.vp-doc .chapter-card {
  display:grid; grid-template-columns:32px minmax(0,1fr); column-gap:14px; align-items:start;
  padding:18px 20px 18px 16px;
  border:1px solid var(--ui-edge);
  border-radius:var(--ui-radius-panel);
  background:var(--ui-surface-glass);
  background-image:var(--ui-aero-sheen);
  -webkit-backdrop-filter:var(--ui-aero-blur);
  backdrop-filter:var(--ui-aero-blur);
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm);
  text-decoration:none; color:var(--vp-c-text-1);
  contain:layout paint;
  transition:transform 180ms var(--ui-ease-out), background-color 160ms ease, border-color 160ms ease, box-shadow 180ms ease;
}
.vp-doc .chapter-card:is(:hover,:focus-visible) {
  transform:translateY(-2px);
  background:color-mix(in srgb, var(--vp-c-brand-1) 8%, var(--ui-surface-glass));
  background-image:var(--ui-aero-sheen);
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 52%, var(--ui-edge));
  box-shadow:var(--ui-sheen), 0 14px 32px -10px color-mix(in srgb, var(--vp-c-brand-1) 24%, rgb(10 24 32 / .20));
}
.chapter-cards.is-two-col .chapter-card { height:100%; grid-template-columns:28px minmax(0,1fr); column-gap:12px; padding:16px 18px 16px 14px; }
.chapter-cards.is-two-col .chapter-card-title { font-size:16.5px; }
.chapter-cards.is-two-col .chapter-card-title > span:first-child { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.chapter-no {
  padding-top:3px; font:italic 14px/1.4 Georgia,serif; font-variant-numeric:tabular-nums;
  color:var(--vp-c-text-3); text-align:right;
}
.chapter-body { min-width:0; height:100%; display:flex; flex-direction:column; }

.chapter-vote-summary {
  display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px 14px;
  margin:0 0 12px; padding:7px 12px; border-radius:var(--ui-radius);
  border:1px solid var(--ui-edge); background:var(--ui-surface-glass);
  -webkit-backdrop-filter:var(--ui-aero-blur); backdrop-filter:var(--ui-aero-blur);
  font-size:12.5px; color:var(--vp-c-text-2);
}
.chapter-vote-summary.has-error {
  border-color:color-mix(in srgb, #dc2626 42%, var(--ui-edge));
}
.chapter-vote-error {
  color:#b91c1c;
}
:global(.dark) .chapter-vote-error {
  color:#fca5a5;
}
.chapter-vote-summary-actions {
  display:inline-flex; flex-wrap:wrap; align-items:center; gap:6px;
}
.chapter-vote-reset {
  padding:2px 10px; border-radius:999px; font-size:12px;
  border:1px solid var(--ui-edge); background:var(--ui-control-bg); color:var(--vp-c-text-2);
  cursor:pointer; transition:border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}
.chapter-vote-reset:is(:hover,:focus-visible) {
  border-color:var(--vp-c-brand-1); color:var(--vp-c-brand-1); background:var(--ui-control-hover);
}

.vp-doc .chapter-card.is-interactive { position:relative; }
.vp-doc .chapter-card.is-interactive.is-featured,
.vp-doc .chapter-card.is-voteable.is-liked {
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 42%, var(--ui-edge));
}
.vp-doc .chapter-card.is-voteable.is-disliked {
  opacity:.46; filter:saturate(.35); border-style:dashed;
}
.vp-doc .chapter-card.is-voteable.is-disliked:is(:hover,:focus-within) {
  opacity:.78;
}
.vp-doc .chapter-card.is-voteable.is-disliked .chapter-card-title,
.vp-doc .chapter-card.is-voteable.is-disliked .chapter-card-description {
  color:var(--vp-c-text-3);
}
.vp-doc .chapter-card.is-interactive:has(.chapter-card-link:is(:hover,:focus-visible)) {
  transform:translateY(-2px);
  background:color-mix(in srgb, var(--vp-c-brand-1) 8%, var(--ui-surface-glass));
  background-image:var(--ui-aero-sheen);
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 52%, var(--ui-edge));
  box-shadow:var(--ui-sheen), 0 14px 32px -10px color-mix(in srgb, var(--vp-c-brand-1) 24%, rgb(10 24 32 / .20));
}
.vp-doc .chapter-card.is-interactive:has(.chapter-card-link:is(:hover,:focus-visible)) .chapter-card-title { color:var(--vp-c-brand-1); }
.vp-doc .chapter-card.is-interactive:has(.chapter-card-link:is(:hover,:focus-visible)) .chapter-card-arrow { opacity:1; transform:translateX(4px); }
.vp-doc .chapter-card-link {
  display:flex; flex-direction:column; text-decoration:none; color:inherit;
}
.vp-doc .chapter-card-link::after {
  content:''; position:absolute; inset:0; z-index:1; border-radius:inherit;
}
.chapter-card-actions {
  position:relative; z-index:2; margin-top:auto; padding-top:10px;
  display:flex; align-items:center; gap:6px; width:fit-content;
}
.chapter-vote-btn {
  display:inline-flex; align-items:center; gap:4px;
  padding:3px 9px; border-radius:999px; font-size:11.5px; line-height:1.4;
  border:1px solid var(--ui-edge); background:var(--ui-control-bg); color:var(--vp-c-text-2);
  cursor:pointer; transition:border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}
.chapter-vote-btn.is-like:is(:hover,:focus-visible),
.chapter-vote-btn.is-like.is-active,
.chapter-vote-btn.is-feature:is(:hover,:focus-visible),
.chapter-vote-btn.is-feature.is-active {
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 52%, transparent);
  background:color-mix(in srgb, var(--vp-c-brand-1) 14%, var(--ui-control-bg));
  color:var(--vp-c-brand-1); font-weight:550;
}
.chapter-vote-btn.is-dislike:is(:hover,:focus-visible),
.chapter-vote-btn.is-dislike.is-active {
  border-color:color-mix(in srgb, var(--vp-c-text-2) 40%, transparent);
  background:color-mix(in srgb, var(--vp-c-text-2) 12%, var(--ui-control-bg));
  color:var(--vp-c-text-1); font-weight:550;
}
.chapter-read-badge {
  display:inline-flex; align-items:center; vertical-align:1px;
  margin-inline-end:6px; padding:1px 7px; border-radius:999px;
  font-family:var(--vp-font-family-mono); font-size:11px; line-height:1.4; font-weight:600;
  letter-spacing:.02em;
}
.chapter-read-badge.is-ing,
.chapter-vote-btn.is-read-status.is-ing {
  border:1px solid color-mix(in srgb, #d97706 45%, transparent);
  background:color-mix(in srgb, #d97706 14%, var(--ui-control-bg));
  color:#b45309; font-weight:600;
}
.chapter-read-badge.is-done,
.chapter-vote-btn.is-read-status.is-done {
  border:1px solid color-mix(in srgb, #059669 45%, transparent);
  background:color-mix(in srgb, #059669 14%, var(--ui-control-bg));
  color:#047857; font-weight:600;
}
:global(.dark) .chapter-read-badge.is-ing,
:global(.dark) .chapter-vote-btn.is-read-status.is-ing {
  color:#fbbf24;
}
:global(.dark) .chapter-read-badge.is-done,
:global(.dark) .chapter-vote-btn.is-read-status.is-done {
  color:#34d399;
}
.chapter-vote-btn.is-read-status {
  margin-inline-start:2px;
}
.chapter-vote-btn.is-read-status:not(.is-ing):not(.is-done):is(:hover,:focus-visible) {
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 42%, transparent);
  color:var(--vp-c-text-1);
}
.chapter-card-meta {
  display:flex; flex-wrap:wrap; align-items:center; gap:6px 12px;
  font-size:12px; color:var(--vp-c-text-2); margin-bottom:6px;
}
.chapter-meta-pill {
  display:inline-flex; align-items:center; padding:1px 9px; border-radius:var(--ui-radius-pill);
  border:1px solid color-mix(in srgb, var(--vp-c-brand-1) 24%, var(--ui-edge));
  background:color-mix(in srgb, var(--vp-c-brand-1) 10%, var(--ui-control-bg));
  box-shadow:var(--ui-sheen);
  color:var(--vp-c-brand-1); font-size:11.5px; font-weight:500;
}
.chapter-card-authorship {
  display:inline-flex; align-items:center; gap:4px;
  padding:0 7px; border-radius:999px; font-size:11px; line-height:1.55; font-weight:550; white-space:nowrap;
  border:1px solid color-mix(in srgb, var(--vp-c-text-2) 28%, transparent);
  background:color-mix(in srgb, var(--vp-c-text-2) 7%, transparent);
  color:var(--vp-c-text-2);
}
.chapter-card-authorship[data-authorship='human'] {
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 42%, transparent);
  background:color-mix(in srgb, var(--vp-c-brand-1) 12%, transparent);
  color:var(--vp-c-brand-1);
}
.chapter-card-authorship svg { flex:none; }
.chapter-card-featured {
  padding:0 7px; border:1px solid color-mix(in srgb, var(--vp-c-brand-1) 45%, transparent);
  border-radius:999px; color:var(--vp-c-brand-1); font-size:11px; line-height:1.55; white-space:nowrap;
}
.chapter-card-title {
  display:flex; align-items:baseline; justify-content:space-between; gap:16px;
  font-size:18px; line-height:1.5; font-weight:600; text-wrap:pretty;
}
.chapter-card-arrow {
  flex:none; color:var(--vp-c-brand-1); font-size:16px; font-weight:400; opacity:.55;
  transition:transform 180ms ease, opacity 160ms ease;
}
.chapter-card:is(:hover,:focus-visible) .chapter-card-title { color:var(--vp-c-brand-1); }
.chapter-card:is(:hover,:focus-visible) .chapter-card-arrow { opacity:1; transform:translateX(4px); }
.chapter-card-description {
  margin-top:6px; color:var(--vp-c-text-2); font-size:13.5px; line-height:1.75; max-width:68ch;
  display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;
}

/* Style-specific typographic polish while preserving airy readability */
.chapter-cards[data-index='paper'] .chapter-card-title { font-family:'Seagull Academic Serif',SimSun,serif; }
.chapter-cards[data-index='pixel'] .chapter-no {
  font-family:var(--vp-font-family-mono); font-style:normal; font-size:12.5px;
  color:var(--vp-c-brand-1); opacity:.78;
}
.chapter-cards[data-index='pixel'] .chapter-card { border-left:2px solid transparent; }
.chapter-cards[data-index='pixel'] .chapter-card:is(:hover,:focus-visible) { border-left-color:var(--pixel-signal); }
.chapter-cards[data-index='pixel'] .chapter-card-title { font-family:var(--mh-serif); }
.chapter-cards[data-index='cinema'] .chapter-no { font-size:16px; color:var(--vp-c-brand-1); opacity:.8; }
.chapter-cards[data-index='cinema'] .chapter-card-title { font:500 18.5px/1.55 'Seagull Academic Serif',SimSun,serif; }
.chapter-cards[data-index='grace'] .chapter-no {
  color:var(--vp-c-brand-1); font-style:normal; font-size:14px; letter-spacing:.04em;
}
.chapter-cards[data-index='grace'] .chapter-card-title { font-family:var(--grace-serif); }

@media (max-width:640px) {
  .vp-doc .chapter-card { grid-template-columns:26px minmax(0,1fr); column-gap:10px; padding:15px 8px; }
  .chapter-card-title { font-size:16.5px; }
  .chapter-card-meta { font-size:11px; gap:4px 8px; }
}
</style>
