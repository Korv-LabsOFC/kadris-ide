import { describe, expect, it } from 'vitest'
import { refreshGitPanel } from '../src/renderer/src/components/git-panel-refresh'
import type { PlatformBridge } from '../src/shared/contracts'
import type { GitBranchInfo, GitCommitLog, GitStatus } from '../src/shared/git-contracts'

const cleanStatus: GitStatus = { currentBranch: 'main', behind: 0, ahead: 0, files: [], hasUnstaged: false }
const emptyLog: GitCommitLog = { commits: [] }
const emptyBranches: GitBranchInfo = { branches: [] }
const client = (isRepo: PlatformBridge['git']['isRepo']) => ({
  isRepo,
  status: () => Promise.resolve({ ok: true as const, value: cleanStatus }),
  log: () => Promise.resolve({ ok: true as const, value: emptyLog }),
  branch: () => Promise.resolve({ ok: true as const, value: emptyBranches })
})

describe('refreshGitPanel', () => {
  it('clears loading when the workspace is not a git repository', async () => {
    const loading: boolean[] = []
    const errors: (string | null)[] = []
    const statuses: (GitStatus | null)[] = []
    const commits: (GitCommitLog | null)[] = []
    const branches: (GitBranchInfo | null)[] = []

    await refreshGitPanel(client(() => Promise.resolve({ ok: true, value: false })), {
      setLoading: (value) => loading.push(value),
      setError: (value) => errors.push(value),
      setStatus: (value) => statuses.push(value),
      setCommits: (value) => commits.push(value),
      setBranches: (value) => branches.push(value)
    })

    expect(loading).toEqual([true, false])
    expect(errors).toEqual([null])
    expect(statuses).toEqual([null])
    expect(commits).toEqual([null])
    expect(branches).toEqual([null])
  })

  it('clears loading when the repository check returns an error', async () => {
    const loading: boolean[] = []
    const errors: (string | null)[] = []

    await refreshGitPanel(client(() => Promise.resolve({
      ok: false,
      error: { code: 'IO_ERROR', message: 'Git status is unavailable' }
    })), {
      setLoading: (value) => loading.push(value),
      setError: (value) => errors.push(value),
      setStatus: () => undefined,
      setCommits: () => undefined,
      setBranches: () => undefined
    })

    expect(loading).toEqual([true, false])
    expect(errors).toEqual([null, 'Git status is unavailable'])
  })
})
