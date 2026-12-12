import { useEffect, useReducer, useSyncExternalStore } from 'react'
import { MUSIC_SETS, musicSetByKey, type MusicTrack } from '../content/music'

/**
 * The Sound of Hues — the shell's one audio engine (Nadia §4.4).
 *
 * Ported from src/components/MusicPlayer.tsx: module-level audio
 * elements plus a tiny external store. The elements and their state
 * live OUTSIDE the React tree, so client-side navigation (which swaps
 * route components but keeps the shell alive) never interrupts
 * playback. Player state is shell state, never route state: /music is
 * a view onto this engine, and the MiniPlayer is its shell bar.
 *
 * Carried over: sets as queues, auto-advance within a set (wrapping),
 * per-song play, Media Session integration. New with the shell:
 * an interrupted session restores paused at the same song (never
 * auto-playing) from the persisted set key + index — the queue itself
 * rebuilds from content/music.ts, never from storage.
 *
 * Volume and mute (Dustin 2026-12-10: the header player carries the
 * full transport, superseding old-site parity): a volume value plus a
 * mute toggle applied to both decks, persisted under its own storage
 * key so stopping playback never wipes the preference.
 *
 * Crossfade (Dustin 2026-12-11): two decks alternate tracks. The
 * outgoing deck fades from the visitor's volume to silence while the
 * incoming deck fades from silence to the visitor's volume over the
 * same window. Automatic advance starts the fade when the playing
 * track reaches its last CROSSFADE_SECONDS (the incoming track is
 * preloaded ahead of that mark); manual skips fade immediately. The
 * visitor's volume/mute is the ceiling at every moment of a fade.
 * Crossfade state is runtime-only — persistence still records just
 * the set key + index, so a reload never restores a half-finished
 * fade.
 */

export type PlayerTrack = MusicTrack

export interface PlayerState {
  groupKey: string | null
  groupLabel: string | null
  queue: PlayerTrack[]
  index: number
  playing: boolean
}

export interface PlayerVolume {
  volume: number
  muted: boolean
}

const IDLE: PlayerState = {
  groupKey: null,
  groupLabel: null,
  queue: [],
  index: -1,
  playing: false,
}

const STORAGE_KEY = 'hues.player'

/** The two-deck crossfade length (Dustin 2026-12-11: 5 seconds). */
export const CROSSFADE_SECONDS = 5

const CROSSFADE_MS = CROSSFADE_SECONDS * 1000

/**
 * How far ahead of the fade mark the incoming track starts loading:
 * preload begins when the playing track's remaining time drops to
 * CROSSFADE_SECONDS + PRELOAD_LEAD_SECONDS, so the next song is
 * buffered before its fade starts.
 */
const PRELOAD_LEAD_SECONDS = 5
const PRELOAD_AT_SECONDS = CROSSFADE_SECONDS + PRELOAD_LEAD_SECONDS

/** Fade-volume refresh cadence; also the shortest fade honored. */
const FADE_TICK_MS = 100

/** HTMLMediaElement.HAVE_CURRENT_DATA — enough audio to start a fade. */
const READY_TO_FADE = 2

let state: PlayerState = IDLE

/** The two decks; deck `primary` carries the displayed track. */
let decks: [HTMLAudioElement | null, HTMLAudioElement | null] = [null, null]
let primary = 0

interface FadeState {
  /** The deck fading out (always the non-primary deck). */
  outDeck: number
  /** The displayed index the fade started from (unwind target). */
  outIndex: number
  durationMs: number
  elapsedMs: number
  startedAt: number
  /** Last applied 0..1 progress (volume re-targeting reads this). */
  progress: number
  paused: boolean
}

let fade: FadeState | null = null
let fadeTimer: ReturnType<typeof setInterval> | null = null

interface PreloadState {
  /** The playing index the preload was armed for. */
  forIndex: number
  ready: boolean
  failed: boolean
}

