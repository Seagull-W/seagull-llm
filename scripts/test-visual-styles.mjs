import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { runInNewContext } from 'node:vm'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { closingImageFor, gracePortraitMedia, hasHomeSearch, heroImageFor, heroMediaFor, pageArtPreload, visualStyles, resolveVisualStyle, visualStyleBoot } from '../docs/.vitepress/theme/visual-styles.ts'
import { homeModeBoot, immersiveSceneImages, immersiveScenes, pigmentBoot, resolveHomeMode } from '../docs/.vitepress/theme/immersive-home.ts'
import { defaultPigment, pigments, pigmentScenePrefix } from '../docs/.vitepress/theme/pigment.ts'
import { pixelArtPalettes, pixelDaylightMatrix } from '../docs/.vitepress/theme/pixel-daylight.ts'
import { paperSectionArtwork, pixelSectionArtwork } from '../docs/.vitepress/components/section-artwork.ts'
import { FRACTAL_DEFS, createCamera, evaluateFractalBakeSample, fastGlow135, fastSrgbGamma, formatMagnification, panCamera, phaseAt, zoomCameraAt } from '../docs/.vitepress/components/immersive/fractal-engine.ts'
import { isSoftwareRenderer, resetRenderCapabilityCacheForTests } from '../docs/.vitepress/theme/render-capability.ts'
import { graceParties, graceCharacterFor, graceReadingPortraits, readingPortraitFor, portraitPath } from '../docs/.vitepress/components/grace-characters.ts'
import { monsterReadingPortraits, monsterReadingPortraitFor } from '../docs/.vitepress/components/monster-characters.ts'
import { huntSheetPath, sheets } from '../docs/.vitepress/components/pixel-hunt/choreography.ts'
import { createThemeImageBuild } from '../docs/.vitepress/versioned-theme-images.mts'
import { writeImageCacheHeaders } from '../docs/.vitepress/image-cache-headers.mts'

test('reading styles inherit the selected palette, including on Westlake lecture pages', async () => {
  const styles = new URL('../docs/.vitepress/theme/styles/', import.meta.url)
  const paletteDeclaration = /--vp-c-(?:bg(?:-alt|-soft)?|text-[123]|brand-[123]|divider)\s*:/
  for (const file of ['custom.css', 'academic-reading.css', 'notebook-design.css', 'note-flow.css',
    'research-article.css', '../../../westlake-rl/lecture-academic.css']) {
    assert.doesNotMatch(await readFile(new URL(file, styles), 'utf8'), paletteDeclaration, file)
  }
})

test('Pages cache rules give public figures a short lifetime and leave reader pages alone', async t => {
  const publicDir = fileURLToPath(new URL('../docs/public/', import.meta.url))
  const outDir = await mkdtemp(join(tmpdir(), 'seagull-header-test-'))
  t.after(() => rm(outDir, { recursive: true, force: true }))
  for (const base of ['/', '/seagull-llm/']) {
    await writeImageCacheHeaders(publicDir, outDir, base)
    const blocks = (await readFile(join(outDir, '_headers'), 'utf8')).trim().split(/\r?\n\s*\r?\n/)
    const rules = new Map(blocks.map(block => block.split(/\r?\n\s+/)))
    assert.equal(rules.get(base + 'assets/*'), 'Cache-Control: public, max-age=31536000, immutable')
    assert.equal(rules.get(base + 'research/*.png'), 'Cache-Control: public, max-age=3600, must-revalidate')
    for (const path of rules.keys()) {
      assert.ok(path.startsWith(base))
      if (path !== base + 'assets/*') assert.match(path, /\.(png|jpe?g|webp|svg|gif|avif)$/i)
    }
  }
})

