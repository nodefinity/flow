import type { TrackRow } from '@flow/database'
import type { Channel, Track } from '@flow/shared'
import type { ProgrammeHost, ProgrammePlayer } from '@flow/store'
import { queryCandidateSetFromDB } from '@flow/database'
import {
  ProgrammeGenerationReason,
  ProgrammeManager,
  resolveCandidateTracks,
  usePlayerStore,
} from '@flow/store'
import { Platform } from 'react-native'
import { createConfiguredRadioHost, MissingRadioCredentialsError } from './configuredHost'
import { clearInterludeAudioCache } from './interludeAudioCache'

function toTrack(row: TrackRow): Track {
  return {
    id: row.id,
    source: row.source as 'local' | 'remote',
    title: row.title,
    artist: row.artist,
    album: row.album,
    artwork: row.artwork ?? '',
    url: row.url,
    duration: row.duration,
    createdAt: row.createdAt,
    modifiedAt: row.modifiedAt,
    fileSize: row.fileSize,
  }
}

export async function loadCandidateTracks(channel: Channel): Promise<Track[]> {
  if (Platform.OS === 'web')
    return []

  const candidates = await resolveCandidateTracks({
    style: channel.style,
    queryByStyle: queryCandidateSetFromDB,
  })
  return candidates.map(toTrack)
}

function getActiveInterludeUris(): Set<string> {
  const uris = new Set<string>()
  for (const segment of usePlayerStore.getState().programme) {
    if (segment.kind === 'interlude' && segment.audioUrl)
      uris.add(segment.audioUrl)
  }
  return uris
}

const configuredRadioHost: ProgrammeHost = {
  async generateProgramme(request) {
    if (request.candidateTracks.length === 0) {
      console.log('[Flow Radio] 候选曲目为空，跳过节目生成')
      return []
    }

    if (request.reason === ProgrammeGenerationReason.CHANNEL_ENTRY)
      await clearInterludeAudioCache({ keepUris: getActiveInterludeUris() })

    const configured = await createConfiguredRadioHost()
    if (configured.kind === 'missing-credentials')
      throw new MissingRadioCredentialsError(configured.missing)

    console.log(
      `[Flow Radio] 开始生成节目 #${request.generationId} (reason=${request.reason}, mode=${configured.kind}, candidates=${request.candidateTracks.length})`,
    )

    const programme = await configured.host.generateProgramme(request)
    const interludeCount = programme.filter(segment => segment.kind === 'interlude').length
    console.log(
      `[Flow Radio] 节目 #${request.generationId} 组装完成: 共 ${programme.length} 段（含 ${interludeCount} 段口播）\n${
        programme.map((segment, index) => segment.kind === 'interlude'
          ? `  [${index}] 🎙️ interlude: "${segment.script}" (${segment.audioUrl})`
          : `  [${index}] 🎵 track: ${segment.track.title} - ${segment.track.artist} (${Math.round(segment.track.duration)}s)`).join('\n')
      }`,
    )

    return programme
  },
}

const player: ProgrammePlayer = {
  getSnapshot() {
    const state = usePlayerStore.getState()
    return {
      playbackMode: state.playbackMode,
      isPlaying: state.isPlaying,
      programme: state.programme,
      nowPlayingSegmentIndex: state.nowPlayingSegmentIndex,
    }
  },
  loadProgramme(programme) {
    usePlayerStore.getState().loadProgramme(programme)
  },
}

export const programmeManager = new ProgrammeManager({
  host: configuredRadioHost,
  player,
  loadCandidateTracks,
})
