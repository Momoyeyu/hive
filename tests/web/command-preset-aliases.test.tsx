// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { type CommandPreset, listCommandPresets, setCommandPresetAlias } from '../../web/src/api.js'
import { CommandPresetAliases } from '../../web/src/settings/CommandPresetAliases.js'

vi.mock('../../web/src/api.js', () => ({
  listCommandPresets: vi.fn(),
  setCommandPresetAlias: vi.fn(),
}))

const listPresets = vi.mocked(listCommandPresets)
const saveAlias = vi.mocked(setCommandPresetAlias)

const openAliases = async () => {
  const details = await screen.findByTestId('settings-cli-aliases')
  expect(details).not.toHaveAttribute('open')
  fireEvent.click(within(details).getByText('CLI aliases'))
  expect(details).toHaveAttribute('open')
  return details
}

const preset = (id: string, displayName: string, alias: string | null = null): CommandPreset => ({
  alias,
  args: [],
  available: true,
  command: id,
  displayName,
  id,
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('edits a preset alias with spaces on blur, saves it, and updates the configured badge', async () => {
  listPresets.mockResolvedValue([preset('codex', 'Codex')])
  saveAlias.mockResolvedValue(preset('codex', 'Codex', 'recode codex'))

  render(<CommandPresetAliases />)
  const details = await openAliases()
  const input = within(details).getByTestId('settings-cli-alias-codex')
  fireEvent.change(input, { target: { value: '  recode codex  ' } })
  fireEvent.blur(input)

  await waitFor(() => expect(saveAlias).toHaveBeenCalledWith('codex', 'recode codex'))
  expect(await within(details).findByText('Saved')).toBeInTheDocument()
  expect(input).toHaveValue('recode codex')
  expect(within(details).getAllByText('1 configured').length).toBeGreaterThan(0)
})

test('clearing an alias sends null and skips unchanged blur', async () => {
  listPresets.mockResolvedValue([preset('agy', 'Antigravity CLI', 'recode agy')])
  saveAlias.mockResolvedValue(preset('agy', 'Antigravity CLI', null))

  render(<CommandPresetAliases />)
  const details = await openAliases()
  const input = within(details).getByTestId('settings-cli-alias-agy')
  fireEvent.blur(input)
  expect(saveAlias).not.toHaveBeenCalled()

  fireEvent.change(input, { target: { value: '' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(saveAlias).toHaveBeenCalledWith('agy', null))
  expect(saveAlias).toHaveBeenCalledTimes(1)
})

test('paginates presets four per page so the expanded card stays compact', async () => {
  listPresets.mockResolvedValue([
    preset('claude', 'Claude Code (CC)'),
    preset('codex', 'Codex'),
    preset('opencode', 'OpenCode'),
    preset('gemini', 'Gemini'),
    preset('hermes', 'Hermes'),
    preset('qwen', 'Qwen Code'),
    preset('pi', 'Pi'),
    preset('agy', 'Antigravity CLI'),
    preset('kimi', 'Kimi Code'),
  ])

  render(<CommandPresetAliases />)
  const details = await openAliases()
  await within(details).findByTestId('settings-cli-alias-claude')
  expect(within(details).queryByTestId('settings-cli-alias-hermes')).toBeNull()
  expect(within(details).getByText('1 / 3')).toBeInTheDocument()
  expect(within(details).getByRole('button', { name: 'Previous CLIs' })).toBeDisabled()

  fireEvent.click(within(details).getByRole('button', { name: 'Next CLIs' }))
  expect(await within(details).findByTestId('settings-cli-alias-hermes')).toBeInTheDocument()
  expect(within(details).queryByTestId('settings-cli-alias-claude')).toBeNull()
  expect(within(details).getByText('2 / 3')).toBeInTheDocument()

  fireEvent.click(within(details).getByRole('button', { name: 'Next CLIs' }))
  expect(await within(details).findByTestId('settings-cli-alias-kimi')).toBeInTheDocument()
  expect(within(details).getByRole('button', { name: 'Next CLIs' })).toBeDisabled()
})

test('surfaces a warning when the saved alias executable is missing from PATH', async () => {
  listPresets.mockResolvedValue([preset('claude', 'Claude Code (CC)')])
  saveAlias.mockResolvedValue({
    ...preset('claude', 'Claude Code (CC)', 'missing-wrapper claude'),
    available: false,
  })

  render(<CommandPresetAliases />)
  const details = await openAliases()
  const input = within(details).getByTestId('settings-cli-alias-claude')
  fireEvent.change(input, { target: { value: 'missing-wrapper claude' } })
  fireEvent.blur(input)

  expect(await within(details).findByText('alias command not found on PATH')).toBeInTheDocument()
})
