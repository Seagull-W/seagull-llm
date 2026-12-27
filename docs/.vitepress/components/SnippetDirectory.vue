<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { snippetCategories } from '../snippet-categories'
import ChapterCards from './ChapterCards.vue'

const active = ref<string>('all')
const totalCount = snippetCategories.reduce((sum, cat) => sum + cat.items.length, 0)
const validIds = new Set(snippetCategories.map(cat => cat.id))

const visibleCategories = computed(() =>
  active.value === 'all'
    ? snippetCategories
    : snippetCategories.filter(cat => cat.id === active.value)
)

function readCategoryFromUrl() {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  const param = url.searchParams.get('category') || ''
  const hash = decodeURIComponent(url.hash.replace(/^#/, ''))
  if (validIds.has(param)) active.value = param
  else if (validIds.has(hash)) active.value = hash
  else active.value = 'all'
}

function selectCategory(id: string) {
  active.value = id
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (id === 'all') {
    url.searchParams.delete('category')
  } else {
    url.searchParams.set('category', id)
  }
  url.hash = ''
  window.history.replaceState(window.history.state, '', url.pathname + url.search)
}

onMounted(() => {
  readCategoryFromUrl()
  window.addEventListener('popstate', readCategoryFromUrl)
})

onUnmounted(() => {
  window.removeEventListener('popstate', readCategoryFromUrl)
})
</script>

<template>
  <div class="snippet-directory">
    <nav class="snippet-filter" aria-label="Snippet 子分类筛选">
      <div class="snippet-filter-group" role="group" aria-label="Snippet 子分类筛选">
        <button
          type="button"
          class="snippet-pill"
          :aria-pressed="active === 'all'"
          @click="selectCategory('all')"
        >
          <span>全部</span>
          <span class="snippet-pill-count">{{ totalCount }}</span>
        </button>
        <button
          v-for="cat in snippetCategories"
          :key="cat.id"
          type="button"
          class="snippet-pill"
          :aria-pressed="active === cat.id"
          @click="selectCategory(cat.id)"
        >
          <span>{{ cat.title }}</span>
          <span class="snippet-pill-count">{{ cat.items.length }}</span>
        </button>
      </div>
    </nav>

    <section
      v-for="cat in visibleCategories"
      :key="cat.id"
      class="document-section note-panel"
      :aria-labelledby="'snippet-' + cat.id"
    >
      <div class="snippet-cat-head">
        <h2 :id="'snippet-' + cat.id" tabindex="-1">
          {{ cat.title }}
          <span class="snippet-cat-count">{{ cat.items.length }} 篇</span>
          <a class="header-anchor" :href="'#snippet-' + cat.id" :aria-label="'链接到 ' + cat.title">&#8203;</a>
        </h2>
        <p class="snippet-cat-desc">{{ cat.description }}</p>
      </div>

      <ChapterCards :items="cat.items" />

      <div v-if="cat.resources?.length" class="snippet-resources">
        <h3 class="snippet-resources-title">配套资料</h3>
        <p v-if="cat.resourcesNote" class="snippet-resources-note">{{ cat.resourcesNote }}</p>
        <ul>
          <li v-for="res in cat.resources" :key="res.href">
            <a
              v-if="res.external"
              :href="res.href"
              target="_blank"
              rel="noreferrer"
            >{{ res.label }}</a>
            <a v-else :href="withBase(res.href)">{{ res.label }}</a>
            <span v-if="res.note">{{ res.note }}</span>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.snippet-directory {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.snippet-filter {
  margin: 0 0 6px;
}

.snippet-filter-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.snippet-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid var(--ui-edge);
  background: var(--ui-control-bg);
  -webkit-backdrop-filter: var(--ui-aero-blur);
  backdrop-filter: var(--ui-aero-blur);
  color: var(--vp-c-text-2);
  font-size: 13px;
  line-height: 1.4;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}

.snippet-pill:hover {
  color: var(--vp-c-text-1);
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 42%, var(--ui-edge));
}

.snippet-pill[aria-pressed='true'] {
  background: color-mix(in srgb, var(--vp-c-brand-1) 14%, var(--ui-control-bg));
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 55%, var(--ui-edge));
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.snippet-pill:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.snippet-pill-count {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}

.snippet-cat-head {
  margin-bottom: 14px;
  padding: 12px 16px;
  border: 1px solid var(--ui-edge);
  border-radius: var(--ui-radius);
  background: var(--ui-surface-glass);
  background-image: var(--ui-aero-sheen);
  -webkit-backdrop-filter: var(--ui-aero-blur);
  backdrop-filter: var(--ui-aero-blur);
  box-shadow: var(--ui-sheen), var(--ui-shadow-sm);
}

.snippet-cat-head h2 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 6px;
  padding: 0;
  border: 0;
}

.snippet-cat-count {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  border: 1px solid var(--ui-edge);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}

.snippet-cat-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.snippet-resources {
  margin-top: 12px;
  padding: 14px 18px;
  border: 1px solid var(--ui-edge);
  border-radius: var(--ui-radius);
  background: var(--ui-surface-glass);
  background-image: var(--ui-aero-sheen);
  -webkit-backdrop-filter: var(--ui-aero-blur);
  backdrop-filter: var(--ui-aero-blur);
  box-shadow: var(--ui-sheen), var(--ui-shadow-sm);
}

.snippet-resources-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.snippet-resources-note {
  margin: 0 0 8px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--vp-c-text-2);
}

.snippet-resources ul {
  margin: 0;
  padding-left: 18px;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.snippet-resources a {
  color: var(--vp-c-brand-1);
}
</style>