let preload: PreloadState | null = null

/**
 * The displayed index whose fade just completed. Only used to catch
 * the narrow post-fade hole: the outgoing deck ended naturally mid
 * fade (completing the transition) and the incoming track then turns
 * out broken — that error advances once instead of stranding a
 * silent primary. Cleared by any audible playback, seek, or load.
 */
let completedFadeIndex: number | null = null

const listeners = new Set<() => void>()

type AudioFactory = () => HTMLAudioElement

let audioFactory: AudioFactory = () => new Audio()

// Volume preference: module-level beside playback state (never inside
// it — stopping playback resets playback state to idle but must keep
// the visitor's volume). Shares the listener set, so one emit wakes
// both the playback and the volume snapshots below.
const VOLUME_STORAGE_KEY = 'hues.player.volume'
const FULL_VOLUME = 1

let volume = FULL_VOLUME
let muted = false
let volumeRestored = false

// The volume snapshot MUST be reference-stable while the values are
// unchanged: useSyncExternalStore compares snapshots with Object.is,
// and a fresh object per call reads as a hydration mismatch (React
// #418) plus an infinite re-render loop. Mutated only beside volume.
let volumeSnapshot: PlayerVolume = { volume: FULL_VOLUME, muted: false }
const SERVER_VOLUME_SNAPSHOT: PlayerVolume = { volume: FULL_VOLUME, muted: false }

function syncVolumeSnapshot(): void {
  volumeSnapshot = { volume, muted }
}

function emit(): void {
  listeners.forEach((listener) => listener())
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

function getSnapshot(): PlayerState {
  return state
}

function getServerSnapshot(): PlayerState {
  return IDLE
}

export function usePlayerState(): PlayerState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function currentTrack(player: PlayerState): PlayerTrack | null {
  return player.index >= 0 ? (player.queue[player.index] ?? null) : null
}

function setState(patch: Partial<PlayerState>): void {
  state = { ...state, ...patch }
  persist()
  emit()
  syncMediaSession()
}

function syncMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return
  }
  const song = currentTrack(state)
  try {
    if (song === null) {
      navigator.mediaSession.metadata = null
      navigator.mediaSession.playbackState = 'none'
      return
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.title,
      artist: 'Hues Floral Park',
      album: 'The Sound of Hues',
    })
    navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused'
  } catch {
    /* MediaSession is a progressive enhancement — never break playback */
  }
}

/** Wrap-around queue step (pure: unit-tested). */
export function stepIndex(index: number, delta: number, length: number): number {
  if (length <= 0) return -1
  return (index + delta + length) % length
}

/**
 * Manual skip: crossfade immediately when the skip interrupts audible
 * playback, otherwise switch to the target and play it (a skip while
 * paused is an instant switch, never a fade out of silence).
 */
function manualStep(delta: number): void {
  if (state.queue.length === 0) return
  const target = stepIndex(state.index, delta, state.queue.length)
  if (target < 0) return
  ensureDecks()
  const el = decks[primary]
  if (el !== null && !el.paused) {
    const remaining = remainingTime(el)
    const fadeSeconds = remaining === null ? CROSSFADE_SECONDS : Math.min(CROSSFADE_SECONDS, remaining)
    if (fadeSeconds <= 0) {
      hardLoad(target)
      return
    }
    beginFadeTo(target, fadeSeconds, false)
    return
  }
  hardLoad(target)
}

/** The next song in the set, wrapping — the MiniPlayer's next control. */
export function nextTrack(): void {
  manualStep(1)
}

/** The previous song in the set, wrapping — the header transport and Media Session. */
export function previousTrack(): void {
  manualStep(-1)
}

/**
 * The classic single-deck load: tear down any fade, stop the idle
 * deck, and play the target on the primary deck at full ceiling.
 * Serves the `ended` fallback, skips while paused, and fresh starts.
 */
