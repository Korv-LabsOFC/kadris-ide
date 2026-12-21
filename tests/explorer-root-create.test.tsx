import { renderToStaticMarkup } from 'react-dom/server'
import type * as ReactModule from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => {
  const state: { useStateIndex: number; createKind: 'file' | 'folder' } = {
    useStateIndex: 0,
    createKind: 'file'
  }
  return state
})

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactModule>()
  return {
    ...actual,
    useState: (initialValue: unknown) => {
      // Explorer's sixth state hook holds the active creation request.
      const index = mockState.useStateIndex++
      const value = index === 5 ? { kind: mockState.createKind, parentPath: '' } : initialValue
      return [value, vi.fn()]
    }
  }
})

vi.mock('../src/renderer/src/platform/PlatformBridgeContext', () => ({
  usePlatformBridge: () => ({ workspace: { listDirectory: vi.fn() } })
}))

import { Explorer } from '../src/renderer/src/components/Explorer'

type CreationCase = { kind: 'file' | 'folder'; placeholder: string }
const creationCases: CreationCase[] = [
  { kind: 'file', placeholder: 'New file' },
  { kind: 'folder', placeholder: 'New folder' }
]

describe('Explorer root creation input', () => {
  beforeEach(() => {
    mockState.useStateIndex = 0
  })

  it.each(creationCases)('renders the $kind input when the creation parent is the workspace root', ({ kind, placeholder }) => {
    mockState.createKind = kind
    const markup = renderToStaticMarkup(
      <Explorer
        workspace={{ name: 'project', path: '/project' }}
        entries={[]}
        loading={false}
        error={null}
        treeVersion={0}
        activeFile={null}
        onOpen={() => undefined}
        onRefresh={() => undefined}
        onOpenFile={() => undefined}
        onCreateFile={() => undefined}
        onCreateFolder={() => undefined}
      />
    )
    expect(markup).toContain(`placeholder="${placeholder}"`)
  })
})
