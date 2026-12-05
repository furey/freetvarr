import { computed, onMounted } from '/vendor/vue.esm-browser.prod.js'
import { hideSeriesTitleNotices, loadSeriesTitleNotices, seriesTitleNotices } from '/shared/series-title-notices.js'
import { seriesTitleNoticeTextOf } from '/series-titles.js'

export const SERIES_HREF = '#/settings/system/series'

export const SeriesTitleNotice = {
  template: `
    <div v-if="text" class="ui-banner guide-notice ui-page-banner" role="status">
      <a :href="href" class="guide-notice-link">
        <span class="ui-banner-text guide-notice-text">{{ text }}</span>
        <span class="ui-banner-action">Review</span>
      </a>
      <button type="button" class="health-alert-close" aria-label="Hide this notice" @click="hideSeriesTitleNotices"><close-glyph /></button>
    </div>
  `,
  setup() {
    onMounted(() => loadSeriesTitleNotices())
    const text = computed(() => seriesTitleNoticeTextOf(seriesTitleNotices.value))
    return { hideSeriesTitleNotices, href: SERIES_HREF, text }
  },
}