function hardLoad(index: number): void {
  if (state.queue.length === 0) return
  const song = state.queue[index]
  if (song === undefined) return
  ensureDecks()
  cancelFade()
  preload = null
  completedFadeIndex = null
  stopDeck(1 - primary)
  const el = decks[primary]
  if (el === null) return
  setState({ index })
  if (!sameSrc(el, song.src)) {
    el.src = song.src
  }
  el.currentTime = 0
  applyDeckVolume(el, 1)
  void el.play().catch(() => {})
}

/** Remaining playback time in seconds, or null when unknowable. */
function remainingTime(el: HTMLAudioElement): number | null {
  const duration = el.duration
  if (!Number.isFinite(duration) || duration <= 0) return null
  if (!Number.isFinite(el.currentTime) || el.currentTime < 0) return null
  return Math.max(0, duration - el.currentTime)
}

function clearFadeTimer(): void {
  if (fadeTimer !== null) {
    clearInterval(fadeTimer)
    fadeTimer = null
  }
}

function startFadeTimer(): void {
  clearFadeTimer()
  fadeTimer = setInterval(fadeTick, FADE_TICK_MS)
}

function fadeTick(): void {
  if (fade === null || fade.paused) return
  const elapsed = fade.elapsedMs + (Date.now() - fade.startedAt)
  const progress = Math.min(1, elapsed / fade.durationMs)
  fade.progress = progress
  applyFadeVolumes(progress)
  if (progress >= 1) finishFade()
}

/**
 * Start the crossfade into `targetIndex` over `fadeSeconds`
 * (pre-clamped by the caller to what the outgoing material
 * supports). The incoming deck becomes primary and the displayed
 * track switches the moment the fade begins; progress and seeking
 * follow it from then on.
 */
function beginFadeTo(targetIndex: number, fadeSeconds: number, startPaused: boolean): void {
  const song = state.queue[targetIndex]
  if (song === undefined) return
  ensureDecks()
  const out = primary
  const incoming = 1 - primary
  const inEl = decks[incoming]
  if (inEl === null) return
  if (fade !== null) {
    // A previous fade is underway (rapid double skip): its outgoing
    // deck is this fade's incoming deck — stop it for a clean load.
    clearFadeTimer()
    stopDeck(incoming)
    fade = null
    inEl.src = song.src
  } else if (!sameSrc(inEl, song.src)) {
    stopDeck(incoming)
    inEl.src = song.src
  }
  // When the incoming deck already carries the target (the auto path's
  // preload), its buffered audio is left untouched.
  inEl.preload = 'auto'
  const durationMs = Math.max(FADE_TICK_MS, Math.min(CROSSFADE_MS, fadeSeconds * 1000))
  primary = incoming
  preload = null
  completedFadeIndex = null
  fade = {
    outDeck: out,
    outIndex: state.index,
    durationMs,
    elapsedMs: 0,
    startedAt: Date.now(),
    progress: 0,
    paused: startPaused,
  }
  setState({ index: targetIndex })
  applyFadeVolumes(0)
  if (startPaused) return
  const started = fade
  void inEl.play().catch(() => {
    // The incoming deck refused to start: unwind rather than strand
    // a silent primary — but only while this fade is still the live
    // one (a later transition owns any newer rejection).
    if (fade === started) unwindFade()
  })
  startFadeTimer()
}

/** Complete the live fade: the incoming deck owns full ceiling. */
function finishFade(): void {
  if (fade === null) return
  clearFadeTimer()
  const out = fade.outDeck
  fade = null
  preload = null
  stopDeck(out)
  const el = decks[primary]
  if (el !== null) applyDeckVolume(el, 1)
  completedFadeIndex = state.index
}

/**
 * Abandon the live fade and restore the outgoing deck: it becomes
 * primary again at full ceiling with the displayed index reverted.
 * The incoming deck (broken or refused) stops. Never leaves two
 * decks audible and never leaves a silent primary.
 */
