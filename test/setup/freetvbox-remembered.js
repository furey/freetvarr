import { createFreetvboxClient, useFreetvboxClient } from '../../src/freetvbox.js'

useFreetvboxClient(createFreetvboxClient({
  get: async () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) },
}))
