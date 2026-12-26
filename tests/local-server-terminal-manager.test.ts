import { afterEach, describe, expect, it, vi } from 'vitest'
import type { spawn as ptySpawn } from 'node-pty'

const mocks = vi.hoisted(() => ({
  detectShell: vi.fn(),
  spawn: vi.fn()
}))

vi.mock('../src/main/services/shell-detection', () => ({ detectShell: mocks.detectShell }))

import { LocalTerminalManager } from '../src/local-server/terminal-manager'
import type { WorkspaceService } from '../src/main/services/workspace-service'

type PtyModule = { spawn: typeof ptySpawn }

afterEach(() => vi.resetAllMocks())

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

function createPty() {
  return {
    onData: vi.fn(() => ({ dispose: vi.fn() })),
    onExit: vi.fn(() => ({ dispose: vi.fn() })),
    kill: vi.fn(),
    write: vi.fn(),
    resize: vi.fn()
  }
}

function createManager(): LocalTerminalManager {
  const loadPty = (): Promise<PtyModule> => Promise.resolve({
    spawn: mocks.spawn
  })
  return new LocalTerminalManager(
    { getRoot: () => null } as WorkspaceService,
    vi.fn(),
    vi.fn(),
    loadPty
  )
}

const shell = { name: 'bash', executable: '/bin/bash', args: [] }
const firstInput = { terminalId: '00000000-0000-4000-8000-000000000001', cols: 80, rows: 24 }
const secondInput = { terminalId: '00000000-0000-4000-8000-000000000002', cols: 100, rows: 30 }

describe('LocalTerminalManager', () => {
  it('supersedes an in-flight create instead of spawning an untracked PTY', async () => {
    const manager = createManager()
    const firstShell = deferred<typeof shell>()
    const secondShell = deferred<typeof shell>()
    const pty = createPty()
    mocks.detectShell.mockReturnValueOnce(firstShell.promise).mockReturnValueOnce(secondShell.promise)
    mocks.spawn.mockReturnValue(pty)

    const firstCreate = manager.create(firstInput)
    const secondCreate = manager.create(secondInput)
    firstShell.resolve(shell)
    secondShell.resolve(shell)
    const [firstResult, secondResult] = await Promise.allSettled([firstCreate, secondCreate])

    expect(firstResult.status).toBe('rejected')
    if (firstResult.status === 'rejected') expect(firstResult.reason).toMatchObject({ message: 'Terminal creation was superseded' })
    expect(secondResult).toEqual({ status: 'fulfilled', value: { terminalId: secondInput.terminalId, shellName: shell.name } })
    expect(mocks.spawn).toHaveBeenCalledTimes(1)
    expect(mocks.spawn).toHaveBeenCalledWith(shell.executable, shell.args, expect.objectContaining({ cols: secondInput.cols, rows: secondInput.rows }))
    expect(pty.kill).not.toHaveBeenCalled()

    manager.closeAll()
    expect(pty.kill).toHaveBeenCalledOnce()
  })

  it('does not spawn a pending create after closeAll invalidates it', async () => {
    const manager = createManager()
    const pendingShell = deferred<typeof shell>()
    mocks.detectShell.mockReturnValueOnce(pendingShell.promise)

    const create = manager.create(firstInput)
    manager.closeAll()
    pendingShell.resolve(shell)

    await expect(create).rejects.toThrow('Terminal creation was superseded')
    expect(mocks.spawn).not.toHaveBeenCalled()
  })
})