function unwindFade(): void {
  if (fade === null) return
  clearFadeTimer()
  const incoming = primary
  const out = fade.outDeck
  const outIndex = fade.outIndex
  fade = null
  preload = null
  completedFadeIndex = null
  // Swap primary BEFORE stopping the incoming deck so its pause
  // event reads as non-primary and never touches playing state.
  primary = out
  stopDeck(incoming)
  const outEl = decks[out]
  if (outEl !== null) applyDeckVolume(outEl, 1)
  if (state.index !== outIndex) setState({ index: outIndex })
}

/** Cancel the live fade for a hard path (load/stop/fresh start). */
function cancelFade(): void {
  if (fade === null) return
  clearFadeTimer()
  // The outgoing deck is non-primary, so its pause event is ignored.
  stopDeck(fade.outDeck)
  fade = null
}

function pauseFade(): void {
  if (fade === null || fade.paused) return
  fade.elapsedMs += Date.now() - fade.startedAt
  fade.paused = true
  clearFadeTimer()
  const outEl = decks[fade.outDeck]
  const inEl = decks[primary]
  if (outEl !== null) outEl.pause()
  // The primary pause event flips playing to false.
  if (inEl !== null) inEl.pause()
}

function resumeFade(): void {
  if (fade === null || !fade.paused) return
  fade.startedAt = Date.now()
  fade.paused = false
  const resumed = fade
  const outEl = decks[fade.outDeck]
  const inEl = decks[primary]
  if (outEl !== null) void outEl.play().catch(() => {})
  if (inEl !== null) {
    void inEl.play().catch(() => {
      if (fade === resumed) unwindFade()
    })
  }
  startFadeTimer()
}

/**
 * Level-driven end-of-track check: preload the incoming track once
 * the playing track's remaining time drops to the preload mark, and
 * start the crossfade once it drops to the fade mark with a ready
 * incoming deck. Runs on every primary timeupdate/metadata event and
 * after every seek, so seeking back out of the last seconds simply
 * re-arms the trigger and seeking into them starts the fade. Unknown
 * durations never trigger — `ended` steps those tracks as before.
 */
function checkAutoAdvance(): void {
  if (fade !== null || state.queue.length === 0) return
  const el = decks[primary]
  if (el === null) return
  const remaining = remainingTime(el)
  if (remaining === null) return
  const index = state.index
  if (preload === null || preload.forIndex !== index) {
    preload = null
    if (remaining <= PRELOAD_AT_SECONDS) startPreload(index)
  }
  if (
    remaining <= CROSSFADE_SECONDS &&
    remaining > 0 &&
    preload !== null &&
    preload.forIndex === index &&
    preload.ready &&
    !preload.failed
  ) {
    beginFadeTo(stepIndex(index, 1, state.queue.length), Math.min(CROSSFADE_SECONDS, remaining), el.paused)
  }
}

/** Arm the idle deck with the next track (never the playing one). */
function startPreload(index: number): void {
  const next = stepIndex(index, 1, state.queue.length)
  if (next < 0) return
  const song = state.queue[next]
  if (song === undefined) return
  ensureDecks()
  const incoming = 1 - primary
  const inEl = decks[incoming]
  if (inEl === null) return
  preload = { forIndex: index, ready: false, failed: false }
  if (!sameSrc(inEl, song.src)) {
    stopDeck(incoming)
    inEl.src = song.src
  }
  inEl.preload = 'auto'
  if (inEl.readyState >= READY_TO_FADE) preload.ready = true
}

function onDeckPlay(deck: number): void {
  if (deck !== primary) return
  completedFadeIndex = null
  setState({ playing: true })
}

function onDeckPause(deck: number): void {
  if (deck !== primary) return
  setState({ playing: false })
}

