import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as espree from 'espree'
import estraverse from 'estraverse'
import { compile } from '@vue/compiler-dom'

const WEB = new URL('../src/web/', import.meta.url)
const INSTANCE = /^(\$|_)/

const filesIn = (folder) => readdirSync(new URL(folder, WEB)).filter((name) => name.endsWith('.js')).map((name) => `${folder}${name}`)

const nameOf = (property) => property.key?.name ?? property.key?.value
const partOf = (node, name) => node.properties.find((property) => nameOf(property) === name)?.value

const walk = (node, enter) => estraverse.traverse(node, { fallback: 'iteration', enter })

const keysOf = (node) => {
  if (node?.type === 'ObjectExpression') return node.properties.map(nameOf)
  if (node?.type === 'ArrayExpression') return node.elements.map((element) => element.value)
  return []
}

const returnedOf = (fn, spreadKeysOf = () => null) => {
  if (!fn) return { keys: [], isOpen: false }
  const returns = []
  if (fn.body.type !== 'BlockStatement') returns.push(fn.body)
  else {
    walk(fn.body, function visit(node) {
      if (/Function/.test(node.type)) return this.skip()
      if (node.type === 'ReturnStatement') returns.push(node.argument)
    })
  }
  const spreads = returns.flatMap((node) => node?.properties?.filter(({ type }) => type === 'SpreadElement') ?? []).map(({ argument }) => spreadKeysOf(argument))
  return {
    keys: [...returns.flatMap(keysOf), ...spreads.flatMap((keys) => keys ?? [])],
    isOpen: returns.some((node) => node?.type !== 'ObjectExpression') || spreads.includes(null),
  }
}

const PARSED = new Map()
const parsedOf = (source) => {
  if (!PARSED.has(source)) PARSED.set(source, espree.parse(source, { ecmaVersion: 'latest', sourceType: 'module' }))
  return PARSED.get(source)
}

const firstIn = (sources, pick) => {
  for (const source of sources) {
    let found = null
    walk(parsedOf(source), (node) => { found ??= pick(node) ?? null })
    if (found) return found
  }
  return null
}

const valueNamed = (sources, name) => firstIn(sources, (node) => (node.type === 'VariableDeclarator' && node.id.name === name ? node.init : null))

const spreadKeysIn = ({ source, sources }) => function keysOfSpread(node) {
  if (node?.type === 'ObjectExpression') return node.properties.map(nameOf)
  if (node?.type === 'Identifier') return keysOfSpread(valueNamed([source], node.name))
  if (node?.type !== 'CallExpression') return null
  if (node.callee.name === 'inject') {
    return keysOfSpread(firstIn(sources, (call) => (call.type === 'CallExpression' && call.callee.name === 'provide'
      && call.arguments[0].name === node.arguments[0].name ? call.arguments[1] : null)))
  }
  const called = returnedOf(valueNamed(sources, node.callee.name))
  return called.keys.length && !called.isOpen ? called.keys : null
}

const componentsOf = ({ source, sources }) => {
  const found = []
  const spreadKeysOf = spreadKeysIn({ source, sources })
  walk(parsedOf(source), (node) => {
    if (node.type !== 'ObjectExpression') return
    const template = partOf(node, 'template')
    if (!template) return
    const setup = returnedOf(partOf(node, 'setup'), spreadKeysOf)
    const data = returnedOf(partOf(node, 'data'), spreadKeysOf)
    found.push({
      template: template.quasis?.map(({ value }) => value.cooked).join('') ?? '',
      isSkipped: !template.quasis || setup.isOpen || data.isOpen,
      known: new Set([...setup.keys, ...data.keys, ...['props', 'computed', 'methods', 'inject'].flatMap((part) => keysOf(partOf(node, part)))]),
    })
  })
  return found
}

const missingBindingsOf = ({ source, sources = [source] }) => componentsOf({ source, sources }).filter(({ isSkipped }) => !isSkipped).flatMap(({ template, known }) => {
  const { code } = compile(template, { mode: 'module', prefixIdentifiers: true })
  const used = new Set([...code.matchAll(/_ctx\.([\w$]+)/g)].map(([, name]) => name))
  return [...used].filter((name) => !INSTANCE.test(name) && !known.has(name))
})

test('missingBindingsOf: finds a handler that setup does not return', () => {
  const source = 'export const A = { props: { b: Boolean }, template: `<i :class="b" @click="go">{{ c }}</i>`, setup() { const go = () => {}; return { c: 1 } } }'
  assert.deepEqual(missingBindingsOf({ source }), ['go'])
})

const files = ['views/', 'components/', 'shared/', ''].flatMap(filesIn).map((file) => ({ file, source: readFileSync(new URL(file, WEB), 'utf8') }))
const sources = files.map(({ source }) => source)

test('every name a template uses comes from its own component', () => {
  assert.deepEqual(files.flatMap(({ file, source }) => missingBindingsOf({ source, sources }).map((name) => `${file}: ${name}`)), [])
})

test('no component template is left out of the check above', () => {
  const skipped = files.flatMap(({ file, source }) => componentsOf({ source, sources }).filter(({ isSkipped }) => isSkipped).map(() => file))
  assert.deepEqual(skipped, [])
})
