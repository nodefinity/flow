import { describe, expect, it } from 'vitest'
import { getSyncedInterludeScript } from './interludeSync'

describe('getSyncedInterludeScript', () => {
  const script = '晚上好，欢迎来到雨夜电台。接下来为你播放第一首歌。'

  it('returns empty string before playback advances', () => {
    expect(getSyncedInterludeScript(script, 0, 6)).toBe('')
    expect(getSyncedInterludeScript(script, -1, 6)).toBe('')
    expect(getSyncedInterludeScript('', 3, 6)).toBe('')
  })

  it('reveals characters monotonically as currentTime progresses', () => {
    const t1 = getSyncedInterludeScript(script, 1, 6)
    const t2 = getSyncedInterludeScript(script, 3, 6)
    const t3 = getSyncedInterludeScript(script, 5, 6)

    expect(t1.length).toBeGreaterThan(0)
    expect(t2.length).toBeGreaterThan(t1.length)
    expect(t3.length).toBeGreaterThan(t2.length)
    expect(script.startsWith(t1)).toBe(true)
    expect(script.startsWith(t2)).toBe(true)
    expect(script.startsWith(t3)).toBe(true)
  })

  it('returns the full script near or past completion', () => {
    expect(getSyncedInterludeScript(script, 5.95, 6)).toBe(script)
    expect(getSyncedInterludeScript(script, 6, 6)).toBe(script)
    expect(getSyncedInterludeScript(script, 8, 6)).toBe(script)
  })

  it('handles unknown duration by falling back to estimated speaking pace', () => {
    const partial = getSyncedInterludeScript(script, 1.5, 0)
    expect(partial.length).toBeGreaterThan(0)
    expect(partial.length).toBeLessThan(script.length)
    expect(script.startsWith(partial)).toBe(true)
  })
})
