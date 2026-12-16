import { useEffect, useState, useSyncExternalStore } from 'react'
import type { CascadeStep } from '../utils/cascadeAnalysis'

export type PlaybackSpeed = 0.5 | 1 | 2 | 4
export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'completed'

export interface CascadePlayback {
  readonly status: PlaybackStatus
  /** Zero-based group position. -1 means no events revealed yet. */
  readonly stepIndex: number
  readonly currentStep: CascadeStep | null
  readonly totalSteps: number
  readonly speed: PlaybackSpeed
  readonly reducedMotion: boolean
  play(): void
  pause(): void
  replay(): void
  reset(): void
  previousStep(): void
  nextStep(): void
  setSpeed(speed: PlaybackSpeed): void
}

const motionQuery = '(prefers-reduced-motion: reduce)'

function motionPreference() {
  return typeof window !== 'undefined' && !!window.matchMedia?.(motionQuery).matches
}

function subscribeMotion(notify: () => void) {
  const media = window.matchMedia?.(motionQuery)
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}

interface Cursor {
  steps: readonly CascadeStep[]
  scenarioKey: string
  index: number
  status: PlaybackStatus
}

/** Pass a stable, sorted analysis.steps array. Replacing it or changing the
 * scenario key resets playback. Reduced motion keeps manual stepping available.
 */
export function useCascadePlayback(
  steps: readonly CascadeStep[],
  scenarioKey: string,
): CascadePlayback {
  const reducedMotion = useSyncExternalStore(subscribeMotion, motionPreference, () => true)
  const [speed, setSpeed] = useState<PlaybackSpeed>(1)
  const initial: Cursor = { steps, scenarioKey, index: -1, status: 'idle' }
  const [cursor, setCursor] = useState(initial)
  const last = steps.length - 1

  // Reset before children can render an event from a previous result.
  if (cursor.steps !== steps || cursor.scenarioKey !== scenarioKey) {
    setCursor(initial)
  } else if (reducedMotion && cursor.status === 'playing') {
    setCursor({ ...cursor, status: 'paused' })
  }

  useEffect(() => {
    if (cursor.status !== 'playing' || reducedMotion) return
    // Presentation cadence only. Step numbers are evaluation sequence labels.
    const timer = window.setTimeout(() => {
      setCursor(previous => {
        if (previous !== cursor) return previous
        const index = previous.index + 1
        return { ...previous, index, status: index >= last ? 'completed' : 'playing' }
      })
    }, 800 / speed)
    return () => window.clearTimeout(timer)
  }, [cursor, last, speed, reducedMotion])

  function start(restart: boolean) {
    if (last < 0) return
    setCursor(previous => {
      if (!restart && (previous.status === 'playing' || previous.index === last)) return previous
      const index = restart || previous.index < 0 ? 0 : previous.index
      const status = index === last ? 'completed' : reducedMotion ? 'paused' : 'playing'
      return { ...previous, index, status }
    })
  }

  function move(delta: number) {
    if (last < 0) return
    setCursor(previous => {
      const index = Math.max(-1, Math.min(last, previous.index + delta))
      const status = index < 0 ? 'idle' : index === last ? 'completed' : 'paused'
      return { ...previous, index, status }
    })
  }

  return {
    status: cursor.status,
    stepIndex: cursor.index,
    currentStep: steps[cursor.index] ?? null,
    totalSteps: steps.length,
    speed,
    reducedMotion,
    play: () => start(false),
    pause: () => setCursor(previous => previous.status === 'playing'
      ? { ...previous, status: 'paused' } : previous),
    replay: () => start(true),
    reset: () => setCursor(initial),
    previousStep: () => move(-1),
    nextStep: () => move(1),
    setSpeed,
  }
}
