import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, resolve } from 'node:path'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const THEME = join(ROOT, 'docs', '.vitepress', 'theme')

const DRAWING_SCALE = 0.85

export const palettes = {
  dark: {
    p: '#0b1117', k1: '#1c2630', k2: '#26323e', k3: '#3a4856',
    ink: '#8d9aa7', hi: '#83919f', b: '#3ba4ff', o: '#f28c28', y: '#f5c542', w: '#e9eef3'
  },
  light: {
    p: '#ffffff', k1: '#e6ebf0', k2: '#d9e0e7', k3: '#b4c0cb',
    ink: '#5b6773', hi: '#0b1117', b: '#1a87e6', o: '#e07a14', y: '#e8b800', w: '#ffffff'
  }
}

const main = async () => {
  await writeFile(join(THEME, 'illustrations.js'), illustrationsModule())
  await writeFile(join(THEME, 'illustrations.css'), illustrationsCss())
  console.log(`wrote ${illustrations.length} illustrations to ${relative(ROOT, THEME)}`)
}

export const themedSvg = ({ id, label, build }) => svgDocument({
  body: scopeIds({ id, svg: styleVarAttributes(compose({ c: themedTokens, build })) }),
  className: ' class="ftv-ill"',
  label
})

export const reuseTheBoxSvg = () => {
  const c = palettes.dark
  const outline = ` stroke="${c.hi}" stroke-width="11"`
  const body = [
    rect({ x: 96, y: 10, w: 388, h: 232, r: 26, fill: c.p, extra: outline }),
    '<clipPath id="play"><path d="M232 74a14 14 0 0 1 20-13l108 52a14 14 0 0 1 0 26l-108 52a14 14 0 0 1-20-13Z"/></clipPath>',
    '<g clip-path="url(#play)">',
    rect({ x: 220, y: 50, w: 160, h: 48, fill: c.b }),
    rect({ x: 220, y: 105, w: 160, h: 42, fill: c.o }),
    rect({ x: 220, y: 154, w: 160, h: 50, fill: c.y }),
    '</g>',
    path({ d: 'M290 248V300', stroke: c.hi, sw: 11 }),
    path({ d: 'M12 428H568', stroke: c.hi, sw: 11 }),
    rect({ x: 8, y: 276, w: 376, h: 138, r: 28, fill: c.p }),
    rect({ x: 20, y: 288, w: 352, h: 114, r: 22, fill: c.p, extra: outline }),
    path({ d: 'M66 408v14M326 408v14', stroke: c.hi, sw: 11 }),
    rect({ x: 54, y: 328, w: 70, h: 34, r: 10, fill: c.b }),
    rect({ x: 138, y: 328, w: 70, h: 34, r: 10, fill: c.o }),
    rect({ x: 222, y: 328, w: 70, h: 34, r: 10, fill: c.y }),
    circle({ cx: 334, cy: 345, r: 12, fill: c.k3 }),
    rect({ x: 398, y: 200, w: 166, h: 214, r: 28, fill: c.p }),
    rect({ x: 410, y: 212, w: 142, h: 204, r: 22, fill: c.p, extra: outline }),
    rect({ x: 436, y: 242, w: 38, h: 118, r: 11, fill: c.o }),
    rect({ x: 488, y: 242, w: 38, h: 118, r: 11, fill: c.o }),
    circle({ cx: 455, cy: 386, r: 8, fill: c.y })
  ].join('')
  return svgDocument({ body, label: 'A Fetch box back in use, with a TV behind it and a NAS beside it', width: 580, height: 440 })
}

const illustrationsModule = () => {
  const entries = illustrations.map((illustration) => [
    illustration.id,
    { label: illustration.label, svg: themedSvg(illustration) }
  ])
  return `export const illustrations = ${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`
}

const illustrationsCss = () => [
  `.ftv-ill {\n  ${tokenBlock(palettes.dark)}\n}`,
  `html:not(.dark) .ftv-ill {\n  ${tokenBlock(palettes.light)}\n}`,
  '.ftv-ill text {\n  font-family: var(--vp-font-family-base);\n  font-weight: 700;\n}'
].join('\n\n') + '\n'

