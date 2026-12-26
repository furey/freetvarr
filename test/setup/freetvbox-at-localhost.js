import fs from 'node:fs'
import path from 'node:path'

import { createFreetvboxClient, useFreetvboxClient } from '../../src/freetvbox.js'

const asksFile = path.join(path.dirname(process.env.DB_PATH), 'box-asks.txt')

useFreetvboxClient(createFreetvboxClient({
  get: async (url) => {
    fs.appendFileSync(asksFile, `${url}\n`)
    if (new URL(url).hostname !== 'localhost') throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' })
    return { status: 401, data: {}, headers: { 'www-authenticate': 'Basic realm="Freetvbox"' } }
  },
}))
