/**
 * Sync RT roster from data/wardens.csv (+ superior-wardens.csv) without resetting
 * existing passwords. Creates missing accounts only.
 *
 * Usage:
 *   node scripts/sync-rt-roster.mjs
 */

import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(__dirname, '..')
const WARDENS_CSV = resolve(projectRoot, 'data/wardens.csv')
const SUPERIORS_CSV = resolve(projectRoot, 'data/superior-wardens.csv')

/** Dy. Warden who can toggle Block home ↔ all same-gender blocks */
const VIEW_ALL_EMAILS = new Set(['kumaravel@svce.ac.in'])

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

function parseCsv(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  if (lines.length < 2) return []
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase())
  const rows = []
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    // Support quoted fields so phones can contain commas
    const cells = []
    let current = ''
    let inQuotes = false
    for (let c = 0; c < line.length; c++) {
      const ch = line[c]
      if (ch === '"') {
        inQuotes = !inQuotes
        continue
      }
      if (ch === ',' && !inQuotes) {
        cells.push(current.trim())
        current = ''
        continue
      }
      current += ch
    }
    cells.push(current.trim())
    const record = {}
    headers.forEach((header, idx) => {
      record[header] = (cells[idx] ?? '').trim()
    })
    rows.push(record)
  }
  return rows
}

function normalizeHostelBlock(input) {
  const raw = String(input ?? '').trim()
  if (!raw || raw === '-' || raw.toLowerCase() === 'unassigned') return ''
  const upper = raw.toUpperCase()
  const roman = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6', VII: '7', VIII: '8', IX: '9' }
  let match = upper.match(/^BLOCK\s+([IVX]+)$/)
  if (match && roman[match[1]]) return `BLOCK ${roman[match[1]]}`
  match = upper.match(/^BLOCK\s+(\d+)$/)
  if (match) return `BLOCK ${Number(match[1])}`
  if (roman[upper]) return `BLOCK ${roman[upper]}`
  if (/^\d+$/.test(upper)) return `BLOCK ${Number(upper)}`
  return upper
}

function normalizeGender(value) {
  const g = String(value ?? '').trim().toLowerCase()
  if (['male', 'm', 'boy', 'boys'].includes(g)) return 'male'
  if (['female', 'f', 'girl', 'girls'].includes(g)) return 'female'
  return null
}

function passwordFromFullName(fullName) {
  const trimmed = fullName.trim()
  const withoutInitial = trimmed.replace(/^[A-Za-z]\.\s*/, '').trim() || trimmed
  let password = withoutInitial.toLowerCase().replace(/\s+/g, '')
  if (password.length < 6) {
    password = trimmed.toLowerCase().replace(/[.\s]+/g, '')
  }
  if (password.length < 6) {
    throw new Error(`Password derived from name is too short for ${fullName}`)
  }
  return password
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

async function upsertWarden(admin, row, { tier = 'rt', createPassword = true } = {}) {
  const full_name = String(row.full_name ?? '').trim()
  const email = String(row.email ?? '').trim().toLowerCase()
  const phone = String(row.phone ?? '').trim()
  const block = normalizeHostelBlock(row.block ?? row.hostel_block ?? '')
  const gender = normalizeGender(row.gender)
  const canViewAll = VIEW_ALL_EMAILS.has(email)

  if (!full_name || !email || !gender) {
    throw new Error(`invalid row: ${email || full_name || 'unknown'}`)
  }
  if (tier === 'rt' && !block && !canViewAll && email !== 'mragavi@svce.ac.in') {
    // Ragavi may be unassigned; others need a block
  }

  let userId = await findUserIdByEmail(admin, email)
  let created = false
  let password = null

  if (!userId) {
    password = passwordFromFullName(full_name)
    const { data: createdUser, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: 'warden',
        full_name,
        phone,
        gender,
        warden_tier: tier,
      },
    })
    if (createError || !createdUser.user) {
      throw new Error(createError?.message ?? 'create failed')
    }
    userId = createdUser.user.id
    created = true
  } else if (createPassword === false) {
    // Existing account — update metadata only, keep password
    await admin.auth.admin.updateUserById(userId, {
      email_confirm: true,
      user_metadata: {
        role: 'warden',
        full_name,
        phone,
        gender,
        warden_tier: tier,
      },
    })
  }

  const profilePayload = {
    id: userId,
    role: 'warden',
    full_name,
    phone,
    gender,
    warden_tier: tier,
    can_view_all_blocks: canViewAll,
    is_available: true,
    unavailable_reason: null,
    password_changed: true,
  }
  let { error: profileError } = await admin.from('profiles').upsert(profilePayload)
  if (profileError && /can_view_all_blocks/i.test(profileError.message)) {
    delete profilePayload.can_view_all_blocks
    ;({ error: profileError } = await admin.from('profiles').upsert(profilePayload))
  }
  if (profileError) throw new Error(profileError.message)

  if (tier === 'superior' || !block) {
    await admin
      .from('staff_assignments')
      .delete()
      .eq('profile_id', userId)
      .eq('assignment_type', 'block')
  } else {
    const { error: assignmentError } = await admin.from('staff_assignments').upsert(
      {
        profile_id: userId,
        assignment_type: 'block',
        assignment_value: block,
      },
      { onConflict: 'profile_id,assignment_type' },
    )
    if (assignmentError) throw new Error(assignmentError.message)
  }

  return {
    email,
    full_name,
    gender,
    block: block || '(unassigned)',
    tier,
    canViewAll,
    created,
    password,
  }
}

async function main() {
  loadDotEnv()

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = await fetchServiceRoleKey()
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing SUPABASE_URL/VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const results = []
  let failed = 0

  // 1) Superiors first (no Kumaravel — he is Block 1 RT with view-all)
  if (existsSync(SUPERIORS_CSV)) {
    for (const raw of parseCsv(readFileSync(SUPERIORS_CSV, 'utf8'))) {
      try {
        const tier = String(raw.tier ?? 'superior').trim().toLowerCase() === 'rt' ? 'rt' : 'superior'
        const r = await upsertWarden(admin, raw, { tier, createPassword: false })
        results.push(r)
        console.log(`OK superior: ${r.email}`)
      } catch (err) {
        failed += 1
        console.error(`FAIL ${raw.email}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  // 2) Block RTs
  for (const raw of parseCsv(readFileSync(WARDENS_CSV, 'utf8'))) {
    try {
      const r = await upsertWarden(admin, raw, { tier: 'rt', createPassword: false })
      results.push(r)
      console.log(
        `OK rt ${r.gender} ${r.block}${r.canViewAll ? ' [view-all]' : ''}: ${r.email}`,
      )
    } catch (err) {
      failed += 1
      console.error(`FAIL ${raw.email}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  console.log('\n--- RT roster sync summary ---')
  console.log(`Synced: ${results.length}`)
  console.log(`Failed: ${failed}`)
  const created = results.filter((r) => r.created)
  if (created.length) {
    console.log('\nNew accounts (share password securely):')
    for (const c of created) {
      console.log(`${c.full_name} | ${c.email} | ${c.password} | ${c.gender} ${c.block}`)
    }
  }

  process.exit(failed > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
