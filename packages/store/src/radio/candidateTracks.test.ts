import type { ChannelStyle } from '@flow/shared'
import { describe, expect, it, vi } from 'vitest'
import { resolveCandidateTracks } from './candidateTracks'

interface MockTrack {
  id: string
  genre?: string
}

describe('resolveCandidateTracks', () => {
  it('falls back to all playable tracks when channel.style matches nothing', async () => {
    const allTracks: MockTrack[] = [
      { id: 't1' },
      { id: 't2' },
      { id: 't3' },
    ]
    const queryByStyle = vi.fn(async (style: ChannelStyle) => {
      if (style.moodTags?.length)
        return []
      return allTracks
    })

    const result = await resolveCandidateTracks({
      style: { energyLevel: 'low', moodTags: ['quiet', 'night', 'rain'] },
      queryByStyle,
    })

    expect(queryByStyle).toHaveBeenCalledTimes(2)
    expect(queryByStyle).toHaveBeenNthCalledWith(1, { energyLevel: 'low', moodTags: ['quiet', 'night', 'rain'] })
    expect(queryByStyle).toHaveBeenNthCalledWith(2, {})
    expect(result).toEqual(allTracks)
  })

  it('supplements sparse style matches with remaining playable tracks without duplicates', async () => {
    const matched: MockTrack[] = [{ id: 't2', genre: 'rain' }]
    const allTracks: MockTrack[] = [
      { id: 't1' },
      { id: 't2', genre: 'rain' },
      { id: 't3' },
    ]
    const queryByStyle = vi.fn(async (style: ChannelStyle) => {
      if (style.moodTags?.length)
        return matched
      return allTracks
    })

    const result = await resolveCandidateTracks({
      style: { moodTags: ['rain'] },
      queryByStyle,
      minimumTracks: 3,
    })

    expect(queryByStyle).toHaveBeenCalledTimes(2)
    expect(result.map(t => t.id)).toEqual(['t2', 't1', 't3'])
  })

  it('skips fallback query when style matches already meet the threshold', async () => {
    const matched: MockTrack[] = [
      { id: 't1' },
      { id: 't2' },
      { id: 't3' },
      { id: 't4' },
      { id: 't5' },
    ]
    const queryByStyle = vi.fn(async () => matched)

    const result = await resolveCandidateTracks({
      style: { moodTags: ['quiet'] },
      queryByStyle,
    })

    expect(queryByStyle).toHaveBeenCalledTimes(1)
    expect(result).toEqual(matched)
  })

  it('skips fallback query when channel.style has no genreHints or moodTags', async () => {
    const queryByStyle = vi.fn(async () => [])

    const result = await resolveCandidateTracks({
      style: { energyLevel: 'low' },
      queryByStyle,
    })

    expect(queryByStyle).toHaveBeenCalledTimes(1)
    expect(result).toEqual([])
  })
})
