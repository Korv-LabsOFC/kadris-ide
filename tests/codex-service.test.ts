import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { PassThrough, Writable } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('node:child_process', () => ({ spawn: vi.fn() }))

import { spawn } from 'node:child_process'
import { CodexService } from '../src/main/services/codex-service'

interface FakeChild extends EventEmitter {
  stdin: Writable
  stdout: PassThrough
  stderr: PassThrough
  kill: () => boolean
}

function createFakeChild(onInput?: (input: string) => void): FakeChild {
  const child = new EventEmitter() as FakeChild
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.stdin = new Writable({
    write(chunk: Buffer | string, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
      onInput?.(Buffer.isBuffer(chunk) ? chunk.toString() : chunk)
      callback()
    }
  })
  child.kill = () => true
  return child
}

function configureCodexCli(requestMethods: string[]): void {
  const appServer = createFakeChild((input) => {
    for (const line of input.split('\n')) {
      if (!line.trim()) continue
      const request = JSON.parse(line) as { id?: number; method?: string }
      if (typeof request.id !== 'number' || typeof request.method !== 'string') continue
      requestMethods.push(request.method)
      const result = request.method === 'account/login'
        ? { loginUrl: 'https://login.example.test/session' }
        : {}
      queueMicrotask(() => {
        appServer.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: request.id, result })}\n`)
      })
    }
  })

  vi.mocked(spawn).mockImplementation((command, args) => {
    const commandName = String(command)
    const argv = Array.isArray(args) ? args.map(String) : []
    const child = createFakeChild()

    if (commandName === (process.platform === 'win32' ? 'where' : 'which')) {
      queueMicrotask(() => {
        child.stdout.write(`${process.execPath}\n`)
        child.emit('close', 0)
      })
    } else if (commandName === process.execPath && argv[0] === '--version') {
      queueMicrotask(() => {
        child.stdout.write('codex-cli 0.144.0\n')
        child.emit('close', 0)
      })
    } else if (commandName === process.execPath && argv[0] === 'app-server') {
      return appServer as unknown as ChildProcess
    } else {
      throw new Error(`Unexpected child process: ${commandName} ${argv.join(' ')}`)
    }

    return child as unknown as ChildProcess
  })
}

let service: CodexService | null = null

afterEach(() => {
  service?.destroy()
  service = null
  vi.useRealTimers()
  vi.mocked(spawn).mockReset()
})

describe('CodexService login cancellation', () => {
  it('ignores a stale login id without clearing the active login timeout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const requestMethods: string[] = []
    configureCodexCli(requestMethods)
    service = new CodexService(() => Promise.resolve())
    const authEvents: { type: string; loginId?: string; outcome?: string }[] = []
    service.addAuthListener((event) => {
      if (event.type === 'loginFinished') authEvents.push(event)
    })

    const login = await service.loginChatGPT()
    await service.cancelLogin('stale-login-id')
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)

    expect(requestMethods).not.toContain('account/login/cancel')
    expect(authEvents).toContainEqual({
      type: 'loginFinished',
      loginId: login.loginId,
      outcome: 'failed',
      message: 'Login timed out'
    })
  })
})
