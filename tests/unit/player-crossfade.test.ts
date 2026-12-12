import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MUSIC_SETS } from '../../content/music'
import {
  __getStateForTests,
  __isFadingForTests,
  __resetPlayerForTests,
  __setAudioFactoryForTests,
  nextTrack,
  peekAudio,
  playQueue,
  previousTrack,
  restorePlayback,
  seekTo,
  setVolume,
  stopPlayer,
  toggleMute,
  togglePlay,
  type PlayerTrack,
} from '../../renderer/player'

// Two-deck crossfade engine tests: fake audio elements (deterministic
// play/pause/ended/error/canplay) plus fake timers for the 5-second
// fade clock. Each test owns fresh decks via the factory seam.

type Listener = () => void

class FakeAudio {
  src = ''
  currentTime = 0
  duration = Number.NaN
  volume = 1
  muted = false
  preload = ''
  readyState = 0
  paused = true
  style = { display: '' }
  failPlay = false
  private listeners = new Map<string, Set<Listener>>()

  play(): Promise<void> {
    if (this.failPlay) return Promise.reject(new Error('play refused'))
    this.paused = false
    this.emit('play')
    return Promise.resolve()
  }

  pause(): void {
    if (!this.paused) {
      this.paused = true
      this.emit('pause')
    }
  }

  load(): void {
    if (this.src === '') this.readyState = 0
  }

  removeAttribute(name: string): void {
    if (name === 'src') this.src = ''
  }

  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>()
    set.add(listener)
    this.listeners.set(type, set)
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener)
  }

  /** Harness: fire a listener event. */
  emit(type: string): void {
    this.listeners.get(type)?.forEach((listener) => listener())
  }

  /** Harness: metadata arrives (duration known). */
  __metadata(duration: number): void {
    this.duration = duration
    this.emit('loadedmetadata')
    this.emit('durationchange')
  }

  /** Harness: playback reaches `time`. */
  __time(time: number): void {
    this.currentTime = time
    this.emit('timeupdate')
  }

  /** Harness: the deck plays to its end (no pause event, like real media). */
  __ended(): void {
    this.paused = true
    this.emit('ended')
  }

  /** Harness: enough audio buffered to start a fade. */
  __canplay(): void {
    this.readyState = 4
    this.emit('canplay')
  }

  /** Harness: the deck's load fails. */
  __error(): void {
    this.emit('error')
  }
}

const TRACKS: PlayerTrack[] = [
  { file: 'a.mp3', title: 'Song A', duration: '3:00', src: 'https://media.test/a.mp3' },
  { file: 'b.mp3', title: 'Song B', duration: '3:00', src: 'https://media.test/b.mp3' },
  { file: 'c.mp3', title: 'Song C', duration: '3:00', src: 'https://media.test/c.mp3' },
]

/** Every deck the engine creates, in creation order (deck 0 first). */
let created: FakeAudio[] = []

function stubStorage(initial: Record<string, string> = {}): Map<string, string> {
  const map = new Map(Object.entries(initial))
  vi.stubGlobal('localStorage', {
    getItem: (key: string): string | null => map.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      map.set(key, value)
    },
    removeItem: (key: string): void => {
      map.delete(key)
    },
  })
  return map
}

/** Start the queue at `index` with a 180s track ready on the primary deck. */
function startAt(index = 0): FakeAudio {
  playQueue('test', 'Test set', TRACKS, index)
  const el = created[0]
  if (el === undefined) throw new Error('no deck created')
  el.__metadata(180)
  return el
}

/** Drive to the fade mark with a ready incoming deck; returns [outgoing, incoming]. */
function armAutoFade(outgoing: FakeAudio, atTime = 170): [FakeAudio, FakeAudio] {
  outgoing.__time(atTime)
  const incoming = created[1]
  if (incoming === undefined) throw new Error('no second deck')
  expect(incoming.src).toBe(TRACKS[1]?.src)
  incoming.__canplay()
  return [outgoing, incoming]
}

