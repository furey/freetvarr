import { proxyActionLabel, proxyLabelOf } from './sign-in-text.js'

export const deleteSyncConfirm = ({ syncId }) => ({
  title: `Delete sync #${syncId}`,
  body: [
    'The row for this sync leaves the history.',
    'The recordings it imported stay in your library and in Recordings. You cannot undo this.',
  ],
  confirmLabel: 'Delete sync',
  busyLabel: 'Deleting…',
  danger: true,
})

export const clearSyncHistoryConfirm = ({ syncRunning }) => ({
  title: 'Clear the sync history',
  body: [
    syncRunning
      ? 'Every sync row leaves the history, except the sync running now.'
      : 'Every sync row leaves the history.',
    'The recordings those syncs imported stay in your library and in Recordings. You cannot undo this.',
  ],
  confirmLabel: 'Clear history',
  busyLabel: 'Clearing…',
  danger: true,
})

export const restoreOpenAccessConfirm = () => ({
  title: 'Restore open access to TVHeadend',
  body: [
    'Freetvarr puts back the open access entry that Secure TVHeadend removed.',
    'Anyone on your network can then change TVHeadend without a login. The logins you made stay.',
  ],
  confirmLabel: 'Restore open access',
  busyLabel: 'Restoring…',
  danger: true,
})

export const deleteTvLoginConfirm = ({ username }) => ({
  title: `Delete the TV login “${username}”?`,
  body: [
    `Freetvarr deletes the login “${username}” from TVHeadend. Your other TVHeadend logins stay.`,
    'TV apps that use this login stop getting channels until you make a new TV login and enter it in each app.',
  ],
  confirmLabel: 'Delete TV login',
  busyLabel: 'Deleting…',
  danger: true,
})

export const RESET_CONFIRM_BODY = Object.freeze({ confirm: 'reset' })

export const RESET_REFUSED_MESSAGE = 'Freetvarr did not reset. Reload the page, then press Reset again.'

export const isResetConfirmed = (body) => body?.confirm === RESET_CONFIRM_BODY.confirm

export const resetConfirm = ({ mediaRoot }) => ({
  title: 'Reset Freetvarr',
  body: [
    "Freetvarr deletes its settings, series, list of recordings, and sync history."
      + ' The next time you open Freetvarr, setup starts from the beginning.',
    `Your video files in ${mediaRoot || '/media/tv'} and the other library folders stay where they are,`
      + ' and so do the recordings and settings in TVHeadend.',
    'The first sync after setup imports the recordings still in TVHeadend again.'
      + ' If Freetvarr cut the ads from one, or saved it as MKV, you get a second copy.',
    'Freetvarr stops deleting the originals it kept from before an ad cut. Their file names end in .orig. Delete them yourself.',
    'Freetvarr keeps the TV login it made. You can still delete it, or restore open access, after setup.',
    'Freetvarr also keeps the Allowed hostnames and the sign-in password.',
    'You cannot undo this.',
  ],
  confirmLabel: 'Reset Freetvarr',
  busyLabel: 'Resetting…',
  danger: true,
})

export const signInOffConfirm = () => ({
  title: 'Turn off sign-in?',
  body: [
    'Freetvarr deletes the password, the API key, and the sign-in proxy choice.',
    'Anyone who can reach Freetvarr can then use it with no password.',
  ],
  confirmLabel: 'Turn off sign-in',
  busyLabel: 'Turning off…',
  danger: true,
})

export const newApiKeyConfirm = () => ({
  title: 'Make a new API key?',
  body: [
    'The old key stops working at once.',
    'Enter the new key in each app that used the old one.',
  ],
  confirmLabel: 'Make a new key',
  busyLabel: 'Making…',
})

export const signInGuardDialog = ({ action, header = '', replacing = false }) => GUARD_DIALOGS[action]({ header, replacing })

const GUARD_DIALOGS = {
  'change-password': () => ({
    title: 'Change the password',
    body: ['Every other device must sign in again with the new password.'],
    confirmLabel: 'Change password',
    busyLabel: 'Changing…',
    failure: 'Password not changed',
  }),
  'turn-off': () => ({ ...signInOffConfirm(), failure: 'Sign-in not turned off' }),
  'api-key': ({ replacing }) => (replacing
    ? { ...newApiKeyConfirm(), failure: 'API key not made' }
    : {
      title: 'Make an API key',
      body: ['Freetvarr shows the key once. Copy it into the app straight away.'],
      confirmLabel: 'Make an API key',
      busyLabel: 'Making…',
      failure: 'API key not made',
    }),
  proxy: ({ header }) => ({
    title: proxyActionLabel(header),
    body: [header
      ? 'People that this proxy signed in skip the password. Read the warning on this page first.'
      : 'Everyone signs in with the password again.'],
    confirmLabel: header ? `Turn on ${proxyLabelOf(header)}` : 'Turn off the proxy',
    busyLabel: 'Saving…',
    failure: 'Sign-in proxy not saved',
  }),
}
