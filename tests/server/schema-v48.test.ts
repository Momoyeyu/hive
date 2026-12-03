import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'

import { createSettingsStore } from '../../src/server/settings-store.js'
import Database from '../../src/server/sqlite.js'
import {
  CURRENT_SCHEMA_VERSION,
  initializeRuntimeDatabase,
} from '../../src/server/sqlite-schema.js'

test('v47 database upgrades to v48 with multiple named CLI aliases while keeping native presets intact', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hive-v48-'))
  const path = join(dir, 'runtime.sqlite')
  try {
    let db = new Database(path)
    initializeRuntimeDatabase(db)
    db.exec(`
      DELETE FROM schema_version WHERE version = 48;
      DROP TABLE IF EXISTS cli_aliases;
      INSERT INTO workspaces (id, name, path, created_at) VALUES ('ws', 'WS', '/tmp/ws-v48', 1);
    `)
    db.close()

    db = new Database(path)
    initializeRuntimeDatabase(db)
    expect(db.prepare('SELECT MAX(version) AS version FROM schema_version').get()).toEqual({
      version: CURRENT_SCHEMA_VERSION,
    })
    const settings = createSettingsStore(db)
    settings.createCliAlias({
      id: 'recode-codex',
      command: 'recode codex',
      basePresetId: 'codex',
    })
    settings.createCliAlias({
      id: 'mycodex',
      command: 'mycodex',
      basePresetId: 'codex',
    })

    expect(settings.getCommandPreset('codex')).toMatchObject({
      id: 'codex',
      alias: null,
      basePresetId: null,
      isBuiltin: true,
    })
    expect(settings.getCommandPreset('recode-codex')).toMatchObject({
      id: 'recode-codex',
      command: 'codex',
      alias: 'recode codex',
      basePresetId: 'codex',
      isAlias: true,
      resumeArgsTemplate: 'resume {session_id}',
    })
    expect(() =>
      settings.createCliAlias({ id: 'Codex', command: 'recode codex', basePresetId: 'codex' })
    ).toThrowError(expect.objectContaining({ statusCode: 409 }))
    expect(() =>
      settings.createCliAlias({
        id: 'RECODE-CODEX',
        command: 'other codex',
        basePresetId: 'codex',
      })
    ).toThrowError(expect.objectContaining({ statusCode: 409 }))
    expect(() =>
      settings.createCliAlias({ id: 'bad', command: 'recode codex', basePresetId: 'missing' })
    ).toThrowError(expect.objectContaining({ statusCode: 400 }))
    db.close()

    db = new Database(path)
    initializeRuntimeDatabase(db)
    const reopened = createSettingsStore(db)
    expect(reopened.listCommandPresets().map((preset) => preset.id)).toEqual(
      expect.arrayContaining(['codex', 'recode-codex', 'mycodex'])
    )
    expect(db.prepare('SELECT name FROM workspaces WHERE id = ?').get('ws')).toEqual({
      name: 'WS',
    })
    db.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
