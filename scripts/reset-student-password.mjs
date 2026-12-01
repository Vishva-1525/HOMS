/**
 * Reset one student's Auth password to their register number (default login).
 *
 * Usage:
 *   node scripts/reset-student-password.mjs 2026ad0010@svce.ac.in
 *   node scripts/reset-student-password.mjs 2026AD0010
 */

import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(__dirname, '..')

function loadDotEnv() {
  const envPath = resolve(projectRoot, '.env')
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!(key in process.env) || process.env[key] === '') {
      process.env[key] = value
    }
  }
}

async function fetchServiceRoleKey() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return process.env.SUPABASE_SERVICE_ROLE_KEY.trim()
  }
  const token = process.env.SUPABASE_ACCESS_TOKEN?.trim()
  if (!token) return null
  const res = await fetch(
    'https://api.supabase.com/v1/projects/xdhemtjljklzmynocout/api-keys',
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!res.ok) return null
  const keys = await res.json()
  return keys.find((k) => k.name === 'service_role')?.api_key ?? null
}

async function findUserIdByEmail(admin, email) {
  const normalized = email.trim().toLowerCase()
  let page = 1
  while (page <= 30) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error || !data?.users?.length) break
    const match = data.users.find((u) => u.email?.toLowerCase() === normalized)
    if (match) return match.id
    if (data.users.length < 200) break
    page += 1
  }
  return null
}

async function main() {
  loadDotEnv()
  const arg = String(process.argv[2] ?? '').trim()
  if (!arg) {
    console.error('Usage: node scripts/reset-student-password.mjs <email|reg_number>')
    process.exit(1)
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = await fetchServiceRoleKey()
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing SUPABASE_URL/VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const looksLikeEmail = arg.includes('@')
  let email = looksLikeEmail ? arg.toLowerCase() : `${arg.toLowerCase()}@svce.ac.in`
  let regNumber = looksLikeEmail ? arg.split('@')[0].toUpperCase() : arg.toUpperCase()

  // Prefer DB reg_number when available
  const { data: student } = await admin
    .from('students')
    .select('id, reg_number, profiles!inner(id)')
    .or(`reg_number.eq.${regNumber},reg_number.ilike.${regNumber}`)
    .maybeSingle()

  let userId = student?.id ?? null
  if (student?.reg_number) regNumber = student.reg_number

  if (!userId) {
    // Try email lookup via auth
    userId = await findUserIdByEmail(admin, email)
  }

  // Also try email from auth users list using student profile join
  if (!userId && !looksLikeEmail) {
    const { data: byEmail } = await admin
      .from('students')
      .select('id, reg_number')
      .ilike('reg_number', regNumber)
      .maybeSingle()
    userId = byEmail?.id ?? null
    if (byEmail?.reg_number) regNumber = byEmail.reg_number
  }

  if (!userId) {
    userId = await findUserIdByEmail(admin, email)
  }

  if (!userId) {
    console.error(`Student not found for ${arg}`)
    process.exit(1)
  }

  const password = String(regNumber).trim()
  const { error: authError } = await admin.auth.admin.updateUserById(userId, {
    password,
    email_confirm: true,
  })
  if (authError) {
    console.error(`Auth update failed: ${authError.message}`)
    process.exit(1)
  }

  const { error: profileError } = await admin
    .from('profiles')
    .update({ password_changed: true })
    .eq('id', userId)
  if (profileError) {
    console.warn(`Profile flag warning: ${profileError.message}`)
  }

  console.log(`OK reset password for ${userId}`)
  console.log(`Login password (register number): ${password}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
