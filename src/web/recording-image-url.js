export const recordingImagePathOf = ({ recordingId, version = null, originKey = null }) =>
  [`recordings/${recordingId}`, version, originKey].filter(Boolean).join(IMAGE_PATH_SEPARATOR)

export const imagePathVersionOf = (imagePath) => String(imagePath ?? '').split(IMAGE_PATH_SEPARATOR)[1] || null

export const imagePathOriginKeyOf = (imagePath) => String(imagePath ?? '').split(IMAGE_PATH_SEPARATOR)[2] || null

export const recordingImageUrlOf = ({ recordingId, imagePath = null, width = null }) => {
  const version = imagePathVersionOf(imagePath)
  const query = [width ? `w=${width}` : null, version ? `v=${encodeURIComponent(version)}` : null].filter(Boolean).join('&')
  return `/api/recordings/${encodeURIComponent(recordingId)}/image${query ? `?${query}` : ''}`
}

const IMAGE_PATH_SEPARATOR = '@'
