import { describe, it, expect, vi } from 'vitest'

describe('useConfirmRemove', () => {
  it('opens on request and removes nothing until confirmed', () => {
    const remove = vi.fn()
    const { open, request } = useConfirmRemove<number>({ remove })
    request(2)
    expect(open.value).toBe(true)
    expect(remove).not.toHaveBeenCalled()
  })

  it('removes the requested item on confirm and closes', () => {
    const remove = vi.fn()
    const { open, request, confirm } = useConfirmRemove<number>({ remove })
    request(2)
    confirm()
    expect(remove).toHaveBeenCalledExactlyOnceWith(2)
    expect(open.value).toBe(false)
  })

  it('removes nothing when closed without a request', () => {
    const remove = vi.fn()
    const { confirm } = useConfirmRemove<number>({ remove })
    confirm()
    expect(remove).not.toHaveBeenCalled()
  })

  it('removes index 0 (a falsy target is still a target)', () => {
    const remove = vi.fn()
    const { request, confirm } = useConfirmRemove<number>({ remove })
    request(0)
    confirm()
    expect(remove).toHaveBeenCalledWith(0)
  })

  it('names the target for the dialog, and keeps the name after closing', () => {
    const { request, confirm, targetName } = useConfirmRemove<{ n: string }>({ remove: () => {}, name: i => i.n })
    expect(targetName.value).toBe('')
    request({ n: 'Area 1' })
    expect(targetName.value).toBe('Area 1')
    confirm()
    expect(targetName.value).toBe('Area 1')
  })

  it('defaults the target to true for a single thing, such as a photo', () => {
    const remove = vi.fn()
    const { request, confirm } = useConfirmRemove({ remove })
    request()
    confirm()
    expect(remove).toHaveBeenCalledWith(true)
  })
})