test('production image URLs match their emitted content, including portraits, sprites and early preloads', async t => {
  const publicDir = new URL('../docs/public/', import.meta.url)
  const build = createThemeImageBuild(publicDir)
  const outDir = await mkdtemp(join(tmpdir(), 'seagull-theme-output-'))
  t.after(() => rm(outDir, { recursive: true, force: true }))
  await build.write(outDir)
  const paths = [
    ...Object.values(visualStyles).flatMap(style => [
      ...Object.values(style.assets), ...Object.values(style.icons || {}), ...Object.values(style.sectionArt || {}),
      ...Object.values(style.sectionPhotos || {}).flatMap(Object.values)
    ]),
    ...graceParties.flat().map(portraitPath), ...Object.values(graceReadingPortraits).flat(),
    ...Object.values(monsterReadingPortraits).flat(),
    ...Object.values(sheets).map(huntSheetPath)
  ]
  for (const path of new Set(paths)) {
    const source = await readFile(new URL(path.slice(1), publicDir))
    const digest = createHash('sha256').update(source).digest('hex').slice(0, 16)
    const url = build.pathFor(path)
    assert.ok(url.startsWith('/assets/theme/') && url.includes('.' + digest + '.'), path)
    assert.deepEqual(await readFile(join(outDir, url.slice(1))), source)
  }
  const mobile = visualStyles['grace-archive'].assets.mobileDark
  for (const base of ['/', '/seagull-llm/']) {
    const links = []
    runInNewContext(pageArtPreload(base, build.pathFor), {
      document: { createElement: () => ({}), head: { appendChild: link => links.push(link) } },
      localStorage: { getItem: key => key === 'seagull-visual-style' ? 'grace-archive' : 'dark' },
      matchMedia: query => ({ matches: query === gracePortraitMedia })
    })
    assert.equal(links[0].href, base + build.pathFor(mobile).slice(1))
  }
})

test('only the changed image acquires a new cache URL at the next build', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'seagull-theme-input-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const paths = new Set(['/scene.webp', '/portrait.webp'])
  const publicDir = pathToFileURL(dir + sep)
  await writeFile(join(dir, 'scene.webp'), 'scene one')
  await writeFile(join(dir, 'portrait.webp'), 'portrait')
  const first = createThemeImageBuild(publicDir, paths)
  const originalScene = first.pathFor('/scene.webp')
  await writeFile(join(dir, 'scene.webp'), 'scene two')
  const second = createThemeImageBuild(publicDir, paths)
  assert.notEqual(second.pathFor('/scene.webp'), originalScene)
  assert.equal(second.pathFor('/portrait.webp'), first.pathFor('/portrait.webp'))
})

test('every style has deployable assets, including all category illustrations and icons', () => {
  for (const style of Object.values(visualStyles)) {
    for (const asset of [...Object.values(style.assets), ...Object.values(style.icons || {}), ...Object.values(style.sectionArt || {}), ...Object.values(style.sectionPhotos || {}).flatMap(Object.values)]) {
      assert.ok(existsSync(new URL('../docs/public' + asset, import.meta.url)), asset)
    }
  }
  for (const section of ['cs336', 'rl-book', 'westlake-rl', 'papers', 'research', 'rust-notes', 'linux-notes', 'tags']) {
    assert.ok(visualStyles['pixel-voyage'].sectionArt[section], section)
    assert.ok(visualStyles['pixel-voyage'].icons[section], section)
  }
})

test('every grace portrait belongs to a pair and has a deployable transparent image', async () => {
  for (const party of graceParties) {
    assert.equal(party.length, 2)
    for (const character of party) {
      assert.equal(graceCharacterFor(character.section), character)
      const path = new URL('../docs/public' + portraitPath(character), import.meta.url)
      const metadata = await sharp(fileURLToPath(path)).metadata()
      assert.equal(metadata.hasAlpha, true, character.name)
    }
  }
  assert.equal(graceCharacterFor('future-section'), graceParties[0][0])
})

test('first paint restores only valid styles and tolerates unavailable storage', () => {
  for (const value of [...Object.keys(visualStyles), 'old-theme', '__proto__', 'toString', null]) {
    const document = { documentElement: { dataset: {} } }
    runInNewContext(visualStyleBoot, { document, localStorage: { getItem: () => value } })
    assert.equal(document.documentElement.dataset.visualStyle, resolveVisualStyle(value))
  }
  const document = { documentElement: { dataset: {} } }
  runInNewContext(visualStyleBoot, { document, localStorage: { getItem() { throw new Error('blocked') } } })
  assert.equal(document.documentElement.dataset.visualStyle, 'paper-coast')
})

