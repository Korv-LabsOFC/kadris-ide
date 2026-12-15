import type { GitStatus } from '../../../shared/git-contracts'

export function getSelectedUnstagedFiles(
  files: GitStatus['files'],
  selectedFiles: ReadonlySet<string>
): string[] {
  return files.filter((file) => selectedFiles.has(file.path) && !file.staged).map((file) => file.path)
}
