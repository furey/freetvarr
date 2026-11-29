import { ref } from '/vendor/vue.esm-browser.prod.js'
import { api } from '/shared/api.js'

export const signInState = ref(null)
export const signInLoadError = ref('')

export const loadSignInState = () => {
  pendingLoad ??= api('GET', '/api/sign-in')
    .then((state) => {
      signInState.value = state
      signInLoadError.value = ''
      return state
    })
    .catch((err) => {
      signInLoadError.value = err.message
      return null
    })
    .finally(() => { pendingLoad = null })
  return pendingLoad
}

let pendingLoad = null