beforeEach(() => {
  created = []
  __resetPlayerForTests()
  __setAudioFactoryForTests(() => {
    const fake = new FakeAudio()
    created.push(fake)
    return fake as unknown as HTMLAudioElement
  })
  vi.useFakeTimers()
})

afterEach(() => {
  __resetPlayerForTests()
  __setAudioFactoryForTests(null)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('automatic crossfade', () => {
  it('preloads early, then fades across the last 5 seconds', () => {
    const outgoing = startAt()
    expect(__getStateForTests().playing).toBe(true)

    // 12s out: no preload yet.
    outgoing.__time(168)
    expect(created[1]?.src).toBe('')

    // 10s out: the incoming track preloads.
    const [, incoming] = armAutoFade(outgoing)

    // Above the fade mark: still the outgoing song.
    outgoing.__time(174.9)
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().index).toBe(0)

    // At 5s remaining the fade begins: the displayed track and the
    // primary deck switch while the outgoing deck is still audible.
    outgoing.__time(175)
    expect(__isFadingForTests()).toBe(true)
    expect(__getStateForTests().index).toBe(1)
    expect(peekAudio()).toBe(incoming as unknown as HTMLAudioElement)
    expect(outgoing.paused).toBe(false)
    expect(incoming.paused).toBe(false)
    expect(outgoing.volume).toBeCloseTo(1, 3)
    expect(incoming.volume).toBeCloseTo(0, 3)

    // Mid-fade the decks meet halfway.
    vi.advanceTimersByTime(2500)
    expect(outgoing.volume).toBeCloseTo(0.5, 2)
    expect(incoming.volume).toBeCloseTo(0.5, 2)
    expect(__getStateForTests().playing).toBe(true)

    // At 5s the outgoing deck stops and the incoming deck owns full volume.
    vi.advanceTimersByTime(2500)
    expect(__isFadingForTests()).toBe(false)
    expect(outgoing.paused).toBe(true)
    expect(outgoing.src).toBe('')
    expect(incoming.volume).toBeCloseTo(1, 3)
    expect(__getStateForTests().playing).toBe(true)
  })

  it('caps the fade at the remaining time', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    // 2s of material left: a 2s fade, not 5s.
    outgoing.__time(178)
    expect(__isFadingForTests()).toBe(true)
    vi.advanceTimersByTime(1000)
    expect(outgoing.volume).toBeCloseTo(0.5, 2)
    expect(incoming.volume).toBeCloseTo(0.5, 2)
    vi.advanceTimersByTime(1000)
    expect(__isFadingForTests()).toBe(false)
    expect(incoming.volume).toBeCloseTo(1, 3)
    expect(outgoing.paused).toBe(true)
  })

  it('falls back to the ended step when the incoming track errors', () => {
    const outgoing = startAt()
    outgoing.__time(170)
    const incoming = created[1]
    if (incoming === undefined) throw new Error('no second deck')
    incoming.__error()

    // The fade mark passes with no fade: the outgoing song plays on.
    outgoing.__time(175)
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().index).toBe(0)
    expect(outgoing.paused).toBe(false)

    // The old step still advances at the end.
    outgoing.__time(180)
    outgoing.__ended()
    expect(__getStateForTests().index).toBe(1)
    expect(outgoing.src).toBe(TRACKS[1]?.src)
    expect(outgoing.paused).toBe(false)
  })

  it('falls back to the ended step when the incoming track is not ready in time', () => {
    const outgoing = startAt()
    outgoing.__time(170)
    // Preloaded but never buffering: no canplay, no error.
    outgoing.__time(175)
    expect(__isFadingForTests()).toBe(false)
    outgoing.__ended()
    expect(__getStateForTests().index).toBe(1)
    expect(outgoing.src).toBe(TRACKS[1]?.src)
    expect(outgoing.paused).toBe(false)
  })

  it('never fades a track with unknown duration', () => {
    const outgoing = startAt()
    outgoing.duration = Number.NaN
    outgoing.__time(170)
    expect(created[1]?.src).toBe('')
    outgoing.__ended()
    expect(__getStateForTests().index).toBe(1)
    expect(__isFadingForTests()).toBe(false)
  })

  it('completes the transition when the outgoing deck ends mid-fade', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    outgoing.__time(175)
    expect(__isFadingForTests()).toBe(true)
    vi.advanceTimersByTime(1000)
    outgoing.__ended()
    expect(__isFadingForTests()).toBe(false)
    expect(incoming.volume).toBeCloseTo(1, 3)
    expect(__getStateForTests().index).toBe(1)
    // The new primary steps onward at its own end.
    incoming.__metadata(180)
    incoming.__ended()
    expect(__getStateForTests().index).toBe(2)
  })

  it('advances once when the incoming track proves broken after the fade', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    outgoing.__time(175)
    // The outgoing song ends under the fade, completing it — then the
    // incoming track errors before playing a sample.
    outgoing.__ended()
    expect(__isFadingForTests()).toBe(false)
    incoming.__error()
    expect(__getStateForTests().index).toBe(2)
    expect(incoming.src).toBe(TRACKS[2]?.src)
    expect(incoming.paused).toBe(false)
    // No cascade: one recovery skip per transition.
    incoming.__error()
    expect(__getStateForTests().index).toBe(2)
  })

  it('crossfades a one-song queue into itself', () => {
    const solo: PlayerTrack[] = [TRACKS[0] as PlayerTrack]
    playQueue('test', 'Test set', solo, 0)
    const outgoing = created[0]
    const incoming = created[1]
    if (outgoing === undefined || incoming === undefined) throw new Error('no decks')
    outgoing.__metadata(180)
    outgoing.__time(170)
    expect(incoming.src).toBe(TRACKS[0]?.src)
    incoming.__canplay()
    outgoing.__time(175)
    expect(__isFadingForTests()).toBe(true)
    vi.advanceTimersByTime(5000)
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().playing).toBe(true)
    expect(peekAudio()).toBe(incoming as unknown as HTMLAudioElement)
  })
})