function onDeckEnded(deck: number): void {
  if (deck !== primary) {
    // The outgoing deck finished under its own fade: complete the
    // transition instead of cutting the incoming deck short.
    if (fade !== null && deck === fade.outDeck) finishFade()
    return
  }
  // The primary deck ended — today's step, hardened: it also
  // finalizes any live fade (an incoming track shorter than its own
  // fade-in) before advancing past it.
  if (state.queue.length === 0) return
  hardLoad(stepIndex(state.index, 1, state.queue.length))
}

function onDeckTimeUpdate(deck: number): void {
  if (deck === primary) checkAutoAdvance()
}

function onDeckMetadata(deck: number): void {
  if (deck === primary) checkAutoAdvance()
}

function onDeckCanPlay(deck: number): void {
  if (deck === primary) return
  if (preload !== null && preload.forIndex === state.index && fade === null) {
    preload.ready = true
    checkAutoAdvance()
  }
}

function onDeckError(deck: number): void {
  if (deck !== primary) {
    if (fade !== null && deck === fade.outDeck) {
      // The outgoing deck died mid-fade: complete the transition —
      // the incoming deck is already audible.
      finishFade()
      return
    }
    if (preload !== null && preload.forIndex === state.index) {
      // The incoming track failed to load: never cut the outgoing
      // song short — `ended` steps past it as before.
      preload.failed = true
      stopDeck(deck)
    }
    return
  }
  if (fade !== null) {
    // The incoming deck failed mid-fade: restore the outgoing song.
    unwindFade()
    return
  }
  const el = decks[primary]
  if (el !== null && completedFadeIndex === state.index && el.currentTime === 0) {
    // Post-fade hole: the outgoing deck ended naturally mid-fade
    // (completing the transition) and the incoming track is broken.
    // Advance once rather than strand a silent primary.
    completedFadeIndex = null
    if (state.queue.length > 0) hardLoad(stepIndex(state.index, 1, state.queue.length))
  }
}

function stopDeck(index: number): void {
  const el = decks[index]
  if (el === null) return
  el.pause()
  el.removeAttribute('src')
  try {
    el.load()
  } catch {
    /* clearing a deck never breaks playback */
  }
}

function ensureDecks(): void {
  if (decks[0] === null) decks[0] = createDeck(0)
  if (decks[1] === null) decks[1] = createDeck(1)
}

function createDeck(index: 0 | 1): HTMLAudioElement {
  const el = audioFactory()
  // Metadata only until the visitor presses play (Perf #14 byte
  // policy): the track lists never download audio speculatively.
  // (The preload deck upgrades itself to 'auto' at the preload mark.)
  el.preload = 'metadata'
  el.style.display = 'none'
  restoreVolume()
  applyDeckVolume(el, 1)
  // Only deck 0 lives in the DOM: the document keeps the single shared
  // `<audio>` the home Sound card asserts, while deck 1 crossfades
  // detached — both decks play identically attached or detached.
  if (index === 0 && typeof document !== 'undefined' && document.body != null) {
    try {
      document.body.appendChild(el)
    } catch {
      /* the decks play attached or detached — never break playback */
    }
  }
  el.addEventListener('ended', () => onDeckEnded(index))
  el.addEventListener('play', () => onDeckPlay(index))
  el.addEventListener('pause', () => onDeckPause(index))
  el.addEventListener('timeupdate', () => onDeckTimeUpdate(index))
  el.addEventListener('loadedmetadata', () => onDeckMetadata(index))
  el.addEventListener('durationchange', () => onDeckMetadata(index))
  el.addEventListener('canplay', () => onDeckCanPlay(index))
  el.addEventListener('error', () => onDeckError(index))
  if (index === 0) setupMediaSession()

  return el
}

function setupMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return
  }
  try {
    navigator.mediaSession.setActionHandler('play', () => togglePlay())
    navigator.mediaSession.setActionHandler('pause', () => togglePlay())
    navigator.mediaSession.setActionHandler('previoustrack', () => manualStep(-1))
    navigator.mediaSession.setActionHandler('nexttrack', () => manualStep(1))
  } catch {
    /* handlers are best-effort */
  }
}

