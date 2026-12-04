import { useLanguage } from '@/contexts/I18nContext'
import './LanguageToggle.css'

const OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
] as const

/** "English | Français" as plain text: the current language is bold, the other one switches. */
export function LanguageToggle({ className = '' }: { className?: string }) {
  const { currentLanguage, changeLanguage } = useLanguage()
  const current = currentLanguage?.startsWith('fr') ? 'fr' : 'en'

  return (
    <div className={`lang-toggle ${className}`.trim()} role="group" aria-label="Language / Langue">
      {OPTIONS.map((o, i) => (
        <span key={o.code} className="lang-toggle-item">
          {i > 0 && <span className="lang-toggle-sep" aria-hidden="true">|</span>}
          <button
            type="button"
            lang={o.code}
            className={o.code === current ? 'is-active' : undefined}
            aria-pressed={o.code === current}
            onClick={() => o.code !== current && changeLanguage(o.code)}
          >
            {o.label}
          </button>
        </span>
      ))}
    </div>
  )
}
