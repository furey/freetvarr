import { test } from 'node:test'
import assert from 'node:assert/strict'

import { signInPage } from '../src/sign-in-page.js'
import { holdCheck } from '../src/web/pending.js'
import { AFTER_SIGN_IN_URL, attachSignIn, outcomeOf } from '../src/web/sign-in.js'

const elementOf = (props = {}) => {
  const classes = new Set()
  const attributes = {}
  return {
    attributes,
    classes,
    classList: { add: (name) => classes.add(name), toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
    setAttribute: (name, value) => { attributes[name] = value },
    focusCount: 0,
    focus() { this.focusCount += 1 },
    ...props,
  }
}

const readError = (text) => text

const signInForm = ({ respond, tookMs = 0 }) => {
  const parts = {
    field: elementOf({ value: 'open sesame', readOnly: false, type: 'password' }),
    reveal: elementOf({ disabled: false, addEventListener(type, listener) { this.press = listener } }),
    button: elementOf({ disabled: false }),
    error: elementOf({ id: 'sign-in-error', hidden: true, textContent: '' }),
    progress: elementOf({ textContent: '' }),
  }
  let submit = null
  let now = 0
  let releaseHold = null
  const waits = []
  const went = []
  const sent = []
  const form = elementOf({
    action: 'http://tv.example.com/login',
    querySelector: (selector) => parts[/"(\w+)"/.exec(selector)[1]],
    addEventListener: (type, listener) => { if (type === 'submit') submit = listener },
  })
  const { reset } = attachSignIn({
    form,
    readError,
    readBody: () => `password=${parts.field.value}`,
    send: async (request) => {
      sent.push(request)
      now += tookMs
      return respond()
    },
    hold: (task) => holdCheck(task, {
      clock: () => now,
      wait: (ms) => new Promise((resolve) => {
        waits.push(ms)
        releaseHold = resolve
      }),
    }),
    go: (url) => went.push(url),
  })
  const press = () => {
    const event = { prevented: false, preventDefault() { this.prevented = true } }
    return { event, done: submit(event) }
  }
  return { form, parts, waits, went, sent, press, reset, release: () => releaseHold() }
}

const refusal = () => ({ type: 'basic', ok: false, text: async () => 'That password is wrong.' })
const accepted = () => ({ type: 'opaqueredirect', ok: false })
const settle = () => new Promise((resolve) => setImmediate(resolve))

test('sign-in form: checks for one second, with the field and button off, before a quick answer shows', async () => {
  const page = signInForm({ respond: accepted, tookMs: 50 })
  const { event, done } = page.press()
  await settle()
  assert.equal(event.prevented, true)
  assert.deepEqual(page.waits, [950])
  assert.deepEqual([page.parts.field.readOnly, page.parts.button.disabled], [true, true])
  assert.ok(page.parts.button.classes.has('is-pending'))
  assert.match(page.parts.progress.textContent, /Checking/)
  assert.deepEqual(page.went, [])
  assert.deepEqual(page.sent, [{ url: 'http://tv.example.com/login', body: 'password=open sesame' }])
  page.release()
  await done
  assert.deepEqual(page.went, [AFTER_SIGN_IN_URL])
  assert.equal(page.parts.button.disabled, true)
})

test('sign-in form: a slow answer gets no extra wait', async () => {
  const page = signInForm({ respond: accepted, tookMs: 2500 })
  await page.press().done
  assert.deepEqual(page.waits, [])
  assert.deepEqual(page.went, [AFTER_SIGN_IN_URL])
})

test('sign-in form: a second press while it checks sends nothing', async () => {
  const page = signInForm({ respond: accepted })
  page.press()
  await settle()
  await page.press().done
  assert.equal(page.sent.length, 1)
})

test('sign-in form: a wrong password marks and clears the field, puts the cursor back, and says so', async () => {
  const page = signInForm({ respond: refusal, tookMs: 1200 })
  await page.press().done
  const { field, button, error, progress } = page.parts
  assert.equal(field.value, '')
  assert.ok(field.classes.has('is-invalid'))
  assert.equal(field.attributes['aria-invalid'], 'true')
  assert.equal(field.attributes['aria-describedby'], 'sign-in-error')
  assert.equal(field.focusCount, 1)
  assert.deepEqual([error.hidden, error.textContent], [false, 'That password is wrong.'])
  assert.deepEqual([field.readOnly, button.disabled, progress.textContent], [false, false, ''])
  assert.deepEqual(page.went, [])
})

test('sign-in form: no answer keeps the password and turns the form back on', async () => {
  const page = signInForm({ respond: () => { throw new TypeError('Failed to fetch') }, tookMs: 1200 })
  await page.press().done
  assert.equal(page.parts.field.value, 'open sesame')
  assert.equal(page.parts.field.attributes['aria-invalid'], 'false')
  assert.equal(page.parts.error.hidden, false)
  assert.match(page.parts.error.textContent, /did not answer/)
  assert.deepEqual([page.parts.field.readOnly, page.parts.button.disabled], [false, false])
})

test('outcomeOf: a redirect signs in, and any other page is a refusal with its own message', async () => {
  assert.deepEqual(await outcomeOf({ send: async () => accepted(), readError }), { url: AFTER_SIGN_IN_URL })
  assert.deepEqual(await outcomeOf({ send: async () => refusal(), readError }), { message: 'That password is wrong.', isRefused: true })
  const unknown = await outcomeOf({ send: async () => refusal(), readError: () => undefined })
  assert.match(unknown.message, /did not answer/)
  assert.equal(unknown.isRefused, false)
})

test('signInPage: posts without script, runs only a script file, and hides the empty error', () => {
  const page = signInPage({ build: 'abc' })
  assert.match(page, /<form [^>]*method="post" action="\/login"/)
  assert.deepEqual(page.match(/<script[^>]*>[^<]*<\/script>/g), ['<script type="module" src="/sign-in.js?v=abc"></script>'])
  assert.match(page, /data-sign-in="error" hidden><\/p>/)
  assert.doesNotMatch(signInPage({ error: 'Wrong <b>' }), /data-sign-in="error" hidden/)
  assert.match(signInPage({ error: 'Wrong <b>' }), /Wrong &lt;b&gt;/)
})

test('sign-in form: a proxy error page keeps the password and does not mark the field', async () => {
  const page = signInForm({ respond: () => ({ type: 'basic', ok: false, text: async () => '' }), tookMs: 1200 })
  await page.press().done
  assert.equal(page.parts.field.value, 'open sesame')
  assert.equal(page.parts.field.classes.has('is-invalid'), false)
  assert.match(page.parts.error.textContent, /did not answer/)
})

test('sign-in form: a page restored while it checked is on again, and the old answer changes nothing', async () => {
  const page = signInForm({ respond: refusal, tookMs: 50 })
  const { done } = page.press()
  await settle()
  page.reset()
  assert.deepEqual([page.parts.field.readOnly, page.parts.button.disabled, page.parts.progress.textContent], [false, false, ''])
  page.release()
  await done
  assert.equal(page.parts.error.hidden, true)
  assert.equal(page.parts.field.value, 'open sesame')
  assert.deepEqual(page.went, [])
})

test('sign-in form: the eye button shows and hides the password, and says which it will do', () => {
  const { parts: { field, reveal } } = signInForm({ respond: accepted })
  assert.equal(reveal.classes.has('is-ready'), true)
  reveal.press()
  assert.deepEqual([field.type, reveal.attributes['aria-label'], reveal.attributes['aria-pressed']], ['text', 'Hide password', 'true'])
  reveal.press()
  assert.deepEqual([field.type, reveal.attributes['aria-label'], reveal.attributes['aria-pressed']], ['password', 'Show password', 'false'])
})

test('sign-in form: a shown password is hidden again when the check starts', async () => {
  const page = signInForm({ respond: refusal })
  page.parts.reveal.press()
  const { done } = page.press()
  await settle()
  assert.equal(page.parts.field.type, 'password')
  assert.equal(page.parts.reveal.disabled, true)
  page.release()
  await done
  assert.equal(page.parts.reveal.disabled, false)
})