/** Element `src` comparison (absolute URLs in browsers, raw in tests). */
function sameSrc(el: HTMLAudioElement, src: string): boolean {
  if (typeof window === 'undefined') return el.src === src
  try {
    return el.src === new URL(src, window.location.origin).href
  } catch {
    return el.src === src
  }
}

/** The primary (displayed track's) deck, if the engine exists yet. */
export function peekAudio(): HTMLAudioElement | null {
  return decks[primary]
}

/**
 * Start (or toggle) a song within its set. The set becomes the queue:
 * past the fade mark, the next song in the set crossfades in,
 * wrapping at the end.
 */
export function playQueue(
  groupKey: string,
  groupLabel: string,
  songs: PlayerTrack[],
  index: number,
): void {
  ensureDecks()
  const sameSong = state.groupKey === groupKey && state.index === index
  if (sameSong && state.queue.length > 0) {
    togglePlay()
    return
  }
  const song = songs[index]
  if (song === undefined) return
  cancelFade()
  preload = null
  completedFadeIndex = null
  stopDeck(1 - primary)
  state = { ...state, groupKey, groupLabel, queue: songs, index }
  persist()
  emit()
  syncMediaSession()
  const el = decks[primary]
  if (el === null) return
  if (!sameSrc(el, song.src)) {
    el.src = song.src
  }
  el.currentTime = 0
  applyDeckVolume(el, 1)
  void el.play().catch(() => {})
}

/**
 * Start the park music from idle: the default website collection's
 * first song, through the same entry point as the Music page's first
 * song row. The one shared start — the home card and the header's
 * idle panel both call this, so starting anywhere produces exactly
 * the site-wide result of starting anywhere else.
 */
export function playParkMusic(): void {
  const set = MUSIC_SETS[0]
  if (set === undefined) return
  playQueue(set.key, set.label, set.tracks, 0)
}

export function togglePlay(): void {
  if (state.queue.length === 0) return
  const song = currentTrack(state)
  if (song === null) return
  ensureDecks()
  if (fade !== null) {
    if (fade.paused) {
      resumeFade()
    } else {
      pauseFade()
    }
    return
  }
  const el = decks[primary]
  if (el === null) return
  if (!sameSrc(el, song.src)) {
    el.src = song.src
  }
  if (el.paused) {
    void el.play().catch(() => {})
  } else {
    el.pause()
  }
}

/** Stop playback entirely and put the player away. */
export function stopPlayer(): void {
  clearFadeTimer()
  fade = null
  preload = null
  completedFadeIndex = null
  for (const deck of decks) {
    if (deck !== null) {
      deck.pause()
      deck.removeAttribute('src')
      try {
        deck.load()
      } catch {
        /* stopping never throws */
      }
    }
  }
  state = IDLE
  persist()
  emit()
  syncMediaSession()
}

/**
 * Seek the displayed track. During a crossfade the seek cancels the
 * fade cleanly — the incoming track is already primary, so it keeps
 * full ceiling while the outgoing deck stops — and every seek
 * re-arms the end-of-track trigger through the standard check.
 */
export function seekTo(seconds: number): void {
  const el = decks[primary]
  if (el === null || !Number.isFinite(seconds)) return
  if (fade !== null) finishFade()
  completedFadeIndex = null
  el.currentTime = Math.max(0, seconds)
  checkAutoAdvance()
}

