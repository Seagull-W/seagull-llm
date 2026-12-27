<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { withBase } from 'vitepress'
import { researchCards } from '../research-sidebar'
import { useResearchFeatured } from '../composables/useResearchFeatured'
import ChapterCards from './ChapterCards.vue'

const featuredOnly = shallowRef(false)
const { isFeatured, toggleFeatured, hasOverride, resetFeatured, syncError } = useResearchFeatured()

const defaultFeaturedByLink = new Map(researchCards.map(card => [card.link, Boolean(card.featured)]))

const resolvedResearchCards = computed(() =>
  researchCards.map(card => ({
    ...card,
    featured: isFeatured(card.link, card.featured),
  })),
)

const displayedFeaturedCards = computed(() =>
  resolvedResearchCards.value.filter(card => card.featured),
)

const hasCustomFeatured = computed(() =>
  researchCards.some(card => hasOverride(card.link, card.featured)),
)

function onToggleFeatured(link: string) {
  toggleFeatured(link, defaultFeaturedByLink.get(link) ?? false)
}

watch(
  () => displayedFeaturedCards.value.length,
  count => {
    if (count === 0) featuredOnly.value = false
  },
)
</script>

<template>
  <section v-if="displayedFeaturedCards.length" class="research-section" aria-labelledby="精选调研">
    <h2 id="精选调研">精选调研</h2>
    <div class="featured-grid">
      <div v-for="card in displayedFeaturedCards" :key="card.link" class="featured-card">
        <a class="featured-card-link" :href="withBase(card.link)">
          <span class="featured-meta">
            <span class="featured-label">精选</span>
            <span v-if="card.authorship" class="featured-authorship" :data-authorship="card.authorship" :title="card.authorship === 'human' ? '人工调研' : 'AI 调研'">
              <svg v-if="card.authorship === 'human'" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="4.75" r="2.75" /><path d="M2.75 13.75c0-2.6 2.35-4.25 5.25-4.25s5.25 1.65 5.25 4.25" /></svg>
              <svg v-else width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.25L9.55 6.45L14.75 8L9.55 9.55L8 14.75L6.45 9.55L1.25 8L6.45 6.45Z" /></svg>
              {{ card.authorship === 'human' ? '人工' : 'AI' }}
            </span>
            <time :datetime="card.date">{{ card.date }}</time>
          </span>
          <span class="featured-title">{{ card.title }}<span class="featured-arrow" aria-hidden="true">→</span></span>
          <span class="featured-note">{{ card.featuredNote || card.description }}</span>
        </a>
        <div class="featured-card-actions">
          <button
            type="button"
            class="featured-toggle-btn"
            :aria-pressed="true"
            :aria-label="card.title + '：取消精选'"
            title="取消精选"
            @click="onToggleFeatured(card.link)"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5 9.95 5.45l4.35.63-3.15 3.07.74 4.35L8 11.45 4.11 13.5l.74-4.35L1.7 6.08l4.35-.63L8 1.5Z" /></svg>
            <span>取消精选</span>
          </button>
        </div>
      </div>
    </div>
  </section>

  <section class="research-section" aria-labelledby="调研记录">
    <div class="research-heading">
      <h2 id="调研记录">全部调研</h2>
      <div v-if="displayedFeaturedCards.length" class="research-filter" role="group" aria-label="筛选调研文章">
        <button type="button" :aria-pressed="!featuredOnly" aria-controls="research-list" @click="featuredOnly = false">全部 ({{ resolvedResearchCards.length }})</button>
        <button type="button" :aria-pressed="featuredOnly" aria-controls="research-list" @click="featuredOnly = true">仅看精选 ({{ displayedFeaturedCards.length }})</button>
      </div>
    </div>
    <div v-if="hasCustomFeatured || syncError" class="research-featured-summary" :class="{ 'has-error': Boolean(syncError) }" role="status" aria-live="polite">
      <span v-if="syncError" class="research-featured-error">{{ syncError }}</span>
      <span v-else>已自定义精选（当前 {{ displayedFeaturedCards.length }} 篇）</span>
      <button v-if="hasCustomFeatured" type="button" class="research-featured-reset" @click="resetFeatured()">恢复默认精选</button>
    </div>
    <ChapterCards
      id="research-list"
      :items="featuredOnly ? displayedFeaturedCards : resolvedResearchCards"
      featureable
      @toggle-featured="onToggleFeatured"
    />
  </section>
</template>

