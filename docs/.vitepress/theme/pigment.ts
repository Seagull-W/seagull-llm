// Pigment: one visual style whose six immersive scenes are historical pigments.
// The chosen scene also selects the site-wide palette through `data-pigment`.
// Colour values are screen approximations; tokens come from design/pigment/derive-tokens.py.

export interface PigmentInfo {
  id: string
  name: string
  en: string
  hex: string
  year: string
  origin: string
  story: string
}

export const pigments = [
  {
    id: 'tyrian', name: '泰尔紫', en: 'Tyrian Purple', hex: '#66023C', year: 'c.1200 BCE', origin: '腓尼基 · 泰尔',
    story: '上万只骨螺只够染一道衣边。罗马把整身紫袍留给皇帝，拜占庭称皇子“生于紫室”；1453 年君士坦丁堡陷落后，大规模生产随之断绝。',
  },
  {
    id: 'vermilion', name: '朱砂', en: 'Vermilion', hex: '#E34234', year: 'Neolithic', origin: '中国 · 硫化汞',
    story: '新石器时代的陶器与墓葬已用朱砂涂饰。雕漆把它调进大漆刷上数十至上百层再雕刻；以汞与硫合成银朱的方法沿丝路西传，成了手抄本里的红。',
  },
  {
    id: 'indian-yellow', name: '印度黄', en: 'Indian Yellow', hex: '#E3A857', year: 'Mughal era', origin: '印度 · 优黄酸盐',
    story: '透明、在日光下泛荧光的橙黄，莫卧儿细密画与透纳都爱用。19 世纪的报告称它取自只喂芒果叶的牛的尿液；“被禁产”一说至今缺少原始法令。',
  },
  {
    id: 'prussian', name: '普鲁士蓝', en: 'Prussian Blue', hex: '#003153', year: '1706', origin: '柏林 · 亚铁氰化铁',
    story: '迪斯巴赫本想调胭脂红，借来的碳酸钾被动物油污染，析出的却是深蓝——第一种现代合成颜料。一百多年后，它成了北斋笔下的大浪。',
  },
  {
    id: 'paris-green', name: '巴黎绿', en: 'Paris Green', hex: '#50C878', year: '1814', origin: '施魏因富特 · 乙酰亚砷酸铜',
    story: '比舍勒绿更鲜亮也更稳定，铺满了维多利亚时代的墙纸、布料与人造花。潮湿时霉菌会让它放出砷气，后来又被当作杀虫剂——美丽而致命。',
  },
  {
    id: 'klein', name: '克莱因蓝', en: 'International Klein Blue', hex: '#002FA7', year: '1960', origin: '巴黎 · 合成群青与树脂',
    story: '合成群青裹进会收缩的 Rhodopas 树脂，颗粒保留粉末般的丝绒质感。克莱因把配方存进索洛信封第 63471 号——存证的是做法，不是颜色本身。',
  },
] as const satisfies readonly PigmentInfo[]

export type PigmentId = typeof pigments[number]['id']
export const defaultPigment: PigmentId = 'klein'
export const pigmentScenePrefix = 'pigment-'

export function pigmentFor(value: unknown): PigmentInfo {
  const id = typeof value === 'string' && value.startsWith(pigmentScenePrefix) ? value.slice(pigmentScenePrefix.length) : value
  return pigments.find(item => item.id === id) || pigments.find(item => item.id === defaultPigment)!
}
