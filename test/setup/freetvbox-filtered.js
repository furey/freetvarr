import { createFreetvboxClient, useFreetvboxClient } from '../../src/freetvbox.js'

useFreetvboxClient(createFreetvboxClient({
  get: () => new Promise((resolve, reject) => {
    setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })), 15_000)
  }),
}))
