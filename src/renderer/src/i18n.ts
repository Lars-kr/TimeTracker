import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import nb from './locales/nb.json'
import en from './locales/en.json'

void i18n
  .use(initReactI18next)
  .init({
    resources: { nb: { translation: nb }, en: { translation: en } },
    lng: localStorage.getItem('language') === 'en' ? 'en' : 'nb',
    fallbackLng: 'nb',
    interpolation: { escapeValue: false },
  })
  .then(() => syncDesktopLanguage(i18n.language))

function syncDesktopLanguage(language: string) {
  document.documentElement.lang = language
  void window.timeTracker
    .setLanguage(language === 'en' ? 'en' : 'nb')
    .catch(() => console.warn('Could not synchronize the desktop language.'))
}
i18n.on('languageChanged', (language) => {
  localStorage.setItem('language', language)
  syncDesktopLanguage(language)
})
