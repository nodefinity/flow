import { HostVoice } from '@flow/shared'
import { describe, expect, it, vi } from 'vitest'
import {
  createFishAudioTTSProvider,
  FISH_AUDIO_DEFAULT_MODEL,
  FishAudioTTSError,
} from './fishAudioTtsProvider'

describe('createFishAudioTTSProvider', () => {
  it('sends POST /v1/tts with Authorization, model header, and JSON body without reference_id by default', async () => {
    const audioBytes = new Uint8Array([0x49, 0x44, 0x33, 0x04])
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(audioBytes, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      }),
    )

    const provider = createFishAudioTTSProvider({
      apiKey: 'secret-fish-key',
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    })

    const result = await provider.synthesize({
      script: '晚上好，欢迎来到雨夜电台。',
      hostVoice: HostVoice.DEFAULT,
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://api.fish.audio/v1/tts')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({
      'Authorization': 'Bearer secret-fish-key',
      'Content-Type': 'application/json',
      'model': FISH_AUDIO_DEFAULT_MODEL,
    })
    expect(JSON.parse(String(init?.body))).toEqual({
      text: '晚上好，欢迎来到雨夜电台。',
      format: 'mp3',
    })
    expect(result).toEqual({
      bytes: audioBytes,
      mediaType: 'audio/mpeg',
    })
  })

  it('supports custom baseURL, model override, and voiceMap reference_id', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
    )

    const provider = createFishAudioTTSProvider({
      apiKey: 'fish-key',
      baseURL: 'https://proxy.example.com/fish///',
      model: 's2.1-pro',
      voiceMap: {
        [HostVoice.DEFAULT]: 'voice-ref-123',
      },
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    })

    await provider.synthesize({
      script: '接下来这首歌很适合窗外的雨声。',
      hostVoice: HostVoice.DEFAULT,
    })

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://proxy.example.com/fish/v1/tts')
    expect(init?.headers).toMatchObject({
      model: 's2.1-pro',
    })
    expect(JSON.parse(String(init?.body))).toEqual({
      text: '接下来这首歌很适合窗外的雨声。',
      format: 'mp3',
      reference_id: 'voice-ref-123',
    })
  })

  it('forwards AbortSignal and rejects with AbortError when aborted', async () => {
    const controller = new AbortController()
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.signal).toBe(controller.signal)
      controller.abort()
      const abortError = new Error('aborted')
      abortError.name = 'AbortError'
      throw abortError
    })

    const provider = createFishAudioTTSProvider({
      apiKey: 'fish-key',
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    })

    await expect(provider.synthesize({
      script: '测试中止',
      hostVoice: HostVoice.DEFAULT,
      signal: controller.signal,
    })).rejects.toMatchObject({ name: 'AbortError' })

    // Already aborted signal fails before invoking fetch.
    fetchMock.mockClear()
    await expect(provider.synthesize({
      script: '测试提前中止',
      hostVoice: HostVoice.DEFAULT,
      signal: controller.signal,
    })).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws a sanitized error on non-2xx responses without leaking credentials or headers', async () => {
    const apiKey = 'fish-secret-999'
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(`Unauthorized for ${apiKey}`, {
        status: 401,
        headers: { 'x-debug-secret': 'sensitive-header-value' },
      }),
    )

    const provider = createFishAudioTTSProvider({
      apiKey,
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    })

    const error = await provider.synthesize({
      script: '测试鉴权失败',
      hostVoice: HostVoice.DEFAULT,
    }).catch(err => err)

    expect(error).toBeInstanceOf(FishAudioTTSError)
    expect(error.statusCode).toBe(401)
    expect(error.message).not.toContain(apiKey)
    expect(error.message).not.toContain('sensitive-header-value')
  })

  it('throws on empty response body or blank API key', async () => {
    expect(() => createFishAudioTTSProvider({ apiKey: '   ' }))
      .toThrow(FishAudioTTSError)

    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(new Uint8Array([]), { status: 200 }),
    )
    const provider = createFishAudioTTSProvider({
      apiKey: 'fish-key',
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    })

    await expect(provider.synthesize({
      script: '测试空音频',
      hostVoice: HostVoice.DEFAULT,
    })).rejects.toThrow(FishAudioTTSError)
  })
})
