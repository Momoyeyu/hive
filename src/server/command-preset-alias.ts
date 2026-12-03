import type { AgentLaunchConfigInput } from './agent-run-store.js'
import type { CommandPresetRecord } from './command-preset-store.js'
import { BadRequestError } from './http-errors.js'

type AliasPreset = Pick<CommandPresetRecord, 'command'> &
  Partial<Pick<CommandPresetRecord, 'alias'>>

export interface ParsedCommandAlias {
  command: string
  prefixArgs: string[]
}

export const normalizeCommandAlias = (value: unknown): string | null => {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new BadRequestError('alias must be a string or null')
  if (/[\0\r\n]/u.test(value))
    throw new BadRequestError('alias cannot contain NUL or newline characters')
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export const parseCommandAlias = (alias: string): ParsedCommandAlias => {
  if (/[\0\r\n]/u.test(alias))
    throw new BadRequestError('alias cannot contain NUL or newline characters')
  const tokens: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  let started = false

  for (let index = 0; index < alias.length; index += 1) {
    const char = alias[index] as string
    const next = alias[index + 1]
    if (quote === "'") {
      if (char === "'") quote = null
      else current += char
      continue
    }
    if (char === '\\' && next !== undefined) {
      // Preserve Windows path separators and UNC prefixes; only escape quotes
      // and (outside quotes) whitespace.
      if (next === '"' || next === "'" || (!quote && /\s/u.test(next))) {
        current += next
        index += 1
        started = true
        continue
      }
      current += char
      started = true
      continue
    }
    if (quote) {
      if (char === quote) quote = null
      else current += char
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      started = true
      continue
    }
    if (/\s/u.test(char)) {
      if (started) {
        tokens.push(current)
        current = ''
        started = false
      }
      continue
    }
    current += char
    started = true
  }

  if (quote) throw new BadRequestError('alias has an unterminated quote')
  if (started) tokens.push(current)
  const [command, ...prefixArgs] = tokens
  if (!command) throw new BadRequestError('alias must not be empty')
  return { command, prefixArgs }
}

export const getPresetProbeCommand = (preset: AliasPreset): string =>
  preset.alias ? parseCommandAlias(preset.alias).command : preset.command

/**
 * Wrap a resolved preset launch after native yolo/resume args are built so
 * wrapper subcommands stay ahead of flags (`recode codex --flag …`).
 */
export const applyPresetAlias = (
  config: AgentLaunchConfigInput,
  preset: AliasPreset | undefined
): AgentLaunchConfigInput => {
  if (!preset?.alias || config.command !== preset.command) return config
  const parsed = parseCommandAlias(preset.alias)
  if (parsed.command === config.command && parsed.prefixArgs.length === 0) return config
  return {
    ...config,
    command: parsed.command,
    args: [...parsed.prefixArgs, ...(config.args ?? [])],
    interactiveCommand: config.interactiveCommand ?? preset.command,
  }
}
