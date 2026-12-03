'use server'

import { createAdminClient, createClient } from '@/lib/supabase/server'

export async function signInAction(identifier: string, password: string) {
  const supabase = createClient()
  const trimmed = identifier.trim()

  if (!trimmed || !password) {
    return { error: 'Please enter both your NIAT ID / Roll No / email and password.' }
  }

  let emailToAuth = trimmed

  // If user entered a roll number or NIAT ID without '@', verify credentials via service_role RPC
  if (!emailToAuth.includes('@')) {
    const adminSupabase = createAdminClient()
    const { data, error } = await adminSupabase.rpc('authenticate_roll_no', {
      p_roll_no: emailToAuth,
      p_password: password,
    })

    const rpcResult = data as { success?: boolean; email?: string } | null
    if (error || !rpcResult?.success || !rpcResult.email) {
      return {
        error: 'Invalid email / NIAT ID / Roll Number or password. Please verify your credentials.',
      }
    }

    emailToAuth = rpcResult.email
  }

  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: emailToAuth,
    password,
  })

  if (authError || !authData?.user) {
    return {
      error: authError?.message || 'Invalid institutional email/roll number or password.',
    }
  }

  return { success: true, user: authData.user }
}