describe('manual skip', () => {
  it('crossfades immediately on next and previous', () => {
    const deck0 = startAt()
    deck0.__time(30)
    nextTrack()
    const deck1 = created[1]
    if (deck1 === undefined) throw new Error('no second deck')
    expect(__isFadingForTests()).toBe(true)
    expect(__getStateForTests().index).toBe(1)
    expect(deck1.src).toBe(TRACKS[1]?.src)
    expect(deck1.paused).toBe(false)
    vi.advanceTimersByTime(2500)
    expect(deck0.volume).toBeCloseTo(0.5, 2)
    expect(deck1.volume).toBeCloseTo(0.5, 2)
    vi.advanceTimersByTime(2500)
    expect(__isFadingForTests()).toBe(false)
    expect(deck0.paused).toBe(true)
    expect(deck1.volume).toBeCloseTo(1, 3)

    // Previous alternates back onto the first deck.
    deck1.__metadata(180)
    deck1.__time(40)
    previousTrack()
    expect(__isFadingForTests()).toBe(true)
    expect(__getStateForTests().index).toBe(0)
    expect(deck0.src).toBe(TRACKS[0]?.src)
    vi.advanceTimersByTime(5000)
    expect(__isFadingForTests()).toBe(false)
    expect(deck0.volume).toBeCloseTo(1, 3)
    expect(deck1.paused).toBe(true)
  })

  it('caps a manual fade at the outgoing remaining time', () => {
    const deck0 = startAt()
    deck0.__time(178)
    nextTrack()
    expect(__isFadingForTests()).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().index).toBe(1)
  })

  it('switches instantly (no fade) while paused', () => {
    const deck0 = startAt()
    deck0.__time(30)
    togglePlay()
    expect(deck0.paused).toBe(true)
    nextTrack()
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().index).toBe(1)
    expect(deck0.src).toBe(TRACKS[1]?.src)
    expect(deck0.paused).toBe(false)
  })

  it('restores the outgoing song when the incoming deck errors mid-fade', () => {
    const deck0 = startAt()
    deck0.__time(30)
    nextTrack()
    const deck1 = created[1]
    if (deck1 === undefined) throw new Error('no second deck')
    vi.advanceTimersByTime(1000)
    deck1.__error()
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().index).toBe(0)
    expect(__getStateForTests().playing).toBe(true)
    expect(deck0.paused).toBe(false)
    expect(deck0.volume).toBeCloseTo(1, 3)
    expect(deck1.paused).toBe(true)
    expect(deck1.src).toBe('')
    expect(peekAudio()).toBe(deck0 as unknown as HTMLAudioElement)
  })

  it('restores the outgoing song when the incoming deck refuses to play', async () => {
    startAt()
    const deck1 = created[1]
    if (deck1 === undefined) throw new Error('no second deck')
    deck1.failPlay = true
    nextTrack()
    expect(__isFadingForTests()).toBe(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().index).toBe(0)
    expect(__getStateForTests().playing).toBe(true)
  })

  it('retargets cleanly on a rapid double skip', () => {
    const deck0 = startAt()
    deck0.__time(30)
    nextTrack()
    nextTrack()
    const deck1 = created[1]
    if (deck1 === undefined) throw new Error('no second deck')
    expect(__getStateForTests().index).toBe(2)
    expect(deck0.src).toBe(TRACKS[2]?.src)
    expect(deck0.paused).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(__isFadingForTests()).toBe(false)
    expect(deck0.volume).toBeCloseTo(1, 3)
    expect(deck1.paused).toBe(true)
    expect(__getStateForTests().playing).toBe(true)
  })
})

