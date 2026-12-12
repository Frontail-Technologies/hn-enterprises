'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { canOpenPath } from '@/constants/navigation'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { DashboardLayout } from './DashboardLayout'
import { AppShellSkeleton } from './AppShellSkeleton'
import { WhatsNewDialog } from '@/features/updates/WhatsNewDialog'

const isAdmin = (role: string | undefined) => role === 'super_admin' || role === 'admin'

/**
 * Auth gate for the dashboard. While the session is checked (and while a
 * signed-out or non-admin user is redirected to /login) it shows a skeleton of
 * the real shell, so the dashboard replaces it in place without a blank flash.
 */
export function DashboardGate({ sidebarOpen, children }: { sidebarOpen: boolean; children: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const blocked = Boolean(user && isAdmin(user.role) && !canOpenPath(user.role, pathname))

  useEffect(() => {
    if (isLoading) return

    if (!isAuthenticated) {
      router.replace('/login')
      return
    }

    if (user && !isAdmin(user.role)) {
      router.replace('/login')
      return
    }

    // Not one of this admin's pages (e.g. an old link).
    if (blocked) router.replace('/dashboard')
  }, [blocked, isAuthenticated, isLoading, router, user])

  if (isLoading || !isAuthenticated || (user && !isAdmin(user.role)) || blocked) {
    return <AppShellSkeleton sidebarOpen={sidebarOpen} />
  }

  return (
    <DashboardLayout sidebarDefaultOpen={sidebarOpen}>
      {children}
      <WhatsNewDialog />
    </DashboardLayout>
  )
}
