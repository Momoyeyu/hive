import { parseCommandAlias } from './command-preset-alias.js'
import { BadRequestError, ConflictError } from './http-errors.js'
import type { Database } from './sqlite.js'

export interface CliAliasRecord {
  id: string
  displayName: string
  command: string
  basePresetId: string
  createdAt: number
  updatedAt: number
}

export interface CliAliasInput {
  id: string
  displayName?: string | null
  command: string
  basePresetId: string
}

export interface CliAliasUpdateInput {
  displayName?: string | null
  command: string
  basePresetId: string
}

const ALIAS_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u

interface CliAliasRow {
  id: string
  display_name: string
  command: string
  base_preset_id: string
  created_at: number
  updated_at: number
}

const toRecord = (row: CliAliasRow): CliAliasRecord => ({
  id: row.id,
  displayName: row.display_name,
  command: row.command,
  basePresetId: row.base_preset_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

export const createCliAliasStore = (db: Database) => {
  const get = (id: string): CliAliasRecord | undefined => {
    const row = db.prepare('SELECT * FROM cli_aliases WHERE id = ?').get(id) as
      | CliAliasRow
      | undefined
    return row ? toRecord(row) : undefined
  }

  const list = (): CliAliasRecord[] =>
    (
      db.prepare('SELECT * FROM cli_aliases ORDER BY created_at ASC, id ASC').all() as CliAliasRow[]
    ).map(toRecord)

  const assertBasePreset = (basePresetId: unknown): string => {
    if (typeof basePresetId !== 'string' || !basePresetId.trim())
      throw new BadRequestError('base_preset_id is required')
    const id = basePresetId.trim()
    const base = db.prepare('SELECT 1 FROM command_presets WHERE id = ?').get(id)
    if (!base) throw new BadRequestError(`Unknown base CLI preset: ${id}`)
    return id
  }

  const normalizeFields = (
    input: { command: unknown; basePresetId: unknown; displayName?: unknown },
    fallbackName: string
  ) => {
    const basePresetId = assertBasePreset(input.basePresetId)
    if (typeof input.command !== 'string' || !input.command.trim())
      throw new BadRequestError('command is required')
    const command = input.command.trim()
    parseCommandAlias(command)
    if (
      input.displayName !== undefined &&
      input.displayName !== null &&
      typeof input.displayName !== 'string'
    )
      throw new BadRequestError('display_name must be a string')
    const displayName =
      ((input.displayName as string | null | undefined) ?? '').trim() || fallbackName
    if (/[\0\r\n]/u.test(displayName))
      throw new BadRequestError('display_name cannot contain NUL or newlines')
    return { basePresetId, command, displayName }
  }

  const create = (input: CliAliasInput): CliAliasRecord => {
    if (typeof input.id !== 'string' || !ALIAS_ID_PATTERN.test(input.id.trim()))
      throw new BadRequestError(
        'Alias name must start with a letter or digit and contain only letters, digits, hyphens, or underscores'
      )
    const id = input.id.trim()
    const collision = db
      .prepare(
        `SELECT 1 FROM command_presets WHERE LOWER(id) = LOWER(?)
         UNION ALL SELECT 1 FROM cli_aliases WHERE LOWER(id) = LOWER(?) LIMIT 1`
      )
      .get(id, id)
    if (collision) throw new ConflictError(`CLI or alias name already exists: ${id}`)
    const fields = normalizeFields(input, id)
    const now = Date.now()
    db.prepare(
      `INSERT INTO cli_aliases (id, display_name, command, base_preset_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, fields.displayName, fields.command, fields.basePresetId, now, now)
    return { id, ...fields, createdAt: now, updatedAt: now }
  }

  const update = (id: string, input: CliAliasUpdateInput): CliAliasRecord => {
    const current = get(id)
    if (!current) throw new BadRequestError(`CLI alias not found: ${id}`)
    const fields = normalizeFields(input, current.id)
    const now = Date.now()
    db.prepare(
      `UPDATE cli_aliases SET display_name = ?, command = ?, base_preset_id = ?, updated_at = ?
       WHERE id = ?`
    ).run(fields.displayName, fields.command, fields.basePresetId, now, id)
    return { ...current, ...fields, updatedAt: now }
  }

  const remove = (id: string): void => {
    if (db.prepare('DELETE FROM cli_aliases WHERE id = ?').run(id).changes === 0)
      throw new BadRequestError(`CLI alias not found: ${id}`)
  }

  return { create, get, list, remove, update }
}