describe('volume ceiling and mute mid-fade', () => {
  it('re-targets both decks when the slider moves mid-fade', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    outgoing.__time(175)
    vi.advanceTimersByTime(2500)
    setVolume(0.4)
    expect(outgoing.volume).toBeCloseTo(0.2, 2)
    expect(incoming.volume).toBeCloseTo(0.2, 2)
    vi.advanceTimersByTime(2500)
    expect(incoming.volume).toBeCloseTo(0.4, 3)
  })

  it('silences both decks on mute and restores the ramp on unmute', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    outgoing.__time(175)
    vi.advanceTimersByTime(2500)
    toggleMute()
    expect(outgoing.volume).toBe(0)
    expect(incoming.volume).toBe(0)
    expect(outgoing.muted).toBe(true)
    expect(incoming.muted).toBe(true)
    toggleMute()
    expect(outgoing.volume).toBeCloseTo(0.5, 2)
    expect(incoming.volume).toBeCloseTo(0.5, 2)
    vi.advanceTimersByTime(2500)
    expect(incoming.volume).toBeCloseTo(1, 3)
  })
})

describe('pause and resume mid-fade', () => {
  it('freezes the fade with no deck playing, then completes it', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    outgoing.__time(175)
    vi.advanceTimersByTime(2000)
    expect(outgoing.volume).toBeCloseTo(0.6, 2)
    expect(incoming.volume).toBeCloseTo(0.4, 2)

    togglePlay()
    expect(outgoing.paused).toBe(true)
    expect(incoming.paused).toBe(true)
    expect(__getStateForTests().playing).toBe(false)
    expect(__isFadingForTests()).toBe(true)

    // The frozen fade holds its gains: never both full, never drifting.
    vi.advanceTimersByTime(5000)
    expect(outgoing.volume).toBeCloseTo(0.6, 2)
    expect(incoming.volume).toBeCloseTo(0.4, 2)

    togglePlay()
    expect(outgoing.paused).toBe(false)
    expect(incoming.paused).toBe(false)
    // The resumed ramp still sums to the ceiling at every step.
    for (let step = 0; step < 6; step += 1) {
      vi.advanceTimersByTime(500)
      expect(outgoing.volume + incoming.volume).toBeCloseTo(1, 2)
    }
    expect(__isFadingForTests()).toBe(false)
    expect(incoming.volume).toBeCloseTo(1, 3)
    expect(outgoing.paused).toBe(true)
    expect(__getStateForTests().playing).toBe(true)
  })
})

