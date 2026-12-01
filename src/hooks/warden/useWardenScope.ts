import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthProvider'
import { fetchWardenAssignment } from '@/hooks/useReportData'
import { normalizeHostelBlock } from '@/lib/block-display'
import { supabase } from '@/lib/supabase'
import type { WardenScope, WardenViewMode } from '@/lib/warden-scope'

function viewModeStorageKey(userId: string) {
  return `homs:warden-view-mode:${userId}`
}

function readStoredViewMode(userId: string): WardenViewMode {
  try {
    const raw = localStorage.getItem(viewModeStorageKey(userId))
    return raw === 'all' ? 'all' : 'home'
  } catch {
    return 'home'
  }
}

function writeStoredViewMode(userId: string, mode: WardenViewMode) {
  try {
    localStorage.setItem(viewModeStorageKey(userId), mode)
  } catch {
    // ignore quota / private mode
  }
}

function buildScope(
  assignment: NonNullable<Awaited<ReturnType<typeof fetchWardenAssignment>>>,
  viewMode: WardenViewMode,
): WardenScope {
  const canToggleBlockView = Boolean(assignment.canViewAllBlocks && assignment.block)
  const effectiveMode: WardenViewMode = canToggleBlockView ? viewMode : 'home'

  if (canToggleBlockView && effectiveMode === 'all') {
    const blocks = assignment.allGenderBlocks
      .map(normalizeHostelBlock)
      .filter(Boolean)
    return {
      tier: 'rt',
      block: assignment.block,
      gender: assignment.gender!,
      isAvailable: assignment.isAvailable,
      unavailableReason: assignment.unavailableReason,
      escalatedBlocks: blocks,
      canApprove: assignment.isAvailable,
      canToggleBlockView: true,
      viewMode: 'all',
    }
  }

  if (assignment.tier === 'superior') {
    return {
      tier: 'superior',
      block: assignment.block,
      gender: assignment.gender!,
      isAvailable: assignment.isAvailable,
      unavailableReason: assignment.unavailableReason,
      escalatedBlocks: assignment.escalatedBlocks.map(normalizeHostelBlock).filter(Boolean),
      canApprove: true,
      canToggleBlockView: false,
      viewMode: 'all',
    }
  }

  return {
    tier: 'rt',
    block: assignment.block,
    gender: assignment.gender!,
    isAvailable: assignment.isAvailable,
    unavailableReason: assignment.unavailableReason,
    escalatedBlocks: [],
    canApprove: assignment.isAvailable,
    canToggleBlockView,
    viewMode: effectiveMode,
  }
}

export function useWardenScope() {
  const { user } = useAuth()
  const [scope, setScope] = useState<WardenScope | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewMode, setViewModeState] = useState<WardenViewMode>('home')

  const reload = useCallback(async () => {
    if (!user?.id) {
      setScope(null)
      setLoading(false)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)

    const storedMode = readStoredViewMode(user.id)
    setViewModeState(storedMode)

    const assignment = await fetchWardenAssignment(user.id)
    if (!assignment?.gender) {
      setScope(null)
      setError('No gender is assigned to your account. Contact the administrator.')
      setLoading(false)
      return
    }

    if (assignment.tier === 'rt' && !assignment.block && !assignment.canViewAllBlocks) {
      setScope(null)
      setError('No hostel block is assigned to your account. Contact the administrator.')
      setLoading(false)
      return
    }

    setScope(buildScope(assignment, storedMode))
    setError(null)
    setLoading(false)
  }, [user?.id])

  useEffect(() => {
    void reload()
  }, [reload])

  const setViewMode = useCallback(
    (mode: WardenViewMode) => {
      if (!user?.id) return
      writeStoredViewMode(user.id, mode)
      setViewModeState(mode)
      setScope((prev) => {
        if (!prev?.canToggleBlockView) return prev
        // Rebuild from current assignment fields already on scope via a light reload
        return null
      })
      void (async () => {
        const assignment = await fetchWardenAssignment(user.id)
        if (!assignment?.gender) return
        setScope(buildScope(assignment, mode))
      })()
    },
    [user?.id],
  )

  const setAvailability = useCallback(
    async (isAvailable: boolean, reason?: string) => {
      const { data, error: rpcError } = await supabase.rpc('set_warden_availability', {
        p_is_available: isAvailable,
        p_reason: reason ?? null,
      })
      if (rpcError) {
        return { error: rpcError.message }
      }
      await reload()
      return { error: null as string | null, data }
    },
    [reload],
  )

  return {
    scope,
    loading,
    error,
    refetch: reload,
    setAvailability,
    viewMode,
    setViewMode,
  }
}