test('the home head preloads exactly the picture selected for the saved style, screen and appearance', () => {
  for (const base of ['/', '/seagull-llm/']) {
    for (const style of Object.values(visualStyles)) {
      for (const mobile of [false, true]) for (const dark of [false, true]) {
        const links = []
        const document = { createElement: name => ({ name }), head: { appendChild: link => links.push(link) } }
        const localStorage = { getItem: key => key === 'seagull-visual-style' ? style.id : dark ? 'dark' : 'light' }
        runInNewContext(pageArtPreload(base), { document, localStorage, matchMedia: query => ({ matches: query === heroMediaFor(style) && mobile }) })
        if (style.iconSet === 'pigment') {
          assert.equal(links.length, 0, 'pigment uses pure CSS fields and preloads no image')
          continue
        }
        assert.equal(links.length, 1)
        assert.equal(links[0].rel, 'preload')
        assert.equal(links[0].as, 'image')
        const asset = mobile ? (dark && style.assets.mobileDark || style.assets.mobile) : (dark ? style.assets.heroDark : style.assets.heroLight)
        assert.equal(heroImageFor(style, dark, mobile), asset)
        assert.equal(links[0].href, base + asset.slice(1))
      }
    }
  }
})

test('first visit preloads the system appearance even if storage is unavailable', () => {
  for (const getItem of [() => null, () => { throw new Error('blocked') }, key => key === 'seagull-visual-style' ? '__proto__' : 'auto']) {
    const links = []
    const document = { createElement: () => ({}), head: { appendChild: link => links.push(link) } }
    runInNewContext(pageArtPreload('/'), {
      document, localStorage: { getItem }, matchMedia: query => ({ matches: query === '(prefers-color-scheme: dark)' }),
    })
    assert.deepEqual(links.map(link => link.href), [visualStyles['paper-coast'].assets.heroDark])
  }
})

test('inner-world editions preload their reading backdrop on a direct visit to an article', () => {
  const preload = pageArtPreload('/', path => path, false)
  for (const style of Object.values(visualStyles)) {
    const links = []
    runInNewContext(preload, {
      document: { createElement: () => ({}), head: { appendChild: link => links.push(link.href) } },
      localStorage: { getItem: key => key === 'seagull-visual-style' ? style.id : 'light' },
      matchMedia: query => ({ matches: query === gracePortraitMedia }),
    })
    if (style.iconSet === 'grace') assert.deepEqual(links, [style.assets.mobile])
    else if (style.iconSet === 'pixel' || style.iconSet === 'paper') assert.deepEqual(links, [style.assets.heroLight])
    else assert.deepEqual(links, [])
  }
})

test('Elden Ring and Monster Hunter reading appearances cycle through deployable transparent cutouts', async () => {
  const graceAll = new Set(Object.values(graceReadingPortraits).flat())
  assert.equal(graceAll.size, 4)
  for (const dark of [false, true]) {
    const group = dark ? graceReadingPortraits.night : graceReadingPortraits.day
    const sequence = group.map((_, round) => readingPortraitFor('cs336/lecture-01.md', dark, round))
    assert.deepEqual(new Set(sequence), new Set(group))
    assert.equal(readingPortraitFor('cs336/lecture-01.md', dark, group.length), sequence[0])
  }
  const mhAll = new Set(Object.values(monsterReadingPortraits).flat())
  assert.equal(mhAll.size, 6)
  for (const dark of [false, true]) {
    const group = dark ? monsterReadingPortraits.night : monsterReadingPortraits.day
    const sequence = group.map((_, round) => monsterReadingPortraitFor('cs336/lecture-01.md', dark, round))
    assert.deepEqual(new Set(sequence), new Set(group))
    assert.equal(monsterReadingPortraitFor('cs336/lecture-01.md', dark, group.length), sequence[0])
  }
  for (const asset of [...graceAll, ...mhAll]) {
    const image = sharp(fileURLToPath(new URL('../docs/public' + asset, import.meta.url)))
    const { hasAlpha } = await image.metadata()
    assert.equal(hasAlpha, true, asset)
    const { min, max } = (await image.stats()).channels[3]
    assert.deepEqual([min, max], [0, 255], asset)
  }
})

