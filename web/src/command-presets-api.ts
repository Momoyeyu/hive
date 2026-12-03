import { apiFetch, readErrorMessage } from './api.js'

export interface CommandPreset {
  alias?: string | null
  args: string[]
  available: boolean
  basePresetId?: string | null
  command: string
  displayName: string
  id: string
  isAlias?: boolean
}

export interface CreateCliAliasInput {
  id: string
  displayName?: string
  command: string
  basePresetId: string
}

interface CommandPresetPayload {
  alias?: string | null
  args: string[]
  available: boolean
  base_preset_id?: string | null
  command: string
  display_name: string
  id: string
  is_alias?: boolean
}

const fromPayload = (preset: CommandPresetPayload): CommandPreset => ({
  alias: preset.alias ?? null,
  args: preset.args,
  available: preset.available,
  basePresetId: preset.base_preset_id ?? null,
  command: preset.command,
  displayName: preset.display_name,
  id: preset.id,
  isAlias: preset.is_alias === true,
})

export const listCommandPresets = async (): Promise<CommandPreset[]> => {
  const response = await apiFetch('/api/settings/command-presets')

  if (!response.ok) {
    throw new Error('Failed to load command presets')
  }

  return ((await response.json()) as CommandPresetPayload[]).map(fromPayload)
}

export const createCliAlias = async (input: CreateCliAliasInput): Promise<CommandPreset> => {
  const response = await apiFetch('/api/settings/cli-aliases', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      id: input.id,
      command: input.command,
      base_preset_id: input.basePresetId,
      ...(input.displayName !== undefined ? { display_name: input.displayName } : {}),
    }),
  })
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Failed to create CLI alias'))
  }
  return fromPayload((await response.json()) as CommandPresetPayload)
}

export const deleteCliAlias = async (aliasId: string): Promise<void> => {
  const response = await apiFetch(`/api/settings/cli-aliases/${encodeURIComponent(aliasId)}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Failed to delete CLI alias'))
  }
}
