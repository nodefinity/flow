import type { HostVoice } from '@flow/shared'
import type { SynthesizedAudio, TTSProvider, TTSRequest } from './tts'

export const FISH_AUDIO_DEFAULT_MODEL = 's2.1-pro-free'
export const FISH_AUDIO_DEFAULT_BASE_URL = 'https://api.fish.audio'

export interface FishAudioTTSProviderOptions {
  apiKey: string
  model?: string
  baseURL?: string
  voiceMap?: Partial<Record<HostVoice, string>>
  fetch?: typeof globalThis.fetch
}

export class FishAudioTTSError extends Error {
  constructor(message: string, readonly statusCode?: number) {
    // Never include credentials, request headers, or raw provider headers in errors.
    super(message)
    this.name = 'FishAudioTTSError'
  }
}

interface FishAudioTTSPayload {
  text: string
  format: 'mp3'
  reference_id?: string
}

export function createFishAudioTTSProvider(options: FishAudioTTSProviderOptions): TTSProvider {
  const apiKey = options.apiKey.trim()
  if (!apiKey)
    throw new FishAudioTTSError('Fish Audio API key is required')

  const model = options.model?.trim() || FISH_AUDIO_DEFAULT_MODEL
  const endpoint = `${normalizeBaseURL(options.baseURL ?? FISH_AUDIO_DEFAULT_BASE_URL)}/v1/tts`
  const fetchImpl = options.fetch ?? globalThis.fetch

  return {
    async synthesize(request: TTSRequest): Promise<SynthesizedAudio> {
      throwIfAborted(request.signal)

      const text = request.script.trim()
      if (!text)
        throw new FishAudioTTSError('TTS script is empty')

      const referenceId = options.voiceMap?.[request.hostVoice]?.trim()
      const payload: FishAudioTTSPayload = {
        text,
        format: 'mp3',
        ...(referenceId ? { reference_id: referenceId } : {}),
      }

      let response: Response
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'model': model,
          },
          body: JSON.stringify(payload),
          signal: request.signal,
        })
      }
      catch (error) {
        if (isAbortError(error, request.signal))
          throw toAbortError()
        throw new FishAudioTTSError('Fish Audio TTS network request failed')
      }

      throwIfAborted(request.signal)

      if (!response.ok)
        throw new FishAudioTTSError(`Fish Audio TTS request failed with status ${response.status}`, response.status)

      let buffer: ArrayBuffer
      try {
        buffer = await response.arrayBuffer()
      }
      catch (error) {
        if (isAbortError(error, request.signal))
          throw toAbortError()
        throw new FishAudioTTSError('Failed to read Fish Audio TTS audio payload')
      }

      throwIfAborted(request.signal)

      const bytes = new Uint8Array(buffer)
      if (bytes.byteLength === 0)
        throw new FishAudioTTSError('Fish Audio TTS returned empty audio')

      return {
        bytes,
        mediaType: 'audio/mpeg',
      }
    },
  }
}

function normalizeBaseURL(baseURL: string): string {
  return baseURL.trim().replace(/\/+$/, '') || FISH_AUDIO_DEFAULT_BASE_URL
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted)
    throw toAbortError()
}

function toAbortError(): Error {
  const error = new Error('Fish Audio TTS synthesis was aborted')
  error.name = 'AbortError'
  return error
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted || (error instanceof Error && error.name === 'AbortError'))
}
