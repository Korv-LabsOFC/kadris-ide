import { describe, expect, it } from 'vitest'
import { findSessionFile } from '../src/renderer/src/session-restore'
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