test('paper and cinema put search below the hero while pixel and grace keep it in the navbar', () => {
  assert.equal(hasHomeSearch(visualStyles['paper-coast']), true)
  assert.equal(hasHomeSearch(visualStyles['along-the-way']), true)
  assert.equal(hasHomeSearch(visualStyles['pixel-voyage']), false)
  assert.equal(hasHomeSearch(visualStyles['grace-archive']), false)
})

test('the Monster Hunter edition provides distinct high-res day and night scenes', async () => {
  const style = visualStyles['pixel-voyage']
  assert.notEqual(style.assets.heroLight, style.assets.heroDark)
  for (const dark of [false, true]) {
    const src = heroImageFor(style, dark, false)
    const image = await sharp(fileURLToPath(new URL('../docs/public' + src, import.meta.url))).metadata()
    assert.ok((image.width || 0) >= 1920 && (image.height || 0) >= 1080, src)
  }
})

test('each public section and the tag index has a distinct visible pixel silhouette', async () => {
  const sections = JSON.parse(await readFile(new URL('../docs/.vitepress/sections.json', import.meta.url), 'utf8'))
  const silhouettes = new Set()
  for (const id of [...sections.map(section => section.id), 'tags']) {
    const layers = pixelSectionArtwork[id]
    assert.ok(layers?.length, id)
    const paths = layers.filter(layer => layer.tone !== 'ground').map(layer => `<path d="${layer.d}"/>`).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="44" shape-rendering="crispEdges">${paths}</svg>`
    const mask = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel('alpha').raw().toBuffer()
    assert.ok(mask.includes(255) && mask.includes(0), id)
    const shape = mask.toString('base64')
    assert.ok(!silhouettes.has(shape), `Duplicate section silhouette: ${id}`)
    silhouettes.add(shape)
  }
})

test('fallback pixel icons retain their native 32px grid and binary transparency', async () => {
  for (const asset of Object.values(visualStyles['pixel-voyage'].icons)) {
    const image = sharp(fileURLToPath(new URL('../docs/public' + asset, import.meta.url)))
    const metadata = await image.metadata()
    assert.equal(metadata.width, 32, asset)
    assert.equal(metadata.height, 32, asset)
    const pixels = await image.ensureAlpha().raw().toBuffer()
    for (let i = 3; i < pixels.length; i += 4) assert.ok(pixels[i] === 0 || pixels[i] === 255, asset)
  }
})

test('pixel bitmap filters map all four pigments to day and night colors and preserve alpha', () => {
  const matrix = pixelDaylightMatrix.split(' ').map(Number)
  const rgb = hex => hex.match(/../g).map(v => parseInt(v, 16) / 255)
  const pigments = [
    ['26364a', 'ece9df', 'eaf1f9', '1b304a'],
    ['79a99b', '698f82', '6388ad', '729bc8'],
    ['f2c690', 'b57c3b', 'a97036', 'e0af77'],
    ['f6f1e7', '26364a', '213f69', 'e6f1ff'],
  ]
  for (const [source, calibrated, day, night] of pigments) {
    for (const alpha of [0, 0.5, 1]) {
      const input = [...rgb(source), alpha, 1]
      const output = [0, 1, 2, 3].map(row =>
        input.reduce((sum, value, col) => sum + value * matrix[row * 5 + col], 0))
      for (const [row, channel] of [...rgb(calibrated), alpha].entries()) {
        assert.ok(Math.abs(output[row] - channel) < 0.00001, `${source}, row ${row}`)
      }
      for (const [filter, target] of [['pixel-daylight', day], ['pixel-night', night]]) {
        const mapped = pixelArtPalettes[filter].map((table, channel) => {
          const values = table.split(' ').map(Number)
          return values[Math.floor(output[channel] * values.length)]
        })
        assert.deepEqual(mapped, rgb(target), `${filter}: ${source}`)
      }
    }
  }
})

test('each closing scene has a distinct day and night artwork on both screen sizes', () => {
  for (const style of Object.values(visualStyles)) {
    for (const mobile of [false, true]) {
      const day = closingImageFor(style, false, mobile)
      const night = closingImageFor(style, true, mobile)
      assert.notEqual(day, night, style.name)
      assert.ok(existsSync(new URL('../docs/public' + day, import.meta.url)), day)
      assert.ok(existsSync(new URL('../docs/public' + night, import.meta.url)), night)
    }
  }
})

test('all pixel fallback bitmaps use the four supported source pigments', async () => {
  const style = visualStyles['pixel-voyage']
  const assets = new Set([...Object.values(style.icons), ...Object.values(style.sectionArt)])
  const palette = new Set(['26364a', '79a99b', 'f2c690', 'f6f1e7'])
  for (const asset of assets) {
    const pixels = await sharp(fileURLToPath(new URL('../docs/public' + asset, import.meta.url))).ensureAlpha().raw().toBuffer()
    const colors = new Set()
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3]) colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])
    }
    for (const color of colors) assert.ok(palette.has(color.toString(16).padStart(6, '0')), asset)
  }
})

test('every visual style has deployable multi-scene immersive homepresets including fractal, hybrid and generative modes', () => {
  for (const id of Object.keys(visualStyles)) {
    const list = immersiveScenes[id]
    assert.ok(Array.isArray(list) && list.length >= 3, id)
    if (id === 'paper-coast') {
      assert.equal(list.length, 6, 'paper-coast has 6 fractal scenes')
      assert.ok(list.every(scene => scene.kind === 'fractal' && scene.fractalId), 'paper-coast scenes use fractal mode')
      const defIds = FRACTAL_DEFS.map(def => def.id)
      const sceneIds = list.map(scene => scene.fractalId)
      assert.deepEqual(new Set(sceneIds), new Set(defIds), 'fractal scenes cover all FRACTAL_DEFS')
    } else if (id === 'pigment') {
      assert.equal(list.length, 6, 'pigment has 6 historical colour scenes')
      assert.ok(list.every(scene => scene.kind === 'pigment'), 'pigment scenes use pure colour field mode')
      assert.deepEqual(list.map(scene => scene.id), pigments.map(item => pigmentScenePrefix + item.id))
    } else {
      assert.ok(list.some(scene => scene.kind === 'hybrid'), `${id}: hybrid scene`)
      assert.ok(list.some(scene => scene.kind === 'shader' || scene.kind === 'sculpture'), `${id}: generative/sculpture scene`)
    }
  }
  const images = immersiveSceneImages()
  assert.ok(images.length >= 8)
  for (const asset of images) {
    assert.ok(existsSync(new URL('../docs/public' + asset, import.meta.url)), asset)
  }
  for (const value of ['immersive', 'standard', 'invalid', '__proto__', null]) {
    const document = { documentElement: { dataset: {} } }
    runInNewContext(homeModeBoot, { document, localStorage: { getItem: () => value } })
    assert.equal(document.documentElement.dataset.homeMode, resolveHomeMode(value))
  }
  const blockedDoc = { documentElement: { dataset: {} } }
  runInNewContext(homeModeBoot, { document: blockedDoc, localStorage: { getItem() { throw new Error('blocked') } } })
  assert.equal(blockedDoc.documentElement.dataset.homeMode, 'immersive')
  for (const [stored, expected] of [
    ...pigments.map(item => [JSON.stringify({ pigment: pigmentScenePrefix + item.id }), item.id]),
    [JSON.stringify({ pigment: 'pigment-unknown' }), defaultPigment],
    ['not-json', defaultPigment],
    [null, defaultPigment],
  ]) {
    const doc = { documentElement: { dataset: {} } }
    runInNewContext(pigmentBoot, { document: doc, localStorage: { getItem: () => stored } })
    assert.equal(doc.documentElement.dataset.pigment, expected)
  }
  const blockedPigmentDoc = { documentElement: { dataset: {} } }
  runInNewContext(pigmentBoot, { document: blockedPigmentDoc, localStorage: { getItem() { throw new Error('blocked') } } })
  assert.equal(blockedPigmentDoc.documentElement.dataset.pigment, defaultPigment)
})

test('paper-coast fractal style registers 2K hero, 6 distinct fractals, Base-3 infinite camera, and 8 fractal SVG artworks', async () => {
  const fractalStyle = visualStyles['paper-coast']
  assert.equal(fractalStyle.name, '分形')
  assert.equal(fractalStyle.iconSet, 'paper')
  assert.equal(fractalStyle.assets.heroLight, '/images/fractal/fractal-hero-day.webp')
  const heroMeta = await sharp(fileURLToPath(new URL('../docs/public' + fractalStyle.assets.heroLight, import.meta.url))).metadata()
  assert.ok((heroMeta.width ?? 0) >= 1920 && (heroMeta.height ?? 0) >= 1080, 'desktop fractal hero must be at least 1920x1080')

  const fractalScenes = immersiveScenes['paper-coast']
  for (const scene of fractalScenes) {
    assert.ok(scene.image && scene.imageDark, `${scene.id} defines day/night posters`)
    assert.notEqual(scene.image, scene.imageDark, `${scene.id} has distinct day/night posters`)
    const dayPath = fileURLToPath(new URL('../docs/public' + scene.image, import.meta.url))
    assert.ok(existsSync(dayPath), scene.image)
    assert.ok(existsSync(new URL('../docs/public' + scene.imageDark, import.meta.url)), scene.imageDark)

    const { data, info } = await sharp(dayPath)
      .resize(160, 90)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    let sumNorm = 0
    let minLum = 1
    const pixels = data.length / info.channels
    for (let i = 0; i < data.length; i += info.channels) {
      const r = data[i] / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255
      sumNorm += (r + g + b) / 3
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      if (lum < minLum) minLum = lum
    }
    const meanBrightness = sumNorm / pixels
    assert.ok(meanBrightness >= 0.74, `${scene.id} day poster maintains bright porcelain lightness (${meanBrightness.toFixed(3)})`)
    assert.ok(minLum >= 0.55, `${scene.id} day poster avoids dark muddiness under dark typography (${minLum.toFixed(3)})`)
  }

  const cam = createCamera(0, 0)
  for (let i = 0; i < 210; i++) {
    zoomCameraAt(cam, 0.42, -0.31, 0.25)
  }
  assert.ok(Number.isFinite(cam.level) && cam.level >= 50, 'base-3 camera zooms beyond e+20 without overflow')
  assert.ok(formatMagnification(cam).includes('e+'), 'scientific magnification label after deep zoom')
  const pxPhase = phaseAt(cam.digitsX, cam.level)
  const pyPhase = phaseAt(cam.digitsY, cam.level)
  assert.ok(pxPhase >= 0 && pxPhase < 1 && pyPhase >= 0 && pyPhase < 1, 'mantissa phase stays bounded in [0, 1)')
  for (let i = 0; i < 210; i++) {
    zoomCameraAt(cam, 0.42, -0.31, -0.25)
  }
  panCamera(cam, 0.25, -0.15)
  assert.ok(Number.isFinite(cam.level) && Number.isFinite(cam.frac), 'camera stays finite after pan and zoom-out')

  for (const def of FRACTAL_DEFS) {
    for (const [px, py] of [[0.0, 0.0], [0.21, -0.17]]) {
      const fCam = createCamera(def.initX, def.initY, def.id, def.initScale)
      for (let step = 0; step < 500; step++) {
        zoomCameraAt(fCam, px, py, 0.35)
        const chartSc = Math.hypot(fCam.chartJ[0], fCam.chartJ[2])
        assert.ok(
          Number.isFinite(chartSc) && chartSc >= 5e-13,
          `${def.id} chartScale stays above df64 ceiling (${chartSc}) at step ${step} focus (${px}, ${py})`,
        )
      }
    }
  }

  const sectionKeys = Object.keys(paperSectionArtwork)
  assert.equal(sectionKeys.length, 8, '8 fractal section artworks')
  const signatures = new Set()
  for (const key of sectionKeys) {
    const layers = paperSectionArtwork[key]
    assert.ok(Array.isArray(layers) && layers.length >= 1, key)
    const body = layers.map((layer) => {
      if (layer.tone === 'line') {
        return `<path d="${layer.d}" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
      }
      return `<path d="${layer.d}" fill="#000"/>`
    }).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 88">${body}</svg>`
    const { data, info } = await sharp(Buffer.from(svg))
      .resize(48, 36)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    let ink = 0
    const bits = []
    for (let i = 0; i < data.length; i += info.channels) {
      const a = data[i + 3]
      if (a > 32) {
        ink++
        bits.push('1')
      } else {
        bits.push('0')
      }
    }
    assert.ok(ink > 15, `${key} fractal silhouette renders non-empty ink`)
    signatures.add(bits.join(''))
  }
  assert.equal(signatures.size, 8, 'all 8 fractal section artworks are visually distinct')
})