describe('stop mid-fade', () => {
  it('halts both decks and clears playback state', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    outgoing.__time(175)
    vi.advanceTimersByTime(2000)
    stopPlayer()
    expect(outgoing.paused).toBe(true)
    expect(incoming.paused).toBe(true)
    expect(outgoing.src).toBe('')
    expect(incoming.src).toBe('')
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests()).toEqual({ groupKey: null, groupLabel: null, queue: [], index: -1, playing: false })
    // No stranded timer revives anything.
    vi.advanceTimersByTime(10000)
    expect(__getStateForTests().playing).toBe(false)
  })
})

describe('seeking', () => {
  it('cancels a live fade: the incoming deck keeps full volume', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    outgoing.__time(175)
    vi.advanceTimersByTime(2000)
    seekTo(30)
    expect(__isFadingForTests()).toBe(false)
    expect(__getStateForTests().index).toBe(1)
    expect(incoming.volume).toBeCloseTo(1, 3)
    expect(incoming.currentTime).toBe(30)
    expect(outgoing.paused).toBe(true)
    expect(outgoing.src).toBe('')
    // The cancelled fade stays cancelled.
    vi.advanceTimersByTime(5000)
    expect(__isFadingForTests()).toBe(false)
    expect(incoming.volume).toBeCloseTo(1, 3)
  })

  it('starts the fade when seeking into the last 5 seconds', () => {
    const outgoing = startAt()
    outgoing.__time(100)
    expect(__isFadingForTests()).toBe(false)
    seekTo(177)
    const incoming = created[1]
    if (incoming === undefined) throw new Error('no second deck')
    expect(incoming.src).toBe(TRACKS[1]?.src)
    incoming.__canplay()
    expect(__isFadingForTests()).toBe(true)
    expect(__getStateForTests().index).toBe(1)
    // 3s of material left: a 3s fade.
    vi.advanceTimersByTime(3000)
    expect(__isFadingForTests()).toBe(false)
    expect(incoming.volume).toBeCloseTo(1, 3)
  })

  it('re-arms the trigger when seeking back out of the last seconds', () => {
    const outgoing = startAt()
    const [, incoming] = armAutoFade(outgoing)
    expect(incoming.src).toBe(TRACKS[1]?.src)
    seekTo(20)
    expect(__isFadingForTests()).toBe(false)
    outgoing.__time(175)
    expect(__isFadingForTests()).toBe(true)
    expect(__getStateForTests().index).toBe(1)
  })
})

describe('persistence across fades', () => {
  it('records the incoming track and never restores a half-finished fade', () => {
    const store = stubStorage()
    const set = MUSIC_SETS[0]
    if (set === undefined) throw new Error('no music set')
    playQueue(set.key, set.label, set.tracks, 0)
    const outgoing = created[0]
    if (outgoing === undefined) throw new Error('no deck')
    outgoing.__metadata(180)
    outgoing.__time(170)
    const incoming = created[1]
    if (incoming === undefined) throw new Error('no second deck')
    incoming.__canplay()
    outgoing.__time(175)
    expect(__isFadingForTests()).toBe(true)
    expect(store.get('hues.player')).toBe(`{"groupKey":"${set.key}","index":1}`)

    // A reload restores the incoming track paused at its start — one
    // deck, no fade, no timers.
    __resetPlayerForTests()
    created = []
    restorePlayback()
    expect(__getStateForTests().index).toBe(1)
    expect(__getStateForTests().playing).toBe(false)
    expect(__isFadingForTests()).toBe(false)
    const restored = peekAudio() as unknown as FakeAudio | null
    expect(restored?.src).toBe(set.tracks[1]?.src)
    expect(restored?.paused).toBe(true)
    vi.advanceTimersByTime(10000)
    expect(__isFadingForTests()).toBe(false)
  })
})
