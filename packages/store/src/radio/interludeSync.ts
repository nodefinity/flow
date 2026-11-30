const SENTENCE_PAUSE_RE = /[。！？.!?\n]/
const CLAUSE_PAUSE_RE = /[，、；：,;—…]/
const WHITESPACE_RE = /\s/
const ASCII_ALNUM_RE = /[a-z0-9]/i

const FALLBACK_SECONDS_PER_WEIGHT = 0.22

function getCharWeight(char: string): number {
  if (SENTENCE_PAUSE_RE.test(char))
    return 3.2
  if (CLAUSE_PAUSE_RE.test(char))
    return 1.8
  if (WHITESPACE_RE.test(char))
    return 0.25
  if (ASCII_ALNUM_RE.test(char))
    return 0.45
  return 1
}

/**
 * Reveals an interlude script progressively in sync with voice playback progress,
 * weighting punctuation pauses so visible text stays aligned with spoken audio.
 */
export function getSyncedInterludeScript(
  script: string,
  currentTime: number,
  duration: number,
): string {
  if (!script)
    return ''

  const safeCurrent = Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0
  if (safeCurrent <= 0)
    return ''

  const chars = Array.from(script)
  const weights = chars.map(getCharWeight)
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
  if (totalWeight <= 0)
    return script

  const safeDuration = Number.isFinite(duration) && duration > 0
    ? duration
    : totalWeight * FALLBACK_SECONDS_PER_WEIGHT

  const progress = Math.min(1, safeCurrent / safeDuration)
  if (progress >= 0.99)
    return script

  const targetWeight = totalWeight * progress
  let accumulated = 0
  let visibleCount = 0

  for (let i = 0; i < chars.length; i += 1) {
    accumulated += weights[i]!
    visibleCount = i + 1
    if (accumulated >= targetWeight)
      break
  }

  return chars.slice(0, visibleCount).join('')
}
