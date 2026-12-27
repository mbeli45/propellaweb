import { useState } from 'react'
import { useLanguage } from '@/contexts/I18nContext'
import { ReservationsHeader, ReservationsPage } from '@/components/reservations/ReservationUI'
import { MyStaysList } from '@/components/stays/MyStaysList'

export default function MyStays() {
  const { t } = useLanguage()
  const [count, setCount] = useState(0)
  return (
    <ReservationsPage label={t('stays.my.title')}>
      <ReservationsHeader title={t('stays.my.title')} count={count} subtitle={t('stays.my.subtitle')} />
      <MyStaysList onCount={setCount} />
    </ReservationsPage>
  )
}
