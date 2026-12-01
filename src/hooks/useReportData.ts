import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReportFilters, ReportRow } from '@/lib/report-types'
import { computeReportStatsFromRows } from '@/lib/report-types'
import { cachedQuery } from '@/lib/query-cache'
import { supabase } from '@/lib/supabase'

const EXPORT_LIMIT = 10_000
/** Screen table stays lean; export uses full EXPORT_LIMIT. */
const VIEW_LIMIT = 250
const DISTINCT_TTL_MS = 5 * 60_000

async function fetchReportRows(
  filters: ReportFilters,
  limit: number,
  gender?: 'male' | 'female' | null,
): Promise<ReportRow[]> {
  const { data, error } = await supabase.rpc('get_outpass_report', {
    p_start: filters.start.toISOString(),
    p_end: filters.end.toISOString(),
    p_hostel_block: filters.hostelBlock ?? null,
    p_department: filters.department ?? null,
    p_limit: limit,
    p_gender: gender ?? null,
  })

  if (error) throw new Error(error.message)
  return (data as ReportRow[]) ?? []
}

export function useReportData(
  filters: ReportFilters | null,
  fixedGender?: 'male' | 'female' | null,
) {
  const [rows, setRows] = useState<ReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    if (!filters) return
    setLoading(true)
    setError(null)
    try {
      const data = await fetchReportRows(filters, VIEW_LIMIT, fixedGender)
      setRows(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [filters, fixedGender])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  const stats = useMemo(() => computeReportStatsFromRows(rows), [rows])

  const fetchAllForExport = useCallback(async (): Promise<ReportRow[]> => {
    if (!filters) return []
    return fetchReportRows(filters, EXPORT_LIMIT, fixedGender)
  }, [filters, fixedGender])

  return {
    rows,
    stats,
    loading,
    error,
    refetch: fetchData,
    fetchAllForExport,
    viewLimit: VIEW_LIMIT,
  }
}

export async function fetchWardenBlockAssignment(userId: string): Promise<string | null> {
  const assignment = await fetchWardenAssignment(userId)
  return assignment?.block ?? null
}

export async function fetchWardenAssignment(
  userId: string,
): Promise<{
  block: string | null
  gender: 'male' | 'female' | null
  tier: 'rt' | 'superior'
  isAvailable: boolean
  unavailableReason: string | null
  escalatedBlocks: string[]
  canViewAllBlocks: boolean
  allGenderBlocks: string[]
} | null> {
  const [{ data: assignment }, profileResult] = await Promise.all([
    supabase
      .from('staff_assignments')
      .select('assignment_value')
      .eq('profile_id', userId)
      .eq('assignment_type', 'block')
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('gender, warden_tier, is_available, unavailable_reason, can_view_all_blocks')
      .eq('id', userId)
      .maybeSingle(),
  ])

  // Column may not exist until migration 048 is applied — retry without it.
  let profile = profileResult.data as {
    gender?: string | null
    warden_tier?: string | null
    is_available?: boolean | null
    unavailable_reason?: string | null
    can_view_all_blocks?: boolean | null
  } | null

  if (profileResult.error && /can_view_all_blocks/i.test(profileResult.error.message)) {
    const fallback = await supabase
      .from('profiles')
      .select('gender, warden_tier, is_available, unavailable_reason')
      .eq('id', userId)
      .maybeSingle()
    profile = fallback.data
  } else if (profileResult.error) {
    return null
  }

  const gender =
    profile?.gender === 'female' ? 'female' : profile?.gender === 'male' ? 'male' : null
  if (!gender) return null

  const tier = profile?.warden_tier === 'superior' ? 'superior' : 'rt'
  const block = assignment?.assignment_value?.trim() || null
  const isAvailable = profile?.is_available !== false
  const unavailableReason = profile?.unavailable_reason?.trim() || null
  // Prefer DB flag; fall back to known Dy. Warden identity if migration 048 is not applied.
  const DY_WARDEN_EMAILS = new Set(['kumaravel@svce.ac.in'])
  const DY_WARDEN_IDS = new Set(['4cf3cc70-bf16-4c94-8b5b-dda4792fd870'])
  const { data: authUser } = await supabase.auth.getUser()
  const email = authUser.user?.email?.toLowerCase() ?? ''
  const canViewAllBlocks = Boolean(
    profile?.can_view_all_blocks
      || DY_WARDEN_EMAILS.has(email)
      || DY_WARDEN_IDS.has(userId)
      || DY_WARDEN_IDS.has(authUser.user?.id ?? ''),
  )

  let escalatedBlocks: string[] = []
  let allGenderBlocks: string[] = []

  if (tier === 'superior' || canViewAllBlocks) {
    const { data: studentBlocks } = await supabase
      .from('students')
      .select('hostel_block')
      .eq('gender', gender)
      .eq('is_active', true)
    allGenderBlocks = [
      ...new Set(
        (studentBlocks ?? [])
          .map((r) => String(r.hostel_block ?? '').trim())
          .filter(Boolean),
      ),
    ].sort()
  }

  if (tier === 'superior') {
    const { data: blocks, error } = await supabase.rpc('get_unavailable_rt_blocks', {
      p_gender: gender,
    })
    if (!error && Array.isArray(blocks)) {
      escalatedBlocks = blocks
        .map((b) => String(b ?? '').trim())
        .filter(Boolean)
    }
  } else if (!block && !canViewAllBlocks) {
    return null
  }

  return {
    block,
    gender,
    tier,
    isAvailable,
    unavailableReason,
    escalatedBlocks,
    canViewAllBlocks,
    allGenderBlocks,
  }
}

export async function fetchDistinctBlocks(): Promise<string[]> {
  return cachedQuery('distinct:hostel_block', DISTINCT_TTL_MS, async () => {
    const { data } = await supabase.from('students').select('hostel_block')
    const blocks = [...new Set((data ?? []).map((r) => r.hostel_block).filter(Boolean))]
    return blocks.sort()
  })
}

export async function fetchDistinctDepartments(): Promise<string[]> {
  return cachedQuery('distinct:department', DISTINCT_TTL_MS, async () => {
    const { data } = await supabase.from('students').select('department')
    const depts = [...new Set((data ?? []).map((r) => r.department).filter(Boolean))]
    return depts.sort()
  })
}
