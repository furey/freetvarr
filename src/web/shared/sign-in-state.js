import { ref } from '/vendor/vue.esm-browser.prod.js'
import { api } from '/shared/api.js'
import { toast } from '/shared/toast.js'

export const signInState = ref(null)
export const signInLoadError = ref('')

export const canSignOutOf = (state) => state?.signed_in_via === 'cookie'

export const signOut = async () => {
  try {
    const { path } = await api('POST', '/api/sign-out')
    window.location.assign(path)
  } catch (err) {
    toast({ text: `Not signed out: ${err.message}`, kind: 'error' })
  }
}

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
