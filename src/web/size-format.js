export const formatDiskSize = (bytes) => {
  if (bytes >= TERABYTE) return `${(bytes / TERABYTE).toFixed(1)} TB`
  return `${(bytes / GIGABYTE).toFixed(bytes < 10 * GIGABYTE ? 1 : 0)} GB`
}

export const formatFileSize = (bytes) => bytes >= GIGABYTE
  ? `${(bytes / GIGABYTE).toFixed(1)} GB`
  : `${Math.max(1, Math.round(bytes / MEGABYTE))} MB`

const MEGABYTE = 1e6
const GIGABYTE = 1e9
const TERABYTE = 1e12
