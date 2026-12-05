'use client'
import AppShell from '../../components/ui/AppShell'

const ADMIN_ROLES = ['super_admin', 'admin', 'content_mgr']

export default function AdminLayout({ children }) {
  return <AppShell roles={ADMIN_ROLES}>{children}</AppShell>
}
