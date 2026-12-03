export const commandPresetAliasMessages = {
  en: {
    'settings.aliases.add': 'Add',
    'settings.aliases.baseCli': 'Base CLI',
    'settings.aliases.commandPlaceholder': 'Launch command, e.g. recode {command}',
    'settings.aliases.configured': '{count} configured',
    'settings.aliases.deleteAria': 'Delete alias {name}',
    'settings.aliases.description':
      'Named launch wrappers for a CLI. Both the original CLI and its aliases stay available.',
    'settings.aliases.empty': 'No aliases yet.',
    'settings.aliases.label': 'CLI aliases',
    'settings.aliases.nameLabel': 'Alias name',
    'settings.aliases.namePlaceholder': 'Alias name, e.g. recode-{command}',
    'settings.aliases.nextPage': 'Next aliases',
    'settings.aliases.notFound': 'alias command not found on PATH',
    'settings.aliases.prevPage': 'Previous aliases',
  },
  zh: {
    'settings.aliases.add': '添加',
    'settings.aliases.baseCli': '绑定 CLI',
    'settings.aliases.commandPlaceholder': '启动命令，例如 recode {command}',
    'settings.aliases.configured': '已配置 {count} 条',
    'settings.aliases.deleteAria': '删除别名 {name}',
    'settings.aliases.description': '为 CLI 添加命名的启动包装；原生 CLI 与各别名可同时选用。',
    'settings.aliases.empty': '暂未配置别名',
    'settings.aliases.label': 'CLI 别名',
    'settings.aliases.nameLabel': '别名名称',
    'settings.aliases.namePlaceholder': '别名名称，例如 recode-{command}',
    'settings.aliases.nextPage': '下一页',
    'settings.aliases.notFound': 'alias 命令不在 PATH 中',
    'settings.aliases.prevPage': '上一页',
  },
} as const

export type CommandPresetAliasMessageKey = keyof (typeof commandPresetAliasMessages)['en']
