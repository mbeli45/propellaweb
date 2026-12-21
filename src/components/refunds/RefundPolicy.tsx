import { RotateCcw } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { formatFcfa } from '@/components/stays/StayUI'
import { formatStayDay, refundSchedule, type StayTerms } from '@/lib/stays'
import './RefundPolicy.css'

/**
 * What comes back if a booking is cancelled. Kept short on purpose: the
 * timeline in three rows (the one that applies today is marked, a window
 * already over is faded) and one line of fine print. `compact` is the
 * one-line reminder on booking cards.
 */

type Row = { key: string; label: string; value: string; tag?: 'now' | 'passed' }

function Table({ rows, note }: { rows: Row[]; note: string }) {
  const { t } = useLanguage()
  return (
    <section className="refund-policy" aria-label={t('refunds.title')}>
      <h4 className="refund-policy-title">
        <RotateCcw size={16} aria-hidden="true" />
        {t('refunds.title')}
      </h4>
      <dl className="refund-policy-rows">
        {rows.map((r) => (
          <div key={r.key} className={`refund-policy-row${r.tag ? ` is-${r.tag}` : ''}`}>
            <dt>
              {r.label}
              {r.tag && <span className="refund-policy-tag">{t(r.tag === 'now' ? 'refunds.now' : 'refunds.passed')}</span>}
            </dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
      <p className="refund-policy-note">{note}</p>
    </section>
  )
}

function Line({ text }: { text: string }) {
  return (
    <p className="refund-policy-line">
      <RotateCcw size={13} aria-hidden="true" />
      <span>{text}</span>
    </p>
  )
}

export function StayRefundPolicy({
  paid,
  fee,
  checkIn,
  terms,
  compact = false,
}: {
  /** What the guest pays (or paid) through Propella. */
  paid: number
  /** Propella's commission inside `paid`. */
  fee: number
  checkIn: string
  terms: StayTerms
  compact?: boolean
}) {
  const { t, currentLanguage } = useLanguage()
  if (!terms.payments_enabled || paid <= 0) return null
  const locale = currentLanguage === 'fr' ? 'fr-FR' : 'en-GB'
  const s = refundSchedule(paid, fee, checkIn, terms)
  const date = s.deadline ? formatStayDay(s.deadline, locale) : ''
  const back = (pct: number, amount: number) => (amount > 0 ? t('refunds.back', { pct, amount: formatFcfa(amount) }) : t('refunds.none'))
  const lateShort = s.late > 0 ? t('refunds.backShort', { pct: s.latePct }) : t('refunds.noneShort')

  if (compact) {
    const text = s.deadline && s.early
      ? t('refunds.lineEarly', { date, pct: s.fullPct, amount: formatFcfa(s.full), late: lateShort })
      : s.late > 0
        ? t('refunds.lineNow', { pct: s.latePct, amount: formatFcfa(s.late) })
        : t('refunds.lineNowNone')
    return <Line text={text} />
  }

  const rows: Row[] = s.deadline
    ? [
        { key: 'early', label: t('refunds.by', { date }), value: back(s.fullPct, s.full), tag: s.early ? 'now' : 'passed' },
        { key: 'late', label: t('refunds.after'), value: back(s.latePct, s.late), tag: s.early ? undefined : 'now' },
      ]
    : [{ key: 'late', label: t('refunds.beforeArrival'), value: back(s.latePct, s.late), tag: 'now' }]
  rows.push({ key: 'in', label: t('refunds.checkedIn'), value: t('refunds.none') })
  return <Table rows={rows} note={t('refunds.note', { pct: s.feePct })} />
}

export function VisitRefundPolicy({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage()
  if (compact) return <Line text={t('refunds.visitShort')} />
  return (
    <Table
      rows={[
        { key: 'missed', label: t('refunds.visitMissed'), value: t('refunds.fullBack') },
        { key: 'done', label: t('refunds.visitDone'), value: t('refunds.notRefundable') },
      ]}
      note={t('refunds.visitNote')}
    />
  )
}
