import React from 'react'
import { Routes, Route } from 'react-router-dom'
import BottomNavigation from '@/components/BottomNavigation'
import TopNav from '@/components/TopNav'
import { List, CalendarDays, Wallet, User, BedDouble } from 'lucide-react'
import MessageSquareText from '@/components/icons/MessageSquareText'
import AgentListings from '@/pages/agent/Listings'
import AgentReservations from '@/pages/agent/Reservations'
import UserMessages from '@/pages/user/Messages'
import AgentWallet from '@/pages/agent/Wallet'
import AgentProfile from '@/pages/agent/Profile'
import AgentAnalytics from '@/pages/agent/Analytics'
import Deals from '@/pages/Deals'
import HostStays from '@/pages/stays/HostStays'
import ManageStay from '@/pages/stays/ManageStay'
import MyStays from '@/pages/stays/MyStays'
import BookStay from '@/pages/stays/BookStay'
import UserSaved from '@/pages/user/Saved'
import ChatDetail from '@/pages/chat/[id]'
import PropertyDetail from '@/pages/property/[id]'
import AddProperty from '@/pages/property/add'
import ProfileIdentity from '@/pages/profile/Identity'
import { IdentityGate } from '@/components/identity/IdentityGate'
import EditProperty from '@/pages/property/edit/[id]'
import ProfileSettings from '@/pages/profile/Settings'
import ProfileVerification from '@/pages/profile/Verification'
import ProfileSecurity from '@/pages/profile/Security'
import ProfileHelp from '@/pages/profile/Help'
import FAQ from '@/pages/profile/help/FAQ'
import Privacy from '@/pages/profile/help/Privacy'
import Terms from '@/pages/profile/help/Terms'
import { useAuth } from '@/contexts/AuthContext'
import { isHostRole } from '@/lib/identity'
import { useBadgeCounts } from '@/hooks/useBadgeCounts'
import { useOpenQuestionCount } from '@/hooks/useOpenQuestionCount'
import './Layout.css'

export default function AgentLayout() {
  const { user } = useAuth()
  const { reservationBadgeCount, messageBadgeCount } = useBadgeCounts(user?.id || '', user?.role)


  // Hosts (hotels, guest houses): stays dashboard first, no site-visit bookings or deals.
  const isHost = isHostRole(user?.role)
  // Unanswered visitor questions are shown under Bookings, so they count towards its badge.
  const openQuestions = useOpenQuestionCount(user?.id, !isHost)
  const bookingsBadge = reservationBadgeCount + openQuestions
  const navItems = isHost ? [
    { path: '/agent', icon: BedDouble, label: 'stays.title', tabIcon: 'stays' as const },
    { path: '/agent/messages', icon: MessageSquareText, label: 'navigation.messages', tabIcon: 'messages' as const, badge: messageBadgeCount > 0 ? messageBadgeCount : undefined },
    { path: '/agent/wallet', icon: Wallet, label: 'navigation.wallet', tabIcon: 'wallet' as const },
    { path: '/agent/profile', icon: User, label: 'navigation.profile', tabIcon: 'profile' as const },
  ] : [
    { path: '/agent', icon: List, label: 'navigation.listings', tabIcon: 'listings' as const },
    // Deals live under the Bookings tab (switch inside the page); Wallet is sidebar-only, reached on phones
    // from Profile and Listings. The phone bottom bar keeps to 4 items.
    { path: '/agent/reservations', icon: CalendarDays, label: 'navigation.bookings', tabIcon: 'reservations' as const, badge: bookingsBadge > 0 ? bookingsBadge : undefined, activePaths: ['/agent/deals'] },
    { path: '/agent/messages', icon: MessageSquareText, label: 'navigation.messages', tabIcon: 'messages' as const, badge: messageBadgeCount > 0 ? messageBadgeCount : undefined },
    { path: '/agent/wallet', icon: Wallet, label: 'navigation.wallet', tabIcon: 'wallet' as const, sidebarOnly: true },
    { path: '/agent/profile', icon: User, label: 'navigation.profile', tabIcon: 'profile' as const },
  ]
  return (
    <div className="app-layout app-layout--topnav">
      <TopNav items={navItems} userRole="agent" />
      <div className="app-content">
        <main className="main-content">
          <Routes>
            <Route index element={isHost ? <HostStays asHome /> : <AgentListings />} />
            <Route path="reservations" element={<AgentReservations />} />
            <Route path="messages" element={<UserMessages />} />
            <Route path="messages/:id" element={<ChatDetail />} />
            <Route path="wallet" element={<AgentWallet />} />
            <Route path="analytics" element={<AgentAnalytics />} />
            <Route path="deals" element={<Deals workspace="agent" />} />
            <Route path="stays" element={<HostStays />} />
            <Route path="stays/manage/:id" element={<ManageStay />} />
            <Route path="stays/my" element={<MyStays />} />
            <Route path="stays/book/:id" element={<BookStay />} />
            <Route path="saved" element={<UserSaved />} />
            <Route path="profile" element={<AgentProfile />} />
            <Route path="profile/settings" element={<ProfileSettings />} />
            <Route path="profile/verification" element={<ProfileVerification />} />
            <Route path="profile/security" element={<ProfileSecurity />} />
            <Route path="profile/help" element={<ProfileHelp />} />
            <Route path="profile/help/faq" element={<FAQ />} />
            <Route path="profile/help/privacy" element={<Privacy />} />
            <Route path="profile/help/terms" element={<Terms />} />
            <Route path="property/add" element={<IdentityGate><AddProperty /></IdentityGate>} />
            <Route path="identity" element={<ProfileIdentity />} />
            <Route path="property/edit/:id" element={<EditProperty />} />
            <Route path="property/:id" element={<PropertyDetail />} />
            <Route path="chat/:id" element={<ChatDetail />} />
          </Routes>
        </main>
        <BottomNavigation items={navItems} />
      </div>
    </div>
  )
}