test('software renderer detection identifies CPU rasterizers, ignores stub mocks, and releases probe contexts', () => {
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const makeFakeGl = (renderer, unmasked = '', onLose = () => {}) => ({
    RENDERER: 0x1f01,
    getParameter(param) {
      if (param === 0x1f01) return renderer
      if (param === 0x9246) return unmasked
      return undefined
    },
    getExtension(name) {
      if (name === 'WEBGL_debug_renderer_info') return { UNMASKED_RENDERER_WEBGL: 0x9246 }
      if (name === 'WEBGL_lose_context') return { loseContext: onLose }
      return null
    },
  })
  const installBrowser = ({ caveatGl = null, fallbackGl = null, hasWebglCtor = true } = {}) => {
    const win = hasWebglCtor ? { WebGLRenderingContext: function WebGLRenderingContext() {} } : {}
    globalThis.window = win
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag, 'canvas')
        return {
          width: 0,
          height: 0,
          getContext(_kind, opts) {
            return opts?.failIfMajorPerformanceCaveat ? caveatGl : fallbackGl
          },
        }
      },
    }
  }
  try {
    // SSR (no window/document) returns false.
    delete globalThis.window
    delete globalThis.document
    resetRenderCapabilityCacheForTests()
    assert.equal(isSoftwareRenderer(), false)

    // Stub mock GL (getParameter returns undefined) does not falsely trigger software mode.
    installBrowser({ caveatGl: makeFakeGl(undefined) })
    resetRenderCapabilityCacheForTests()
    assert.equal(isSoftwareRenderer(makeFakeGl(undefined)), false)

    // Known software renderer strings return true.
    for (const label of [
      'Google SwiftShader',
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
      'llvmpipe (LLVM 15.0.7, 256 bits)',
      'Microsoft Basic Render Driver',
    ]) {
      let lost = 0
      installBrowser({ caveatGl: makeFakeGl('WebKit WebGL', label, () => { lost++ }) })
      resetRenderCapabilityCacheForTests()
      assert.equal(isSoftwareRenderer(), true, label)
      assert.equal(lost, 1, `probe context released for ${label}`)
    }

    // Hardware renderer string with passing caveat context returns false and releases probe.
    {
      let lost = 0
      installBrowser({
        caveatGl: makeFakeGl('WebKit WebGL', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)', () => { lost++ }),
      })
      resetRenderCapabilityCacheForTests()
      assert.equal(isSoftwareRenderer(), false)
      assert.equal(lost, 1)
    }

    // Caveat rejected while plain WebGL succeeds returns true and releases fallback probe.
    {
      let lost = 0
      installBrowser({
        caveatGl: null,
        fallbackGl: makeFakeGl('WebKit WebGL', 'ANGLE (Unknown GPU)', () => { lost++ }),
      })
      resetRenderCapabilityCacheForTests()
      assert.equal(isSoftwareRenderer(), true)
      assert.equal(lost, 1)
    }
  } finally {
    resetRenderCapabilityCacheForTests()
    if (prevWindow === undefined) delete globalThis.window
    else globalThis.window = prevWindow
    if (prevDocument === undefined) delete globalThis.document
    else globalThis.document = prevDocument
  }
})

