import { computed, inject, onMounted, onUnmounted, ref, type ComputedRef, type InjectionKey, type Ref } from 'vue'

export interface VisualStyle {
  id: string
  name: string
  description: string
  collectionTitle: string
  closingTitle: string
  version: number
  iconSet: 'paper' | 'pixel' | 'cinema' | 'grace' | 'pigment'
  assets: { heroLight: string; heroDark: string; mobile: string; mobileDark?: string; coverLight: string; coverDark: string; closing: string; closingDark?: string; closingMobile?: string; closingMobileDark?: string; logo: string; shuffleDie?: string }
  icons?: Record<string, string>
  sectionArt?: Record<string, string>
  sectionPhotos?: Record<string, { src: string; night?: string }>
}

declare const __SEAGULL_THEME_IMAGES__: Record<string, string>

export function themeImagePath(path: string): string {
  return typeof __SEAGULL_THEME_IMAGES__ === 'undefined' ? path : __SEAGULL_THEME_IMAGES__[path] ?? path
}

export function styleImageGroups(style: VisualStyle): Record<string, string | undefined>[] {
  const groups: Record<string, string | undefined>[] = [style.assets]
  if (style.icons) groups.push(style.icons)
  if (style.sectionArt) groups.push(style.sectionArt)
  if (style.sectionPhotos) groups.push(...Object.values(style.sectionPhotos))
  return groups
}

