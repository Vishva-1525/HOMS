import { CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Common internship lengths hostel office can allow for multi-use QR validity. */
export const INTERNSHIP_DURATION_PRESETS = [
  { days: 15, label: '2 weeks', detail: '15 days' },
  { days: 30, label: '1 month', detail: '30 days' },
  { days: 60, label: '2 months', detail: '60 days' },
  { days: 90, label: '3 months', detail: '90 days' },
  { days: 120, label: '4 months', detail: '120 days' },
  { days: 180, label: '6 months', detail: '180 days' },
] as const

function formatExampleReturn(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

interface InternshipDurationSettingProps {
  value: string
  onChange: (days: string) => void
  disabled?: boolean
}

export function InternshipDurationSetting({
  value,
  onChange,
  disabled = false,
}: InternshipDurationSettingProps) {
  const selectedDays = Number(value)
  const knownPreset = INTERNSHIP_DURATION_PRESETS.find((p) => p.days === selectedDays)
  const safeDays =
    Number.isFinite(selectedDays) && selectedDays > 0 ? selectedDays : 15

  return (
    <section className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/70 p-5 dark:border-[#1E3A5F] dark:bg-[#0F2744]/50">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1A5CA0] text-white">
          <CalendarDays className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[var(--glass-fg)]">
            Maximum internship QR days
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--glass-fg-muted)]">
            How long final-year students may set their internship pass return date. This
            unlocks those dates on the student request calendar. The QR stays valid for
            daily hostel exit/entry until that return date.
          </p>
        </div>
      </div>

      <div
        className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3"
        role="radiogroup"
        aria-label="Maximum internship QR duration"
      >
        {INTERNSHIP_DURATION_PRESETS.map((preset) => {
          const active = selectedDays === preset.days
          return (
            <button
              key={preset.days}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(String(preset.days))}
              className={cn(
                'rounded-xl border px-3 py-3 text-left transition-colors disabled:opacity-50',
                active
                  ? 'border-[#1A5CA0] bg-[#1A5CA0] text-white shadow-sm'
                  : 'border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--glass-fg)] hover:border-[#93C5FD] hover:bg-[#F8FBFF]',
              )}
            >
              <p className="text-sm font-semibold">{preset.label}</p>
              <p
                className={cn(
                  'mt-0.5 text-xs',
                  active ? 'text-white/80' : 'text-[var(--glass-fg-muted)]',
                )}
              >
                {preset.detail}
              </p>
            </button>
          )
        })}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3">
        <p className="text-sm text-[var(--glass-fg)]">
          <span className="font-semibold">Selected:</span>{' '}
          {knownPreset
            ? `${knownPreset.label} (${knownPreset.detail})`
            : `${safeDays} days`}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--glass-fg-muted)]">
          Example: if a student leaves today, they can choose a return date up to{' '}
          <span className="font-medium text-[var(--glass-fg)]">
            {formatExampleReturn(safeDays)}
          </span>
          .
        </p>
      </div>
    </section>
  )
}
