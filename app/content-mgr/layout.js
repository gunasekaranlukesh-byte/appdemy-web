'use client'
import AppShell from '../../components/ui/AppShell'

export default function Layout({ children }) {
  return <AppShell roles={['content_mgr', 'super_admin']}>{children}</AppShell>
}
