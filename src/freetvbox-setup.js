import { FREETVBOX_SETUP_STATE } from './web/freetvbox-text.js'

export const SETUP_WRITE_ROUTES = [
  ['post', '/api/tvh-bootstrap/apply'],
  ['post', '/api/tvh-bootstrap/undo'],
  ['post', '/api/tv-login'],
  ['delete', '/api/tv-login'],
  ['post', '/api/tvh-setup/tuner-address'],
  ['post', '/api/tvh-setup/apply'],
  ['post', '/api/tvh-guide/apply'],
  ['post', '/api/tvh-guide/links'],
  ['post', '/api/guide-sources/repoint'],
  ['post', '/api/guide-sources/unmerge'],
]

export const FREETVBOX_SETUP_ERROR = 'Freetvbox sets up the channels and guide on the box, so Freetvarr makes no changes to its TVHeadend.'

export class FreetvboxSetupError extends Error {
  constructor() {
    super(FREETVBOX_SETUP_ERROR)
    this.name = 'FreetvboxSetupError'
    this.code = FREETVBOX_CODE
    this.status = 409
  }
}

export const mountSetupWriteGuard = ({ app, isBox, connectionOf }) => {
  const guard = async (req, res, next) => {
    try {
      if (await isBox(await connectionOf(req))) return res.status(409).json(freetvboxRefusal())
    } catch {
      return next()
    }
    next()
  }
  for (const [method, path] of SETUP_WRITE_ROUTES) app[method](path, guard)
}

export const guardedWrite = ({ write, isBox, resolveConnection }) => async (path, form, conn) => {
  if (await isBox(conn || (await resolveConnection()))) throw new FreetvboxSetupError()
  return write(path, form, conn)
}

export const unlessFreetvbox = async ({ isBox, resolveConnection, run }) => {
  const conn = await resolveConnection().catch(() => null)
  if (conn && (await isBox(conn))) return null
  return run()
}

export const freetvboxRefusal = () => ({ ok: false, code: FREETVBOX_CODE, error: FREETVBOX_SETUP_ERROR })

export const freetvboxSetupStatus = () => ({ ok: true, freetvbox: true, suggestion: { state: FREETVBOX_SETUP_STATE }, job: null })

export const FREETVBOX_CODE = 'freetvbox'
