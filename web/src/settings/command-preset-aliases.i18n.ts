export const commandPresetAliasMessages = {
  en: {
    'settings.aliases.description':
      'Optional launch command per preset (e.g. recode codex or mycodex). Keeps native flags and session resume.',
    'settings.aliases.label': 'CLI aliases',
    'settings.aliases.notFound': 'alias command not found on PATH',
    'settings.aliases.placeholder': 'e.g. recode {command}',
  },
  zh: {
    'settings.aliases.description':
      '为每个 CLI 设置可选的启动命令（例如 recode codex 或 mycodex），保留原生参数与会话恢复。',
    'settings.aliases.label': 'CLI 别名',
    'settings.aliases.notFound': 'alias 命令不在 PATH 中',
    'settings.aliases.placeholder': '例如 recode {command}',
  },
} as const

export type CommandPresetAliasMessageKey = keyof (typeof commandPresetAliasMessages)['en']
