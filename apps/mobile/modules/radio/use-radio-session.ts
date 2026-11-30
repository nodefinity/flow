import type { Channel, Intervention } from '@flow/shared'
import type { MissingRadioCredentialsKind } from './configuredHost'
import { searchLocalTracks } from '@flow/database'
import { PlaybackMode, useChatTimelineStore, usePlayerStore } from '@flow/store'
import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'
import { MissingRadioCredentialsError } from './configuredHost'
import { programmeManager } from './programmeManager'
import { getRadioCredentials } from './radioCredentials'

export enum RadioStatus {
  IDLE = 'idle',
  LOADING = 'loading',
  READY = 'ready',
  MISSING_CREDENTIALS = 'missing-credentials',
  EMPTY_LIBRARY = 'empty-library',
  ERROR = 'error',
}

export enum InterventionNotice {
  NONE = 'none',
  QUEUED = 'queued',
  FAILED = 'failed',
}

async function buildIntervention(text: string): Promise<Intervention> {
  if (Platform.OS !== 'web') {
    try {
      const matches = await searchLocalTracks(text)
      const normalized = text.trim().toLocaleLowerCase()
      const exactMatch = matches.find(track => track.title.trim().toLocaleLowerCase() === normalized)
      const matchedTrack = exactMatch ?? (matches.length === 1 ? matches[0] : undefined)
      if (matchedTrack) {
        return {
          kind: 'track-request',
          text,
          trackId: matchedTrack.id,
        }
      }
    }
    catch {
      // Fall back to free-instruction when local search is unavailable.
    }
  }

  return {
    kind: 'free-instruction',
    text,
  }
}

export function useRadioSession(channel: Channel) {
  const programme = usePlayerStore.use.programme()
  const playbackMode = usePlayerStore.use.playbackMode()

  const [status, setStatus] = useState<RadioStatus>(() => {
    const state = usePlayerStore.getState()
    return state.playbackMode === PlaybackMode.RADIO && state.programme.length > 0
      ? RadioStatus.READY
      : RadioStatus.IDLE
  })
  const [missingCredentials, setMissingCredentials] = useState<MissingRadioCredentialsKind>('all')
  const [isMusicOnly, setIsMusicOnly] = useState(false)
  const [voiceUpgradeAvailable, setVoiceUpgradeAvailable] = useState(false)
  const [inputText, setInputText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [interventionNotice, setInterventionNotice] = useState<InterventionNotice>(InterventionNotice.NONE)

  const loadingRef = useRef(false)
  const loadedWithoutVoiceRef = useRef(false)
  const lastProgrammeRef = useRef(programme)

  useEffect(() => {
    if (programme !== lastProgrammeRef.current) {
      lastProgrammeRef.current = programme
      setInterventionNotice(InterventionNotice.NONE)
      if (playbackMode === PlaybackMode.RADIO && programme.length > 0)
        setStatus(RadioStatus.READY)
    }
  }, [playbackMode, programme])

  const loadChannel = useCallback(async () => {
    if (loadingRef.current)
      return

    loadingRef.current = true
    setStatus(RadioStatus.LOADING)
    setInterventionNotice(InterventionNotice.NONE)

    try {
      const credentials = await getRadioCredentials()
      const hasDeepSeek = Boolean(credentials.deepSeekApiKey?.trim())
      const hasTTS = Boolean(credentials.ttsApiKey?.trim())

      if (!hasDeepSeek) {
        setMissingCredentials(hasTTS ? 'deepseek' : 'all')
        setIsMusicOnly(false)
        setVoiceUpgradeAvailable(false)
        setStatus(RadioStatus.MISSING_CREDENTIALS)
        return
      }

      setIsMusicOnly(!hasTTS)
      setVoiceUpgradeAvailable(false)
      loadedWithoutVoiceRef.current = !hasTTS

      await programmeManager.loadChannel(channel)

      const state = usePlayerStore.getState()
      if (state.playbackMode === PlaybackMode.RADIO && state.programme.length > 0) {
        setStatus(RadioStatus.READY)
      }
      else {
        setStatus(RadioStatus.EMPTY_LIBRARY)
      }
    }
    catch (error) {
      if (error instanceof MissingRadioCredentialsError) {
        setMissingCredentials(error.missing)
        setStatus(RadioStatus.MISSING_CREDENTIALS)
      }
      else {
        setStatus(RadioStatus.ERROR)
      }
    }
    finally {
      loadingRef.current = false
    }
  }, [channel])

  useFocusEffect(useCallback(() => {
    let active = true

    getRadioCredentials()
      .then((credentials) => {
        if (!active)
          return

        const hasDeepSeek = Boolean(credentials.deepSeekApiKey?.trim())
        const hasTTS = Boolean(credentials.ttsApiKey?.trim())
        const state = usePlayerStore.getState()
        const hasActiveProgramme = state.playbackMode === PlaybackMode.RADIO && state.programme.length > 0

        setIsMusicOnly(hasDeepSeek && !hasTTS)

        if (hasActiveProgramme) {
          setStatus(RadioStatus.READY)
          setVoiceUpgradeAvailable(loadedWithoutVoiceRef.current && hasTTS)
          return
        }

        if (!hasDeepSeek) {
          setMissingCredentials(hasTTS ? 'deepseek' : 'all')
          setStatus(RadioStatus.MISSING_CREDENTIALS)
          return
        }

        void loadChannel()
      })
      .catch(() => {
        if (active)
          setStatus(RadioStatus.ERROR)
      })

    return () => {
      active = false
    }
  }, [loadChannel]))

  const submitIntervention = useCallback(async () => {
    const text = inputText.trim()
    if (!text || isSubmitting || status === RadioStatus.LOADING)
      return

    if (status === RadioStatus.MISSING_CREDENTIALS || status === RadioStatus.EMPTY_LIBRARY)
      return

    setInputText('')
    setIsSubmitting(true)
    setInterventionNotice(InterventionNotice.NONE)
    useChatTimelineStore.getState().appendMessage({
      type: 'user-turn',
      text,
      timestamp: Date.now(),
    })

    const previousProgramme = usePlayerStore.getState().programme
    try {
      const intervention = await buildIntervention(text)
      await programmeManager.handleIntervention(intervention)

      const nextProgramme = usePlayerStore.getState().programme
      if (nextProgramme === previousProgramme)
        setInterventionNotice(InterventionNotice.QUEUED)
    }
    catch (error) {
      if (error instanceof MissingRadioCredentialsError) {
        setMissingCredentials(error.missing)
        setStatus(RadioStatus.MISSING_CREDENTIALS)
      }
      else {
        setInterventionNotice(InterventionNotice.FAILED)
      }
    }
    finally {
      setIsSubmitting(false)
    }
  }, [inputText, isSubmitting, status])

  const skipSegment = useCallback(() => {
    const state = usePlayerStore.getState()
    if (state.playbackMode !== PlaybackMode.RADIO || state.programme.length === 0)
      return
    state.nextSegment()
  }, [])

  return {
    status,
    missingCredentials,
    isMusicOnly,
    voiceUpgradeAvailable,
    inputText,
    setInputText,
    isSubmitting,
    interventionNotice,
    loadChannel,
    submitIntervention,
    skipSegment,
  }
}
