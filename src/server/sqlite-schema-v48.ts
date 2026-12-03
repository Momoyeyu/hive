import type { Database } from './sqlite.js'

/** Optional launch alias per CLI preset while keeping native preset metadata read-only. */
export const applySchemaVersion48 = (db: Database) => {
  const hasCommandPresets = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'command_presets'")
    .get()
  if (!hasCommandPresets) return
  const columns = db.prepare('PRAGMA table_info(command_presets)').all() as Array<{ name: string }>
  if (!columns.some((column) => column.name === 'alias')) {
    db.exec('ALTER TABLE command_presets ADD COLUMN alias TEXT')
  }
}