test('fractal sqrt rational approximations match pow() within sub-LSB 8-bit error', () => {
  let maxGammaErr = 0
  let maxGlowErr = 0
  for (let i = 0; i <= 10000; i++) {
    const x = i / 10000
    maxGammaErr = Math.max(maxGammaErr, Math.abs(Math.pow(x, 0.45454545) - fastSrgbGamma(x)) * 255)
    maxGlowErr = Math.max(maxGlowErr, Math.abs(Math.pow(x, 1.35) - fastGlow135(x)) * 0.055 * 255)
  }
  assert.ok(maxGammaErr < 0.05, `fastSrgbGamma max 8-bit error ${maxGammaErr.toFixed(4)} >= 0.05`)
  assert.ok(maxGlowErr < 0.01, `fastGlow135 weighted max 8-bit error ${maxGlowErr.toFixed(5)} >= 0.01`)
})

test('fractal zoom is visually continuous across forward zoom-in, Seahorse Valley 2.94x, reverse zoom-out, and macro ceiling', () => {
  const grid = []
  for (const sy of [-0.5, 0, 0.5]) {
    for (const sx of [-0.9, 0, 0.9]) {
      grid.push([sx, sy])
    }
  }
  const snap = cam => grid.map(([sx, sy]) => evaluateFractalBakeSample(cam, sx, sy))
  const maxErr = (a, b) => {
    let m = 0
    for (let i = 0; i < a.length; i++) {
      for (let k = 0; k < 4; k++) m = Math.max(m, Math.abs(a[i][k] - b[i][k]))
    }
    return m
  }

  // 1. Mandelbrot Seahorse Valley (× 1 -> × 2.94 -> × 150 -> × 1)
  const mandel = FRACTAL_DEFS[0]
  for (const [px, py] of [[0, 0], [0.28, -0.16], [-0.31, 0.22]]) {
    const cam = createCamera(mandel.initX, mandel.initY, mandel.id, mandel.initScale)
    const start = snap(cam)
    for (let i = 0; i < 70; i++) {
      zoomCameraAt(cam, px, py, 0.06)
    }
    for (let i = 0; i < 70; i++) {
      zoomCameraAt(cam, px, py, -0.06)
    }
    assert.equal(cam.genOffset, 0, `mandelbrot (${px}, ${py}) returns to generation 0`)
    const rt = maxErr(start, snap(cam))
    assert.ok(rt < 0.02, `mandelbrot (${px}, ${py}) round-trip diff ${rt.toFixed(5)} >= 0.02`)
  }

  // 2. All 6 fractals bidirectional peel & un-peel round-trip
  for (const def of FRACTAL_DEFS) {
    const cam = createCamera(def.initX, def.initY, def.id, def.initScale)
    const start = snap(cam)
    for (let i = 0; i < 95; i++) {
      zoomCameraAt(cam, 0.42, -0.31, 0.08)
    }
    for (let i = 0; i < 95; i++) {
      zoomCameraAt(cam, 0.42, -0.31, -0.08)
    }
    assert.equal(cam.genOffset, 0, `${def.id} returns to generation 0`)
    const rt = maxErr(start, snap(cam))
    assert.ok(rt < 0.02, `${def.id} round-trip diff ${rt.toFixed(5)} >= 0.02`)
  }

  // 3. Macro zoom-out past × 1.00 does not trigger HOME_POCKETS jump
  for (const def of FRACTAL_DEFS) {
    const cam = createCamera(def.initX, def.initY, def.id, def.initScale)
    for (let i = 0; i < 35; i++) {
      zoomCameraAt(cam, 0, 0, -0.12)
    }
    assert.equal(cam.genOffset, 0, `${def.id} stays at generation 0 on macro zoom-out`)
    const sc = Math.hypot(cam.chartJ[0], cam.chartJ[2])
    assert.ok(Number.isFinite(sc) && sc <= 1.651, `${def.id} chartScale ${sc} stays bounded`)
  }
})
