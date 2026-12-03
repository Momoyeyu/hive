import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'

import { runHiveCommand } from '../../src/cli/hive.js'
import { removeTestPath } from '../helpers/fs-cleanup.js'
import { getUiCookie } from '../helpers/ui-session.js'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test('native CLI and multiple named aliases coexist and launch real PTYs independently', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hive-cli-alias-'))
  const workspacePath = join(root, 'workspace')
  const binDir = join(root, 'bin')
  const argvLog = join(root, 'argv.jsonl')
  mkdirSync(workspacePath)
  mkdirSync(binDir)
  writeFileSync(argvLog, '')

  const writeExecutable = (name: string) => {
    const scriptPath = join(root, `receiver-${name}.cjs`)
    writeFileSync(
      scriptPath,
      `const { appendFileSync } = require('node:fs')
appendFileSync(${JSON.stringify(argvLog)}, JSON.stringify({
  executable: ${JSON.stringify(name)},
  agentId: process.env.HIVE_AGENT_ID,
  args: process.argv.slice(2),
}) + '\\n')
process.stdout.write('❯\\r\\n')
if (process.stdin.isTTY) process.stdin.setRawMode(true)
let pending = ''
process.stdin.on('data', chunk => {
  pending += chunk.toString('utf8')
  const end = pending.indexOf('\\x1b[201~')
  if (end !== -1) {
    pending = pending.slice(end + 6)
    process.stdout.write('\\r\\n[Pasted text #1 +1 lines]\\r\\n❯\\r\\n')
  }
})
process.stdin.resume()
`
    )
    const file = join(binDir, process.platform === 'win32' ? `${name}.cmd` : name)
    writeFileSync(
      file,
      process.platform === 'win32'
        ? `@echo off\r\n"${process.execPath}" "${scriptPath}" %*\r\n`
        : `#!/bin/sh\nexec "${process.execPath}" "${scriptPath}" "$@"\n`
    )
    if (process.platform !== 'win32') chmodSync(file, 0o755)
  }
  for (const name of ['codex', 'recode', 'mycodex']) writeExecutable(name)

  const systemBin =
    process.platform === 'win32'
      ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
      : '/usr/bin:/bin'
  vi.stubEnv('PATH', `${binDir}${delimiter}${dirname(process.execPath)}${delimiter}${systemBin}`)
  vi.stubEnv('HIVE_DATA_DIR', join(root, 'data'))
  vi.stubEnv('HOME', root)
  vi.stubEnv('USERPROFILE', root)
  vi.stubEnv('CODEX_HOME', join(root, '.codex'))

  const hive = await runHiveCommand(['--port', '0', '--no-open'])
  const base = `http://127.0.0.1:${hive.port}`
  const entries = () =>
    readFileSync(argvLog, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { agentId: string; args: string[]; executable: string })

  try {
    const headers = { 'content-type': 'application/json', cookie: await getUiCookie(base) }
    for (const [id, command] of [
      ['recode-codex', 'recode codex'],
      ['mycodex-alias', 'mycodex'],
    ]) {
      const created = await fetch(`${base}/api/settings/cli-aliases`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id, command, base_preset_id: 'codex' }),
      })
      expect(created.status).toBe(201)
      await expect(created.json()).resolves.toMatchObject({
        id,
        command: 'codex',
        alias: command,
        base_preset_id: 'codex',
        is_alias: true,
        available: true,
      })
    }

    const duplicate = await fetch(`${base}/api/settings/cli-aliases`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: 'Codex', command: 'recode codex', base_preset_id: 'codex' }),
    })
    expect(duplicate.status).toBe(409)

    const presets = (await (
      await fetch(`${base}/api/settings/command-presets`, { headers })
    ).json()) as Array<{ id: string; is_alias: boolean }>
    expect(
      presets.filter((preset) => ['codex', 'recode-codex', 'mycodex-alias'].includes(preset.id))
    ).toEqual([
      expect.objectContaining({ id: 'codex', is_alias: false }),
      expect.objectContaining({ id: 'recode-codex', is_alias: true }),
      expect.objectContaining({ id: 'mycodex-alias', is_alias: true }),
    ])

    // Orchestrator uses the ORIGINAL native codex preset.
    const created = await fetch(`${base}/api/workspaces`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        path: workspacePath,
        name: 'Alias E2E',
        autostart_orchestrator: true,
        command_preset_id: 'codex',
      }),
    })
    expect(created.status).toBe(201)
    const workspace = (await created.json()) as { id: string }
    const orchestratorId = `${workspace.id}:orchestrator`

    // Worker uses the named alias bound to codex.
    const workerResponse = await fetch(`${base}/api/workspaces/${workspace.id}/workers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Coder',
        role: 'coder',
        command_preset_id: 'recode-codex',
        autostart: true,
      }),
    })
    expect(workerResponse.status).toBe(201)
    const worker = (await workerResponse.json()) as {
      id: string
      command_preset_id: string
      base_preset_id: string
    }
    expect(worker).toMatchObject({ command_preset_id: 'recode-codex', base_preset_id: 'codex' })

    const token = hive.store.peekAgentToken(orchestratorId)
    const spawnResponse = await fetch(`${base}/api/team/spawn`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        project_id: workspace.id,
        from_agent_id: orchestratorId,
        token,
        role: 'reviewer',
        name: 'Reviewer',
        cli: 'mycodex-alias',
      }),
    })
    expect(spawnResponse.status).toBe(201)
    const spawned = (await spawnResponse.json()) as { worker_id: string }
    const sendResponse = await fetch(`${base}/api/team/send`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        project_id: workspace.id,
        from_agent_id: orchestratorId,
        token,
        to: 'Reviewer',
        text: 'ping',
      }),
    })
    expect(sendResponse.status).toBe(202)

    await expect
      .poll(
        () =>
          [orchestratorId, worker.id, spawned.worker_id].every((agentId) =>
            Boolean(hive.store.getActiveRunByAgentId(workspace.id, agentId)?.startupReadyAt)
          ),
        { timeout: 10_000 }
      )
      .toBe(true)

    const byAgent = new Map(entries().map((entry) => [entry.agentId, entry]))
    expect(byAgent.get(orchestratorId)).toMatchObject({
      executable: 'codex',
      args: ['--dangerously-bypass-approvals-and-sandbox'],
    })
    expect(byAgent.get(worker.id)).toMatchObject({
      executable: 'recode',
      args: ['codex', '--dangerously-bypass-approvals-and-sandbox'],
    })
    expect(byAgent.get(spawned.worker_id)).toMatchObject({
      executable: 'mycodex',
      args: ['--dangerously-bypass-approvals-and-sandbox'],
    })

    const removed = await fetch(`${base}/api/settings/cli-aliases/mycodex-alias`, {
      method: 'DELETE',
      headers,
    })
    expect(removed.status).toBe(204)
    expect(hive.store.settings.getCommandPreset('mycodex-alias')).toBeUndefined()
    expect(hive.store.settings.getCommandPreset('codex')?.isBuiltin).toBe(true)
    expect(hive.store.settings.getCommandPreset('recode-codex')?.alias).toBe('recode codex')
  } finally {
    await hive.close()
    removeTestPath(root)
  }
}, 30_000)
