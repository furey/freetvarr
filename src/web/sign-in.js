import { holdCheck } from './pending.js'

export const attachSignIn = ({ form, send = postForm, readBody = bodyOf, readError = errorTextOf, hold = holdCheck, go = openPage }) => {
  const partOf = (name) => form.querySelector(`[data-sign-in="${name}"]`)
  const [field, button, error, progress, reveal] = ['field', 'button', 'error', 'progress', 'reveal'].map(partOf)
  let checking = false
  let latestAttempt = 0

  const showPassword = (on) => {
    field.type = on ? 'text' : 'password'
    reveal.setAttribute('aria-pressed', String(on))
    reveal.setAttribute('aria-label', on ? 'Hide password' : 'Show password')
  }

  const showChecking = (on) => {
    checking = on
    form.setAttribute('aria-busy', String(on))
    form.classList.toggle('is-checking', on)
    field.readOnly = on
    reveal.disabled = on
    button.disabled = on
    button.classList.toggle('is-pending', on)
    progress.textContent = on ? 'Checking the password…' : ''
  }

  const showError = ({ message, isRefused }) => {
    error.textContent = message
    error.hidden = false
    field.classList.toggle('is-invalid', isRefused)
    field.setAttribute('aria-invalid', String(isRefused))
    field.setAttribute('aria-describedby', error.id)
    if (isRefused) field.value = ''
    field.focus()
  }

  const submit = async (event) => {
    event.preventDefault()
    if (checking) return
    const attempt = ++latestAttempt
    const request = { url: form.action, body: readBody(form) }
    showPassword(false)
    showChecking(true)
    const outcome = await hold(() => outcomeOf({ send, request, readError }))
    if (attempt !== latestAttempt) return
    if (outcome.url) return go(outcome.url)
    showChecking(false)
    showError(outcome)
  }

  const reset = () => {
    latestAttempt += 1
    showChecking(false)
  }

  form.addEventListener('submit', submit)
  reveal.addEventListener('click', () => showPassword(field.type === 'password'))
  reveal.classList.add('is-ready')
  return { reset }
}

export const outcomeOf = async ({ send, request, readError }) => {
  try {
    const response = await send(request)
    if (response.type === 'opaqueredirect') return { url: AFTER_SIGN_IN_URL }
    const message = readError(await response.text())
    return { message: message || NO_ANSWER_MESSAGE, isRefused: Boolean(message) }
  } catch {
    return { message: NO_ANSWER_MESSAGE, isRefused: false }
  }
}

const postForm = ({ url, body }) => fetch(url, { method: 'POST', body, credentials: 'same-origin', redirect: 'manual' })

const bodyOf = (form) => new URLSearchParams(new FormData(form))

const openPage = (url) => window.location.assign(url)

const errorTextOf = (html) => new DOMParser().parseFromString(html, 'text/html')
  .querySelector('[data-sign-in="error"]')?.textContent.trim()

export const AFTER_SIGN_IN_URL = '/'

const NO_ANSWER_MESSAGE = 'Freetvarr did not answer. Check that it is running, then try again.'

const pageForm = globalThis.document?.querySelector('.sign-in-card')
if (pageForm) {
  const { reset } = attachSignIn({ form: pageForm })
  window.addEventListener('pageshow', (event) => { if (event.persisted) reset() })
}
