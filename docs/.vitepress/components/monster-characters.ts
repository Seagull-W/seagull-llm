import { themeImagePath } from '../theme/visual-styles.ts'

const readingArt = '/images/monster-hunter/reading-figures/'
const immersiveArt = '/images/monster-hunter/immersive/'

export const monsterReadingPortraits = {
  day: [
    readingArt + 'hinoa-render.webp',
    readingArt + 'minoto-render.webp',
    readingArt + 'longsword-render.webp',
  ],
  night: [
    immersiveArt + 'fatalis-cutout.webp',
    immersiveArt + 'zinogre-cutout.webp',
    readingArt + 'rajang-render.webp',
  ],
} as const

export const monsterSectionScenes: Record<string, string> = {
  cs336: immersiveArt + 'fatalis-schrade.webp',
  'rl-book': immersiveArt + 'zinogre-thunder-2k.webp',
  'westlake-rl': immersiveArt + 'longsword-kamura-2k.webp',
  papers: immersiveArt + 'primordial-malzeno-2k.webp',
  research: immersiveArt + 'valstrax-2k.webp',
  'rust-notes': immersiveArt + 'rajang-fury.webp',
  'linux-notes': immersiveArt + 'alatreon-2k.webp',
  snippet: immersiveArt + 'alatreon-2k.webp',
  tags: immersiveArt + 'hinoa-minoto-sakura.webp',
}

export function monsterReadingPortraitFor(article: string, dark: boolean, round: number): string {
  const portraits = dark ? monsterReadingPortraits.night : monsterReadingPortraits.day
  let offset = round
  for (const ch of article) offset += ch.charCodeAt(0)
  return portraits[offset % portraits.length]
}

export function monsterSectionBackdrop(section: string): string {
  return themeImagePath(monsterSectionScenes[section] || monsterSectionScenes.cs336)
}
