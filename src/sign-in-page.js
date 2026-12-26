export const SIGN_IN_DOC_URL = 'https://furey.github.io/freetvarr/guide/sign-in#forgotten-password'

export const signInPage = ({ error = '', build = '' } = {}) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Freetvarr" />
    <meta name="color-scheme" content="dark" />
    <meta name="theme-color" content="#0b1117" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Sign in · Freetvarr</title>
    <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="preload" href="/fonts/figtree-latin-variable.woff2" as="font" type="font/woff2" crossorigin />
${STYLESHEETS.map((href) => `    <link rel="stylesheet" href="${href}${versionQueryOf(build)}" />`).join('\n')}
    <script type="module" src="/sign-in.js${versionQueryOf(build)}"></script>
  </head>
  <body class="bg-bg text-text-1 font-sans min-h-dvh">
    <main class="sign-in-page">
      <form class="sign-in-card" method="post" action="/login">
        <span class="app-brand-mark sign-in-mark" aria-hidden="true"><span></span><span></span><span></span></span>
        <h1 class="ui-page-title sign-in-title">Sign in to Freetvarr</h1>
        <p class="settings-intro sign-in-lede">Enter this household's Freetvarr password.</p>
        <input class="ui-visually-hidden" type="text" name="username" value="Freetvarr" autocomplete="username" tabindex="-1" aria-hidden="true" readonly />
        <div class="ui-group">
          <div class="settings-row">
            <label class="field-label" for="sign-in-password">Password</label>
            <div class="sign-in-password">
              <input id="sign-in-password" class="field-input${error ? ' is-invalid' : ''}" type="password" name="password" autocomplete="current-password" required autofocus${error ? ' aria-invalid="true" aria-describedby="sign-in-error"' : ''} autocapitalize="none" autocorrect="off" spellcheck="false" data-sign-in="field" />
              <button type="button" class="ui-icon-button sign-in-reveal" aria-label="Show password" aria-pressed="false" data-sign-in="reveal">${EYE_ICON}</button>
            </div>
            <p id="sign-in-error" class="status-readout field-status err" role="alert" data-sign-in="error"${error ? '' : ' hidden'}>${escapeHtml(error)}</p>
          </div>
        </div>
        <button type="submit" class="ui-button ui-button-primary sign-in-submit" data-sign-in="button">
          <span class="check-faces">
            <span class="check-face is-idle">Sign in</span>
            <span class="check-face is-busy"><span class="spinner" aria-hidden="true"></span>Checking…</span>
          </span>
        </button>
        <p class="ui-visually-hidden" role="status" data-sign-in="progress"></p>
        <p class="settings-hint sign-in-hint">Forgot the password? <a href="${SIGN_IN_DOC_URL}" target="_blank" rel="noopener noreferrer">Turn sign-in off</a> on the computer that runs Freetvarr.</p>
      </form>
    </main>
  </body>
</html>
`

const STYLESHEETS = ['/tailwind.css', '/styles/base.css', '/styles/brand.css', '/styles.css', '/styles/settings.css', '/styles/sign-in.css']

const EYE_ICON = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path class="sign-in-reveal-slash" d="M2.5 13.5l11-11"/></svg>`

const versionQueryOf = (build) => (build ? `?v=${encodeURIComponent(build)}` : '')

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => HTML_ENTITIES[char])

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
