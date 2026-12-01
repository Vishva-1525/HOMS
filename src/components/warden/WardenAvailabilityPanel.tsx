import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { formatBlockLabel } from '@/lib/block-display'
import type { WardenScope, WardenViewMode } from '@/lib/warden-scope'
import { cn } from '@/lib/utils'

interface WardenAvailabilityPanelProps {
  scope: WardenScope
  onSetAvailability: (
    isAvailable: boolean,
    reason?: string,
  ) => Promise<{ error: string | null }>
  onSetViewMode?: (mode: WardenViewMode) => void
}

function BlockViewToggle({
  scope,
  onSetViewMode,
}: {
  scope: WardenScope
  onSetViewMode: (mode: WardenViewMode) => void
}) {
  const homeLabel = scope.block ? formatBlockLabel(scope.block) : 'Home block'
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-[#1A5CA0]" aria-hidden />
        <p className="text-sm font-medium text-[var(--glass-fg)]">Block view</p>
      </div>
      <div
        className="inline-flex rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg-muted)] p-0.5"
        role="group"
        aria-label="Block view mode"
      >
        <button
          type="button"
          onClick={() => onSetViewMode('home')}
          className={cn(
            'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
            scope.viewMode === 'home'
              ? 'bg-[#1A5CA0] text-white shadow-sm'
              : 'text-[var(--glass-fg-muted)] hover:text-[var(--glass-fg)]',
          )}
        >
          {homeLabel} only
        </button>
        <button
          type="button"
          onClick={() => onSetViewMode('all')}
          className={cn(
            'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
            scope.viewMode === 'all'
              ? 'bg-[#1A5CA0] text-white shadow-sm'
              : 'text-[var(--glass-fg-muted)] hover:text-[var(--glass-fg)]',
          )}
        >
          All blocks
        </button>
      </div>
      <p className="text-xs leading-relaxed text-[var(--glass-fg-muted)]">
        {scope.viewMode === 'home'
          ? `Showing requests and students for ${homeLabel}.`
          : `Showing all ${scope.gender} hostel blocks.`}
      </p>
    </div>
  )
}

export function WardenAvailabilityPanel({
  scope,
  onSetAvailability,
  onSetViewMode,
}: WardenAvailabilityPanelProps) {
  const [showReasonForm, setShowReasonForm] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (scope.tier === 'superior' && !scope.canToggleBlockView) {
    return (
      <div className="dashboard-surface px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1A5CA0]" aria-hidden />
          <p className="text-sm font-medium text-[var(--glass-fg)]">Coverage mode</p>
        </div>
        <p className="mt-1.5 pl-3.5 text-xs leading-relaxed text-[var(--glass-fg-muted)]">
          {scope.escalatedBlocks.length === 0
            ? 'No blocks escalated'
            : `Active: ${scope.escalatedBlocks.join(', ')}`}
        </p>
      </div>
    )
  }

  async function confirmLeave() {
    if (!reason.trim()) {
      setError('Please enter a brief reason for leave.')
      return
    }
    setSubmitting(true)
    setError(null)
    const result = await onSetAvailability(false, reason.trim())
    setSubmitting(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setShowReasonForm(false)
    setReason('')
  }

  async function resumeDuty() {
    setSubmitting(true)
    setError(null)
    const result = await onSetAvailability(true)
    setSubmitting(false)
    if (result.error) setError(result.error)
  }

  const onDuty = scope.isAvailable
  const showToggle = scope.canToggleBlockView && onSetViewMode

  return (
    <div className="dashboard-surface overflow-hidden">
      {showToggle && (
        <div className="border-b border-[var(--glass-border)] px-4 py-3.5 sm:px-5">
          <BlockViewToggle scope={scope} onSetViewMode={onSetViewMode} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                onDuty ? 'bg-emerald-500' : 'bg-amber-500',
              )}
              aria-hidden
            />
            <p className="text-sm font-medium text-[var(--glass-fg)]">
              {onDuty ? 'On duty' : 'On leave'}
            </p>
          </div>
          {!onDuty && scope.unavailableReason && (
            <p className="mt-1 pl-3.5 text-xs leading-relaxed text-[var(--glass-fg-muted)]">
              {scope.unavailableReason}
            </p>
          )}
        </div>

        {onDuty ? (
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setShowReasonForm((v) => !v)
              setError(null)
            }}
            className="shrink-0 rounded-lg border border-[var(--glass-border)] px-3 py-1.5 text-xs font-medium text-[var(--glass-fg)] transition-colors hover:bg-[var(--glass-bg-muted)] disabled:opacity-50"
          >
            {showReasonForm ? 'Cancel' : 'Set on leave'}
          </button>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            loading={submitting}
            onClick={() => void resumeDuty()}
            className="shrink-0"
          >
            Resume duty
          </Button>
        )}
      </div>

      {showReasonForm && onDuty && (
        <div className="space-y-3 border-t border-[var(--glass-border)] bg-[var(--glass-bg-muted)] px-4 py-3.5 sm:px-5">
          <div className="space-y-1.5">
            <Label htmlFor="away-reason" className="text-xs text-[var(--glass-fg-muted)]">
              Reason for leave
            </Label>
            <textarea
              id="away-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. On leave until Monday, medical, conference…"
              className="flex w-full rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--glass-fg)] placeholder:text-[var(--glass-fg-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" loading={submitting} onClick={() => void confirmLeave()}>
              Confirm leave
            </Button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setShowReasonForm(false)
                setReason('')
                setError(null)
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--glass-fg-muted)] hover:text-[var(--glass-fg)] disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="border-t border-[var(--glass-border)] px-4 py-2.5 text-xs text-[#DC2626] sm:px-5">
          {error}
        </p>
      )}
    </div>
  )
}
