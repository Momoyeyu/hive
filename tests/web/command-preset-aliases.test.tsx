// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { listCommandPresets, setCommandPresetAlias } from '../../web/src/api.js'
import { CommandPresetAliases } from '../../web/src/settings/CommandPresetAliases.js'

vi.mock('../../web/src/api.js', () => ({
  listCommandPresets: vi.fn(),
  setCommandPresetAlias: vi.fn(),
}))

const listPresets = vi.mocked(listCommandPresets)
const saveAlias = vi.mocked(setCommandPresetAlias)

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('edits a preset alias with spaces on blur and saves it', async () => {
  listPresets.mockResolvedValue([
    {
      args: [],
      available: false,
      command: 'codex',
      displayName: 'Codex',
      id: 'codex',
      alias: null,
    },
  ])
  saveAlias.mockResolvedValue({
    args: [],
    available: true,
    command: 'codex',
    displayName: 'Codex',
    id: 'codex',
    alias: 'recode codex',
  })

  render(<CommandPresetAliases />)
  const input = await screen.findByTestId('settings-cli-alias-codex')
  fireEvent.change(input, { target: { value: '  recode codex  ' } })
  fireEvent.blur(input)

  await waitFor(() => expect(saveAlias).toHaveBeenCalledWith('codex', 'recode codex'))
  expect(await screen.findByText('Saved')).toBeInTheDocument()
  expect(input).toHaveValue('recode codex')
})

test('clearing an alias sends null and skips unchanged blur', async () => {
  listPresets.mockResolvedValue([
    {
      args: [],
      available: true,
      command: 'agy',
      displayName: 'Antigravity CLI',
      id: 'agy',
      alias: 'recode agy',
    },
  ])
  saveAlias.mockResolvedValue({
    args: [],
    available: false,
    command: 'agy',
    displayName: 'Antigravity CLI',
    id: 'agy',
    alias: null,
  })

  render(<CommandPresetAliases />)
  const input = await screen.findByTestId('settings-cli-alias-agy')
  fireEvent.blur(input)
  expect(saveAlias).not.toHaveBeenCalled()

  fireEvent.change(input, { target: { value: '' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(saveAlias).toHaveBeenCalledWith('agy', null))
  expect(saveAlias).toHaveBeenCalledTimes(1)
})

test('surfaces a warning when the saved alias executable is missing from PATH', async () => {
  listPresets.mockResolvedValue([
    {
      args: [],
      available: true,
      command: 'claude',
      displayName: 'Claude Code (CC)',
      id: 'claude',
      alias: null,
    },
  ])
  saveAlias.mockResolvedValue({
    args: [],
    available: false,
    command: 'claude',
    displayName: 'Claude Code (CC)',
    id: 'claude',
    alias: 'missing-wrapper claude',
  })

  render(<CommandPresetAliases />)
  const input = await screen.findByTestId('settings-cli-alias-claude')
  fireEvent.change(input, { target: { value: 'missing-wrapper claude' } })
  fireEvent.blur(input)

  expect(await screen.findByText('alias command not found on PATH')).toBeInTheDocument()
})
