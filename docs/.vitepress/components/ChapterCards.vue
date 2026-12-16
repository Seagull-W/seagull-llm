<script setup lang="ts">
import { withBase } from 'vitepress'
import { maturityLabels, type Maturity } from '../content-catalog'
import { useVisualStyle } from '../theme/visual-styles'
import MaturityIcon from './MaturityIcon.vue'

defineProps<{ items: {
  title: string
  link: string
  description: string
  label?: string
  date?: string
  authorship?: 'human' | 'ai'
  maturity?: Maturity
  featured?: boolean
}[] }>()
const visual = useVisualStyle()
</script>

<template>
  <nav class="chapter-cards" :class="{ 'is-two-col': items.length >= 6 }" aria-label="文章列表" :data-index="visual.iconSet">
    <a v-for="(item,i) in items" :key="item.link" class="chapter-card" :href="withBase(item.link)">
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
.chapter-body { min-width:0; display:flex; flex-direction:column; }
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