<style scoped>
.research-section + .research-section { margin-top:36px; }
.research-section h2 {
  display:inline-flex; align-items:center; gap:8px; margin:0 0 14px; padding:5px 16px; font-size:19px;
  border:1px solid var(--ui-edge); border-radius:var(--ui-radius-pill);
  background:var(--ui-surface-glass); background-image:var(--ui-aero-sheen);
  -webkit-backdrop-filter:var(--ui-aero-blur); backdrop-filter:var(--ui-aero-blur);
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm); color:var(--vp-c-text-1);
}
.featured-grid { display:grid; gap:16px; grid-template-columns:minmax(0,1fr); }
@media (min-width:768px) {
  .featured-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .featured-card:only-child { grid-column:1/-1; }
}
.vp-doc .featured-card {
  position:relative; display:flex; flex-direction:column; gap:12px; padding:clamp(16px,3vw,26px);
  background:var(--vp-c-bg-soft); border:1px solid var(--vp-c-divider);
  border-inline-start:3px solid var(--vp-c-brand-1);
  color:var(--vp-c-text-1); overflow-wrap:anywhere;
}
.vp-doc .featured-card-link {
  display:flex; flex-direction:column; gap:10px; text-decoration:none; color:inherit;
}
.vp-doc .featured-card-link::after {
  content:''; position:absolute; inset:0; z-index:1;
}
.vp-doc .featured-card-link:focus-visible { outline:none; }
.featured-card:has(.featured-card-link:focus-visible) { outline:2px solid var(--vp-c-brand-1); outline-offset:2px; }
.featured-card-actions {
  position:relative; z-index:2; margin-top:auto; width:fit-content;
}
.featured-toggle-btn {
  display:inline-flex; align-items:center; gap:4px;
  padding:3px 9px; border-radius:999px; font-size:11.5px; line-height:1.4;
  border:1px solid color-mix(in srgb, var(--vp-c-brand-1) 52%, transparent);
  background:color-mix(in srgb, var(--vp-c-brand-1) 14%, var(--vp-c-bg));
  color:var(--vp-c-brand-1); font-weight:550; cursor:pointer;
  transition:border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}
.featured-toggle-btn:is(:hover,:focus-visible) {
  border-color:color-mix(in srgb, var(--vp-c-text-2) 40%, transparent);
  background:color-mix(in srgb, var(--vp-c-text-2) 12%, var(--vp-c-bg));
  color:var(--vp-c-text-1);
}
.featured-meta { display:flex; flex-wrap:wrap; align-items:center; gap:10px; font-size:12px; font-variant-numeric:tabular-nums; color:var(--vp-c-text-2); }
.featured-label { border:1px solid currentColor; border-radius:999px; padding:1px 8px; font-size:11px; line-height:1.5; }
.featured-authorship {
  display:inline-flex; align-items:center; gap:4px;
  padding:1px 8px; border-radius:999px; font-size:11px; line-height:1.5; font-weight:550; white-space:nowrap;
  border:1px solid color-mix(in srgb, var(--vp-c-text-2) 28%, transparent);
  background:color-mix(in srgb, var(--vp-c-text-2) 7%, transparent);
  color:var(--vp-c-text-2);
}
.featured-authorship[data-authorship='human'] {
  border-color:color-mix(in srgb, var(--vp-c-brand-1) 42%, transparent);
  background:color-mix(in srgb, var(--vp-c-brand-1) 12%, transparent);
  color:var(--vp-c-brand-1);
}
.featured-authorship svg { flex:none; }
.featured-title { display:flex; justify-content:space-between; gap:14px; font:600 clamp(18px,2vw,22px)/1.55 'Seagull Academic Serif',SimSun,serif; }
.featured-arrow { flex:none; color:var(--vp-c-brand-1); font:400 18px/1.6 var(--vp-font-family-base); }
.featured-note { max-width:60em; font-size:14px; font-weight:400; line-height:1.8; color:var(--vp-c-text-2); }
.featured-card:has(.featured-card-link:is(:hover,:focus-visible)) .featured-title { color:var(--vp-c-brand-1); }
.research-heading { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px 16px; margin-bottom:8px; }
.research-heading h2 { margin:0; }
.research-filter {
  display:inline-flex; padding:3px; gap:2px; border:1px solid var(--ui-edge); border-radius:var(--ui-radius-pill);
  background:var(--ui-surface-glass); background-image:var(--ui-aero-sheen);
  -webkit-backdrop-filter:var(--ui-aero-blur); backdrop-filter:var(--ui-aero-blur);
  box-shadow:var(--ui-sheen), var(--ui-shadow-sm);
}
.research-filter button {
  border-radius:var(--ui-radius-pill); padding:4px 12px; font-size:12.5px; color:var(--vp-c-text-2);
  transition:background-color 150ms ease, color 150ms ease;
}
.research-filter button:hover { color:var(--vp-c-text-1); }
.research-filter button[aria-pressed='true'] {
  background:color-mix(in srgb, var(--vp-c-brand-1) 16%, var(--vp-c-bg-alt));
  color:var(--vp-c-brand-1); font-weight:600;
  box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--vp-c-brand-1) 34%, transparent);
}
.research-featured-summary {
  display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px 14px;
  margin:0 0 12px; padding:7px 12px; border-radius:var(--ui-radius);
  border:1px solid var(--ui-edge); background:var(--ui-surface-glass);
  -webkit-backdrop-filter:var(--ui-aero-blur); backdrop-filter:var(--ui-aero-blur);
  font-size:12.5px; color:var(--vp-c-text-2);
}
.research-featured-summary.has-error {
  border-color:color-mix(in srgb, #dc2626 42%, var(--ui-edge));
}
.research-featured-error {
  color:#b91c1c;
}
:global(.dark) .research-featured-error {
  color:#fca5a5;
}
.research-featured-reset {
  padding:2px 10px; border-radius:999px; font-size:12px;
  border:1px solid var(--ui-edge); background:var(--ui-control-bg); color:var(--vp-c-text-2);
  cursor:pointer; transition:border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}
.research-featured-reset:is(:hover,:focus-visible) {
  border-color:var(--vp-c-brand-1); color:var(--vp-c-brand-1); background:var(--ui-control-hover);
}
.featured-toggle-btn:focus-visible, .research-filter button:focus-visible, .research-featured-reset:focus-visible { outline:2px solid var(--vp-c-brand-1); outline-offset:2px; }
</style>
