import type { Metadata } from 'next'
import { LoginDialog } from '@/components/auth/LoginDialog'

export const metadata: Metadata = {
  title: 'Institutional Sign In | NIAT × SNSCT Clubs',
  description: 'Sign in to the NIAT × SNSCT Clubs & Compliance Portal.',
}

export default function LoginPage() {
  return (
    <main className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-slate-50 dark:bg-slate-950">
      <LoginDialog />
    </main>
  )
}
