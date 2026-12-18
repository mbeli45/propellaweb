import React from 'react'
import { Routes, Route } from 'react-router-dom'
import BottomNavigation from '@/components/BottomNavigation'
import TopNav from '@/components/TopNav'
import { Home, Map, User, CalendarDays, HeartHandshake, Heart } from 'lucide-react'
import MessageSquareText from '@/components/icons/MessageSquareText'
import UserHome from '@/pages/user/Home'
import UserMap from '@/pages/user/Map'
import UserMessages from '@/pages/user/Messages'
import UserReservations from '@/pages/user/Reservations'
import UserProfile from '@/pages/user/Profile'
import UserExplore from '@/pages/user/Explore'
import UserCommissions from '@/pages/user/Commissions'
import Deals from '@/pages/Deals'
import MyStays from '@/pages/stays/MyStays'
import BookStay from '@/pages/stays/BookStay'
import UserSaved from '@/pages/user/Saved'
import ChatDetail from '@/pages/chat/[id]'
import ProfileSettings from '@/pages/profile/Settings'
import ProfileVerification from '@/pages/profile/Verification'
import ProfileSecurity from '@/pages/profile/Security'
import ProfileHelp from '@/pages/profile/Help'
import FAQ from '@/pages/profile/help/FAQ'
import Privacy from '@/pages/profile/help/Privacy'
import Terms from '@/pages/profile/help/Terms'
import { useAuth } from '@/contexts/AuthContext'
import { useBadgeCounts } from '@/hooks/useBadgeCounts'
import './Layout.css'

export default function UserLayout() {
  const { user } = useAuth()
  const { reservationBadgeCount, messageBadgeCount } = useBadgeCounts(user?.id || '', user?.role)


  const navItems = [
    { path: '/user', icon: Home as React.ComponentType<{ size?: number; color?: string }>, label: 'navigation.home', tabIcon: 'home' as const },
    { path: '/user/deals', icon: HeartHandshake, label: 'reservations.myDeals', sidebarOnly: true },
    { path: '/user/map', icon: Map as React.ComponentType<{ size?: number; color?: string }>, label: 'navigation.map', tabIcon: 'map' as const, sidebarOnly: true },
    // Saved tab: homes hearted on any card or listing.
    { path: '/user/saved', icon: Heart as React.ComponentType<{ size?: number; color?: string }>, label: 'navigation.saved', tabIcon: 'saved' as const },
    { path: '/user/reservations', icon: CalendarDays as React.ComponentType<{ size?: number; color?: string }>, label: 'navigation.reservations', tabIcon: 'reservations' as const, badge: reservationBadgeCount > 0 ? reservationBadgeCount : undefined },
    { path: '/user/messages', icon: MessageSquareText as React.ComponentType<{ size?: number; color?: string }>, label: 'navigation.messages', tabIcon: 'messages' as const, badge: messageBadgeCount > 0 ? messageBadgeCount : undefined },
    { path: '/user/profile', icon: User as React.ComponentType<{ size?: number; color?: string }>, label: 'navigation.profile', tabIcon: 'profile' as const },
  ]

  return (
    <div className="app-layout app-layout--topnav">
      <TopNav items={navItems} userRole="user" />
      <div className="app-content">
        <main className="main-content">
          <Routes>
            <Route index element={<UserHome />} />
            <Route path="map" element={<UserMap />} />
            <Route path="messages" element={<UserMessages />} />
            <Route path="messages/:id" element={<ChatDetail />} />
            <Route path="reservations" element={<UserReservations />} />
            <Route path="explore" element={<UserExplore />} />
            <Route path="commissions" element={<UserCommissions />} />
            <Route path="deals" element={<Deals />} />
            <Route path="stays/my" element={<MyStays />} />
            <Route path="stays/book/:id" element={<BookStay />} />
            <Route path="deals/:dealId" element={<Deals />} />
            <Route path="saved" element={<UserSaved asTab />} />
            <Route path="profile" element={<UserProfile />} />
            <Route path="profile/settings" element={<ProfileSettings />} />
            <Route path="profile/verification" element={<ProfileVerification />} />
            <Route path="profile/security" element={<ProfileSecurity />} />
            <Route path="profile/help" element={<ProfileHelp />} />
            <Route path="profile/help/faq" element={<FAQ />} />
            <Route path="profile/help/privacy" element={<Privacy />} />
            <Route path="profile/help/terms" element={<Terms />} />
          </Routes>
        </main>
        <BottomNavigation items={navItems} />
      </div>
    </div>
  )
}
