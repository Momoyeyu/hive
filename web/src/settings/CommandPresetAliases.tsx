import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Loader2,
  SquareTerminal,
  TriangleAlert,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { type CommandPreset, listCommandPresets, setCommandPresetAlias } from '../api.js'
import { useI18n } from '../i18n.js'
import { CliAgentLogo } from '../worker/CliAgentAvatar.js'

const PAGE_SIZE = 4

const AliasRow = ({
  preset,
  onSaved,
}: {
  preset: CommandPreset
  onSaved: (updated: CommandPreset) => void
}) => {
  const { t } = useI18n()
  const initial = preset.alias ?? ''
  const [value, setValue] = useState(initial)
  const [savedValue, setSavedValue] = useState(initial)
  const [hasAlias, setHasAlias] = useState(Boolean(preset.alias))
  const [available, setAvailable] = useState(preset.available)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [status, setStatus] = useState<'saved' | 'error' | null>(null)

  const save = async () => {
    const next = value.trim()
    if (next === savedValue || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setStatus(null)
    try {
      const updated = await setCommandPresetAlias(preset.id, next || null)
      const normalized = updated.alias ?? ''
      setValue(normalized)
      setSavedValue(normalized)
      setHasAlias(Boolean(updated.alias))
      setAvailable(updated.available)
      setStatus('saved')
      onSaved(updated)
    } catch {
      setStatus('error')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const missing = hasAlias && !available && status !== 'error'

  return (
    <div className="flex items-center gap-2" data-testid={`settings-cli-alias-row-${preset.id}`}>
      <span
        className="flex w-24 shrink-0 items-center gap-1.5"
        title={`${preset.displayName} (${preset.command})`}
      >
        <CliAgentLogo commandPresetId={preset.id} size={16} />
        <span className="truncate text-xs font-medium text-pri">{preset.displayName}</span>
      </span>
      <input
        type="text"
        aria-label={`${preset.displayName} alias`}
        data-testid={`settings-cli-alias-${preset.id}`}
        className="input mono !h-7 !px-2 !py-0 !text-xs"
        placeholder={preset.command}
        value={value}
        disabled={saving}
        onChange={(event) => {
          setStatus(null)
          setValue(event.target.value)
        }}
        onBlur={() => {
          void save()
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          void save()
          event.currentTarget.blur()
        }}
      />
      <span className="flex w-3.5 shrink-0 items-center justify-center">
        {saving ? (
          <Loader2 size={12} className="animate-spin text-ter" aria-hidden />
        ) : status === 'error' ? (
          <span role="alert" title={t('settings.saveError')} style={{ color: 'var(--status-red)' }}>
            <CircleAlert size={12} aria-hidden />
            <span className="sr-only">{t('settings.saveError')}</span>
          </span>
        ) : missing ? (
          <span
            role="status"
            title={t('settings.aliases.notFound')}
            style={{ color: 'var(--status-yellow)' }}
          >
            <TriangleAlert size={12} aria-hidden />
            <span className="sr-only">{t('settings.aliases.notFound')}</span>
          </span>
        ) : status === 'saved' ? (
          <span role="status" style={{ color: 'var(--status-green)' }}>
            <Check size={12} aria-hidden />
            <span className="sr-only">{t('settings.webhook.saved')}</span>
          </span>
        ) : null}
      </span>
    </div>
  )
}

export const CommandPresetAliases = () => {
  const { t } = useI18n()
  const [presets, setPresets] = useState<CommandPreset[]>([])
  const [loaded, setLoaded] = useState(false)
  const [page, setPage] = useState(0)

  useEffect(() => {
    let cancelled = false
    void listCommandPresets()
      .then((items) => {
        if (!cancelled) setPresets(items)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const pageCount = Math.max(1, Math.ceil(presets.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = presets.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  const configuredCount = presets.filter((preset) => Boolean(preset.alias)).length
  const configuredLabel = t('settings.aliases.configured', { count: configuredCount })

  return (
    <details className="settings-details group" data-testid="settings-cli-aliases">
      <summary className="settings-details__summary">
        <div className="settings-section__heading !mb-0">
          <SquareTerminal size={12} aria-hidden />
          <span>{t('settings.aliases.label')}</span>
        </div>
        <div className="flex items-center gap-2">
          {configuredCount > 0 ? (
            <span className="rounded bg-3 px-1.5 py-0.5 text-[10px] font-medium text-sec">
              {configuredLabel}
            </span>
          ) : null}
          <ChevronDown
            size={14}
            className="text-sec transition-transform group-open:rotate-180"
            aria-hidden
          />
        </div>
      </summary>
      <div className="settings-details__content">
        <p className="mb-2.5 text-xs leading-relaxed text-ter">
          {t('settings.aliases.description')}
        </p>
        {loaded ? (
          <>
            <div className="flex flex-col gap-1.5">
              {visible.map((preset) => (
                <AliasRow
                  key={preset.id}
                  preset={preset}
                  onSaved={(updated) =>
                    setPresets((current) =>
                      current.map((item) => (item.id === updated.id ? updated : item))
                    )
                  }
                />
              ))}
            </div>
            {pageCount > 1 ? (
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-[11px] text-ter">
                  {configuredCount > 0 ? configuredLabel : ''}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="icon-btn !h-6 !w-6 !p-0"
                    aria-label={t('settings.aliases.prevPage')}
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    <ChevronLeft size={13} aria-hidden />
                  </button>
                  <span className="mono min-w-8 text-center text-[11px] text-ter tabular-nums">
                    {currentPage + 1} / {pageCount}
                  </span>
                  <button
                    type="button"
                    className="icon-btn !h-6 !w-6 !p-0"
                    aria-label={t('settings.aliases.nextPage')}
                    disabled={currentPage >= pageCount - 1}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    <ChevronRight size={13} aria-hidden />
                  </button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </details>
  )
}
