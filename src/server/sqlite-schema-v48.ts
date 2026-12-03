import type { Database } from './sqlite.js'

/** Named CLI aliases bound to a base preset; native presets remain unchanged. */
export const applySchemaVersion48 = (db: Database) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cli_aliases (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      command TEXT NOT NULL,
      base_preset_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cli_aliases_base ON cli_aliases(base_preset_id);
  `)
}
