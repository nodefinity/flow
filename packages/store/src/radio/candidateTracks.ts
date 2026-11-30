import type { ChannelStyle } from '@flow/shared'

export const DEFAULT_MINIMUM_CANDIDATE_TRACKS = 5

export interface ResolveCandidateTracksOptions<T extends { id: string }> {
  style: ChannelStyle
  queryByStyle: (style: ChannelStyle) => Promise<T[]>
  minimumTracks?: number
}

function hasStyleFilters(style: ChannelStyle): boolean {
  return (Array.isArray(style.genreHints) && style.genreHints.length > 0)
    || (Array.isArray(style.moodTags) && style.moodTags.length > 0)
}

export async function resolveCandidateTracks<T extends { id: string }>({
  style,
  queryByStyle,
  minimumTracks = DEFAULT_MINIMUM_CANDIDATE_TRACKS,
}: ResolveCandidateTracksOptions<T>): Promise<T[]> {
  const matched = await queryByStyle(style)
  if (!hasStyleFilters(style) || matched.length >= minimumTracks)
    return matched

  const allPlayable = await queryByStyle({})
  if (matched.length === 0)
    return allPlayable

  const matchedIds = new Set(matched.map(track => track.id))
  return [
    ...matched,
    ...allPlayable.filter(track => !matchedIds.has(track.id)),
  ]
}
