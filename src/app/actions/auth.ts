'use server'

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto'
import { createAdminClient, createClient } from '@/lib/supabase/server'
import { passwordChangeSchema } from '@/lib/validations'

function getVaultKey(): Buffer | null {
  const serviceSecret = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceSecret) return null
  return createHash('sha256').update(serviceSecret).digest()
}

function encryptSecret(plaintext: string): string | null {
  const key = getVaultKey()
  if (!key || !plaintext) return null
  try {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`
  } catch {
    return null
  }
}

function decryptSecret(payload: string): string | null {
  const key = getVaultKey()
  if (!key || !payload) return null
  try {
    const parts = payload.split(':')
    if (parts.length !== 3) return null
    const [ivHex, tagHex, cipherHex] = parts
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivHex, 'hex')
    )
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ])
    return decrypted.toString('utf8')
  } catch {
    return null
  }
}

async function saveVaultSecret(
  adminClient: ReturnType<typeof createAdminClient>,
  userId: string,
  plaintext: string
): Promise<void> {
  if (!userId || !plaintext) return
  const encrypted = encryptSecret(plaintext)
  if (!encrypted) return
  try {
    await adminClient.from('dev_account_vault').upsert(
      {
        user_id: userId,
        secret_payload: encrypted,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
  } catch {
    // Non-blocking
  }
}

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

  await saveVaultSecret(createAdminClient(), authData.user.id, password)

  return { success: true, user: authData.user }
}

export async function changeMyPasswordAction(input: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}) {
  const parsed = passwordChangeSchema.safeParse(input)
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || 'Invalid password input.',
    }
  }

  const supabase = createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return { error: 'You must be signed in to change your password.' }
  }

  if (!user.email) {
    return {
      error: 'No institutional email is configured on this account.',
    }
  }

  // Verify the caller's current password before permitting a password update
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  })

  if (verifyError) {
    return { error: 'Current password is incorrect.' }
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  })

  if (updateError) {
    return {
      error: updateError.message || 'Failed to update password.',
    }
  }

  await saveVaultSecret(createAdminClient(), user.id, parsed.data.newPassword)

  return { success: true }
}

export async function storeAccountSecretAction(
  entries: Array<{ userId: string; password: string }>
) {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: false }

  const supabase = createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) return { ok: false }

  const adminClient = createAdminClient()
  const { data: callerProfile } = await adminClient
    .from('profiles')
    .select('system_role')
    .eq('id', user.id)
    .maybeSingle()

  const isDev = callerProfile?.system_role === 'developer'
  if (!isDev) {
    const { data: canManage } = await supabase.rpc('caller_has_permission', {
      p_perm: 'action.accounts.manage',
    })
    if (!canManage) return { ok: false }
  }

  for (const item of entries) {
    if (item?.userId && item?.password) {
      await saveVaultSecret(adminClient, item.userId, item.password)
    }
  }

  return { ok: true }
}

export async function revealAccountSecretAction(
  targetUserId: string
): Promise<{ value: string | null }> {
  if (!targetUserId) return { value: null }

  const supabase = createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) return { value: null }

  const adminClient = createAdminClient()
  const { data: callerProfile } = await adminClient
    .from('profiles')
    .select('system_role')
    .eq('id', user.id)
    .maybeSingle()

  if (callerProfile?.system_role !== 'developer') {
    return { value: null }
  }

  const { data: vaultRow } = await adminClient
    .from('dev_account_vault')
    .select('secret_payload')
    .eq('user_id', targetUserId)
    .maybeSingle()

  if (!vaultRow?.secret_payload) return { value: null }

  return { value: decryptSecret(vaultRow.secret_payload) }
}

export async function getMyGoogleLinkStatusAction() {
  const supabase = createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return {
      linked: false,
      googleEmail: null as string | null,
      hasEmailPassword: false,
    }
  }

  const adminClient = createAdminClient()
  const { data: adminData, error: adminError } = await adminClient.auth.admin.getUserById(
    user.id
  )

  if (adminError || !adminData?.user) {
    const identities = user.identities || []
    const googleId = identities.find((i) => i.provider === 'google')
    return {
      linked: Boolean(googleId && user.app_metadata?.google_linked === true),
      googleEmail: (user.app_metadata?.google_email as string | undefined) || null,
      hasEmailPassword: identities.some((i) => i.provider === 'email'),
    }
  }

  const fullUser = adminData.user
  const identities = fullUser.identities || []
  const googleIdentity = identities.find((i) => i.provider === 'google')
  const hasEmailPassword = identities.some((i) => i.provider === 'email')
  const googleEmail =
    (fullUser.app_metadata?.google_email as string | undefined) ||
    (googleIdentity?.identity_data?.email as string | undefined) ||
    null

  return {
    linked: Boolean(googleIdentity && fullUser.app_metadata?.google_linked === true),
    googleEmail,
    hasEmailPassword,
  }
}

export async function completeGoogleLinkAction() {
  const supabase = createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return { error: 'Authentication required.' }
  }

  const adminClient = createAdminClient()
  const { data: adminData, error: adminError } = await adminClient.auth.admin.getUserById(
    user.id
  )

  if (adminError || !adminData?.user) {
    return { error: 'Failed to verify linked identities.' }
  }

  const fullUser = adminData.user
  const identities = fullUser.identities || []
  const hasEmailIdentity = identities.some((i) => i.provider === 'email')
  const googleIdentity = identities.find((i) => i.provider === 'google')

  if (!hasEmailIdentity || !googleIdentity) {
    return { error: 'Both campus email/password and Google identities are required.' }
  }

  const googleEmail =
    (googleIdentity.identity_data?.email as string | undefined) || fullUser.email || null

  const { error: updateErr } = await adminClient.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...(fullUser.app_metadata || {}),
      google_linked: true,
      google_email: googleEmail,
    },
  })

  if (updateErr) {
    return { error: updateErr.message || 'Failed to finalize Google linking.' }
  }

  return { success: true, googleEmail }
}

export async function unlinkGoogleAccountAction() {
  const supabase = createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return { error: 'Authentication required.' }
  }

  const adminClient = createAdminClient()
  const { data: adminData, error: adminError } = await adminClient.auth.admin.getUserById(
    user.id
  )

  if (adminError || !adminData?.user) {
    return { error: 'Failed to verify user identities.' }
  }

  const fullUser = adminData.user
  const identities = fullUser.identities || []
  const hasEmailIdentity = identities.some((i) => i.provider === 'email')

  if (!hasEmailIdentity) {
    return {
      error: 'Cannot unlink Google because no email/password credential exists on this account.',
    }
  }

  const { error: updateErr } = await adminClient.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...(fullUser.app_metadata || {}),
      google_linked: false,
      google_email: null,
    },
  })

  if (updateErr) {
    return { error: updateErr.message || 'Failed to update Google link metadata.' }
  }

  return { success: true }
}
