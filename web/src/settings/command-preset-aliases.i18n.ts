export const commandPresetAliasMessages = {
  en: {
    'settings.aliases.configured': '{count} configured',
    'settings.aliases.description':
      'Optional launch prefix per CLI (e.g. recode codex). Leave empty to use the default command.',
    'settings.aliases.label': 'CLI aliases',
    'settings.aliases.nextPage': 'Next CLIs',
    'settings.aliases.notFound': 'alias command not found on PATH',
    'settings.aliases.prevPage': 'Previous CLIs',
  },
  zh: {
    'settings.aliases.configured': '已配置 {count} 个',
    'settings.aliases.description':
      '为单个 CLI 设置启动命令前缀（例如 recode codex），留空则使用默认命令。',
    'settings.aliases.label': 'CLI 别名',
    'settings.aliases.nextPage': '下一页',
    'settings.aliases.notFound': 'alias 命令不在 PATH 中',
    'settings.aliases.prevPage': '上一页',
  },
} as const

export type CommandPresetAliasMessageKey = keyof (typeof commandPresetAliasMessages)['en']
