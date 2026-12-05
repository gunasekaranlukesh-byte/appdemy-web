'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAppStore } from '../../lib/store'
import Navbar from './Navbar'
import Sidebar from './Sidebar'

function Spinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-brand-grey">
      <div className="w-10 h-10 border-4 border-brand-orange border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

/**
 * Authenticated page chrome: guards the route, then renders Navbar + Sidebar.
 * @param {string[]} [roles] - if set, only these roles may view the page; others go to /dashboard.
 */
export default function AppShell({ roles, children }) {
  const router = useRouter()
  const { user, profile, loading, sidebarOpen, toggleSidebar } = useAppStore()
  const allowed = !roles || (profile && roles.includes(profile.role))

  useEffect(() => {
    if (loading) return
    if (!user || !profile) router.replace('/auth')
    else if (!allowed) router.replace('/dashboard')
  }, [user, profile, loading, allowed, router])

  if (loading || !user || !profile || !allowed) return <Spinner />

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <Sidebar />
      {sidebarOpen && (
        <button
          aria-label="Close menu"
          onClick={toggleSidebar}
          className="fixed inset-0 top-[57px] bg-black/20 z-30 lg:hidden"
        />
      )}
      <main className={`transition-all duration-200 pt-4 pb-8 px-4 lg:px-6 ${sidebarOpen ? 'lg:ml-56' : 'lg:ml-16'}`}>
        {children}
      </main>
    </div>
  )
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-brand-granite">{title}</h1>
        {subtitle && <p className="text-sm text-brand-clay mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, body, action }) {
  return (
    <div className="bg-white rounded-xl border border-brand-grey p-10 text-center">
      {Icon && <Icon className="w-10 h-10 text-brand-blue mx-auto mb-3" />}
      <p className="font-semibold text-brand-granite">{title}</p>
      {body && <p className="text-sm text-brand-clay mt-1">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Card({ title, children, className = '' }) {
  return (
    <div className={`bg-white rounded-xl border border-brand-grey p-5 ${className}`}>
      {title && <h2 className="font-bold text-brand-granite mb-4">{title}</h2>}
      {children}
    </div>
  )
}
