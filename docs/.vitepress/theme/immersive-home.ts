import { inject, onMounted, onUnmounted, ref, type InjectionKey, type Ref } from 'vue'
import { themeImagePath, type VisualStyleId } from './visual-styles.ts'
import { defaultPigment, pigments, pigmentScenePrefix } from './pigment.ts'

export type HomeMode = 'immersive' | 'standard'

export type SceneKind = 'hybrid' | 'shader' | 'video' | 'sculpture' | 'fractal' | 'pigment'

export type FractalId =
  | 'mandelbrot'
  | 'julia'
  | 'burning-ship'
  | 'newton'
  | 'apollonian'
  | 'mandelbox'

export type ShaderWorld =
  | 'grace-scadutree'
  | 'grace-flame'
  | 'grace-ranni-stars'
  | 'grace-ranni-video'
  | 'grace-sculpture'
  | 'paper-mist-sculpture'
  | 'paper-mist-gull'
  | 'paper-gull'
  | 'paper-generative'
  | 'mh-fatalis'
  | 'mh-zinogre'
  | 'mh-rajang'
  | 'mh-longsword'
  | 'mh-rise-heroines'
  | 'mh-elders'
  | 'mh-sculpture'
  | 'cinema-home'
  | 'cinema-journey'
  | 'cinema-generative'
  | 'pigment-field'
export type ParticlePreset =
  | 'grace-leaves'
  | 'embers'
  | 'nokron-stars'
  | 'paper-petals'
  | 'mh-thunder'
  | 'mh-golden-sparks'
  | 'mh-crimson-slash'
  | 'mh-sakura'
  | 'cinema-dust'
  | 'generative-flow'
  | 'none'

export type SceneTone = 'dark' | 'light' | 'auto'

export type SceneAccent = 'gold' | 'ember' | 'crimson' | 'astral' | 'teal' | 'cobalt' | 'warm' | 'fractal' | 'pigment'

export interface ImmersiveScene {
  id: string
  styleId: VisualStyleId
  title: string
  titleDark?: string
  eyebrow: string
  eyebrowDark?: string
  subtitle: string
  subtitleDark?: string
  badge: string
  kind: SceneKind
  fractalId?: FractalId
  shaderWorld: ShaderWorld
  particlePreset: ParticlePreset
  particlePresetDark?: ParticlePreset
  tone: SceneTone
  accent: SceneAccent
  accentDark?: SceneAccent
  /** High-resolution desktop artwork or instant video poster. */
  image?: string
  imageDark?: string
  /** Seamless-loop WebM/MP4 video slots. */
  videoWebm?: string
  videoMp4?: string
  videoWebmDark?: string
  videoMp4Dark?: string
  pixelated?: boolean
  lightOrigin?: [number, number]
  lightOriginDark?: [number, number]
  /** Normalized [x, y] (0..1 from top-left) visual focal center for portrait framing. */
  focalPoint?: [number, number]
  focalPointDark?: [number, number]
}

export const homeModeStorageKey = 'seagull-home-mode'
export const homeSceneStorageKey = 'seagull-home-scenes'
export const homeShuffleStorageKey = 'seagull-home-scene-shuffle'
export const defaultHomeMode: HomeMode = 'immersive'

export function resolveHomeMode(value: unknown): HomeMode {
  return value === 'standard' || value === 'immersive' ? value : defaultHomeMode
}

export const homeModeBoot = `(()=>{let m='${defaultHomeMode}';try{const v=localStorage.getItem('${homeModeStorageKey}');if(v==='standard'||v==='immersive')m=v}catch{}document.documentElement.dataset.homeMode=m})()`

// Pigment scenes also set the site palette. Restore it before first paint; only a
// known pigment may become an attribute.
export const pigmentBoot = `(()=>{let p='${defaultPigment}';try{const s=JSON.parse(localStorage.getItem('${homeSceneStorageKey}')||'{}');const v=s&&typeof s.pigment==='string'?s.pigment.slice(${pigmentScenePrefix.length}):'';if(${JSON.stringify(pigments.map(item => item.id))}.includes(v))p=v}catch{}document.documentElement.dataset.pigment=p})()`

