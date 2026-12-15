import { describe, expect, it } from 'vitest'
import { getSelectedUnstagedFiles } from '../src/renderer/src/components/git-panel-stage-selection'
import type { GitStatus } from '../src/shared/git-contracts'

const files: GitStatus['files'] = [
  { path: 'src/app.ts', staged: false, kind: 'modified' },
  { path: 'src/new.ts', staged: false, kind: 'untracked' },
  { path: 'src/ready.ts', staged: true, kind: 'modified' },
  { path: 'src/other.ts', staged: false, kind: 'deleted' }
]

describe('getSelectedUnstagedFiles', () => {
  it('returns only selected files that are not staged', () => {
    const selected = new Set(['src/new.ts', 'src/ready.ts', 'src/other.ts'])

    expect(getSelectedUnstagedFiles(files, selected)).toEqual(['src/new.ts', 'src/other.ts'])
  })

  it('returns no paths when selection contains no unstaged files', () => {
    expect(getSelectedUnstagedFiles(files, new Set(['src/ready.ts', 'missing.ts']))).toEqual([])
  })
})
