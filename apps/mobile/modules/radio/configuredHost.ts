import type { ProgrammeHost, ProgrammeHostDiagnosticEvent, TTSProvider } from '@flow/store'
import {
  createDeepSeekHostPlanner,
  createFishAudioTTSProvider,
  createProgrammeHost,
} from '@flow/store'
import { fetch as expoFetch } from 'expo/fetch'
import { interludeAudioCache } from './interludeAudioCache'
import { getRadioCredentials } from './radioCredentials'

function logHostDiagnostic(event: ProgrammeHostDiagnosticEvent) {
  switch (event.type) {
    case 'plan-accepted': {
      const interludes = event.plan.items.filter(item => item.kind === 'interlude')
      console.log(
        `[Flow Radio] DeepSeek 节目规划通过 (第 ${event.attempt} 次): 共 ${event.plan.items.length} 段，含 ${interludes.length} 段口播`,
        interludes.map((item, idx) => `#${idx + 1}: ${item.script}`),
      )
      return
    }
    case 'plan-rejected': {
      console.warn(
        `[Flow Radio] DeepSeek 节目规划未通过 (第 ${event.attempt} 次): ${event.reason}`,
        event.plan ? event.plan.items.map(item => item.kind === 'interlude' ? `interlude("${item.script}")` : `track(${item.trackId})`) : undefined,
      )
      return
    }
    case 'plan-fallback-music-only': {
      console.warn(`[Flow Radio] DeepSeek 规划失败，已回退为纯音乐节目 (${event.trackCount} 首歌，无口播)`)
      return
    }
    case 'interlude-synthesized': {
      console.log(
        `[Flow Radio] 口播合成成功 [segment ${event.index}] (${event.bytes} bytes): "${event.script}" -> ${event.audioUrl}`,
      )
      return
    }
    case 'interlude-failed': {
      console.warn(
        `[Flow Radio] 口播合成失败 [segment ${event.index}, 第 ${event.attempt} 次]: ${event.reason} | script="${event.script}"`,
      )
    }
  }
}

export type MissingRadioCredentialsKind = 'deepseek' | 'all'

export type ConfiguredRadioHostResult
  = | { kind: 'ready', host: ProgrammeHost }
    | { kind: 'music-only', host: ProgrammeHost, missing: 'tts' }
    | { kind: 'missing-credentials', missing: MissingRadioCredentialsKind }

export interface ConfiguredRadioHostDependencies {
  createTTSProvider?: (apiKey: string) => TTSProvider
  fetch?: typeof globalThis.fetch
}

export class MissingRadioCredentialsError extends Error {
  constructor(readonly missing: MissingRadioCredentialsKind) {
    super(`Missing radio credentials: ${missing}`)
    this.name = 'MissingRadioCredentialsError'
  }
}

const disabledTTSProvider: TTSProvider = {
  async synthesize() {
    throw new Error('TTS API key is not configured')
  },
}

export async function createConfiguredRadioHost(
  dependencies: ConfiguredRadioHostDependencies = {},
): Promise<ConfiguredRadioHostResult> {
  const credentials = await getRadioCredentials()
  const deepSeekApiKey = credentials.deepSeekApiKey?.trim()
  const ttsApiKey = credentials.ttsApiKey?.trim()

  if (!deepSeekApiKey) {
    return {
      kind: 'missing-credentials',
      missing: ttsApiKey ? 'deepseek' : 'all',
    }
  }

  const fetchImpl = dependencies.fetch ?? (expoFetch as unknown as typeof globalThis.fetch)
  const planner = createDeepSeekHostPlanner({
    apiKey: deepSeekApiKey,
    fetch: fetchImpl,
  })

  if (!ttsApiKey) {
    return {
      kind: 'music-only',
      missing: 'tts',
      host: createProgrammeHost({
        planner,
        ttsProvider: disabledTTSProvider,
        audioCache: interludeAudioCache,
        synthesisAttempts: 1,
        onDiagnostic: logHostDiagnostic,
      }),
    }
  }

  const ttsProvider = dependencies.createTTSProvider
    ? dependencies.createTTSProvider(ttsApiKey)
    : createFishAudioTTSProvider({
        apiKey: ttsApiKey,
        fetch: fetchImpl,
      })

  return {
    kind: 'ready',
    host: createProgrammeHost({
      planner,
      ttsProvider,
      audioCache: interludeAudioCache,
      onDiagnostic: logHostDiagnostic,
    }),
  }
}
