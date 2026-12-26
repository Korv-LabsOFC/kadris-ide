import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createGitService } from '../src/main/services/git-service'

const temporaryPaths: string[] = []

afterEach(async () => {
  const { rm } = await import('node:fs/promises')
  await Promise.all(temporaryPaths.splice(0).map(async (p) => rm(p, { recursive: true, force: true })))
})

async function createRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'kadris-git-test-'))
  temporaryPaths.push(dir)
  const { execFileSync } = await import('node:child_process')
  execFileSync('git', ['init', '--initial-branch=main'], { cwd: dir })
  execFileSync('git', ['config', 'user.email', 'test@test.com'], { cwd: dir })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir })
  await writeFile(join(dir, 'README.md'), '# Test')
  execFileSync('git', ['add', '.'], { cwd: dir })
  execFileSync('git', ['commit', '-m', 'initial'], { cwd: dir })
  return dir
}

describe('GitService', () => {
  it('detects a git repository', async () => {
    const dir = await createRepo()
    const svc = (await createGitService(dir))!
    const status = await svc.status()
    expect(status.currentBranch).toBeTruthy()
    expect(Array.isArray(status.files)).toBe(true)
  })

  it('reports local ahead and remote behind counts when upstream diverges', async () => {
    const dir = await createRepo()
    const bare = await mkdtemp(join(tmpdir(), 'kadris-git-bare-'))
    const remoteClone = await mkdtemp(join(tmpdir(), 'kadris-git-remote-'))
    temporaryPaths.push(bare, remoteClone)
    const { execFileSync } = await import('node:child_process')
    execFileSync('git', ['init', '--bare', '--initial-branch=main', bare])
    execFileSync('git', ['remote', 'add', 'origin', bare], { cwd: dir })
    execFileSync('git', ['push', '--set-upstream', 'origin', 'main'], { cwd: dir, stdio: 'ignore' })
    execFileSync('git', ['clone', bare, remoteClone], { stdio: 'ignore' })
    execFileSync('git', ['config', 'user.email', 'remote@test.com'], { cwd: remoteClone })
    execFileSync('git', ['config', 'user.name', 'Remote Test'], { cwd: remoteClone })
    await writeFile(join(remoteClone, 'remote-one.txt'), 'one')
    execFileSync('git', ['add', 'remote-one.txt'], { cwd: remoteClone })
    execFileSync('git', ['commit', '-m', 'remote one'], { cwd: remoteClone, stdio: 'ignore' })
    await writeFile(join(remoteClone, 'remote-two.txt'), 'two')
    execFileSync('git', ['add', 'remote-two.txt'], { cwd: remoteClone })
    execFileSync('git', ['commit', '-m', 'remote two'], { cwd: remoteClone, stdio: 'ignore' })
    execFileSync('git', ['push', 'origin', 'main'], { cwd: remoteClone, stdio: 'ignore' })
    execFileSync('git', ['fetch', 'origin'], { cwd: dir, stdio: 'ignore' })
    await writeFile(join(dir, 'local.txt'), 'local')
    execFileSync('git', ['add', 'local.txt'], { cwd: dir })
    execFileSync('git', ['commit', '-m', 'local one'], { cwd: dir, stdio: 'ignore' })

    const status = await (await createGitService(dir))!.status()
    expect(status.ahead).toBe(1)
    expect(status.behind).toBe(2)
  })

  it('returns status of a clean repo', async () => {
    const dir = await createRepo()
    const svc = (await createGitService(dir))!
    const status = await svc.status()
    expect(status.files).toHaveLength(0)
    expect(status.hasUnstaged).toBe(false)
  })

  it('shows modified files in status', async () => {
    const dir = await createRepo()
    await writeFile(join(dir, 'README.md'), '# Modified')
    const svc = (await createGitService(dir))!
    const status = await svc.status()
    expect(status.files.length).toBeGreaterThan(0)
    expect(status.files.some((f) => f.path === 'README.md')).toBe(true)
    expect(status.hasUnstaged).toBe(true)
  })

  it('returns a commit log', async () => {
    const dir = await createRepo()
    const svc = (await createGitService(dir))!
    const log = await svc.log()
    expect(log.commits.length).toBeGreaterThan(0)
    expect(log.commits[0]!.message).toContain('initial')
  })

  it('creates and lists branches', async () => {
    const dir = await createRepo()
    const svc = (await createGitService(dir))!
    const { execFileSync } = await import('node:child_process')
    execFileSync('git', ['branch', 'feature'], { cwd: dir })
    const branches = await svc.branch()
    expect(branches.branches.length).toBeGreaterThanOrEqual(2)
    expect(branches.branches.some((b) => b.name === 'feature')).toBe(true)
  })

  it('commits and reflects new commit', async () => {
    const dir = await createRepo()
    await writeFile(join(dir, 'new.txt'), 'content')
    const svc = (await createGitService(dir))!
    await svc.add(['new.txt'])
    await svc.commit('add new.txt')
    const log = await svc.log()
    expect(log.commits[0]!.message).toContain('add new.txt')
  })

  it('stash operations work', async () => {
    const dir = await createRepo()
    await writeFile(join(dir, 'stash-test.txt'), 'stash me')
    const svc = (await createGitService(dir))!
    await svc.add(['stash-test.txt'])
    await svc.stash('test stash')
    const list = await svc.stashList()
    expect(list.entries.length).toBeGreaterThan(0)
    await svc.stashPop()
    const listAfter = await svc.stashList()
    expect(listAfter.entries.length).toBe(0)
  })

  it('generates a diff', async () => {
    const dir = await createRepo()
    await writeFile(join(dir, 'README.md'), '# Modified Content')
    const svc = (await createGitService(dir))!
    const diff = await svc.diff()
    expect(diff.content).toBeTruthy()
    expect(diff.content).toContain('Modified Content')
  })

  it('returns null for non-repo directory', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kadris-git-test-'))
    temporaryPaths.push(dir)
    const result = await createGitService(dir)
    expect(result).toBeNull()
  })

  it('pushes to a bare remote and rejects option-like arguments', async () => {
    const dir = await createRepo()
    const bare = await mkdtemp(join(tmpdir(), 'kadris-git-bare-'))
    temporaryPaths.push(bare)
    const { execFileSync } = await import('node:child_process')
    execFileSync('git', ['init', '--bare', '--initial-branch=main', bare])
    const svc = (await createGitService(dir))!
    await svc.remoteAdd('origin', bare)
    await svc.push('origin', 'main')
    const remoteHead = execFileSync('git', ['--git-dir', bare, 'rev-parse', 'main'], { encoding: 'utf8' }).trim()
    const localHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim()
    expect(remoteHead).toBe(localHead)
    await expect(svc.push('--upload-pack=touch /tmp/pwned')).rejects.toThrow(/must not start/)
    await expect(svc.clone('--config=protocol.ext.allow=always', 'x')).rejects.toThrow(/must not start/)
  })
})
