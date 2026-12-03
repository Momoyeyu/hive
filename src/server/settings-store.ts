import { type AppStateRecord, type AppStateValue, createAppStateStore } from './app-state-store.js'
import {
  type CliAliasInput,
  type CliAliasRecord,
  type CliAliasUpdateInput,
  createCliAliasStore,
} from './cli-alias-store.js'
import {
  type CommandPresetInput,
  type CommandPresetRecord,
  createCommandPresetStore,
} from './command-preset-store.js'
import {
  createRoleTemplateStore,
  type RoleTemplateInput,
  type RoleTemplateRecord,
} from './role-template-store.js'
import type { Database } from './sqlite.js'

export interface SettingsStore {
  createCliAlias: (input: CliAliasInput) => CliAliasRecord
  createCommandPreset: (input: CommandPresetInput) => CommandPresetRecord
  createRoleTemplate: (input: RoleTemplateInput) => RoleTemplateRecord
  deleteCliAlias: (id: string) => void
  deleteCommandPreset: (id: string) => void
  deleteRoleTemplate: (id: string) => void
  /** TIER 2 #4 — workflow runner uses this to resolve a non-built-in
   *  agentType against the user's curated role library. */
  findRoleTemplateByName: (name: string) => RoleTemplateRecord | undefined
  getAppState: (key: string) => AppStateRecord | undefined
  getCommandPreset: (id: string) => CommandPresetRecord | undefined
  listCliAliases: () => CliAliasRecord[]
  listCommandPresets: () => CommandPresetRecord[]
  listRoleTemplates: () => RoleTemplateRecord[]
  setAppState: (key: string, value: AppStateValue) => void
  updateCliAlias: (id: string, input: CliAliasUpdateInput) => CliAliasRecord
  updateCommandPreset: (id: string, input: CommandPresetInput) => CommandPresetRecord
  updateRoleTemplate: (id: string, input: RoleTemplateInput) => RoleTemplateRecord
}

export type {
  AppStateRecord,
  AppStateValue,
  CliAliasInput,
  CliAliasRecord,
  CliAliasUpdateInput,
  CommandPresetInput,
  CommandPresetRecord,
  RoleTemplateInput,
  RoleTemplateRecord,
}

export const createSettingsStore = (db: Database): SettingsStore => {
  const appStateStore = createAppStateStore(db)
  const commandPresetStore = createCommandPresetStore(db)
  const cliAliasStore = createCliAliasStore(db)
  const roleTemplateStore = createRoleTemplateStore(db)

  const projectAlias = (
    alias: CliAliasRecord,
    base: CommandPresetRecord | undefined
  ): CommandPresetRecord | undefined =>
    base
      ? {
          ...base,
          id: alias.id,
          displayName: alias.displayName,
          alias: alias.command,
          basePresetId: base.id,
          isBuiltin: false,
          isAlias: true,
        }
      : undefined

  const getCommandPreset = (id: string) => {
    const preset = commandPresetStore.get(id)
    if (preset) return preset
    const alias = cliAliasStore.get(id)
    return alias ? projectAlias(alias, commandPresetStore.get(alias.basePresetId)) : undefined
  }

  const listCommandPresets = () => {
    const bases = commandPresetStore.list()
    const byId = new Map(bases.map((preset) => [preset.id, preset]))
    const aliases = cliAliasStore.list().flatMap((alias) => {
      const projected = projectAlias(alias, byId.get(alias.basePresetId))
      return projected ? [projected] : []
    })
    return [...bases, ...aliases]
  }

  return {
    createCliAlias: cliAliasStore.create,
    createCommandPreset: commandPresetStore.create,
    createRoleTemplate: roleTemplateStore.create,
    deleteCliAlias: cliAliasStore.remove,
    deleteCommandPreset: commandPresetStore.remove,
    deleteRoleTemplate: roleTemplateStore.remove,
    findRoleTemplateByName: roleTemplateStore.findByName,
    getAppState: appStateStore.get,
    getCommandPreset,
    listCliAliases: cliAliasStore.list,
    listCommandPresets,
    listRoleTemplates: roleTemplateStore.list,
    setAppState: appStateStore.set,
    updateCliAlias: cliAliasStore.update,
    updateCommandPreset: commandPresetStore.update,
    updateRoleTemplate: roleTemplateStore.update,
  }
}
