export const FREETVBOX_SETUP_STATE = 'freetvbox'

export const isHandledByBox = (suggestion) => suggestion?.state === FREETVBOX_SETUP_STATE

export const FREETVBOX_CHANNELS_TEXT = 'Freetvbox sets up the channels on the box.'

export const FREETVBOX_GUIDE_TEXT = 'Freetvbox sets up the guide on the box.'

export const FREETVBOX_TVHEADEND_TEXT = 'This TVHeadend runs on a Freetvbox, so Freetvarr makes no changes to it.'

export const FREETVBOX_LOGIN_WHERE = 'On the TV, it’s in Settings → Recordings → Share recordings and live TV → Let other apps use recordings. In the web app, it’s in Settings → Recordings.'

export const FREETVBOX_LOGIN_HINT = `Enter the login for other apps. ${FREETVBOX_LOGIN_WHERE}`

export const FREETVBOX_TV_LOGIN_TEXT = `Freetvbox has its own login for TV apps. ${FREETVBOX_LOGIN_WHERE}`

export const FREETVBOX_RECORDING_PATH_TEXT = 'The login for other apps cannot read where the box saves recordings, so Freetvarr cannot compare the two paths.'

export const FREETVBOX_DELETE_TEXT = 'Delete this recording on the Freetvbox.'

export const FREETVBOX_DELETE_ALL_TEXT = 'Delete these recordings on the Freetvbox.'

export const FREETVBOX_REMOVE_AFTER_IMPORT_TEXT = 'The Freetvbox keeps its recordings after import. Delete them on the box when you need the space.'

export const FREETVBOX_PROBLEMS = {
  'login-refused': {
    detail: 'The box needs its own login for other apps.',
    fix: `Enter the username “apps” and the password that the box shows. ${FREETVBOX_LOGIN_WHERE}`,
  },
  'apps-off': {
    detail: 'Other apps are turned off on the box.',
    fix: 'On the box, turn on Let other apps use recordings under Settings → Recordings → Share recordings and live TV.',
  },
  'not-home': {
    detail: 'The box answers only devices on your home network.',
    fix: 'Run Freetvarr on a device on the same home network as the box.',
  },
}

export const FREETVBOX_WARNINGS = {
  'login-changing': {
    detail: 'The login for other apps is changing on the box.',
    fix: 'Try again in a minute.',
  },
}

export const FREETVBOX_NO_ANSWER = {
  detail: 'The box did not say which tuners are in use.',
  fix: 'Check that the box is on, then run the checks again in Health.',
}

export const freetvboxTunersText = (tunerCount) => `Freetvbox box: ${tunerCount === 1 ? '1 tuner' : `${tunerCount} tuners`}.`

export const freetvboxStatusText = (view) => {
  if (view?.problem) return `${view.problem.detail} ${view.problem.fix}`
  if (view?.tunerCount) return freetvboxTunersText(view.tunerCount)
  return FREETVBOX_NO_ANSWER.detail
}
