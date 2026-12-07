import { CAST_SENDER_SCRIPT_SOURCES } from './cast-media.js'

export const YOUTUBE_EMBED_ORIGIN = 'https://www.youtube-nocookie.com'
export const YOUTUBE_IFRAME_API_SOURCES = ['https://www.youtube.com/iframe_api', 'https://www.youtube.com/s/player/']

export const contentSecurityDirectives = {
  'default-src': ["'self'"],
  // Vue's in-browser template compiler uses Function() — needs 'unsafe-eval'.
  // To drop it, move to a build step (Vite) that pre-compiles templates.
  'script-src': ["'self'", "'unsafe-eval'", ...CAST_SENDER_SCRIPT_SOURCES, ...YOUTUBE_IFRAME_API_SOURCES],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:'],
  'media-src': ["'self'", 'blob:'],
  'worker-src': ["'self'", 'blob:'],
  'frame-src': [YOUTUBE_EMBED_ORIGIN],
  'connect-src': ["'self'", 'https://api.github.com'],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
}

export const helmetOptions = {
  contentSecurityPolicy: {
    useDefaults: false,
    directives: contentSecurityDirectives,
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  originAgentCluster: false,
  // Disabled because freetvarr serves plain HTTP on the LAN. Enabling HSTS would
  // tell browsers to refuse HTTP for max-age=1y. Re-enable when fronted by TLS.
  hsts: false,
}
