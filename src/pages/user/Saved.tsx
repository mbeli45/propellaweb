import { isListerRole } from '@/lib/identity'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Heart } from 'lucide-react'
import { useThemeMode } from '@/contexts/ThemeContext'
import { useLanguage } from '@/contexts/I18nContext'
import { getColors } from '@/constants/Colors'
import { useAuth } from '@/contexts/AuthContext'
import { useSavedProperties } from '@/hooks/useSavedProperties'
import PropertyCard from '@/components/PropertyCard'
import './Saved.css'
import { PropertyCardSkeleton } from '@/components/skeletons'

/**
 * Saved homes. As the home seeker's Saved tab (`asTab`) it has no back arrow;
 * opened from an agent's profile it is a page with one.
 */
export default function SavedProperties({ asTab = false }: { asTab?: boolean } = {}) {
  const { colorScheme } = useThemeMode()
  const { t } = useLanguage()
  const Colors = getColors(colorScheme)
  const navigate = useNavigate()
  const { user } = useAuth()
  const { properties, loading, error, refresh, removeSaved } = useSavedProperties(user?.id)

  // Agents/landlords browse from their own listings area; renters use Explore.
  const browsePath = isListerRole(user?.role) ? '/agent' : '/user/explore'

  const renderEmptyState = (title: string, hint: string, actionLabel: string, onAction: () => void) => (
    <div className="saved-empty" style={{ backgroundColor: Colors.white }}>
      <span className="saved-empty-icon"><Heart size={32} color={Colors.primary[600]} /></span>
      <p className="saved-empty-title" style={{ color: Colors.neutral[800] }}>{title}</p>
      <p className="saved-empty-hint" style={{ color: Colors.neutral[600] }}>{hint}</p>
      <button
        className="saved-primary-button"
        style={{ backgroundColor: Colors.primary[600], color: Colors.white }}
        onClick={onAction}
      >
        {actionLabel}
      </button>
    </div>
  )

  return (
    <div className="saved-container" style={{ backgroundColor: Colors.neutral[50] }}>
      <div
        className="saved-header"
        style={{ backgroundColor: Colors.white, borderBottom: `1px solid ${Colors.neutral[200]}` }}
      >
        {!asTab && (
          <button
            className="saved-back-button"
            onClick={() => navigate(-1)}
            aria-label={t('common.back')}
          >
            <ChevronLeft size={22} color={Colors.neutral[800]} />
          </button>
        )}
        <h1 className="saved-title" style={{ color: Colors.neutral[900] }}>
          {t('saved.title')}
        </h1>
        {properties.length > 0 && (
          <span className="saved-count" style={{ color: Colors.neutral[600] }}>
            {t('saved.count', { count: properties.length })}
          </span>
        )}
      </div>

      <div className="saved-body">
        {!user ? (
          renderEmptyState(t('saved.title'), t('saved.signInHint'), t('saved.signIn'), () =>
            navigate('/auth/login')
          )
        ) : loading ? (
          <PropertyCardSkeleton count={6} gridClassName="saved-properties-grid" />
        ) : error ? (
          <div style={{ textAlign: 'center', padding: '40px', color: Colors.error[600] }}>
            <p>{error}</p>
            <button
              className="saved-primary-button"
              style={{ backgroundColor: Colors.primary[600], color: Colors.white }}
              onClick={refresh}
            >
              {t('common.retry')}
            </button>
          </div>
        ) : properties.length === 0 ? (
          renderEmptyState(
            t('saved.empty'),
            t('saved.emptyHint'),
            t('saved.browseProperties'),
            () => navigate(browsePath)
          )
        ) : (
          <div className="saved-properties-grid">
            {properties.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                onRemoveSaved={() => removeSaved(property.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
