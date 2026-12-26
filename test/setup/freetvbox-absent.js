import { createFreetvboxClient, createSeenStore, useFreetvboxClient } from '../../src/freetvbox.js'

useFreetvboxClient(createFreetvboxClient({
  get: async () => ({ status: 404, data: 'Not found', headers: {} }),
  seenStore: createSeenStore({ load: async () => null, save: async () => {} }),
}))
