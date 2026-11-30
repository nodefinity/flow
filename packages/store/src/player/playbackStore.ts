import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { storage } from '../providers/storage'
import { createSelectors } from '../utils/createSelectors'

interface PlaybackStore {
  position: number // seconds
  voicePosition: number // seconds, ephemeral
  voiceDuration: number // seconds, ephemeral

  volume: number // 0-1 default 1.0
  playbackRate: number // 0.5-2.0 default 1.0
}

interface PlaybackStoreActions {
  setPosition: (position: number) => void
  setVoiceProgress: (position: number, duration: number) => void
  resetVoiceProgress: () => void

  setVolume: (volume: number) => void
  setPlaybackRate: (rate: number) => void

  reset: () => void
}

const playbackStoreBase = create<PlaybackStore & PlaybackStoreActions>()(persist(
  set => ({
    position: 0,
    voicePosition: 0,
    voiceDuration: 0,
    volume: 1.0,
    playbackRate: 1.0,

    // Actions
    setPosition: (position) => {
      set({ position })
    },

    setVoiceProgress: (voicePosition, voiceDuration) => {
      set({
        voicePosition: Math.max(0, voicePosition),
        voiceDuration: Math.max(0, voiceDuration),
      })
    },

    resetVoiceProgress: () => {
      set({
        voicePosition: 0,
        voiceDuration: 0,
      })
    },

    setVolume: (volume) => {
      set({ volume: Math.max(0, Math.min(1, volume)) })
    },

    setPlaybackRate: (rate) => {
      set({ playbackRate: Math.max(0.5, Math.min(2.0, rate)) })
    },

    reset: () => {
      set({
        position: 0,
        voicePosition: 0,
        voiceDuration: 0,
        volume: 1.0,
        playbackRate: 1.0,
      })
    },
  }),
  {
    name: 'playback-store',
    storage,
    partialize: state => ({
      position: state.position,
      volume: state.volume,
      playbackRate: state.playbackRate,
    }),
  },
))

export const usePlaybackStore = createSelectors(playbackStoreBase)
