import { useTranslation } from 'react-i18next'
import { CustomDropdown } from './CustomDropdown'
import norwegianFlag from '../../assets/flags/no.svg'
import englishFlag from '../../assets/flags/gb.svg'

/** Flag treatment adapted from pck-self-checkout's languageSelector. */
export function LanguageSelector() {
  const { t, i18n } = useTranslation()
  return (
    <CustomDropdown
      className="language-selector"
      label={t('language')}
      value={i18n.language}
      onChange={(value) => {
        void i18n.changeLanguage(value)
      }}
      options={[
        {
          value: 'nb',
          label: 'Norsk',
          icon: <img className="language-flag" src={norwegianFlag} alt="" draggable={false} />,
        },
        {
          value: 'en',
          label: 'English',
          icon: <img className="language-flag" src={englishFlag} alt="" draggable={false} />,
        },
      ]}
    />
  )
}
