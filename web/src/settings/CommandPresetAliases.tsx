import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  SquareTerminal,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'

import { type CommandPreset, createCliAlias, deleteCliAlias, listCommandPresets } from '../api.js'
import { useI18n } from '../i18n.js'
import { CliAgentLogo } from '../worker/CliAgentAvatar.js'

const PAGE_SIZE = 3

export const CommandPresetAliases = () => {
  const { t } = useI18n()
  const [presets, setPresets] = useState<CommandPreset[]>([])
  const [loaded, setLoaded] = useState(false)
  const [page, setPage] = useState(0)
  const [basePresetId, setBasePresetId] = useState('codex')
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  const basePresets = presets.filter((preset) => !preset.isAlias)
  const aliases = presets.filter((preset) => preset.isAlias)
  const selectedBase = basePresets.find((preset) => preset.id === basePresetId) ?? basePresets[0]
  const effectiveBaseId = selectedBase?.id ?? ''
  const pageCount = Math.max(1, Math.ceil(aliases.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = aliases.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !effectiveBaseId || !name.trim() || !command.trim()) return
    setBusy(true)
    setError(null)
    try {
      const created = await createCliAlias({
        id: name.trim(),
        command: command.trim(),
        basePresetId: effectiveBaseId,
      })
      const next = [...presets, created]
      setPresets(next)
      setPage(Math.max(0, Math.ceil(next.filter((item) => item.isAlias).length / PAGE_SIZE) - 1))
      setName('')
      setCommand('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('settings.saveError'))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (alias: CommandPreset) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await deleteCliAlias(alias.id)
      setPresets((current) => current.filter((item) => item.id !== alias.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('settings.saveError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="settings-details group" data-testid="settings-cli-aliases">
      <summary className="settings-details__summary">
        <div className="settings-section__heading !mb-0">
          <SquareTerminal size={12} aria-hidden />
          <span>{t('settings.aliases.label')}</span>
        </div>
        <div className="flex items-center gap-2">
          {aliases.length > 0 ? (
            <span className="rounded bg-3 px-1.5 py-0.5 text-[10px] font-medium text-sec">
              {t('settings.aliases.configured', { count: aliases.length })}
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
            {aliases.length === 0 ? (
              <p className="text-xs text-ter">{t('settings.aliases.empty')}</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {visible.map((alias) => (
                  <div
                    key={alias.id}
                    className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-0)] px-2 py-1.5"
                    data-testid={`settings-cli-alias-row-${alias.id}`}
                  >
                    <CliAgentLogo commandPresetId={alias.basePresetId ?? alias.id} size={16} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-pri">
                        {alias.displayName}
                      </span>
                      <span className="mono block truncate text-[11px] text-ter">
                        {alias.alias}
                      </span>
                    </span>
                    {!alias.available ? (
                      <span
                        role="status"
                        title={t('settings.aliases.notFound')}
                        style={{ color: 'var(--status-yellow)' }}
                      >
                        <TriangleAlert size={12} aria-hidden />
                        <span className="sr-only">{t('settings.aliases.notFound')}</span>
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger !h-6 !w-6 !p-0"
                      aria-label={t('settings.aliases.deleteAria', { name: alias.displayName })}
                      disabled={busy}
                      onClick={() => void handleDelete(alias)}
                    >
                      <Trash2 size={12} aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {pageCount > 1 ? (
              <div className="mt-2 flex items-center justify-end gap-1.5">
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
            ) : null}
            <form
              onSubmit={(event) => void handleCreate(event)}
              className="mt-3 flex flex-col gap-2 border-t border-[var(--border)] pt-3"
            >
              <div className="grid grid-cols-2 gap-2">
                <label className="flex min-w-0 flex-col gap-1">
                  <span className="text-[11px] text-ter">{t('settings.aliases.baseCli')}</span>
                  <select
                    aria-label={t('settings.aliases.baseCli')}
                    data-testid="settings-cli-alias-base"
                    className="input !h-7 !bg-[var(--bg-0)] !px-2 !py-0 !text-xs"
                    value={effectiveBaseId}
                    disabled={busy || basePresets.length === 0}
                    onChange={(event) => setBasePresetId(event.target.value)}
                  >
                    {basePresets.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1">
                  <span className="text-[11px] text-ter">{t('settings.aliases.nameLabel')}</span>
                  <input
                    type="text"
                    aria-label="Alias name"
                    data-testid="settings-cli-alias-name"
                    className="input mono !h-7 !bg-[var(--bg-0)] !px-2 !py-0 !text-xs"
                    placeholder={t('settings.aliases.namePlaceholder', {
                      command: selectedBase?.command ?? 'codex',
                    })}
                    value={name}
                    disabled={busy}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
              </div>
              <div className="flex items-end gap-2">
                <input
                  type="text"
                  aria-label="Alias command"
                  data-testid="settings-cli-alias-command"
                  className="input mono !h-7 !bg-[var(--bg-0)] !px-2 !py-0 !text-xs"
                  placeholder={t('settings.aliases.commandPlaceholder', {
                    command: selectedBase?.command ?? 'codex',
                  })}
                  value={command}
                  disabled={busy}
                  onChange={(event) => setCommand(event.target.value)}
                />
                <button
                  type="submit"
                  className="icon-btn icon-btn--primary !h-7 shrink-0 !px-2.5 !text-xs"
                  disabled={busy || !effectiveBaseId || !name.trim() || !command.trim()}
                >
                  <Plus size={12} aria-hidden />
                  {t('settings.aliases.add')}
                </button>
              </div>
              {error ? (
                <p className="text-xs" style={{ color: 'var(--status-red)' }} role="alert">
                  {error}
                </p>
              ) : null}
            </form>
          </>
        ) : null}
      </div>
    </details>
  )
}
