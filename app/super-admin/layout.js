'use client'
import AppShell from '../../components/ui/AppShell'

export default function Layout({ children }) {
  return <AppShell roles={['super_admin']}>{children}</AppShell>
}