export const immersiveScenes: Record<VisualStyleId, ImmersiveScene[]> = {
  'grace-archive': [
    {
      id: 'grace-scadutree',
      styleId: 'grace-archive',
      title: '幽影之地 · 黄金树之影',
      titleDark: '永恒女王 · 玛莉卡受缚',
      eyebrow: 'SHADOW OF THE ERDTREE · 幽影之地',
      eyebrowDark: 'QUEEN MARIKA · 黄金律法',
      subtitle: '2K 官方实机原帧 · 体积神光与飘落金叶',
      subtitleDark: '高清原画 · 幽暗幔帐中的金冠辉光与飘落金叶',
      badge: '2K 实景',
      kind: 'hybrid',
      shaderWorld: 'grace-scadutree',
      particlePreset: 'grace-leaves',
      tone: 'dark',
      accent: 'gold',
      image: '/images/grace-archive/immersive/scadutree-2k.webp',
      imageDark: '/images/grace-archive/immersive/marika-crucified-hd.webp',
      lightOrigin: [0.54, 0.34],
      lightOriginDark: [0.51, 0.36],
      focalPoint: [0.53, 0.34],
      focalPointDark: [0.51, 0.42],
    },
    {
      id: 'grace-melina',
      styleId: 'grace-archive',
      title: '玛莲妮亚 · 米凯拉的锋刃',
      titleDark: '梅琳娜 · 巨人火焰烧树',
      eyebrow: 'BLADE OF MIQUELLA · 圣树逆光',
      eyebrowDark: 'FORGE OF THE GIANTS · 点燃黄金树',
      subtitle: '2K 精选原画 · 圣树天光、猩红披风与浮光金尘',
      subtitleDark: '2K 游戏过场原画 · 火焰热浪与绯金余烬上升流',
      badge: '2K 实景',
      kind: 'hybrid',
      shaderWorld: 'grace-flame',
      particlePreset: 'grace-leaves',
      particlePresetDark: 'embers',
      tone: 'dark',
      accent: 'crimson',
      accentDark: 'ember',
      image: '/images/grace-archive/immersive/malenia-blade-2k.webp',
      imageDark: '/images/grace-archive/immersive/melina-forge-2k.webp',
      lightOrigin: [0.64, 0.16],
      lightOriginDark: [0.76, 0.72],
      focalPoint: [0.52, 0.34],
      focalPointDark: [0.66, 0.44],
    },
    {
      id: 'grace-ranni-stars',
      styleId: 'grace-archive',
      title: '葛孚雷 · 初始艾尔登之王',
      titleDark: '菈妮 · 群星时代暗月',
      eyebrow: 'FIRST ELDEN LORD · 怒海狮王',
      eyebrowDark: 'AGE OF STARS · 群星时代',
      subtitle: '2K 精选原画 · 宰相兽瑟洛修、怒海狂澜与黄金落叶',
      subtitleDark: '游戏结局原画 · 暗月星辉、水面微澜与灵雾',
      badge: '2K / HD',
      kind: 'hybrid',
      shaderWorld: 'grace-ranni-stars',
      particlePreset: 'grace-leaves',
      particlePresetDark: 'nokron-stars',
      tone: 'dark',
      accent: 'gold',
      accentDark: 'astral',
      image: '/images/grace-archive/immersive/godfrey-serosh-2k.webp',
      imageDark: '/images/grace-archive/immersive/ranni-stars-hd.webp',
      lightOrigin: [0.78, 0.22],
      lightOriginDark: [0.52, 0.24],
      focalPoint: [0.51, 0.42],
      focalPointDark: [0.50, 0.42],
    },
    {
      id: 'grace-ranni-live',
      styleId: 'grace-archive',
      title: '暗月魔女 · 实时循环影像',
      eyebrow: 'RANNI THE WITCH · 实时动态',
      subtitle: '1080p 无痕循环影像 · 幽蓝灵火与鼠标视差',
      badge: '动态影像',
      kind: 'video',
      shaderWorld: 'grace-ranni-video',
      particlePreset: 'nokron-stars',
      tone: 'dark',
      accent: 'astral',
      image: '/images/grace-archive/immersive/ranni-live-poster.webp',
      videoWebm: '/videos/immersive/ranni-live.webm',
      videoMp4: '/videos/immersive/ranni-live.mp4',
      lightOrigin: [0.46, 0.42],
      focalPoint: [0.48, 0.40],
    },
    {
      id: 'grace-sculpture',
      styleId: 'grace-archive',
      title: '黄金律法 · 玛莉卡 3D 粒子雕塑',
      titleDark: '暗月与魔女 · 菈妮 3D 粒子雕塑',
      eyebrow: 'PARTICLE SCULPTURE · 黄金律法',
      eyebrowDark: 'PARTICLE SCULPTURE · 暗月群星',
      subtitle: '42,000 颗体积粒子重塑人物雕像、法环与黄金树 · 拂过吹散重聚',
      subtitleDark: '42,000 颗体积粒子重塑菈妮衣褶、暗月与星海 · 拂过吹散重聚',
      badge: '3D 粒子',
      kind: 'sculpture',
      shaderWorld: 'grace-sculpture',
      particlePreset: 'none',
      tone: 'dark',
      accent: 'gold',
    },
  ],

  'paper-coast': [
    {
      id: 'fractal-mandelbrot',
      styleId: 'paper-coast',
      title: '曼德博集',
      eyebrow: 'MANDELBROT SET',
      subtitle: 'z_{n+1} = z_n² + c · 滚轮/双指无限放缩，拖拽无限平移',
      badge: '实时分形',
      kind: 'fractal',
      fractalId: 'mandelbrot',
      shaderWorld: 'paper-generative',
      particlePreset: 'none',
      tone: 'auto',
      accent: 'fractal',
      image: '/images/fractal/fractal-scene-mandelbrot-day.webp',
      imageDark: '/images/fractal/fractal-scene-mandelbrot-night.webp',
    },
    {
      id: 'fractal-julia',
      styleId: 'paper-coast',
      title: '朱利亚集',
      eyebrow: 'JULIA SET',
      subtitle: 'z_{n+1} = z_n² + c + k / z_n · 极点原像嵌套环网',
      badge: '实时分形',
      kind: 'fractal',
      fractalId: 'julia',
      shaderWorld: 'paper-generative',
      particlePreset: 'none',
      tone: 'auto',
      accent: 'fractal',
      image: '/images/fractal/fractal-scene-julia-day.webp',
      imageDark: '/images/fractal/fractal-scene-julia-night.webp',
    },
    {
      id: 'fractal-burning-ship',
      styleId: 'paper-coast',
      title: '燃烧船分形',
      eyebrow: 'BURNING SHIP',
      subtitle: 'z_{n+1} = (x_n² - y_n² + c_x) + i(2|x_n y_n| + c_y) · 非解析折痕',
      badge: '实时分形',
      kind: 'fractal',
      fractalId: 'burning-ship',
      shaderWorld: 'paper-generative',
      particlePreset: 'none',
      tone: 'auto',
      accent: 'fractal',
      image: '/images/fractal/fractal-scene-burning-ship-day.webp',
      imageDark: '/images/fractal/fractal-scene-burning-ship-night.webp',
    },
    {
      id: 'fractal-newton',
      styleId: 'paper-coast',
      title: '牛顿分形',
      eyebrow: 'NEWTON FRACTAL',
      subtitle: 'z_{n+1} = z_n - R (z_n⁴ - 1)/(4 z_n³) + c · 瓦达求根盆地',
      badge: '实时分形',
      kind: 'fractal',
      fractalId: 'newton',
      shaderWorld: 'paper-generative',
      particlePreset: 'none',
      tone: 'auto',
      accent: 'fractal',
      image: '/images/fractal/fractal-scene-newton-day.webp',
      imageDark: '/images/fractal/fractal-scene-newton-night.webp',
    },
    {
      id: 'fractal-apollonian',
      styleId: 'paper-coast',
      title: '阿波罗尼斯垫片',
      eyebrow: 'APOLLONIAN GASKET',
      subtitle: 'p ← max(1.05/|p|², 1) (2 clamp(p, -C, C) - p) · 莫比乌斯圆反演',
      badge: '实时分形',
      kind: 'fractal',
      fractalId: 'apollonian',
      shaderWorld: 'paper-generative',
      particlePreset: 'none',
      tone: 'auto',
      accent: 'fractal',
      image: '/images/fractal/fractal-scene-apollonian-day.webp',
      imageDark: '/images/fractal/fractal-scene-apollonian-night.webp',
    },
    {
      id: 'fractal-mandelbox',
      styleId: 'paper-coast',
      title: '曼德盒',
      eyebrow: 'MANDELBOX',
      subtitle: 'p ← -1.82 · ballFold(boxFold(p)) + p_0 · 负尺度仿射折叠',
      badge: '实时分形',
      kind: 'fractal',
      fractalId: 'mandelbox',
      shaderWorld: 'paper-generative',
      particlePreset: 'none',
      tone: 'auto',
      accent: 'fractal',
      image: '/images/fractal/fractal-scene-mandelbox-day.webp',
      imageDark: '/images/fractal/fractal-scene-mandelbox-night.webp',
    },
  ],

  'pixel-voyage': [
    {
      id: 'mh-fatalis',
      styleId: 'pixel-voyage',
      title: '黑龙 · 虚黑城焚天',
      eyebrow: 'FATALIS · 虚黑城决战',
      subtitle: '官方实机原帧 · 劫火热浪与红莲灰烬上升流',
      badge: '官方实景',
      kind: 'hybrid',
      shaderWorld: 'mh-fatalis',
      particlePreset: 'embers',
      tone: 'dark',
      accent: 'crimson',
      image: '/images/monster-hunter/immersive/fatalis-schrade.webp',
      lightOrigin: [0.82, 0.28],
      focalPoint: [0.40, 0.32],
    },
    {
      id: 'mh-zinogre',
      styleId: 'pixel-voyage',
      title: '超带电雷狼龙 · 雷鸣长啸',
      eyebrow: 'ZINOGRE · 苍蓝雷光',
      subtitle: '2K 官方实机原帧 · 天雷落电与跃动超带电雷光虫',
      badge: '2K 官方',
      kind: 'hybrid',
      shaderWorld: 'mh-zinogre',
      particlePreset: 'mh-thunder',
      tone: 'dark',
      accent: 'cobalt',
      image: '/images/monster-hunter/immersive/zinogre-thunder-2k.webp',
      lightOrigin: [0.58, 0.26],
      focalPoint: [0.64, 0.34],
    },
    {
      id: 'mh-rajang',
      styleId: 'pixel-voyage',
      title: '激昂金狮子 · 雷光暴怒',
      eyebrow: 'FURIOUS RAJANG · 斗气硬化',
      subtitle: '官方实机原帧 · 黄金斗气电弧与风暴电光',
      badge: '官方实景',
      kind: 'hybrid',
      shaderWorld: 'mh-rajang',
      particlePreset: 'mh-golden-sparks',
      tone: 'dark',
      accent: 'gold',
      image: '/images/monster-hunter/immersive/rajang-fury.webp',
      lightOrigin: [0.74, 0.62],
      focalPoint: [0.58, 0.42],
    },
    {
      id: 'mh-longsword',
      styleId: 'pixel-voyage',
      title: '太刀居合 · 红刃拔刀',
      eyebrow: 'LONG SWORD · 炎火村狩猎',
      subtitle: '2K 精选原画 · 气刃红光一闪与绯红斩风火星',
      badge: '2K 原画',
      kind: 'hybrid',
      shaderWorld: 'mh-longsword',
      particlePreset: 'mh-crimson-slash',
      tone: 'dark',
      accent: 'crimson',
      image: '/images/monster-hunter/immersive/longsword-kamura-2k.webp',
      lightOrigin: [0.56, 0.64],
      focalPoint: [0.56, 0.40],
    },
    {
      id: 'mh-rise-heroines',
      styleId: 'pixel-voyage',
      title: '炎火村双子 · 火芽与水芸',
      titleDark: '原初爵银龙 × 菲奥莱娜',
      eyebrow: 'MONSTER HUNTER RISE · 樱花茶席',
      eyebrowDark: 'SUNBREAK · 城堡决战',
      subtitle: '高清手绘原画 · 炎火村落樱纷飞与暖阳微风',
      subtitleDark: '2K 官方主视觉 · 王国骑士菲奥莱娜对峙原初爵银龙',
      badge: '崛起 / 曙光',
      kind: 'hybrid',
      shaderWorld: 'mh-rise-heroines',
      particlePreset: 'mh-sakura',
      tone: 'dark',
      accent: 'warm',
      image: '/images/monster-hunter/immersive/hinoa-minoto-sakura.webp',
      imageDark: '/images/monster-hunter/immersive/primordial-malzeno-2k.webp',
      lightOrigin: [0.22, 0.24],
      lightOriginDark: [0.52, 0.22],
      focalPoint: [0.52, 0.38],
      focalPointDark: [0.50, 0.36],
    },
    {
      id: 'mh-elders',
      styleId: 'pixel-voyage',
      title: '天彗龙 · 赫耀龙气',
      titleDark: '煌黑龙 · 终结审判',
      eyebrow: 'VALSTRAX · 银翼凶星',
      eyebrowDark: 'ALATREON · 五属性风暴',
      subtitle: '2K 精选原画 · 熔岩裂谷上的龙气翼焰与灼热气流',
      subtitleDark: '2K 精选原画 · 雷火冰三属性奔涌的终焉战场',
      badge: '2K 古龙',
      kind: 'hybrid',
      shaderWorld: 'mh-elders',
      particlePreset: 'mh-crimson-slash',
      tone: 'dark',
      accent: 'crimson',
      image: '/images/monster-hunter/immersive/valstrax-2k.webp',
      imageDark: '/images/monster-hunter/immersive/alatreon-2k.webp',
      lightOrigin: [0.50, 0.44],
      lightOriginDark: [0.52, 0.28],
      focalPoint: [0.50, 0.40],
      focalPointDark: [0.50, 0.36],
    },
    {
      id: 'mh-sculpture',
      styleId: 'pixel-voyage',
      title: '超带电雷狼龙 · 3D 粒子雕塑',
      titleDark: '禁忌黑龙 · 3D 粒子雕塑',
      eyebrow: 'PARTICLE SCULPTURE · 苍蓝雷狼',
      eyebrowDark: 'PARTICLE SCULPTURE · 禁忌黑龙',
      subtitle: '42,000 颗体积粒子还原官方雷狼龙毛发、雷脉与暴风之月 · 拂过吹散重聚',
      subtitleDark: '42,000 颗体积粒子还原官方黑龙翼膜、鳞甲与虚黑日蚀 · 拂过吹散重聚',
      badge: '3D 粒子',
      kind: 'sculpture',
      shaderWorld: 'mh-sculpture',
      particlePreset: 'none',
      tone: 'dark',
      accent: 'crimson',
    },
  ],

  'along-the-way': [
    {
      id: 'cinema-home',
      styleId: 'along-the-way',
      title: '列车午后 · 《灿烂人生》',
      titleDark: '窗前烟花 · 《灿烂人生》',
      eyebrow: 'LA MEGLIO GIOVENTÙ · 列车午后',
      eyebrowDark: 'LA MEGLIO GIOVENTÙ · 窗前夜色',
      subtitle: '35mm 电影原帧 · 窗外树影扫光与 24fps 银盐颗粒',
      subtitleDark: '35mm 电影原帧 · 窗外散景烟花与玻璃微光',
      badge: '35mm 原片',
      kind: 'hybrid',
      shaderWorld: 'cinema-home',
      particlePreset: 'cinema-dust',
      tone: 'dark',
      accent: 'warm',
      image: '/images/along-way/train-rest.webp',
      imageDark: '/images/along-way/night-window.webp',
      lightOrigin: [0.18, 0.42],
      lightOriginDark: [0.56, 0.24],
      focalPoint: [0.43, 0.56],
      focalPointDark: [0.52, 0.40],
    },
    {
      id: 'cinema-journey',
      styleId: 'along-the-way',
      title: '乡村公路 · 午后远方',
      titleDark: '挪威峡湾 · 暮色行船',
      eyebrow: 'LA MEGLIO GIOVENTÙ · 远方公路',
      eyebrowDark: 'LA MEGLIO GIOVENTÙ · 北方峡湾',
      subtitle: '35mm 宽银幕缓慢呼吸运镜 · 金色浮尘与自然光',
      subtitleDark: '35mm 电影原帧 · 峡湾冷雾与水面柔光',
      badge: '35mm 原片',
      kind: 'hybrid',
      shaderWorld: 'cinema-journey',
      particlePreset: 'cinema-dust',
      tone: 'dark',
      accent: 'warm',
      image: '/images/along-way/country-road.webp',
      imageDark: '/images/along-way/fjord.webp',
      lightOrigin: [0.62, 0.26],
      lightOriginDark: [0.54, 0.32],
      focalPoint: [0.52, 0.42],
      focalPointDark: [0.50, 0.42],
    },
    {
      id: 'cinema-generative',
      styleId: 'along-the-way',
      title: '35mm 暖阳焦外 · 胶片光斑',
      titleDark: '夜空散景花火 · 胶片流体',
      eyebrow: 'GENERATIVE 35MM GLSL · 午后光斑',
      eyebrowDark: 'GENERATIVE 35MM GLSL · 烟花散景',
      subtitle: '纯 WebGL2 实时渲染大光圈焦外光斑与 24fps 颗粒',
      subtitleDark: '纯 WebGL2 实时渲染柔焦烟花流体与暖彩光晕',
      badge: '纯 WebGL',
      kind: 'shader',
      shaderWorld: 'cinema-generative',
      particlePreset: 'generative-flow',
      tone: 'dark',
      accent: 'warm',
    },
  ],

  // Six pigments, in historical order. The field is pure CSS: no image or canvas.
  pigment: pigments.map(item => ({
    id: pigmentScenePrefix + item.id,
    styleId: 'pigment' as const,
    title: item.name,
    eyebrow: item.en.toUpperCase(),
    subtitle: `${item.hex} · ${item.year}`,
    badge: '历史名色',
    kind: 'pigment' as const,
    shaderWorld: 'pigment-field' as const,
    particlePreset: 'none' as const,
    tone: 'auto' as const,
    accent: 'pigment' as const,
  })),
}