// A style is a coordinated asset set, not a light/dark theme. Add complete sets here.
export const visualStyles = {
  'paper-coast': {
    id: 'paper-coast', name: '分形', version: 2.0, iconSet: 'paper',
    description: '复平面、反演与无限嵌套', collectionTitle: '专栏目录', closingTitle: '卷尾',
    assets: {
      logo: '/logo-fractal.svg',
      heroLight: '/images/fractal/fractal-hero-day.webp',
      heroDark: '/images/fractal/fractal-hero-night.webp',
      mobile: '/images/fractal/fractal-mobile-day.webp',
      mobileDark: '/images/fractal/fractal-mobile-night.webp',
      coverLight: '/images/fractal/fractal-cover-day.webp',
      coverDark: '/images/fractal/fractal-cover-night.webp',
      closing: '/images/fractal/fractal-closing-day.webp',
      closingDark: '/images/fractal/fractal-closing-night.webp',
      closingMobile: '/images/fractal/fractal-closing-day-small.webp',
      closingMobileDark: '/images/fractal/fractal-closing-night-small.webp',
    },
  },
  'pixel-voyage': {
    id: 'pixel-voyage', name: '怪物猎人', version: 2.0, iconSet: 'pixel',
    description: '古龙、太刀与狩猎场', collectionTitle: '狩猎栏目', closingTitle: '归巢',
    assets: {
      logo: '/logo-monster-hunter.svg',
      heroLight: '/images/monster-hunter/immersive/zinogre-thunder-2k.webp',
      heroDark: '/images/monster-hunter/immersive/fatalis-schrade.webp',
      mobile: '/images/monster-hunter/immersive/zinogre-thunder-2k.webp',
      mobileDark: '/images/monster-hunter/immersive/fatalis-schrade.webp',
      shuffleDie: '/images/pixel-voyage/cliff-dice.png',
      coverLight: '/images/monster-hunter/cover-mh-day.webp',
      coverDark: '/images/monster-hunter/cover-mh-night.webp',
      closing: '/images/monster-hunter/immersive/hinoa-minoto-sakura.webp',
      closingDark: '/images/monster-hunter/immersive/longsword-kamura-2k.webp',
    },
    icons: Object.fromEntries(Object.entries({ cs336: 'chip', 'rl-book': 'repeat', 'westlake-rl': 'book', papers: 'papers', research: 'magnifier', snippet: 'terminal', 'rust-notes': 'terminal', 'linux-notes': 'layers', videos: 'play', tags: 'tag' }).map(([section, icon]) => [section, `/images/pixel-voyage/icons/${icon}.png`])),
    sectionArt: Object.fromEntries(Object.entries({ cs336: 'learning', 'rl-book': 'learning', 'westlake-rl': 'learning', papers: 'reading', research: 'reading', tags: 'reading', snippet: 'systems', 'rust-notes': 'systems', 'linux-notes': 'systems' }).map(([section, art]) => [section, `/images/pixel-voyage/${art}.png`])),
  },
  'along-the-way': {
    id: 'along-the-way', name: '灿烂人生', version: 1.1, iconSet: 'cinema',
    description: '窗光、远方与生活', collectionTitle: '镜头索引', closingTitle: '片尾',
    assets: {
      logo: '/logo-along-the-way.svg',
      heroLight: '/images/along-way/train-rest.webp',
      heroDark: '/images/along-way/night-window.webp',
      mobile: '/images/along-way/train-rest-small.webp',
      mobileDark: '/images/along-way/night-window-small.webp',
      coverLight: '/images/along-way/cover-light.webp',
      coverDark: '/images/along-way/cover-dark.webp',
      closing: '/images/along-way/country-road.webp',
      closingDark: '/images/along-way/night-window.webp',
      closingMobile: '/images/along-way/country-road-small.webp',
      closingMobileDark: '/images/along-way/night-window-small.webp',
    },
    sectionPhotos: {
      cs336: { src: '/images/along-way/study-small.webp' },
      'rl-book': { src: '/images/along-way/country-road-small.webp' },
      'westlake-rl': { src: '/images/along-way/fjord-small.webp' },
      papers: { src: '/images/along-way/room-day-small.webp', night: '/images/along-way/room-night-small.webp' },
      research: { src: '/images/along-way/night-window-small.webp' },
      snippet: { src: '/images/along-way/train-detail-small.webp' },
      'rust-notes': { src: '/images/along-way/train-detail-small.webp' },
      'linux-notes': { src: '/images/along-way/train-rest-small.webp' },
      tags: { src: '/images/along-way/fjord-small.webp' },
    },
  },
  'grace-archive': {
    id: 'grace-archive', name: '艾尔登法环', version: 1.2, iconSet: 'grace',
    description: '幽影黄金与群星暗月', collectionTitle: '栏目索引', closingTitle: '卷末印记',
    assets: {
      logo: '/logo-grace-archive.svg',
      heroLight: '/images/grace-archive/immersive/scadutree-2k.webp',
      heroDark: '/images/grace-archive/immersive/ranni-stars-hd.webp',
      mobile: '/images/grace-archive/immersive/scadutree-2k.webp',
      mobileDark: '/images/grace-archive/immersive/ranni-stars-hd.webp',
      coverLight: '/images/grace-archive/cover-grace-day.webp',
      coverDark: '/images/grace-archive/cover-grace-night.webp',
      closing: '/images/grace-archive/closing/rest-day.webp',
      closingDark: '/images/grace-archive/closing/rest-night.webp',
      closingMobile: '/images/grace-archive/closing/rest-day-small.webp',
      closingMobileDark: '/images/grace-archive/closing/rest-night-small.webp',
    },
  },
  // Pigment paints its fields with CSS. The SVG covers serve the style handbook,
  // and the hero slots point at them only to satisfy the shared asset shape.
  pigment: {
    id: 'pigment', name: 'Pigment', version: 1.0, iconSet: 'pigment',
    description: '六种历史名色的纯色', collectionTitle: '色票索引', closingTitle: '卷尾',
    assets: {
      logo: '/logo-pigment.svg',
      heroLight: '/images/pigment/cover-day.svg',
      heroDark: '/images/pigment/cover-night.svg',
      mobile: '/images/pigment/cover-day.svg',
      mobileDark: '/images/pigment/cover-night.svg',
      coverLight: '/images/pigment/cover-day.svg',
      coverDark: '/images/pigment/cover-night.svg',
      closing: '/images/pigment/cover-day.svg',
      closingDark: '/images/pigment/cover-night.svg',
    },
  },
} satisfies Record<string, VisualStyle>

// The build injects the same image map into the browser and SSR bundles.
// The dev server and standalone Node consumers read the originals in public/.
if (typeof __SEAGULL_THEME_IMAGES__ !== 'undefined') {
  for (const style of Object.values(visualStyles)) {
    for (const images of styleImageGroups(style)) {
      for (const [key, path] of Object.entries(images)) {
        if (path) images[key] = themeImagePath(path)
      }
    }
  }
}

