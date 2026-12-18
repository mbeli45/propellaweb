import { useNavigate } from 'react-router-dom'
import { useThemeMode } from '@/contexts/ThemeContext'
import { useLanguage } from '@/contexts/I18nContext'
import { getColors } from '@/constants/Colors'
import { ChevronLeft } from 'lucide-react'
import { CONTACT, TERMS_VERSION, termsEffectiveLabel, termsFor } from '@/content/terms'
import '../Help.css'

/** Terms of Use. The text and version live in src/content/terms.ts. */
export default function Terms() {
  const { colorScheme } = useThemeMode()
  const { t, currentLanguage } = useLanguage()
  const Colors = getColors(colorScheme)
  const navigate = useNavigate()
  const sections = termsFor(currentLanguage || 'en')

  const card = {
    backgroundColor: Colors.white,
    borderRadius: '12px',
    padding: '20px',
    marginBottom: '16px',
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)',
  }
  const text = { fontSize: '15px', color: Colors.neutral[700], lineHeight: '22px', margin: '0 0 12px' }

  return (
    <div className="doc-page" style={{ backgroundColor: Colors.neutral[50], minHeight: '100vh' }}>
      <div className="doc-head" style={{
        backgroundColor: Colors.white,
        padding: '16px',
        borderBottom: `1px solid ${Colors.neutral[200]}`,
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}>
        <button
          onClick={() => navigate(-1)}
          aria-label={t('common.back')}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center' }}
        >
          <ChevronLeft size={24} color={Colors.neutral[700]} />
        </button>
        <h1 style={{ fontSize: '20px', fontWeight: '600', color: Colors.neutral[900], margin: 0 }}>
          {t('help.termsOfService')}
        </h1>
      </div>

      <div className="doc-body" style={{ padding: '20px 16px', maxWidth: '800px', margin: '0 auto' }}>
        <p style={{ fontSize: '14px', color: Colors.neutral[600], textAlign: 'center', marginBottom: '24px' }}>
          {t('help.termsVersion', { version: TERMS_VERSION, date: termsEffectiveLabel(currentLanguage || 'en') })}
        </p>

        {sections.map((s, i) => (
          <section key={s.title} style={card}>
            <h2 style={{ fontSize: '18px', fontWeight: '600', color: Colors.neutral[900], margin: '0 0 12px' }}>{s.title}</h2>
            {s.paragraphs?.map((p) => <p key={p} style={text}>{p}</p>)}
            {!!s.bullets?.length && (
              <ul style={{ paddingLeft: '20px', margin: '0 0 12px' }}>
                {s.bullets.map((b) => (
                  <li key={b} style={{ ...text, margin: '0 0 6px' }}>{b}</li>
                ))}
              </ul>
            )}
            {s.after?.map((p) => <p key={p} style={text}>{p}</p>)}
            {i === sections.length - 1 && (
              <>
                <p style={{ fontSize: '15px', fontWeight: '500', margin: '0 0 4px' }}>
                  <a href={`mailto:${CONTACT.email}`} style={{ color: Colors.primary[600] }}>{CONTACT.email}</a>
                </p>
                <p style={{ fontSize: '15px', fontWeight: '500', margin: 0 }}>
                  <a href={`tel:${CONTACT.phone.replace(/\s/g, '')}`} style={{ color: Colors.primary[600] }}>{CONTACT.phone}</a>
                </p>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
