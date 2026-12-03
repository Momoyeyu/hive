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

test('v47 database upgrades to v48 with nullable preset alias and preserves data on reopen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hive-v48-'))
  const path = join(dir, 'runtime.sqlite')
  try {
    let db = new Database(path)
    initializeRuntimeDatabase(db)
    db.exec(`
      DELETE FROM schema_version WHERE version = 48;
      ALTER TABLE command_presets DROP COLUMN alias;
      INSERT INTO workspaces (id, name, path, created_at) VALUES ('ws', 'WS', '/tmp/ws-v48', 1);
    `)
    db.close()

    db = new Database(path)
    initializeRuntimeDatabase(db)
    expect(db.prepare('SELECT MAX(version) AS version FROM schema_version').get()).toEqual({
      version: CURRENT_SCHEMA_VERSION,
    })
    const settings = createSettingsStore(db)
    expect(settings.getCommandPreset('codex')?.alias).toBeNull()
    const updated = settings.setCommandPresetAlias('codex', 'recode codex')
    expect(updated.alias).toBe('recode codex')
    expect(updated.resumeArgsTemplate).toBe('resume {session_id}')
    expect(settings.listCommandPresets().find((preset) => preset.id === 'codex')?.alias).toBe(
      'recode codex'
    )
    expect(() =>
      settings.updateCommandPreset('codex', {
        ...updated,
        command: 'other',
      })
    ).toThrowError(expect.objectContaining({ statusCode: 409 }))
    db.close()

    db = new Database(path)
    initializeRuntimeDatabase(db)
    expect(createSettingsStore(db).getCommandPreset('codex')?.alias).toBe('recode codex')
    expect(db.prepare('SELECT name FROM workspaces WHERE id = ?').get('ws')).toEqual({
      name: 'WS',
    })
    db.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
