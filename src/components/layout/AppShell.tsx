import { useCallback, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BottomNav } from '@/components/layout/BottomNav'
import { DashboardBackground } from '@/components/layout/DashboardBackground'
import { MobileDrawer } from '@/components/layout/MobileDrawer'
import { Sidebar } from '@/components/layout/Sidebar'
import { SuspenseOutlet } from '@/components/layout/SuspenseOutlet'
import { TopBar } from '@/components/layout/TopBar'
import { getBreadcrumbLabel, getMobileNavForRole, getNavForRole, getRoleDisplayLabel } from '@/components/layout/nav'
import { useAuth } from '@/contexts/AuthProvider'
import { cn } from '@/lib/utils'

interface AppShellProps {
  getNavBadgeCount?: (path: string) => number
  unreadNotifications?: number
  notificationSlot?: React.ReactNode
}

export function AppShell({
  getNavBadgeCount,
  unreadNotifications = 0,
  notificationSlot,
}: AppShellProps) {
  const { profile, role, user, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = useCallback(async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
    } catch (err) {
      console.error('Sign out failed:', err)
    } finally {
      navigate('/login', { replace: true })
      setSigningOut(false)
    }
  }, [navigate, signOut, signingOut])

  if (!profile || !role) return null

  const navItems = getNavForRole(role)
  const mobileNavItems = getMobileNavForRole(role)
  const breadcrumb = getBreadcrumbLabel(location.pathname, navItems)
  const userName = profile.full_name
  const photoUrl = profile.avatar_url
  const roleLabel = getRoleDisplayLabel(
    role,
    profile.warden_tier,
    profile.can_view_all_blocks
      || user?.email?.toLowerCase() === 'kumaravel@svce.ac.in',
  )

  return (
    <DashboardBackground>
      <Sidebar
        collapsed={collapsed}
        navItems={navItems}
        role={role}
        roleLabel={roleLabel}
        userName={userName}
        photoUrl={photoUrl}
        onSignOut={handleSignOut}
        signingOut={signingOut}
        getNavBadgeCount={getNavBadgeCount}
      />

      <MobileDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        navItems={navItems}
        role={role}
        roleLabel={roleLabel}
        userName={userName}
        photoUrl={photoUrl}
        onSignOut={handleSignOut}
        signingOut={signingOut}
        getNavBadgeCount={getNavBadgeCount}
      />

      <div
        className={cn(
          'flex min-h-screen flex-col transition-[margin] duration-200',
          collapsed ? 'md:ml-16' : 'md:ml-60',
        )}
      >
        <TopBar
          breadcrumb={breadcrumb}
          userName={userName}
          photoUrl={photoUrl}
          collapsed={collapsed}
          onToggleSidebar={() => setCollapsed((value) => !value)}
          onOpenMobileMenu={() => setMobileDrawerOpen(true)}
          unreadNotifications={unreadNotifications}
          notificationSlot={notificationSlot}
        />

        <main className="flex-1 px-3 py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-4 md:px-6 md:py-6 md:pb-6">
          <div className="mx-auto max-w-[1280px]">
            <SuspenseOutlet>
              <Outlet />
            </SuspenseOutlet>
          </div>
        </main>
      </div>

      <BottomNav items={mobileNavItems} />
    </DashboardBackground>
  )
}
