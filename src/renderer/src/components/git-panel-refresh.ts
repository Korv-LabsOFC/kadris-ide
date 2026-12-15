import type { PlatformBridge } from '../../../shared/contracts'
import type { GitBranchInfo, GitCommitLog, GitStatus } from '../../../shared/git-contracts'

type GitPanelClient = Pick<PlatformBridge['git'], 'isRepo' | 'status' | 'log' | 'branch'>

export interface GitPanelRefreshState {
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  setStatus: (status: GitStatus | null) => void
  setCommits: (commits: GitCommitLog | null) => void
  setBranches: (branches: GitBranchInfo | null) => void
}

export async function refreshGitPanel(git: GitPanelClient, state: GitPanelRefreshState): Promise<void> {
  state.setLoading(true)
  state.setError(null)
  try {
    const isRepo = await git.isRepo()
    if (!isRepo.ok) {
      state.setError(isRepo.error.message)
      return
    }
    if (!isRepo.value) {
      state.setStatus(null)
      state.setCommits(null)
      state.setBranches(null)
      return
    }

    const [status, commits, branches] = await Promise.all([git.status(), git.log(), git.branch()])
    if (status.ok) state.setStatus(status.value)
    if (commits.ok) state.setCommits(commits.value)
    if (branches.ok) state.setBranches(branches.value)
  } catch {
    state.setError('Failed to load git status')
  } finally {
    state.setLoading(false)
  }
}
