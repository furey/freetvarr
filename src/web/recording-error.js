export const diagnoseRecordingError = (error = '') => {
  const text = String(error)
  for (const rule of RULES) {
    const match = text.match(rule.pattern)
    if (match) return { error: text, ...rule.explain(match) }
  }
  return { error: text, ...FALLBACK }
}

export const errorHeadlineOf = (error = '') => {
  const text = String(error)
  for (const rule of RULES) {
    const match = text.match(rule.pattern)
    if (match) return `${text.slice(0, match.index)}${rule.explain(match).title}`
  }
  return text
}

const formatGb = (bytes) => `${(Number(bytes) / 1e9).toFixed(2)} GB`

const DOCTOR_STEP = 'Open Settings → SYSTEM → Health and press Run checks. It checks every folder and connection Freetvarr needs.'

const RULES = [
  {
    pattern: /on the Freetvbox box only; copy the file into the recordings folder/,
    explain: () => ({
      title: 'On the Freetvbox box only',
      meaning: 'Freetvarr plays this recording from the box. It has no copy of the file, so it cannot add the recording to the library or remove its ad breaks.',
      steps: [
        'To add it to the library, copy the file from the box into the Recordings folder. The next sync imports it.',
      ],
      doc: 'guide/troubleshooting#skipped-recordings',
    }),
  },
  {
    pattern: /copy not finished: .+? has (\d+) of (\d+) bytes/,
    explain: (match) => ({
      title: 'Copy not finished',
      meaning: `The copy of this recording in the Recordings folder has ${formatGb(match[1])} of ${formatGb(match[2])} and changed recently, so Freetvarr waits for the copy to finish.`,
      steps: [
        'Let the copy from the box finish. A sync imports the recording once the file has not changed for 5 minutes.',
        'If the copy stays smaller than the recording, Freetvarr imports it as partly imported.',
      ],
      doc: 'guide/troubleshooting#skipped-recordings',
    }),
  },
  {
    pattern: /file not found at .+?; check the recordings mount/,
    explain: () => ({
      title: 'Recording file not found',
      meaning: 'TVHeadend lists this recording as finished, but Freetvarr found no file at the path below.',
      steps: [
        'If the programme ended in the last 10 minutes, wait. TVHeadend can still be writing the file, and the next sync tries again.',
        'Check that TVHeadend\'s recordings folder is mounted into the Freetvarr Docker container.',
        'In Settings → RECORDING → Media library, check that the Recordings folder is the path where Freetvarr sees that folder.',
        DOCTOR_STEP,
      ],
      doc: 'guide/troubleshooting#skipped-recordings',
    }),
  },
  {
    pattern: /outside the recordings mount/,
    explain: () => ({
      title: 'Recording path does not match',
      meaning: 'TVHeadend reported a file path that does not start with the path in “As TVHeadend sees it” in Settings, so Freetvarr cannot find the file.',
      steps: [
        'In Settings → RECORDING → Media library, press Check TVHeadend to compare the two recordings paths.',
        'Under Recordings folder, set “As TVHeadend sees it” to the folder TVHeadend saves recordings to, inside the TVHeadend Docker container.',
        'Set “As Freetvarr sees it” to the same folder, inside the Freetvarr Docker container.',
      ],
      doc: 'guide/configuration#the-two-recordings-paths',
    }),
  },
  {
    pattern: /is outside the recordings folder/,
    explain: () => ({
      title: 'Recording file is outside the recordings folder',
      meaning: 'The recording file is a link to a place outside the Recordings folder, so Freetvarr does not import it. A subfolder that links to another disk counts as outside too.',
      steps: [
        'Move the recording into the folder TVHeadend records to, or set TVHeadend to record straight into that folder.',
        'The next sync imports the recording.',
      ],
      doc: 'guide/troubleshooting#skipped-recordings',
    }),
  },
  {
    pattern: /(TV|one-off|movies) folder .+? is empty, but imported recordings point into it/,
    explain: ([, kind]) => ({
      title: `${FOLDER_TITLES[kind]} folder is empty`,
      meaning: `Freetvarr files this recording in the ${kind} folder. That folder (below) is empty, but recordings Freetvarr imported earlier point into it, so the media share is most likely not mounted.`,
      steps: [
        'Mount the media share on the host, then restart the Freetvarr Docker container.',
        'If you emptied the folder yourself, or moved the media root, delete those recordings in Freetvarr so that syncs import into it again.',
        'The next sync imports the recording.',
      ],
      doc: 'guide/troubleshooting#empty-library-folder',
    }),
  },
  {
    pattern: /(TV|one-off|movies) folder .+? not found/,
    explain: ([, kind]) => ({
      title: `${FOLDER_TITLES[kind]} folder not found`,
      meaning: `Freetvarr files this recording in the ${kind} folder, but that folder (below) does not exist inside the Freetvarr Docker container.`,
      steps: [
        `Mount the host folder for ${kind} into the Freetvarr Docker container, then restart the container.`,
        `Or, in Settings → RECORDING → Media library, change the ${FOLDER_SETTINGS[kind]} and press Test path.`,
        'The next sync imports the recording.',
      ],
      doc: 'guide/troubleshooting#test-path-failures',
    }),
  },
  {
    pattern: /short copy: on-disk (\d+) bytes vs (?:TVHeadend|source) (\d+) bytes/,
    explain: ([, actual, expected]) => ({
      title: 'Import came up short',
      meaning: `The imported file is ${formatGb(actual)}, but the TVHeadend recording file is ${formatGb(expected)}.`,
      steps: [
        'Wait for the next sync. It imports the file again.',
        'If the recording stays Partial, the copy keeps failing. Check that the disk with your media library has free space, and that Freetvarr can write to the media library folder.',
        DOCTOR_STEP,
      ],
      doc: 'guide/troubleshooting#partial-recordings',
    }),
  },
  {
    pattern: /TVHeadend reported: (.+)/,
    explain: ([, status]) => ({
      title: 'TVHeadend reported a problem',
      meaning: `TVHeadend finished the recording with the status "${status}". The file can have gaps or be cut short.`,
      steps: [
        'Play the recording to check it.',
        'In TVHeadend\'s web interface, open the finished recording to see its errors. Data errors usually come from a weak signal.',
        'Check the aerial and the signal strength for that channel.',
      ],
      doc: 'guide/troubleshooting#partial-recordings',
    }),
  },
  {
    pattern: /EACCES|EPERM|permission denied/i,
    explain: () => ({
      title: 'Permission denied',
      meaning: 'Freetvarr does not have permission to read or write a file or folder it needs.',
      steps: [
        'Set PUID and PGID to the owner of the host folders you mount.',
        'Use the same PUID and PGID for the Freetvarr and TVHeadend Docker containers, then restart both.',
        DOCTOR_STEP,
      ],
      doc: 'guide/troubleshooting#permission-errors',
    }),
  },
  {
    pattern: /ENOSPC|no space left/i,
    explain: () => ({
      title: 'Disk full',
      meaning: 'The disk ran out of space during the import.',
      steps: [
        'Free up space on the disk with your media library.',
        'The next sync imports the recording again.',
      ],
      doc: 'guide/troubleshooting#full-disk',
    }),
  },
]

const FOLDER_TITLES = { TV: 'TV', 'one-off': 'One-off', movies: 'Movies' }

const FOLDER_SETTINGS = { TV: 'Media root', 'one-off': 'One-off folder', movies: 'Movies folder' }

const FALLBACK = {
  title: 'Import error',
  meaning: 'Freetvarr could not import this recording.',
  steps: [
    DOCTOR_STEP,
    'Check the Freetvarr log for the full error: docker compose logs freetvarr',
    'The next sync tries again.',
  ],
  doc: 'guide/troubleshooting',
}
