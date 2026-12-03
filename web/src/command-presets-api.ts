import { apiFetch, readErrorMessage } from './api.js'
export interface CommandPreset {
  alias?: string | null
  args: string[]
  available: boolean
  command: string
  displayName: string
  id: string
}

interface CommandPresetPayload {
  alias?: string | null
  args: string[]
  available: boolean
  command: string
  display_name: string
  id: string
}

const fromPayload = (preset: CommandPresetPayload): CommandPreset => ({
  alias: preset.alias ?? null,
  args: preset.args,
  available: preset.available,
  command: preset.command,
  displayName: preset.display_name,
  id: preset.id,
})

export const listCommandPresets = async (): Promise<CommandPreset[]> => {
  const response = await apiFetch('/api/settings/command-presets')

  if (!response.ok) {
    throw new Error('Failed to load command presets')
  }

  return ((await response.json()) as CommandPresetPayload[]).map(fromPayload)
}

export const setCommandPresetAlias = async (
  presetId: string,
  alias: string | null
): Promise<CommandPreset> => {
  const response = await apiFetch(
    `/api/settings/command-presets/${encodeURIComponent(presetId)}/alias`,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ alias }),
    }
  )
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Failed to save CLI alias'))
  }
  return fromPayload((await response.json()) as CommandPresetPayload)
}