const tokenNames = Object.keys(palettes.dark)

const themedTokens = Object.fromEntries(tokenNames.map((name) => [name, `var(--ill-${name})`]))

const tokenBlock = (palette) => tokenNames.map((name) => `--ill-${name}: ${palette[name]};`).join('\n  ')

const live = (c) => [
  screen({ c, x: 62, y: 16, w: 196, h: 114 }),
  '<clipPath id="play"><path d="M137 49a7 7 0 0 1 10-6l46 23a7 7 0 0 1 0 13l-46 23a7 7 0 0 1-10-6Z"/></clipPath>',
  '<g clip-path="url(#play)">',
  rect({ x: 130, y: 40, w: 76, h: 20, fill: c.b }),
  rect({ x: 130, y: 63, w: 76, h: 19, fill: c.o }),
  rect({ x: 130, y: 85, w: 76, h: 20, fill: c.y }),
  '</g>'
].join('')

const tvGuide = (c) => [
  ...guideRows.flatMap((row, i) => row.map(([x, w, fill]) => rect({ x, y: 22 + i * 42, w, h: 32, r: 8, fill: c[fill] }))),
  circle({ cx: 126, cy: 80, r: 7, fill: c.w }),
  rect({ x: 193, y: 12, w: 5, h: 136, r: 2.5, fill: c.hi }),
  circle({ cx: 195.5, cy: 13, r: 7, fill: c.hi })
].join('')

const recordings = (c) => [
  screen({ c, x: 46, y: 14, w: 228, h: 118 }),
  rect({ x: 68, y: 54, w: 36, h: 58, r: 8, fill: c.b }),
  rect({ x: 114, y: 32, w: 52, h: 80, r: 10, fill: c.o }),
  path({ d: 'M133 60l17 12-17 12Z', fill: c.w, stroke: c.w, sw: 5 }),
  rect({ x: 176, y: 54, w: 36, h: 58, r: 8, fill: c.y }),
  rect({ x: 222, y: 54, w: 32, h: 58, r: 8, fill: c.k3 })
].join('')

const adCut = (c) => [
  rect({ x: 16, y: 90, w: 104, h: 40, r: 10, fill: c.b }),
  rect({ x: 200, y: 90, w: 104, h: 40, r: 10, fill: c.b }),
  rect({ x: 129, y: 91.5, w: 62, h: 37, r: 9, fill: 'none', extra: ` stroke="${c.k3}" stroke-width="3" stroke-dasharray="7 7"` }),
  '<g transform="rotate(-13 166 44)">',
  rect({ x: 132, y: 24, w: 68, h: 40, r: 10, fill: c.o }),
  path({ d: 'M150 40h9l18-9v26l-18-9h-9Z', fill: c.w, stroke: c.w, sw: 4 }),
  path({ d: 'M157 49l3 8', stroke: c.w, sw: 6 }),
  path({ d: 'M185 38a9 9 0 0 1 0 12', stroke: c.w, sw: 4 }),
  '</g>',
  path({ d: 'M118 26l-9-7M112 44H100M212 22l8-9M220 40l12-3', stroke: c.y, sw: 5 })
].join('')

const forYou = (c) => [
  '<g transform="rotate(-14 160 180)">',
  rect({ x: 88, y: 26, w: 76, h: 106, r: 12, fill: c.b }),
  '</g>',
  '<g transform="rotate(14 160 180)">',
  rect({ x: 156, y: 26, w: 76, h: 106, r: 12, fill: c.y }),
  '</g>',
  rect({ x: 114, y: 14, w: 92, h: 128, r: 16, fill: c.p }),
  rect({ x: 120, y: 20, w: 80, h: 116, r: 12, fill: c.o }),
  heart({ x: 160, y: 82, fill: c.w })
].join('')

