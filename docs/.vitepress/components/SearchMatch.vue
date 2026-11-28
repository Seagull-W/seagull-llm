<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ text: string; pattern: RegExp | null }>()
const parts = computed(() => props.pattern ? props.text.split(props.pattern) : [props.text])
</script>

<template>
  <template v-for="(part, i) in parts" :key="i"><mark v-if="i % 2">{{ part }}</mark><template v-else>{{ part }}</template></template>
</template>

<style scoped>
mark {
  background:color-mix(in srgb, var(--vp-c-brand-1) 18%, transparent);
  color:var(--vp-c-text-1);
  border-radius:var(--ui-radius-sm);
}
</style>
