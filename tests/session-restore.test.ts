import { describe, expect, it, vi } from 'vitest'
import { findSessionFile, scheduleSessionFileRestore } from '../src/renderer/src/session-restore'
import type { WorkspaceEntry } from '../src/shared/contracts'

const rootEntries: WorkspaceEntry[] = [
  { name: 'src', relativePath: 'src', kind: 'directory' },
  { name: 'index.ts', relativePath: 'index.ts', kind: 'file' }
]
const sourceEntries: WorkspaceEntry[] = [
  { name: 'main.ts', relativePath: 'src/main.ts', kind: 'file' }
]

describe('findSessionFile', () => {
  it('finds root and nested files using the workspace directory listing', async () => {
    const listedPaths: string[] = []
    const entriesByDirectory = new Map([
      ['', rootEntries],
      ['src', sourceEntries]
    ])
    const listDirectory = (relativePath: string) => {
      listedPaths.push(relativePath)
      return Promise.resolve({ ok: true as const, value: entriesByDirectory.get(relativePath) ?? [] })
    }

    await expect(findSessionFile('index.ts', rootEntries, listDirectory)).resolves.toEqual(rootEntries[1])
    await expect(findSessionFile('src\\main.ts', rootEntries, listDirectory)).resolves.toEqual(sourceEntries[0])
    expect(listedPaths).toEqual(['src'])
  })
})

describe('scheduleSessionFileRestore', () => {
  it('does not schedule a match when the workspace changes during a nested lookup', async () => {
    vi.useFakeTimers()
    try {
      let current = true
      let resolveListing!: (result: { ok: true; value: WorkspaceEntry[] }) => void
      const pendingListing = new Promise<{ ok: true; value: WorkspaceEntry[] }>((resolve) => {
        resolveListing = resolve
      })
      const openFile = vi.fn()
      const restoring = scheduleSessionFileRestore(
        'src/main.ts',
        rootEntries,
        () => pendingListing,
        () => current,
        openFile
      )

      current = false
      resolveListing({ ok: true, value: sourceEntries })
      await restoring
      await vi.advanceTimersByTimeAsync(500)

      expect(openFile).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not open a match if the workspace changes before the delayed callback', async () => {
    vi.useFakeTimers()
    try {
      let current = true
      const openFile = vi.fn()
      await scheduleSessionFileRestore(
        'src/main.ts',
        rootEntries,
        () => Promise.resolve({ ok: true as const, value: sourceEntries }),
        () => current,
        openFile
      )

      current = false
      await vi.advanceTimersByTimeAsync(500)

      expect(openFile).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens the active session file after the delay while its context is still current', async () => {
    vi.useFakeTimers()
    try {
      const openFile = vi.fn()
      await scheduleSessionFileRestore(
        'src/main.ts',
        rootEntries,
        () => Promise.resolve({ ok: true as const, value: sourceEntries }),
        () => true,
        openFile
      )

      await vi.advanceTimersByTimeAsync(500)

      expect(openFile).toHaveBeenCalledWith(sourceEntries[0])
    } finally {
      vi.useRealTimers()
    }
  })
})