/** Live playback position for the current song's progress display. */
export function useAudioProgress(active: boolean): { currentTime: number; duration: number } {
  const [, force] = useReducer((count: number) => count + 1, 0)
  const index = state.index
  const groupKey = state.groupKey
  // The primary deck swaps mid-fade (and alternates across tracks),
  // so the effect keys on the element itself — not just the index.
  const el = peekAudio()
  useEffect(() => {
    if (!active) return
    const target = peekAudio()
    if (target === null) return
    const update = (): void => force()
    update()
    target.addEventListener('timeupdate', update)
    target.addEventListener('loadedmetadata', update)
    target.addEventListener('durationchange', update)
    return () => {
      target.removeEventListener('timeupdate', update)
      target.removeEventListener('loadedmetadata', update)
      target.removeEventListener('durationchange', update)
    }
  }, [active, index, groupKey, el])
  return {
    currentTime: el?.currentTime ?? 0,
    duration: el?.duration ?? 0,
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const minutes = Math.floor(seconds / 60)
  const rest = Math.floor(seconds % 60)
  return `${minutes}:${rest.toString().padStart(2, '0')}`
}

/** Clamp a volume value into 0..1 (pure: unit-tested). Non-finite input resets to full. */
export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return FULL_VOLUME
  return Math.min(1, Math.max(0, value))
}

function getVolumeSnapshot(): PlayerVolume {
  return volumeSnapshot
}

function getServerVolumeSnapshot(): PlayerVolume {
  return SERVER_VOLUME_SNAPSHOT
}

/** Live volume preference for the header transport's volume control. */
export function usePlayerVolume(): PlayerVolume {
  return useSyncExternalStore(subscribe, getVolumeSnapshot, getServerVolumeSnapshot)
}

/** The visitor's ceiling: silence when muted, the slider value otherwise. */
function volumeCeiling(): number {
  return muted ? 0 : volume
}

function applyDeckVolume(el: HTMLAudioElement, gain: number): void {
  el.volume = clampVolume(volumeCeiling() * gain)
  el.muted = muted
}

/** Fade gains at progress 0..1: outgoing (1-p), incoming p. */
function applyFadeVolumes(progress: number): void {
  if (fade === null) return
  const outEl = decks[fade.outDeck]
  const inEl = decks[primary]
  if (outEl !== null) applyDeckVolume(outEl, 1 - progress)
  if (inEl !== null) applyDeckVolume(inEl, progress)
}

/** Re-target both decks at the current ceiling (mid-fade aware). */
function applyAllVolumes(): void {
  if (fade !== null) {
    applyFadeVolumes(fade.progress)
    return
  }
  for (const deck of decks) {
    if (deck !== null) applyDeckVolume(deck, 1)
  }
}

/**
 * Set the decks' volume (0..1, clamped). Raising the volume
 * above zero unmutes — the standard native-app behavior — so the
 * slider alone can always bring the sound back. Mid-fade, both
 * decks re-target around the new ceiling at the current progress.
 */
export function setVolume(value: number): void {
  volume = clampVolume(value)
  if (volume > 0) muted = false
  syncVolumeSnapshot()
  applyAllVolumes()
  persistVolume()
  emit()
}

/** Flip the decks' mute flag, keeping the volume value. */
export function toggleMute(): void {
  muted = !muted
  syncVolumeSnapshot()
  applyAllVolumes()
  persistVolume()
  emit()
}

/** Parse the persisted volume preference (pure: unit-tested). */
export function parseStoredVolume(raw: string | null): PlayerVolume | null {
  if (raw === null || raw === '') return null
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerVolume>
    if (typeof parsed.volume !== 'number' || !Number.isFinite(parsed.volume)) return null
    if (parsed.volume < 0 || parsed.volume > 1) return null
    if (typeof parsed.muted !== 'boolean') return null
    return { volume: parsed.volume, muted: parsed.muted }
  } catch {
    return null
  }
}

/** Serialize the persisted volume preference (pure: unit-tested). */
export function serializeStoredVolume(preference: PlayerVolume): string {
  return JSON.stringify(preference)
}

function persistVolume(): void {
  const store = storage()
  if (store === null) return
  try {
    store.setItem(VOLUME_STORAGE_KEY, serializeStoredVolume({ volume, muted }))
  } catch {
    /* persistence is best-effort (private mode, quota) */
  }
}

