import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, stat, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { detectShell } from '../src/main/services/shell-detection'
import { terminalInfoSchema } from '../src/shared/terminal-contracts'

describe('shell detection', () => {
  it('does not treat a directory from the shell environment as an executable', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'kadris-shell-test-'))
    try {
      const environment = process.platform === 'win32'
        ? { ...process.env, ComSpec: directory, COMSPEC: directory }
        : { ...process.env, SHELL: directory }
      const shell = await detectShell(process.platform, environment)

      expect(shell.executable).not.toBe(directory)
      expect((await stat(shell.executable)).isFile()).toBe(true)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it.skipIf(process.platform === 'win32')('keeps the returned shell name within the terminal IPC limit', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'kadris-shell-name-test-'))
    const longName = 's'.repeat(121)
    const shellPath = join(directory, longName)
    try {
      await symlink(process.execPath, shellPath)
      const shell = await detectShell('linux', { SHELL: shellPath })

      expect(shell.name).toBe(longName.slice(0, 120))
      expect(terminalInfoSchema.safeParse({ terminalId: randomUUID(), shellName: shell.name }).success).toBe(true)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
