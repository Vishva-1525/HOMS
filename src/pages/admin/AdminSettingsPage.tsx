import { useState } from 'react'
import { InternshipDurationSetting } from '@/components/admin/InternshipDurationSetting'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { AppDownloadCard } from '@/components/settings/AppDownloadCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/contexts/AuthProvider'
import { useSystemSettings } from '@/hooks/admin/useSystemSettings'
import { verifyCurrentPassword } from '@/lib/auth'
import { cn } from '@/lib/utils'

const OTHER_SETTINGS: Record<string, { label: string; help?: string; type?: 'boolean' }> = {
  max_outpass_hours: {
    label: 'Max outpass hours',
    help: 'Same-day outpass must return within this many hours.',
  },
  max_staypass_days: {
    label: 'Max stay pass days',
    help: 'Use 0 for unlimited stay-pass duration.',
  },
  max_special_pass_days: {
    label: 'Max special pass days (non-internship)',
    help: 'Hackathon / sports / other special passes (not internship).',
  },
  qr_availability_minutes: {
    label: 'QR unlock window (minutes before departure)',
  },
  sms_notifications_enabled: { label: 'SMS notifications enabled', type: 'boolean' },
  email_notifications_enabled: { label: 'Email notifications enabled', type: 'boolean' },
  college_name: { label: 'College name' },
  hostel_name: { label: 'Hostel name' },
  supabase_functions_url: {
    label: 'Supabase Functions URL (for push/SMS dispatch)',
  },
}

const OUTPASS_HOUR_PRESETS = [6, 12, 18, 24] as const
const SPECIAL_PASS_DAY_PRESETS = [3, 5, 7, 10, 14] as const

function ChipSelect({
  value,
  options,
  onChange,
  disabled,
  suffix,
}: {
  value: string
  options: readonly number[]
  onChange: (next: string) => void
  disabled?: boolean
  suffix: string
}) {
  const selected = Number(value)
  return (
    <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
      {options.map((option) => {
        const active = selected === option
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(String(option))}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50',
              active
                ? 'border-[#1A5CA0] bg-[#1A5CA0] text-white'
                : 'border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--glass-fg)] hover:border-[#93C5FD]',
            )}
          >
            {option} {suffix}
          </button>
        )
      })}
    </div>
  )
}

export function AdminSettingsPage() {
  const { user } = useAuth()
  const { settings, loading, saving, error, saved, updateDraft, saveSettings } = useSystemSettings()
  const [currentPassword, setCurrentPassword] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)

  async function handleSave() {
    setFormError(null)

    const email = user?.email?.trim()
    if (!email) {
      setFormError('Your account email is missing. Sign out and sign in again.')
      return
    }
    if (!currentPassword.trim()) {
      setFormError('Enter your current password to save settings.')
      return
    }

    const internshipDays = Number(settings.max_internship_days)
    if (!Number.isFinite(internshipDays) || internshipDays < 1 || internshipDays > 366) {
      setFormError('Choose a valid internship duration (1–366 days).')
      return
    }

    try {
      await verifyCurrentPassword(email, currentPassword)
      await saveSettings()
      setCurrentPassword('')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save settings.')
    }
  }

  if (loading) {
    return (
      <div className="dashboard-loading-panel">
        <Spinner label="Loading settings…" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="dashboard-page-header">
        <h1 className="dashboard-heading text-2xl md:text-3xl">Settings</h1>
        <p className="dashboard-subheading mt-1 text-sm">
          Pass duration limits apply immediately to new student requests after you save.
        </p>
      </div>

      {(error || formError) && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {formError ?? error}
        </div>
      )}

      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Settings saved. Students can now choose internship return dates up to the new limit.
        </div>
      )}

      <AppDownloadCard />

      <div className="glass-panel-strong max-w-2xl space-y-6 p-6">
        <InternshipDurationSetting
          value={settings.max_internship_days ?? '15'}
          onChange={(days) => updateDraft('max_internship_days', days)}
          disabled={saving}
        />

        <section className="space-y-4 border-t border-[var(--glass-border)] pt-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--glass-fg-muted)]">
            Other pass limits
          </h2>

          <div>
            <Label>Max outpass hours</Label>
            <p className="mt-0.5 text-xs text-[var(--glass-fg-muted)]">
              {OTHER_SETTINGS.max_outpass_hours.help}
            </p>
            <ChipSelect
              value={settings.max_outpass_hours ?? '24'}
              options={OUTPASS_HOUR_PRESETS}
              onChange={(v) => updateDraft('max_outpass_hours', v)}
              disabled={saving}
              suffix="hrs"
            />
          </div>

          <div>
            <Label>Max special pass days (non-internship)</Label>
            <p className="mt-0.5 text-xs text-[var(--glass-fg-muted)]">
              {OTHER_SETTINGS.max_special_pass_days.help}
            </p>
            <ChipSelect
              value={settings.max_special_pass_days ?? '7'}
              options={SPECIAL_PASS_DAY_PRESETS}
              onChange={(v) => updateDraft('max_special_pass_days', v)}
              disabled={saving}
              suffix="days"
            />
          </div>

          <div>
            <Label htmlFor="max_staypass_days">Max stay pass days</Label>
            <p className="mt-0.5 text-xs text-[var(--glass-fg-muted)]">
              {OTHER_SETTINGS.max_staypass_days.help}
            </p>
            <Input
              id="max_staypass_days"
              inputMode="numeric"
              value={settings.max_staypass_days ?? '0'}
              onChange={(e) => updateDraft('max_staypass_days', e.target.value)}
              className="mt-2"
              disabled={saving}
            />
          </div>
        </section>

        <div className="border-t border-[var(--glass-border)] pt-4">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-sm font-medium text-[#1A5CA0] hover:underline"
          >
            {showAdvanced ? 'Hide advanced settings' : 'Show advanced settings'}
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-4">
              {(
                [
                  'qr_availability_minutes',
                  'sms_notifications_enabled',
                  'email_notifications_enabled',
                  'college_name',
                  'hostel_name',
                  'supabase_functions_url',
                ] as const
              ).map((key) => {
                const meta = OTHER_SETTINGS[key]
                return (
                  <div key={key}>
                    <Label htmlFor={key}>{meta.label}</Label>
                    {meta.type === 'boolean' ? (
                      <select
                        id={key}
                        value={settings[key] ?? 'false'}
                        onChange={(e) => updateDraft(key, e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm"
                        disabled={saving}
                      >
                        <option value="true">Enabled</option>
                        <option value="false">Disabled</option>
                      </select>
                    ) : (
                      <Input
                        id={key}
                        value={settings[key] ?? ''}
                        onChange={(e) => updateDraft(key, e.target.value)}
                        className="mt-1"
                        disabled={saving}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--glass-border)] pt-5">
          <Label htmlFor="settings-current-password">Current password</Label>
          <PasswordInput
            id="settings-current-password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={saving}
            required
            className="mt-1"
          />
          <p className="mt-1.5 text-xs text-slate-500">
            Required to save any settings changes.
          </p>
        </div>

        <Button type="button" onClick={() => void handleSave()} loading={saving}>
          Save settings
        </Button>
      </div>
    </div>
  )
}
