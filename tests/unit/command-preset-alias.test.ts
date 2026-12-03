import { describe, expect, test } from 'vitest'

import {
  applyPresetAlias,
  getPresetProbeCommand,
  normalizeCommandAlias,
  parseCommandAlias,
} from '../../src/server/command-preset-alias.js'
import { BadRequestError } from '../../src/server/http-errors.js'

describe('command preset alias', () => {
  test('splits wrapper subcommand prefixes and keeps internal spaces', () => {
    expect(parseCommandAlias('recode codex')).toEqual({ command: 'recode', prefixArgs: ['codex'] })
    expect(parseCommandAlias('recode codex --backend kth')).toEqual({
      command: 'recode',
      prefixArgs: ['codex', '--backend', 'kth'],
    })
  })

  test('supports a single executable alias', () => {
    expect(parseCommandAlias('mycodex')).toEqual({ command: 'mycodex', prefixArgs: [] })
  })

  test('respects quoted paths and preserves Windows path separators', () => {
    expect(parseCommandAlias('"C:\\Program Files\\recode.exe" codex')).toEqual({
      command: 'C:\\Program Files\\recode.exe',
      prefixArgs: ['codex'],
    })
    expect(parseCommandAlias('C:\\Users\\me\\mycodex.cmd')).toEqual({
      command: 'C:\\Users\\me\\mycodex.cmd',
      prefixArgs: [],
    })
    expect(parseCommandAlias(`'my wrapper' claude --name "two words"`)).toEqual({
      command: 'my wrapper',
      prefixArgs: ['claude', '--name', 'two words'],
    })
  })

  test('puts alias prefix ahead of preset yolo and resume args while preserving CLI brand', () => {
    const resolved = applyPresetAlias(
      {
        command: 'codex',
        args: ['--dangerously-bypass-approvals-and-sandbox', 'resume', 'session-1'],
        commandPresetId: 'codex',
        resumedSessionId: 'session-1',
      },
      { alias: 'recode codex', command: 'codex' }
    )
    expect(resolved).toMatchObject({
      command: 'recode',
      args: ['codex', '--dangerously-bypass-approvals-and-sandbox', 'resume', 'session-1'],
      commandPresetId: 'codex',
      interactiveCommand: 'codex',
      resumedSessionId: 'session-1',
    })
  })

  test('does not rewrite an explicitly customized executable', () => {
    const custom = { command: '/opt/custom/codex', args: [], commandPresetId: 'codex' }
    expect(applyPresetAlias(custom, { alias: 'recode codex', command: 'codex' })).toBe(custom)
  })

  test('probes the alias executable rather than the wrapped subcommand', () => {
    expect(getPresetProbeCommand({ alias: 'recode codex', command: 'codex' })).toBe('recode')
    expect(getPresetProbeCommand({ alias: null, command: 'codex' })).toBe('codex')
  })

  test('normalizes blank aliases to null and rejects malformed input', () => {
    expect(normalizeCommandAlias('   ')).toBeNull()
    expect(normalizeCommandAlias('  recode agy  ')).toBe('recode agy')
    expect(() => normalizeCommandAlias('recode\ncodex')).toThrow(BadRequestError)
    expect(() => parseCommandAlias('recode "codex')).toThrow(BadRequestError)
    expect(() => parseCommandAlias('"C:\\unterminated\\"')).toThrow(BadRequestError)
  })
})
