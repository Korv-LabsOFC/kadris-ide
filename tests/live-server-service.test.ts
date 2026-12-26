import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ shell: { openExternal: vi.fn() } }))

import { LiveServerService } from '../src/main/services/live-server-service'

const temporaryPaths: string[] = []

afterEach(async () => {
  await Promise.all(temporaryPaths.splice(0).map(async (path) => rm(path, { recursive: true, force: true })))
})

describe('LiveServerService', () => {
  it('serves the selected HTML file at its root URL', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'kadris-live-server-'))
    temporaryPaths.push(directory)
    const filePath = join(directory, 'index.html')
    await writeFile(filePath, '<h1>Kadris</h1>')
    const service = new LiveServerService()
    await service.start(filePath, directory)

    const status = service.getStatus()
    const response = await fetch(status.url!)

    expect(await response.text()).toBe('<h1>Kadris</h1>')
    expect(response.headers.get('content-type')).toBe('text/html')
    service.destroy()
  })

  it('cancels startup when stopped during asynchronous path resolution', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'kadris-live-server-'))
    temporaryPaths.push(directory)
    const filePath = join(directory, 'index.html')
    await writeFile(filePath, '<h1>Kadris</h1>')
    const service = new LiveServerService()
    const pendingStart = service.start(filePath, directory)

    service.stop()

    try {
      await expect(pendingStart).rejects.toThrow('Live server start was cancelled')
      expect(service.getStatus()).toEqual({ running: false, url: null, filePath: null })
    } finally {
      service.destroy()
    }
  })

  it('keeps only the latest concurrent start active', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'kadris-live-server-'))
    temporaryPaths.push(directory)
    const firstFile = join(directory, 'first.html')
    const secondFile = join(directory, 'second.html')
    await writeFile(firstFile, '<h1>First</h1>')
    await writeFile(secondFile, '<h1>Second</h1>')
    const service = new LiveServerService()
    const firstStart = service.start(firstFile, directory)
    const secondStart = service.start(secondFile, directory)

    try {
      await expect(firstStart).rejects.toThrow('Live server start was cancelled')
      await expect(secondStart).resolves.toBeUndefined()
      expect(service.getStatus()).toMatchObject({ running: true, filePath: 'second.html' })
    } finally {
      service.destroy()
    }
  })

  it('rejects paths outside the served directory', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'kadris-live-server-'))
    temporaryPaths.push(parent)
    const directory = join(parent, 'site')
    const filePath = join(directory, 'index.html')
    await mkdir(directory)
    await writeFile(filePath, '<h1>Kadris</h1>')
    await writeFile(join(parent, 'secret.txt'), 'private')
    const service = new LiveServerService()
    await service.start(filePath, directory)

    const response = await fetch(`${service.getStatus().url}/..%2fsecret.txt`)

    expect(response.status).toBe(403)
    service.destroy()
  })
})
