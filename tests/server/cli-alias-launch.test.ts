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

test('preset alias launches real PTYs through wrapper prefixes and single-command aliases', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hive-cli-alias-'))
  const workspacePath = join(root, 'workspace')
  const binDir = join(root, 'bin')
  const argvLog = join(root, 'argv.jsonl')
  mkdirSync(workspacePath)
  mkdirSync(binDir)
  writeFileSync(argvLog, '')

  const receiver = join(root, 'receiver.cjs')
  writeFileSync(
    receiver,
    `const { appendFileSync } = require('node:fs')
appendFileSync(${JSON.stringify(argvLog)}, JSON.stringify({
  executable: ${JSON.stringify('placeholder')},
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
  const writeExecutable = (name: string) => {
    const scriptPath = join(root, `receiver-${name}.cjs`)
    const script = readFileSync(receiver, 'utf8').replace(
      JSON.stringify('placeholder'),
      `process.env.FIXTURE_EXECUTABLE || ${JSON.stringify(name)}`
    )
    writeFileSync(scriptPath, script)
    const file = join(binDir, process.platform === 'win32' ? `${name}.cmd` : name)
    writeFileSync(
      file,
      process.platform === 'win32'
        ? `@echo off\r\nset FIXTURE_EXECUTABLE=${name}\r\n"${process.execPath}" "${scriptPath}" %*\r\n`
        : `#!/bin/sh\nFIXTURE_EXECUTABLE=${name} exec "${process.execPath}" "${scriptPath}" "$@"\n`
    )
    if (process.platform !== 'win32') chmodSync(file, 0o755)
  }
  writeExecutable('recode')
  writeExecutable('mycodex')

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
    const before = (await (
      await fetch(`${base}/api/settings/command-presets`, { headers })
    ).json()) as Array<{ alias: string | null; available: boolean; id: string }>
    expect(before.find((preset) => preset.id === 'codex')).toMatchObject({
      alias: null,
      available: false,
    })

    const invalid = await fetch(`${base}/api/settings/command-presets/codex/alias`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ alias: 'recode "codex' }),
    })
    expect(invalid.status).toBe(400)

    const updated = await fetch(`${base}/api/settings/command-presets/codex/alias`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ alias: 'recode codex' }),
    })
    expect(updated.status).toBe(200)
    await expect(updated.json()).resolves.toMatchObject({
      id: 'codex',
      command: 'codex',
      alias: 'recode codex',
      available: true,
    })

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

    const workerResponse = await fetch(`${base}/api/workspaces/${workspace.id}/workers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Coder',
        role: 'coder',
        command_preset_id: 'codex',
        autostart: true,
      }),
    })
    expect(workerResponse.status).toBe(201)
    const worker = (await workerResponse.json()) as { id: string }

    const token = hive.store.peekAgentToken(orchestratorId)
    expect(token).toBeTruthy()
    const spawnResponse = await fetch(`${base}/api/team/spawn`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        project_id: workspace.id,
        from_agent_id: orchestratorId,
        token,
        role: 'reviewer',
        name: 'Reviewer',
        cli: 'codex',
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
          [orchestratorId, worker.id, spawned.worker_id].every(
            (agentId) =>
              hive.store.getActiveRunByAgentId(workspace.id, agentId)?.startupReadyAt !== null &&
              hive.store.getActiveRunByAgentId(workspace.id, agentId)?.startupReadyAt !== undefined
          ),
        { timeout: 10_000 }
      )
      .toBe(true)
    for (const entry of entries()) {
      expect(entry.executable).toBe('recode')
      expect(entry.args.slice(0, 2)).toEqual([
        'codex',
        '--dangerously-bypass-approvals-and-sandbox',
      ])
    }

    hive.store.stopAgentRun(hive.store.getActiveRunByAgentId(workspace.id, worker.id)?.runId ?? '')
    await expect
      .poll(() => hive.store.getActiveRunByAgentId(workspace.id, worker.id), { timeout: 5_000 })
      .toBeUndefined()

    const singleAlias = await fetch(`${base}/api/settings/command-presets/codex/alias`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ alias: 'mycodex' }),
    })
    expect(singleAlias.status).toBe(200)
    const restarted = await fetch(
      `${base}/api/workspaces/${workspace.id}/agents/${worker.id}/start`,
      { method: 'POST', headers, body: '{}' }
    )
    expect(restarted.status).toBe(201)
    await expect
      .poll(
        () =>
          entries().filter((entry) => entry.agentId === worker.id && entry.executable === 'mycodex')
            .length === 1 &&
          Boolean(hive.store.getActiveRunByAgentId(workspace.id, worker.id)?.startupReadyAt),
        { timeout: 10_000 }
      )
      .toBe(true)
    const relaunched = entries().find(
      (entry) => entry.agentId === worker.id && entry.executable === 'mycodex'
    )
    expect(relaunched?.args).toEqual(['--dangerously-bypass-approvals-and-sandbox'])
  } finally {
    await hive.close()
    removeTestPath(root)
  }
}, 30_000)