/**
 * Read the persisted volume preference once, lazily — the first time
 * a deck exists (module import never touches storage, so
 * the prerender stays pure). A corrupt entry keeps full volume.
 */
function restoreVolume(): void {
  if (volumeRestored) return
  volumeRestored = true
  const store = storage()
  if (store === null) return
  let raw: string | null = null
  try {
    raw = store.getItem(VOLUME_STORAGE_KEY)
  } catch {
    return
  }
  const restored = parseStoredVolume(raw)
  if (restored === null) return
  volume = restored.volume
  muted = restored.muted
  syncVolumeSnapshot()
}

export interface RestoredPlayback {
  groupKey: string
  index: number
}

/** Parse the persisted set key + index (pure: unit-tested). */
export function parseRestoredPlayback(raw: string | null): RestoredPlayback | null {
  if (raw === null || raw === '') return null
  try {
    const parsed = JSON.parse(raw) as Partial<RestoredPlayback>
    if (typeof parsed.groupKey !== 'string' || !Number.isInteger(parsed.index)) return null
    const set = musicSetByKey(parsed.groupKey)
    if (set === undefined) return null
    if ((parsed.index as number) < 0 || (parsed.index as number) >= set.tracks.length) return null
    return { groupKey: parsed.groupKey, index: parsed.index as number }
  } catch {
    return null
  }
}

/** Serialize the persisted set key + index (pure: unit-tested). */
export function serializeRestoredPlayback(restored: RestoredPlayback): string {
  return JSON.stringify(restored)
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}

function persist(): void {
  const store = storage()
  if (store === null) return
  try {
    if (state.groupKey === null || state.index < 0) {
      store.removeItem(STORAGE_KEY)
      return
    }
    store.setItem(STORAGE_KEY, serializeRestoredPlayback({ groupKey: state.groupKey, index: state.index }))
  } catch {
    /* persistence is best-effort (private mode, quota) */
  }
}

/**
 * Restore an interrupted session paused at its song — called once from
 * the shell on mount (client-only). Never auto-plays; a corrupt or
 * stale entry restores to idle. Fade state is runtime-only, so a
 * reload mid-fade restores the incoming track paused at its start —
 * never a half-finished fade.
 */
export function restorePlayback(): void {
  if (state.groupKey !== null) return
  const store = storage()
  if (store === null) return
  let raw: string | null = null
  try {
    raw = store.getItem(STORAGE_KEY)
  } catch {
    return
  }
  const restored = parseRestoredPlayback(raw)
  if (restored === null) return
  const set = musicSetByKey(restored.groupKey)
  if (set === undefined) return
  const song = set.tracks[restored.index]
  if (song === undefined) return
  state = {
    groupKey: set.key,
    groupLabel: set.label,
    queue: set.tracks,
    index: restored.index,
    playing: false,
  }
  ensureDecks()
  const el = decks[primary]
  if (el === null) return
  el.src = song.src
  applyDeckVolume(el, 1)
  emit()
  syncMediaSession()
}

// ---------------------------------------------------------------------------
// Test seams (unit tests only — never called from app code).
// ---------------------------------------------------------------------------

/** Swap the deck factory for fakes (null restores `new Audio()`). */
export function __setAudioFactoryForTests(factory: AudioFactory | null): void {
  audioFactory = factory ?? (() => new Audio())
}

/** Clear decks, timers, fade/preload state, and preferences. */
export function __resetPlayerForTests(): void {
  clearFadeTimer()
  fade = null
  preload = null
  completedFadeIndex = null
  decks = [null, null]
  primary = 0
  state = IDLE
  volume = FULL_VOLUME
  muted = false
  volumeRestored = false
  syncVolumeSnapshot()
}

/** Read the live store snapshot without React. */
export function __getStateForTests(): PlayerState {
  return state
}

/** Whether a crossfade is currently underway. */
export function __isFadingForTests(): boolean {
  return fade !== null
}