const plex = (c) => [
  screen({ c, x: 22, y: 26, w: 156, h: 92 }),
  phone({ c, x: 232, y: 22, w: 64, h: 116 }),
  ...[{ x: 40, w: 120, y: 90 }, { x: 246, w: 36, y: 90 }].flatMap(({ x, w, y }) => [
    rect({ x, y, w, h: 8, r: 4, fill: c.k3 }),
    rect({ x, y, w: w * 0.6, h: 8, r: 4, fill: c.o }),
    circle({ cx: x + w * 0.6, cy: y + 4, r: 8, fill: c.hi })
  ]),
  rect({ x: 40, y: 42, w: 120, h: 34, r: 7, fill: c.b }),
  rect({ x: 246, y: 42, w: 36, h: 34, r: 7, fill: c.b }),
  path({ d: 'M192 66H216M209 58l8 8-8 8M218 96H194M201 88l-8 8 8 8', stroke: c.y, sw: 5 })
].join('')

const away = (c) => [
  phone({ c, x: 26, y: 20, w: 68, h: 120 }),
  circle({ cx: 60, cy: 80, r: 18, fill: c.o }),
  '<g transform="rotate(-24 118 60)">', rect({ x: 105, y: 53, w: 26, h: 14, r: 5, fill: c.b }), '</g>',
  rect({ x: 138, y: 34, w: 26, h: 14, r: 5, fill: c.o }),
  '<g transform="rotate(24 184 60)">', rect({ x: 171, y: 53, w: 26, h: 14, r: 5, fill: c.y }), '</g>',
  path({ d: 'M206 78L250 38L294 78', stroke: c.hi, sw: 6 }),
  path({ d: 'M218 78V132a5 5 0 0 0 5 5H277a5 5 0 0 0 5-5V78', stroke: c.hi, sw: 6 }),
  rect({ x: 234, y: 82, w: 32, h: 9, r: 4, fill: c.b }),
  rect({ x: 234, y: 97, w: 32, h: 9, r: 4, fill: c.o }),
  rect({ x: 234, y: 112, w: 32, h: 9, r: 4, fill: c.y })
].join('')

const yoursToKeep = (c) => [
  rect({ x: 104, y: 22, w: 132, h: 56, r: 12, fill: c.p, extra: ` stroke="${c.hi}" stroke-width="6"` }),
  rect({ x: 120, y: 43, w: 26, h: 14, r: 5, fill: c.b }),
  rect({ x: 152, y: 43, w: 26, h: 14, r: 5, fill: c.o }),
  rect({ x: 184, y: 43, w: 26, h: 14, r: 5, fill: c.y }),
  rect({ x: 34, y: 92, w: 30, h: 52, r: 9, fill: c.b }),
  path({ d: 'M76 100H106C122 100 126 110 140 110H172A9 9 0 0 1 172 128H138', stroke: c.hi, sw: 6 }),
  path({ d: 'M181 118L228 97A9.5 9.5 0 0 1 238 113L184 141C178 144 172 145 166 145H124C108 145 98 136 76 136', stroke: c.hi, sw: 6 })
].join('')

const freetvbox = (c) => [
  rect({ x: 24, y: 62, w: 214, h: 62, r: 12, fill: c.p, extra: ` stroke="${c.hi}" stroke-width="6"` }),
  rect({ x: 46, y: 85, w: 38, h: 16, r: 5, fill: c.b }),
  rect({ x: 91, y: 85, w: 38, h: 16, r: 5, fill: c.o }),
  rect({ x: 136, y: 85, w: 38, h: 16, r: 5, fill: c.y }),
  circle({ cx: 212, cy: 93, r: 7, fill: c.k3 }),
  path({ d: 'M52 127v6M210 127v6', stroke: c.hi, sw: 6 }),
  path({ d: 'M131 42V24M96 46L86 31M166 46L176 31', stroke: c.y, sw: 6 }),
  remote({ c, x: 262, y: 26, h: 110 })
].join('')

