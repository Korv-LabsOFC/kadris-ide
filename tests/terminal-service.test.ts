import { randomUUID } from 'node:crypto'
import type { IPty } from 'node-pty'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShellProfile } from '../src/main/services/shell-detection'
import type { WorkspaceService } from '../src/main/services/workspace-service'
import type { TerminalCreateInput } from '../src/shared/terminal-contracts'

const { detectShell, spawn } = vi.hoisted(() => ({
  detectShell: vi.fn(),
  spawn: vi.fn()
}))

vi.mock('node-pty', () => ({ spawn }))
vi.mock('../src/main/services/shell-detection', () => ({ detectShell }))

import { TerminalService } from '../src/main/services/terminal-service'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise })
  return { promise, resolve }
}

function createPty() {
  const kill = vi.fn()
  const subscription = { dispose: vi.fn() }
  const process = {
    onData: vi.fn(() => subscription),
    onExit: vi.fn(() => subscription),
    write: vi.fn(),
    resize: vi.fn(),
    kill
  } as unknown as IPty
  return { process, kill }
}

function createInput(): TerminalCreateInput {
  return { terminalId: randomUUID(), cols: 80, rows: 24 }
}

function createService(): TerminalService {
  return new TerminalService(
    { getRoot: () => null } as unknown as WorkspaceService,
    vi.fn(),
    vi.fn()
  )
}

const shell: ShellProfile = { executable: '/bin/bash', args: [], name: 'bash' }

describe('TerminalService', () => {
  beforeEach(() => vi.resetAllMocks())

  it('does not leak a PTY when concurrent creates resolve out of order', async () => {
    const firstDetection = deferred<ShellProfile>()
    const secondDetection = deferred<ShellProfile>()
    vi.mocked(detectShell)
      .mockReturnValueOnce(firstDetection.promise)
      .mockReturnValueOnce(secondDetection.promise)

    const secondPty = createPty()
    vi.mocked(spawn).mockReturnValueOnce(secondPty.process)

    const service = createService()
    const firstCreate = service.create(createInput())
    const secondInput = createInput()
    const secondCreate = service.create(secondInput)

    secondDetection.resolve(shell)
    await expect(secondCreate).resolves.toEqual({ terminalId: secondInput.terminalId, shellName: 'bash' })
    firstDetection.resolve(shell)
    await expect(firstCreate).rejects.toThrow('Terminal session creation was superseded')

    expect(spawn).toHaveBeenCalledTimes(1)
    service.closeAll()
    expect(secondPty.kill).toHaveBeenCalledOnce()
  })

  it('does not spawn a shell after closeAll cancels pending detection', async () => {
    const detection = deferred<ShellProfile>()
    vi.mocked(detectShell).mockReturnValueOnce(detection.promise)
    const pty = createPty()
    vi.mocked(spawn).mockReturnValueOnce(pty.process)
    const service = createService()
    const pendingCreate = service.create(createInput())

    service.closeAll()
    detection.resolve(shell)

    await expect(pendingCreate).rejects.toThrow('Terminal session creation was superseded')
    expect(spawn).not.toHaveBeenCalled()
  })
})
