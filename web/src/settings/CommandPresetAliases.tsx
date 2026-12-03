import { useEffect, useRef, useState } from 'react'

import { type CommandPreset, listCommandPresets, setCommandPresetAlias } from '../api.js'
import { useI18n } from '../i18n.js'
import { CliAgentLogo } from '../worker/CliAgentAvatar.js'

const AliasRow = ({ preset }: { preset: CommandPreset }) => {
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
    } catch {
      setStatus('error')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-1" data-testid={`settings-cli-alias-row-${preset.id}`}>
      <div className="flex items-center gap-2">
        <CliAgentLogo commandPresetId={preset.id} size={18} />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-pri">
          {preset.displayName}
        </span>
        <span className="mono shrink-0 text-[11px] text-ter">{preset.command}</span>
      </div>
      <input
        type="text"
        aria-label={`${preset.displayName} alias`}
        data-testid={`settings-cli-alias-${preset.id}`}
        className="input mono text-xs"
        placeholder={t('settings.aliases.placeholder', { command: preset.command })}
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
      {status === 'error' ? (
        <span className="text-[11px]" style={{ color: 'var(--status-red)' }} role="alert">
          {t('settings.saveError')}
        </span>
      ) : hasAlias && !available ? (
        <span className="text-[11px]" style={{ color: 'var(--status-yellow)' }}>
          {t('settings.aliases.notFound')}
        </span>
      ) : status === 'saved' ? (
        <span className="text-[11px]" style={{ color: 'var(--status-green)' }}>
          {t('settings.webhook.saved')}
        </span>
      ) : null}
    </div>
  )
}

export const CommandPresetAliases = () => {
  const { t } = useI18n()
  const [presets, setPresets] = useState<CommandPreset[]>([])
  const [loaded, setLoaded] = useState(false)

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

  return (
    <div>
      <span className="mb-2 block text-xs text-ter leading-relaxed">
        {t('settings.aliases.description')}
      </span>
      {loaded ? (
        <div className="flex flex-col gap-2.5" data-testid="settings-cli-aliases">
          {presets.map((preset) => (
            <AliasRow key={preset.id} preset={preset} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
