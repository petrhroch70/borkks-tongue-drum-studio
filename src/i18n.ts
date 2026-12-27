import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import cs from './locales/cs.json';
import en from './locales/en.json';

const LANG_KEY = 'btds:lang';

function detectInitialLang(): 'cs' | 'en' {
  if (typeof window === 'undefined') return 'cs';
  try {
    const saved = window.localStorage.getItem(LANG_KEY);
    if (saved === 'cs' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  return 'cs';
}

void i18n.use(initReactI18next).init({
  resources: {
    cs: { translation: cs },
    en: { translation: en },
  },
  lng: detectInitialLang(),
  fallbackLng: 'cs',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', (lng) => {
  if (typeof window === 'undefined') return;
  const norm = lng.startsWith('en') ? 'en' : 'cs';
  document.documentElement.lang = norm;
  try {
    window.localStorage.setItem(LANG_KEY, norm);
  } catch {
    // ignore
  }
});

export default i18n;
