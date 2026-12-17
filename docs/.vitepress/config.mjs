import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'
import { illustrations } from './theme/illustrations.js'
import { keepLastWordsTogether } from './keepLastWordsTogether.js'

const repo = 'https://github.com/furey/freetvarr'
const site = 'https://furey.github.io/freetvarr/'
const defaultSocialImage = {
  path: '/social/default.png',
  alt: 'Freetvarr: record free-to-air TV. Watch it on your TV in any media player, ad free.'
}

const pageUrl = (relativePath) => {
  const path = relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
  return `${site}${path}`
}

const withFeatureIllustrations = (pageData) => {
  const { features } = pageData.frontmatter
  if (!features) return
  pageData.frontmatter.features = features.map((feature) => {
    const illustration = illustrations[feature.illustration]
    const details = feature.details?.replace(/ (\S+)$/, '\u00a0$1')
    return { ...feature, details, ...(illustration && { icon: illustration.svg }) }
  })
}

const absoluteUrl =(path) => `${site}${path.replace(/^\//, '')}`

const socialTitle = ({ pageData, siteData }) => {
  const isHome = pageData.frontmatter.layout === 'home'
  return isHome || !pageData.title ? siteData.title : `${pageData.title} | ${siteData.title}`
}

const socialHead = ({ pageData, siteData }) => {
  const title = socialTitle({ pageData, siteData })
  const description = pageData.description || siteData.description
  const url = pageUrl(pageData.relativePath)
  const image = absoluteUrl(pageData.frontmatter.image ?? defaultSocialImage.path)
  const imageAlt = pageData.frontmatter.imageAlt ?? defaultSocialImage.alt
  return [
    ['link', { rel: 'canonical', href: url }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: siteData.title }],
    ['meta', { property: 'og:locale', content: 'en_AU' }],
    ['meta', { property: 'og:url', content: url }],
    ['meta', { property: 'og:title', content: title }],
    ['meta', { property: 'og:description', content: description }],
    ['meta', { property: 'og:image', content: image }],
    ['meta', { property: 'og:image:type', content: 'image/png' }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    ['meta', { property: 'og:image:alt', content: imageAlt }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:title', content: title }],
    ['meta', { name: 'twitter:description', content: description }],
    ['meta', { name: 'twitter:image', content: image }],
    ['meta', { name: 'twitter:image:alt', content: imageAlt }]
  ]
}

export default withMermaid(defineConfig({
  base: '/freetvarr/',
  lang: 'en-AU',
  title: 'Freetvarr',
  description:
    'Self-hosted TV for any TVHeadend-compatible tuner. Watch live, browse the TV guide, and record straight into your media library.',
  appearance: 'dark',
  cleanUrls: true,
  lastUpdated: true,
  metaChunk: true,
  sitemap: { hostname: site },
  scrollOffset: { selector: '.ftv-bar-ruler', padding: 16 },

  rewrites: {
    'DEEP_DIVE.md': 'deep-dive.md'
  },

  markdown: {
    config: (md) => {
      md.use(keepLastWordsTogether)
      md.core.ruler.before('normalize', 'strip-alert-title-br', (state) => {
        state.src = state.src.replace(
          /(\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\])<br\s*\/?>/g,
          '$1'
        )
      })
    }
  },

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/freetvarr/favicon.svg' }],
    ['meta', { name: 'theme-color', content: '#0b1117' }]
  ],

  transformPageData: withFeatureIllustrations,

  transformHead: ({ pageData, siteData }) => socialHead({ pageData, siteData }),

  themeConfig: {
    siteTitle: 'Freetvarr',

    nav: [
      { text: 'Guide', link: '/guide/', activeMatch: '/guide/' },
      { text: 'Reference', link: '/reference/', activeMatch: '/(reference/|deep-dive)' }
    ],

    sidebar: [
      {
        text: 'Start here',
        items: [
          { text: 'What Freetvarr is', link: '/guide/' },
          { text: 'Getting started', link: '/guide/getting-started' },
          { text: 'Updating Freetvarr', link: '/guide/updating' },
          { text: 'Hardware requirements', link: '/guide/hardware-requirements' }
        ]
      },
      {
        text: 'Using Freetvarr',
        items: [
          { text: 'Home and search', link: '/guide/home' },
          { text: 'For you', link: '/guide/for-you' },
          { text: 'Live TV', link: '/guide/live-tv' },
          { text: 'Player', link: '/guide/player' },
          { text: 'TV guide', link: '/guide/tv-guide' },
          { text: 'Recordings', link: '/guide/recordings' },
          { text: 'Settings', link: '/guide/settings' }
        ]
      },
      {
        text: 'In Settings',
        items: [
          { text: 'Series rules and folders', link: '/guide/series' },
          { text: 'Health', link: '/guide/doctor' },
          { text: 'Activity', link: '/guide/syncs' }
        ]
      },
      {
        text: 'Connect it up',
        items: [
          { text: 'Plex', link: '/guide/plex' },
          { text: 'Jellyfin and Kodi', link: '/guide/jellyfin-and-kodi' },
          { text: 'Sonarr and Radarr', link: '/guide/sonarr-radarr' },
          { text: 'Ad removal', link: '/guide/ad-removal' },
          { text: 'TV apps', link: '/guide/tv-apps' },
          { text: 'Custom channels', link: '/guide/custom-channels' },
          { text: 'Remove from TVHeadend', link: '/guide/remove-from-tvheadend' },
          { text: 'TVHeadend by hand', link: '/guide/tvheadend-by-hand' },
          { text: 'Freetvbox', link: '/guide/freetvbox' }
        ]
      },
      {
        text: 'Coming from Fetch',
        items: [
          { text: 'Leaving Fetch TV', link: '/guide/leaving-fetch' },
          { text: 'Plex DVR instead', link: '/guide/plex-dvr' },
          { text: 'From Fetcharr', link: '/guide/from-fetcharr' }
        ]
      },
      {
        text: 'Help',
        items: [
          { text: 'Configuration', link: '/guide/configuration' },
          { text: 'Away from home', link: '/guide/away-from-home' },
          { text: 'Sign-in', link: '/guide/sign-in' },
          { text: 'Troubleshooting', link: '/guide/troubleshooting' },
          { text: 'Windows (untested)', link: '/guide/windows' }
        ]
      },
      {
        text: 'Reference',
        items: [
          { text: 'Overview', link: '/reference/' },
          { text: 'Technical deep dive', link: '/deep-dive' }
        ]
      }
    ],

    outline: { level: [2, 3], label: 'On this page' },

    socialLinks: [{ icon: 'github', link: repo }],

    editLink: {
      pattern: `${repo}/edit/main/docs/:path`,
      text: 'Edit this page on GitHub'
    },

    search: { provider: 'local' },

    lastUpdated: {
      text: 'Updated',
      formatOptions: { dateStyle: 'medium', timeStyle: 'short' }
    },

    docFooter: { prev: 'Previous', next: 'Next' },

    footer: {
      message: 'GPL-3.0-or-later. Not affiliated with or endorsed by SiliconDust, TVHeadend, or Plex.<span class="footer-fineprint">Titles and artwork in screenshots and videos belong to their owners and appear for demonstration only. Not affiliated with any broadcaster, studio, or Fetch TV. This product uses the TMDB API but is not endorsed or certified by TMDB. <img src="/freetvarr/brand/tmdb.svg" alt="TMDB" width="52" height="7"></span>',
      copyright: `<a href="${repo}">Source on GitHub</a>`
    }
  },

  mermaid: {
    securityLevel: 'strict',
    flowchart: { useMaxWidth: true },
    themeVariables: { fontFamily: 'inherit' }
  }
}))
