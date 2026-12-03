#!/usr/bin/env node
/**
 * 将任意游戏预告片 / 实机录屏 / 电影片段裁切为 1080p 无痕交叉淡化循环（Seamless Crossfade Loop），
 * 同时导出 WebM (VP9)、MP4 (H.264) 和首帧高清 WebP 海报图，可直接挂入 docs/.vitepress/theme/immersive-home.ts。
 *
 * 用法示例：
 *   node scripts/prepare-immersive-video.mjs \
 *     --input design/immersive-videos/melina-raw.mp4 \
 *     --name grace-melina \
 *     --start 00:01:12 --duration 8 --fade 1.2
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]
    if (key.startsWith('--')) args[key.slice(2)] = argv[++i]
  }
  return args
}

const args = parseArgs(process.argv.slice(2))
if (!args.input || !args.name) {
  console.error('Usage: node scripts/prepare-immersive-video.mjs --input <file> --name <slug> [--start 00:00:00] [--duration 8] [--fade 1.2]')
  process.exit(1)
}

const start = args.start || '00:00:00'
const duration = Number(args.duration || 8)
const fade = Math.min(Number(args.fade || 1.2), duration / 3)
const outDir = join('docs', 'public', 'videos', 'immersive')
mkdirSync(outDir, { recursive: true })

const webmOut = join(outDir, `${args.name}.webm`)
const mp4Out = join(outDir, `${args.name}.mp4`)
const posterOut = join(outDir, `${args.name}-poster.webp`)

// Seamless crossfade loop filter: blend last `fade` seconds back onto the first `fade` seconds.
const loopLen = (duration - fade).toFixed(3)
const filter = [
  `scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,split=2[main][tail]`,
  `[tail]trim=start=${loopLen}:duration=${fade.toFixed(3)},setpts=PTS-STARTPTS,fade=t=out:st=0:d=${fade.toFixed(3)}:alpha=1[fadeout]`,
  `[main]trim=start=0:duration=${loopLen},setpts=PTS-STARTPTS[body]`,
  `[body][fadeout]overlay=eof_action=pass:shortest=1`
].join(';')

console.log(`→ Exporting poster: ${posterOut}`)
execFileSync('ffmpeg', [
  '-y', '-ss', start, '-i', args.input,
  '-frames:v', '1', '-vf', 'scale=1672:941:force_original_aspect_ratio=increase,crop=1672:941',
  '-c:v', 'libwebp', '-quality', '88', posterOut
], { stdio: 'inherit' })

console.log(`→ Exporting seamless-loop WebM (VP9): ${webmOut}`)
execFileSync('ffmpeg', [
  '-y', '-ss', start, '-t', String(duration), '-i', args.input,
  '-an', '-filter_complex', filter,
  '-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-row-mt', '1', '-deadline', 'good',
  webmOut
], { stdio: 'inherit' })

console.log(`→ Exporting seamless-loop MP4 (H.264): ${mp4Out}`)
execFileSync('ffmpeg', [
  '-y', '-ss', start, '-t', String(duration), '-i', args.input,
  '-an', '-filter_complex', filter,
  '-c:v', 'libx264', '-crf', '22', '-preset', 'slow', '-movflags', '+faststart',
  mp4Out
], { stdio: 'inherit' })

console.log('\nDone! Register these paths in docs/.vitepress/theme/immersive-home.ts:')
console.log(`  videoWebm: '/videos/immersive/${args.name}.webm',`)
console.log(`  videoMp4: '/videos/immersive/${args.name}.mp4',`)
console.log(`  image: '/videos/immersive/${args.name}-poster.webp',`)