export const immersiveSculptureCutouts = [
  '/images/monster-hunter/immersive/fatalis-cutout.webp',
  '/images/monster-hunter/immersive/zinogre-cutout.webp',
] as const

export function immersiveSceneImages(): string[] {
  const paths = new Set<string>(immersiveSculptureCutouts)
  for (const list of Object.values(immersiveScenes)) {
    for (const scene of list) {
      if (scene.image) paths.add(scene.image)
      if (scene.imageDark) paths.add(scene.imageDark)
    }
  }
  return [...paths]
}

export function resolvedSceneImage(scene: ImmersiveScene, dark: boolean): string | undefined {
  const raw = dark ? (scene.imageDark || scene.image) : (scene.image || scene.imageDark)
  return raw ? themeImagePath(raw) : undefined
}

export function resolvedSceneVideo(scene: ImmersiveScene, dark: boolean): { webm?: string; mp4?: string } {
  return {
    webm: dark ? (scene.videoWebmDark || scene.videoWebm) : scene.videoWebm,
    mp4: dark ? (scene.videoMp4Dark || scene.videoMp4) : scene.videoMp4,
  }
}

export function resolvedSceneFocal(scene: ImmersiveScene, dark: boolean): [number, number] {
  if (dark && scene.focalPointDark) return scene.focalPointDark
  return scene.focalPoint || [0.5, 0.44]
}

