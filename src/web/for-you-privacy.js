export const REPO_HREF = 'https://github.com/furey/freetvarr'
export const PRIVACY_TITLE = 'For you stays on this box'

export const privacyLookupTextOf = ({ genreLookup = true } = {}) => (genreLookup
  ? 'To find genres, Freetvarr looks up show titles on TVmaze and Wikidata. Those include shows you’ve recorded, watched or opened, but not when you watched them or who you are.'
  : 'Genre lookups on TVmaze and Wikidata are off.')
