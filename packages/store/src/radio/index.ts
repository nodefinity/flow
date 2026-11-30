export { DEFAULT_MINIMUM_CANDIDATE_TRACKS, resolveCandidateTracks } from './candidateTracks'
export type { ResolveCandidateTracksOptions } from './candidateTracks'
export { ProgrammeGenerationReason } from './contracts'
export type { HostPlan, HostPlanItem, HostPlanner, ProgrammeGenerationRequest, ProgrammeHost, RadioSessionContext } from './contracts'
export { createDeepSeekHostPlanner, DEEPSEEK_HOST_MODEL } from './deepSeekHostPlanner'
export type { DeepSeekHostPlannerOptions, HostProviderDiagnostic } from './deepSeekHostPlanner'
export {
  createFishAudioTTSProvider,
  FISH_AUDIO_DEFAULT_BASE_URL,
  FISH_AUDIO_DEFAULT_MODEL,
  FishAudioTTSError,
} from './fishAudioTtsProvider'
export type { FishAudioTTSProviderOptions } from './fishAudioTtsProvider'
export { HOST_POLICY_V1 } from './hostPolicy'
export type { HostPolicy } from './hostPolicy'
export { createProgrammeHost, InvalidHostPlanError, validateHostPlan } from './hostService'
export type { ProgrammeHostDiagnosticEvent, ProgrammeHostOptions } from './hostService'
export { getSyncedInterludeScript } from './interludeSync'
export type { MusicLibrary, MusicSearchContext, MusicToolSession } from './musicTools'
export { ProgrammeManager } from './programmeManager'
export type { ProgrammeManagerOptions, ProgrammePlayer, ProgrammePlayerSnapshot } from './programmeManager'
export { createTextChatClient, TextChatError, TextChatErrorCode } from './textChat'
export type { TextChatRequest, TextHostEvent } from './textChat'
export { createTextHost } from './textHost'
export type { InterludeAudioCache, InterludeAudioCacheRequest, SynthesizedAudio, TTSProvider, TTSRequest } from './tts'
