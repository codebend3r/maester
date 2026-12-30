import { describe, expect, it } from 'bun:test'
import { act, renderHook, waitFor } from '@testing-library/react'
import { isSearchRead, useSearch } from '@/lib/useSearch'

describe('useSearch', () => {
  it('asks for what is typed only once typing pauses, never for each keystroke', async () => {
    const asked: string[] = []
    const { result } = renderHook(() => {
      const search = useSearch()
      asked.push(search.query)
      return search
    })
    act(() => result.current.setText('h'))
    act(() => result.current.setText('he'))
    act(() => result.current.setText('heat '))
    expect(result.current.text).toBe('heat ')
    expect(result.current.query).toBe('')
    await waitFor(() => expect(result.current.query).toBe('heat'))
    expect([...new Set(asked)]).toEqual(['', 'heat'])
  })

  it('asks at once when told to, as Enter does', () => {
    const { result } = renderHook(() => useSearch({ initial: 'heat' }))
    expect(result.current.query).toBe('heat')
    act(() => result.current.setText('heat 1995'))
    act(() => result.current.searchNow())
    expect(result.current.query).toBe('heat 1995')
  })

  it('takes a search set from outside the box at once', () => {
    const { result } = renderHook(() => useSearch({ initial: 'heat' }))
    act(() => result.current.searchFor(''))
    expect(result.current).toMatchObject({ text: '', query: '', committed: '' })
  })

  it('commits only what Enter or the page asked for, until the box is emptied', async () => {
    const { result } = renderHook(() => useSearch())
    act(() => result.current.setText('heat'))
    await waitFor(() => expect(result.current.query).toBe('heat'))
    expect(result.current.committed).toBe('')
    act(() => result.current.searchNow())
    expect(result.current.committed).toBe('heat')
    act(() => result.current.setText('heat 1995'))
    await waitFor(() => expect(result.current.query).toBe('heat 1995'))
    expect(result.current.committed).toBe('heat')
    act(() => result.current.setText(''))
    await waitFor(() => expect(result.current.committed).toBe(''))
  })
})

describe('isSearchRead', () => {
  const ANSWERED = { isPending: false, isError: false, isPlaceholderData: false }
  const PENDING = { ...ANSWERED, isPending: true }
  const STANDING_IN = { ...ANSWERED, isPlaceholderData: true }
  const FAILED = { ...ANSWERED, isError: true }

  it('waits for both searches to answer this one, not the last', () => {
    expect(isSearchRead({ titles: ANSWERED, people: ANSWERED })).toBe(true)
    expect(isSearchRead({ titles: PENDING, people: ANSWERED })).toBe(false)
    expect(isSearchRead({ titles: ANSWERED, people: PENDING })).toBe(false)
    expect(isSearchRead({ titles: STANDING_IN, people: ANSWERED })).toBe(false)
    expect(isSearchRead({ titles: ANSWERED, people: STANDING_IN })).toBe(false)
  })

  it('has no answer where the titles failed, and the titles alone where the people did', () => {
    expect(isSearchRead({ titles: FAILED, people: ANSWERED })).toBe(false)
    expect(isSearchRead({ titles: ANSWERED, people: FAILED })).toBe(true)
  })
})
