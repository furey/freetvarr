import { mkdir, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import sharp from 'sharp'

const CATALOG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'Freetvarr', 'Assets.xcassets')
const BRAND = path.join(CATALOG, 'App Icon & Top Shelf Image.brandassets')

const BACKGROUND = '#0b1117'
const BACKGROUND_GLOW = '#18232e'
const PRIMARY = '#5ce1c6'
const CHIP_COLOURS = ['#3ba4ff', '#f28c28', '#f5c542']
const CHIP_ROW = { chipWidth: 4, chipHeight: 3, gap: 1.5, cornerRadius: 0.5 }
const CHIP_ROW_WIDTH = 3 * CHIP_ROW.chipWidth + 2 * CHIP_ROW.gap
const ICON_ROW_FRACTION = 0.5
const TOP_SHELF_ROW_WIDTH = 520
const LAUNCH_ROW_WIDTH = 360
const INFO = { author: 'xcode', version: 1 }

const main = async () => {
  await rm(CATALOG, { recursive: true, force: true })
  await writeJson(path.join(CATALOG, 'Contents.json'), { info: INFO })
  await writeColour('AccentColor', PRIMARY)
  await writeColour('LaunchBackground', BACKGROUND)
  await writeImageSet({
    directory: path.join(CATALOG, 'LaunchMark.imageset'),
    name: 'launch-mark',
    size: { width: LAUNCH_ROW_WIDTH, height: 90 },
    scales: [1, 2],
    svg: (size) => chipsSvg({ size, rowWidth: LAUNCH_ROW_WIDTH })
  })
  await writeJson(path.join(BRAND, 'Contents.json'), { assets: BRAND_ASSETS, info: INFO })
  await writeImageStack({ name: 'App Icon', size: { width: 400, height: 240 }, scales: [1, 2] })
  await writeImageStack({ name: 'App Icon - App Store', size: { width: 1280, height: 768 }, scales: [1] })
  await writeTopShelf({ name: 'Top Shelf Image', size: { width: 1920, height: 720 } })
  await writeTopShelf({ name: 'Top Shelf Image Wide', size: { width: 2320, height: 720 } })
}

const BRAND_ASSETS = [
  { filename: 'App Icon - App Store.imagestack', idiom: 'tv', role: 'primary-app-icon', size: '1280x768' },
  { filename: 'App Icon.imagestack', idiom: 'tv', role: 'primary-app-icon', size: '400x240' },
  { filename: 'Top Shelf Image Wide.imageset', idiom: 'tv', role: 'top-shelf-image-wide', size: '2320x720' },
  { filename: 'Top Shelf Image.imageset', idiom: 'tv', role: 'top-shelf-image', size: '1920x720' }
]

const ICON_LAYERS = [
  { name: 'Front', svg: (size) => chipsSvg({ size, rowWidth: size.width * ICON_ROW_FRACTION }) },
  { name: 'Middle', svg: (size) => glowSvg({ size, rowWidth: size.width * ICON_ROW_FRACTION }) },
  { name: 'Back', svg: (size) => backgroundSvg(size), opaque: true }
]

const writeImageStack = async ({ name, size, scales }) => {
  const stack = path.join(BRAND, `${name}.imagestack`)
  const layers = ICON_LAYERS.map((layer) => ({ filename: `${layer.name}.imagestacklayer` }))
  await writeJson(path.join(stack, 'Contents.json'), { info: INFO, layers })
  for (const layer of ICON_LAYERS) {
    const directory = path.join(stack, `${layer.name}.imagestacklayer`)
    await writeJson(path.join(directory, 'Contents.json'), { info: INFO })
    await writeImageSet({
      directory: path.join(directory, 'Content.imageset'),
      name: `${slug(name)}-${slug(layer.name)}`,
      size,
      scales,
      svg: layer.svg,
      opaque: layer.opaque
    })
  }
}

const writeTopShelf = ({ name, size }) => writeImageSet({
  directory: path.join(BRAND, `${name}.imageset`),
  name: slug(name),
  size,
  scales: [1, 2],
  opaque: true,
  svg: (canvas) => layeredSvg(canvas, [
    backgroundBody(canvas),
    glowBody({ size: canvas, rowWidth: TOP_SHELF_ROW_WIDTH }),
    chipRow({ size: canvas, rowWidth: TOP_SHELF_ROW_WIDTH })
  ])
})

const writeImageSet = async ({ directory, name, size, scales, svg, opaque = false }) => {
  const images = scales.map((scale) => ({ filename: `${name}@${scale}x.png`, idiom: 'tv', scale: `${scale}x` }))
  await writeJson(path.join(directory, 'Contents.json'), { images, info: INFO })
  for (const scale of scales) {
    const image = sharp(Buffer.from(svg(size)), { density: 72 * scale }).resize(size.width * scale, size.height * scale)
    const pixels = opaque ? image.flatten({ background: BACKGROUND }).removeAlpha() : image
    await pixels.png().toFile(path.join(directory, `${name}@${scale}x.png`))
  }
}

const writeColour = (name, hex) => writeJson(path.join(CATALOG, `${name}.colorset`, 'Contents.json'), {
  colors: [{ color: { 'color-space': 'srgb', components: componentsOf(hex) }, idiom: 'universal' }],
  info: INFO
})

const componentsOf = (hex) => ({
  alpha: '1.000',
  red: `0x${hex.slice(1, 3).toUpperCase()}`,
  green: `0x${hex.slice(3, 5).toUpperCase()}`,
  blue: `0x${hex.slice(5, 7).toUpperCase()}`
})

const writeJson = async (file, value) => {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`)
}

const chipsSvg = ({ size, rowWidth }) => layeredSvg(size, [chipRow({ size, rowWidth })])

const glowSvg = ({ size, rowWidth }) => layeredSvg(size, [glowBody({ size, rowWidth })])

const backgroundSvg = (size) => layeredSvg(size, [backgroundBody(size)])

const layeredSvg = ({ width, height }, bodies) => [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  ...bodies,
  '</svg>'
].join('\n')

const backgroundBody = ({ width, height }) => [
  '<defs><radialGradient id="lift" cx="50%" cy="50%" r="60%">',
  `<stop offset="0" stop-color="${BACKGROUND_GLOW}"/><stop offset="1" stop-color="${BACKGROUND}"/>`,
  '</radialGradient></defs>',
  `<rect width="${width}" height="${height}" fill="url(#lift)"/>`
].join('')

const glowBody = ({ size, rowWidth }) => {
  const blur = round(rowWidth / 9)
  return [
    `<defs><filter id="soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>`,
    `<g filter="url(#soft)" opacity="0.34">${chipRow({ size, rowWidth })}</g>`
  ].join('')
}

const chipRow = ({ size, rowWidth }) => {
  const { chipWidth, chipHeight, gap, cornerRadius } = CHIP_ROW
  const unit = rowWidth / CHIP_ROW_WIDTH
  const left = size.width / 2 - rowWidth / 2
  const top = size.height / 2 - (chipHeight * unit) / 2
  return CHIP_COLOURS.map((fill, index) => rect({
    x: round(left + index * (chipWidth + gap) * unit),
    y: round(top),
    width: round(chipWidth * unit),
    height: round(chipHeight * unit),
    radius: round(cornerRadius * unit),
    fill
  })).join('')
}

const rect = ({ x, y, width, height, radius, fill }) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`

const round = (value) => Math.round(value * 100) / 100

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')

await main()
