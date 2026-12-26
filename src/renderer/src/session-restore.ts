import type { Result, WorkspaceEntry } from '../../shared/contracts'

type DirectoryLister = (relativePath: string) => Promise<Result<WorkspaceEntry[]>>

export async function findSessionFile(
  activeTab: string,
  rootEntries: WorkspaceEntry[],
  listDirectory: DirectoryLister
): Promise<WorkspaceEntry | null> {
  const segments = activeTab.split(/[\\/]/).filter(Boolean)
  if (segments.length === 0) return null

  let entries = rootEntries
  for (let index = 0; index < segments.length; index++) {
    const entry = entries.find((candidate) => candidate.name === segments[index])
    if (!entry) return null
    if (index === segments.length - 1) return entry.kind === 'file' ? entry : null
    if (entry.kind !== 'directory') return null

    const result = await listDirectory(entry.relativePath)
    if (!result.ok) return null
    entries = result.value
  }

  return null
}

export async function scheduleSessionFileRestore(
  activeTab: string,
  rootEntries: WorkspaceEntry[],
  listDirectory: DirectoryLister,
  isCurrent: () => boolean,
  openFile: (entry: WorkspaceEntry) => void
): Promise<void> {
  const match = await findSessionFile(activeTab, rootEntries, listDirectory)
  if (!match || !isCurrent()) return

  setTimeout(() => {
    if (isCurrent()) openFile(match)
  }, 500)
}