export const illustrations = [
  { id: 'live-tv', label: 'A TV and a phone playing the same live show', build: live },
  { id: 'tv-guide', label: 'A TV guide grid with a line at the current time and one programme set to record', build: tvGuide },
  { id: 'recordings', label: 'A TV that shows a row of recordings, each with its own poster', build: recordings },
  { id: 'ad-removal', label: 'An ad lifted out from between two parts of a show', build: adCut },
  { id: 'for-you', label: 'Posters for suggested shows, with a heart on the best match', build: forYou },
  { id: 'plex-integration', label: 'A TV and a phone stopped at the same point in the same show', build: plex },
  { id: 'away-from-home', label: 'A phone sets a recording on a computer at home', build: away },
  { id: 'yours-to-keep', label: 'A hand that holds a recorder', build: yoursToKeep },
  { id: 'freetvbox', label: 'A Fetch Mighty that runs Freetvbox, with its remote, below a TV', build: freetvbox }
]

const guideRows = [
  [[18, 74, 'k2'], [100, 108, 'b'], [216, 86, 'k2']],
  [[18, 82, 'k2'], [108, 124, 'o'], [240, 62, 'k2']],
  [[18, 122, 'k2'], [148, 72, 'y'], [228, 74, 'k2']]
]

const screen = ({ c, x, y, w, h }) => [
  path({ d: `M${x + w / 2 - 32} ${y + h + 16}h64`, stroke: c.hi, sw: 6 }),
  path({ d: `M${x + w / 2} ${y + h}v14`, stroke: c.hi, sw: 6 }),
  rect({ x, y, w, h, r: 13, fill: c.p, extra: ` stroke="${c.hi}" stroke-width="6"` })
].join('')

const phone = ({ c, x, y, w, h }) =>
  rect({ x, y, w, h, r: 14, fill: c.p, extra: ` stroke="${c.hi}" stroke-width="6"` })

const remote = ({ c, x, y, h }) => [
  rect({ x, y, w: 36, h, r: 18, fill: c.p, extra: ` stroke="${c.hi}" stroke-width="6"` }),
  circle({ cx: x + 18, cy: y + 24, r: 8, fill: c.o }),
  rect({ x: x + 11, y: y + 46, w: 14, h: 7, r: 3, fill: c.b }),
  rect({ x: x + 11, y: y + 60, w: 14, h: 7, r: 3, fill: c.y })
].join('')

const heart = ({ x, y, fill }) =>
  path({ d: `M${x} ${y + 18}L${x - 18} ${y}a11.5 11.5 0 0 1 18-14a11.5 11.5 0 0 1 18 14Z`, fill, stroke: fill, sw: 4 })

const compose = ({ c, build }) =>
  `${panel(c)}<g transform="translate(160 80) scale(${DRAWING_SCALE}) translate(-160 -80)">${build(c)}</g>`

const panel = (c) => rect({ x: 0, y: 0, w: 320, h: 160, r: 8, fill: c.p })

const rect = ({ x, y, w, h, r = 0, fill, op, extra = '' }) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${opacity(op)}${extra}/>`

const circle = ({ cx, cy, r, fill, op }) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${opacity(op)}/>`

const path = ({ d, fill = 'none', stroke, sw, op, extra = '' }) => {
  const strokeAttributes = stroke
    ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`
    : ''
  return `<path d="${d}" fill="${fill}"${strokeAttributes}${opacity(op)}${extra}/>`
}

const label = ({ x, y, size, fill, text, anchor = 'start', op }) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}"${opacity(op)}>${text}</text>`

const opacity = (op) => (op === undefined ? '' : ` opacity="${op}"`)

const svgDocument = ({ body, className = '', label, width = 320, height = 160 }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"${className} role="img" aria-label="${label}">${body}</svg>`

const scopeIds = ({ id, svg }) => svg.replaceAll('id="', `id="${id}-`).replaceAll('url(#', `url(#${id}-`)

const tokenAttribute = /\s(fill|stroke)="(var\(--ill-\w+\))"/g

const styleVarAttributes = (svg) => svg.replace(/<(\w+)([^>]*?)(\/?)>/g, (tag, name, attributes, selfClosing) => {
  const declarations = [...attributes.matchAll(tokenAttribute)].map(([, property, value]) => `${property}:${value}`)
  if (!declarations.length) return tag
  return `<${name}${attributes.replace(tokenAttribute, '')} style="${declarations.join(';')}"${selfClosing}>`
})

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
