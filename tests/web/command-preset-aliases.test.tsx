// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import {
  type CommandPreset,
  createCliAlias,
  deleteCliAlias,
  getAgentLaunchConfig,
  listCommandPresets,
} from '../../web/src/api.js'
import { CommandPresetAliases } from '../../web/src/settings/CommandPresetAliases.js'
import { SwitchAgentCliDialog } from '../../web/src/worker/SwitchAgentCliDialog.js'

vi.mock('../../web/src/api.js', () => ({
  createCliAlias: vi.fn(),
  deleteCliAlias: vi.fn(),
  getAgentLaunchConfig: vi.fn(),
  listCommandPresets: vi.fn(),
  switchAgentCli: vi.fn(),
}))

const listPresets = vi.mocked(listCommandPresets)
const createAlias = vi.mocked(createCliAlias)
const removeAlias = vi.mocked(deleteCliAlias)
const getLaunchConfig = vi.mocked(getAgentLaunchConfig)

const openAliases = async () => {
  const details = await screen.findByTestId('settings-cli-aliases')
  expect(details).not.toHaveAttribute('open')
  fireEvent.click(within(details).getByText('CLI aliases'))
  expect(details).toHaveAttribute('open')
  return details
}

const nativePreset = (id: string, displayName: string): CommandPreset => ({
  alias: null,
  args: [],
  available: true,
  basePresetId: null,
  command: id,
  displayName,
  id,
  isAlias: false,
})

const aliasPreset = (id: string, basePresetId: string, command: string): CommandPreset => ({
  ...nativePreset(basePresetId, basePresetId),
  id,
  displayName: id,
  alias: command,
  basePresetId,
  isAlias: true,
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('creates a named alias bound to a CLI while keeping native presets untouched', async () => {
  listPresets.mockResolvedValue([
    nativePreset('claude', 'Claude Code (CC)'),
    nativePreset('codex', 'Codex'),
  ])
  createAlias.mockResolvedValue(aliasPreset('recode-codex', 'codex', 'recode codex'))

  render(<CommandPresetAliases />)
  const details = await openAliases()
  await within(details).findByTestId('settings-cli-alias-base')
  fireEvent.change(within(details).getByTestId('settings-cli-alias-base'), {
    target: { value: 'codex' },
  })
  fireEvent.change(within(details).getByTestId('settings-cli-alias-name'), {
    target: { value: 'recode-codex' },
  })
  fireEvent.change(within(details).getByTestId('settings-cli-alias-command'), {
    target: { value: 'recode codex' },
  })
  fireEvent.click(within(details).getByRole('button', { name: 'Add' }))

  await waitFor(() =>
    expect(createAlias).toHaveBeenCalledWith({
      id: 'recode-codex',
      command: 'recode codex',
      basePresetId: 'codex',
    })
  )
  const row = await within(details).findByTestId('settings-cli-alias-row-recode-codex')
  expect(within(row).getByText('recode-codex')).toBeInTheDocument()
  expect(within(row).getByText('recode codex')).toBeInTheDocument()
  const logo = within(row).getByTestId('cli-agent-logo')
  expect(logo).toHaveAttribute('data-command-preset', 'codex')
  expect(logo).toHaveAttribute('data-alias', 'true')
  expect(within(details).getByText('1 configured')).toBeInTheDocument()
})

test('shows duplicate-name errors from the server', async () => {
  listPresets.mockResolvedValue([nativePreset('codex', 'Codex')])
  createAlias.mockRejectedValue(new Error('CLI or alias name already exists: codex'))

  render(<CommandPresetAliases />)
  const details = await openAliases()
  await within(details).findByTestId('settings-cli-alias-name')
  fireEvent.change(within(details).getByTestId('settings-cli-alias-name'), {
    target: { value: 'codex' },
  })
  fireEvent.change(within(details).getByTestId('settings-cli-alias-command'), {
    target: { value: 'recode codex' },
  })
  fireEvent.click(within(details).getByRole('button', { name: 'Add' }))

  expect(
    await within(details).findByText('CLI or alias name already exists: codex')
  ).toBeInTheDocument()
})

test('paginates saved aliases and deletes one without touching native CLIs', async () => {
  listPresets.mockResolvedValue([
    nativePreset('codex', 'Codex'),
    aliasPreset('alias-1', 'codex', 'one codex'),
    aliasPreset('alias-2', 'codex', 'two codex'),
    aliasPreset('alias-3', 'codex', 'three codex'),
    aliasPreset('alias-4', 'codex', 'four codex'),
  ])
  removeAlias.mockResolvedValue(undefined)

  render(<CommandPresetAliases />)
  const details = await openAliases()
  await within(details).findByTestId('settings-cli-alias-row-alias-1')
  expect(within(details).queryByTestId('settings-cli-alias-row-alias-4')).toBeNull()
  expect(within(details).getByText('1 / 2')).toBeInTheDocument()

  fireEvent.click(within(details).getByRole('button', { name: 'Next aliases' }))
  const row = await within(details).findByTestId('settings-cli-alias-row-alias-4')
  fireEvent.click(within(row).getByRole('button', { name: 'Delete alias alias-4' }))

  await waitFor(() => expect(removeAlias).toHaveBeenCalledWith('alias-4'))
  await waitFor(() =>
    expect(within(details).queryByTestId('settings-cli-alias-row-alias-4')).toBeNull()
  )
})

test('switch CLI dialog shows the resolved wrapper command and badges alias options', async () => {
  listPresets.mockResolvedValue([
    nativePreset('codex', 'Codex'),
    aliasPreset('recode-codex', 'codex', 'recode "corp wrapper" codex'),
  ])
  getLaunchConfig.mockResolvedValue({
    command: 'codex',
    args: ['--model', 'gpt-x'],
    command_preset_id: 'recode-codex',
  })

  render(
    <SwitchAgentCliDialog
      workspaceId="ws-1"
      agentId="agent-1"
      runId={null}
      onClose={() => {}}
      onSaved={() => {}}
      onStopped={() => {}}
      onStarted={() => {}}
    />
  )

  const dialog = await screen.findByTestId('switch-cli-dialog')
  expect(
    await within(dialog).findByText('["recode","corp wrapper","codex","--model","gpt-x"]')
  ).toBeInTheDocument()

  fireEvent.click(within(dialog).getByTestId('workspace-command-preset'))
  const nativeOption = within(dialog).getByTestId('workspace-command-preset-option-codex')
  const nativeLogo = within(nativeOption).getByTestId('cli-agent-logo')
  expect(nativeLogo).toHaveAttribute('data-command-preset', 'codex')
  expect(nativeLogo).not.toHaveAttribute('data-alias')

  const aliasOption = within(dialog).getByTestId('workspace-command-preset-option-recode-codex')
  const aliasLogo = within(aliasOption).getByTestId('cli-agent-logo')
  expect(aliasLogo).toHaveAttribute('data-command-preset', 'codex')
  expect(aliasLogo).toHaveAttribute('data-alias', 'true')
})