export type VisualStyleId = keyof typeof visualStyles
export const defaultVisualStyle: VisualStyleId = 'paper-coast'
export const visualStyleStorageKey = 'seagull-visual-style'
export const heroMobileMedia = '(max-width: 639px)'
export const gracePortraitMedia = '(max-aspect-ratio: 1/1)'
export function hasHomeSearch(style: VisualStyle): boolean {
  return style.iconSet === 'paper' || style.iconSet === 'cinema'
}
export function heroMediaFor(style: VisualStyle) {
  return style.iconSet === 'grace' ? gracePortraitMedia : heroMobileMedia
}
export function heroImageFor(style: VisualStyle, dark: boolean, mobile: boolean): string {
  const assets = style.assets
  if (mobile) return dark ? assets.mobileDark || assets.mobile : assets.mobile
  return dark ? assets.heroDark : assets.heroLight
}
export function closingImageFor(style: VisualStyle, dark: boolean, mobile = false): string {
  const { closing, closingDark, closingMobile, closingMobileDark } = style.assets
  if (mobile && closingMobile) return dark && closingMobileDark ? closingMobileDark : closingMobile
  return dark && closingDark ? closingDark : closing
}

// Runs before stylesheets and VitePress's own appearance script, so use the
// persisted preference (or the system scheme) rather than the initial DOM.
export function pageArtPreload(base: string, resolveImage: (path: string) => string = themeImagePath, isHome = true) {
  const styles = (isHome
    ? Object.values(visualStyles)
    : [visualStyles['grace-archive'], visualStyles['pixel-voyage'], visualStyles['paper-coast']])
    // Pigment has no picture to preload; its first paint is pure CSS.
    .filter(style => style.iconSet !== 'pigment')
  const paths = Object.fromEntries(styles.map(style => [
    style.id,
    [false, true].map(mobile => [false, true].map(dark =>
      base.replace(/\/$/, '') + resolveImage(heroImageFor(style, dark, mobile)))),
  ]))
  return `(()=>{
    const paths=${JSON.stringify(paths)};
    let style, scheme;
    try {
      style=localStorage.getItem('${visualStyleStorageKey}');
      scheme=localStorage.getItem('vitepress-theme-appearance');
    } catch {}
    const known=${JSON.stringify(Object.keys(visualStyles))};
    const active=known.includes(style)?style:'${defaultVisualStyle}';
    const sources=Object.hasOwn(paths,active)?paths[active]:undefined;
    if (!sources) return;
    const dark=!scheme||scheme==='auto'?matchMedia('(prefers-color-scheme: dark)').matches:scheme==='dark';
    const link=document.createElement('link');
    link.rel='preload';
    link.as='image';
    link.fetchPriority='high';
    link.href=sources[+matchMedia(active==='grace-archive'?'${gracePortraitMedia}':'${heroMobileMedia}').matches][+dark];
    document.head.appendChild(link);
  })()`
}
export function resolveVisualStyle(value: unknown): VisualStyleId {
  return typeof value === 'string' && Object.hasOwn(visualStyles, value) ? value as VisualStyleId : defaultVisualStyle
}
// Runs before page rendering; only a known ID may become an HTML attribute.
export const visualStyleBoot = `(()=>{let s='${defaultVisualStyle}';try{const v=localStorage.getItem('${visualStyleStorageKey}');if(${JSON.stringify(Object.keys(visualStyles))}.includes(v))s=v}catch{}document.documentElement.dataset.visualStyle=s})()`

export interface VisualStyleControls { selected: Ref<VisualStyleId>; select: (value: unknown) => void }
export const visualStyleControlsKey: InjectionKey<VisualStyleControls> = Symbol('visual-style-controls')
export function createVisualStyleControls(): VisualStyleControls {
  // State belongs to each layout instance; never shared between SSR requests.
  const selected = ref<VisualStyleId>(defaultVisualStyle)
  function apply(value: unknown) {
    selected.value = resolveVisualStyle(value)
    if (typeof document !== 'undefined') document.documentElement.dataset.visualStyle = selected.value
  }
  function select(value: unknown) {
    apply(value)
    try { localStorage.setItem(visualStyleStorageKey, selected.value) } catch { /* In-memory choice still works. */ }
  }
  function sync(event: StorageEvent) {
    if (event.key === visualStyleStorageKey || event.key === null) apply(event.newValue)
  }
  onMounted(() => {
    apply(document.documentElement.dataset.visualStyle)
    try { apply(localStorage.getItem(visualStyleStorageKey)) } catch { /* Storage may be disabled. */ }
    window.addEventListener('storage', sync)
  })
  onUnmounted(() => window.removeEventListener('storage', sync))
  return { selected, select }
}
export const visualStyleKey: InjectionKey<ComputedRef<VisualStyle>> = Symbol('visual-style')
export function useVisualStyle() {
  return inject(visualStyleKey, computed(() => visualStyles[defaultVisualStyle]))
}