export function sceneForId(styleId: VisualStyleId, sceneId?: string | null): ImmersiveScene {
  const list = immersiveScenes[styleId] || immersiveScenes['paper-coast']
  return list.find(item => item.id === sceneId)
    || (styleId === 'pigment' ? list.find(item => item.id === pigmentScenePrefix + defaultPigment) : undefined)
    || list[0]
}

export interface HomeModeControls {
  mode: Ref<HomeMode>
  setMode: (next: HomeMode) => void
  toggleMode: () => void
  sceneSelections: Ref<Partial<Record<VisualStyleId, string>>>
  shuffleEnabled: Ref<boolean>
  selectScene: (styleId: VisualStyleId, sceneId: string) => void
  cycleScene: (styleId: VisualStyleId) => void
  setShuffle: (enabled: boolean) => void
  activeSceneFor: (styleId: VisualStyleId) => ImmersiveScene
}

export const homeModeControlsKey: InjectionKey<HomeModeControls> = Symbol('home-mode-controls')

export function createHomeModeControls(): HomeModeControls {
  const mode = ref<HomeMode>(defaultHomeMode)
  const sceneSelections = ref<Partial<Record<VisualStyleId, string>>>({})
  const shuffleEnabled = ref(false)
  const sessionPicked = new Set<VisualStyleId>()

  function applyMode(next: unknown) {
    mode.value = resolveHomeMode(next)
    if (typeof document !== 'undefined') document.documentElement.dataset.homeMode = mode.value
  }

  function setMode(next: HomeMode) {
    applyMode(next)
    try { localStorage.setItem(homeModeStorageKey, mode.value) } catch { /* Storage may be disabled. */ }
  }

  function toggleMode() {
    setMode(mode.value === 'immersive' ? 'standard' : 'immersive')
  }

  function loadScenes() {
    try {
      const raw = localStorage.getItem(homeSceneStorageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object') sceneSelections.value = parsed
      }
      shuffleEnabled.value = localStorage.getItem(homeShuffleStorageKey) === '1'
    } catch { /* Storage may be disabled. */ }
  }

  function selectScene(styleId: VisualStyleId, sceneId: string) {
    const valid = sceneForId(styleId, sceneId)
    sceneSelections.value = { ...sceneSelections.value, [styleId]: valid.id }
    try { localStorage.setItem(homeSceneStorageKey, JSON.stringify(sceneSelections.value)) } catch {}
  }

  function cycleScene(styleId: VisualStyleId) {
    const list = immersiveScenes[styleId] || []
    if (list.length <= 1) return
    const current = activeSceneFor(styleId)
    const idx = list.findIndex(item => item.id === current.id)
    const next = list[(idx + 1) % list.length]
    selectScene(styleId, next.id)
  }

  function setShuffle(enabled: boolean) {
    shuffleEnabled.value = enabled
    try { localStorage.setItem(homeShuffleStorageKey, enabled ? '1' : '0') } catch {}
  }

  function activeSceneFor(styleId: VisualStyleId): ImmersiveScene {
    const list = immersiveScenes[styleId] || immersiveScenes['paper-coast']
    if (shuffleEnabled.value && !sessionPicked.has(styleId) && typeof window !== 'undefined') {
      sessionPicked.add(styleId)
      const picked = list[Math.floor(Math.random() * list.length)]
      sceneSelections.value = { ...sceneSelections.value, [styleId]: picked.id }
      return picked
    }
    return sceneForId(styleId, sceneSelections.value[styleId])
  }

  function syncStorage(event: StorageEvent) {
    if (event.key === homeModeStorageKey || event.key === null) applyMode(event.newValue)
    if (event.key === homeSceneStorageKey || event.key === homeShuffleStorageKey || event.key === null) loadScenes()
  }

  onMounted(() => {
    applyMode(document.documentElement.dataset.homeMode)
    try {
      const stored = localStorage.getItem(homeModeStorageKey)
      if (stored) applyMode(stored)
    } catch {}
    loadScenes()
    window.addEventListener('storage', syncStorage)
  })

  onUnmounted(() => window.removeEventListener('storage', syncStorage))

  return {
    mode,
    setMode,
    toggleMode,
    sceneSelections,
    shuffleEnabled,
    selectScene,
    cycleScene,
    setShuffle,
    activeSceneFor,
  }
}

export function useHomeModeControls(): HomeModeControls | undefined {
  return inject(homeModeControlsKey, undefined)
}
