'use server'

import { createClient } from '@/lib/supabase/server'

export async function signInAction(identifier: string, password: string) {
  const supabase = createClient()
  const trimmed = identifier.trim()

  if (!trimmed || !password) {
    return { error: 'Please enter both your NIAT ID / Roll No / email and password.' }
  }

  let emailToAuth = trimmed

  // If user entered a roll number or NIAT ID without '@', securely verify password and resolve email
  if (!emailToAuth.includes('@')) {
    const { data, error } = await supabase.rpc('authenticate_roll_no', {
      p_roll_no: emailToAuth,
      p_password: password,
    })

    if (error || !data || !(data as any).success) {
      return {
        error: 'Invalid email / NIAT ID / Roll Number or password. Please verify your credentials.',
      }
    }

    emailToAuth = (data as any).email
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
