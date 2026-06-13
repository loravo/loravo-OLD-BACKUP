import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import LoravoIntro from './components/LoravoIntro'
import Starfield from './components/Starfield'
import StageIndicator from './components/StageIndicator'
import TopNav from './components/TopNav'
import { type SectionState } from './components/sections/SectionShell'
import Section1Opening from './components/sections/Section1Opening'
import Section2Manifesto from './components/sections/Section2Manifesto'
import Section3Device from './components/sections/Section3Device'
import Section4Engine from './components/sections/Section4Engine'
import Section5Access from './components/sections/Section5Access'

const SECTION_COUNT = 5

// Defocus cross-fade timings — do not improvise.
// Outgoing: 1.4s, opacity 1→0 + blur 0→14px, starts at t=0.
// Incoming: 1.4s, opacity 0→1 + blur 14→0, starts at t=0.4s (1.0s overlap).
// Total perceived transition: 1.8s. After unlock, 300ms cooldown absorbs
// trackpad inertia. Minimum gap between section changes: 2.1s.
const T_OUTGOING_MS = 1400
const T_INCOMING_DELAY_MS = 400
const T_INCOMING_MS = 1400
const T_TOTAL_MS = T_INCOMING_DELAY_MS + T_INCOMING_MS // 1800ms transition lock
const T_COOLDOWN_MS = 300
const WHEEL_DELTA_THRESHOLD = 30
const WHEEL_THROTTLE_MS = 80

// Post-intro scroll lock — user appreciates the hero before scrolling.
const INTRO_INPUT_LOCK_MS = 2500

type AppPhase = 'idle' | 'transitioning'

export default function App() {
  const [currentIdx, setCurrentIdx] = useState(0)
  const [prevIdx, setPrevIdx] = useState<number | null>(null)
  const [phase, setPhase] = useState<AppPhase>('idle')
  const [interactiveIdx, setInteractiveIdx] = useState<number | null>(0)
  // Intro gates everything: section 0 reveals + scroll input.
  // loaderExiting flips at the START of the wordmark fade (t=2.9s) so the
  // hero's opacity starts rising while the loader bg is still solid — by the
  // time the bg dissolves the hero is already most of the way in, so the
  // emerging crossfade has no empty-black frame.
  // introDone flips at the START of the loader bg dissolve (t=3.8s) — kept
  // as a secondary gate (starfield, scroll-input unlock, etc).
  // loaderMounted flips at the END of the dissolve (t=4.4s), at which point
  // the loader is fully transparent and the unmount is invisible.
  const [loaderExiting, setLoaderExiting] = useState(false)
  const [introDone, setIntroDone] = useState(false)
  const [loaderMounted, setLoaderMounted] = useState(true)
  const bootReady = introDone

  const lockRef = useRef(false)
  const cooldownRef = useRef(false)
  // Locked from boot; unlocks INTRO_INPUT_LOCK_MS after the intro completes
  // so the hero gets a quiet beat before the user can scroll past it.
  const introInputLockedRef = useRef(true)
  const lastWheelTimeRef = useRef(0)
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    if (!introDone) return
    const t = window.setTimeout(() => {
      introInputLockedRef.current = false
    }, INTRO_INPUT_LOCK_MS)
    timersRef.current.push(t)
    return () => {
      window.clearTimeout(t)
    }
  }, [introDone])

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => {
        window.clearTimeout(t)
      })
      timersRef.current = []
    }
  }, [])

  const goTo = useCallback(
    (target: number) => {
      if (lockRef.current) return
      if (target < 0 || target >= SECTION_COUNT) return
      if (target === currentIdx) return

      lockRef.current = true
      setPhase('transitioning')
      setPrevIdx(currentIdx)
      setCurrentIdx(target)
      setInteractiveIdx(null) // no incoming interactivity during the lock

      const tOutgoingDone = window.setTimeout(() => {
        // Outgoing has fully faded + blurred out; release it cleanly.
        setPrevIdx(null)
      }, T_OUTGOING_MS)

      const tUnlock = window.setTimeout(() => {
        setPhase('idle')
        setInteractiveIdx(target)
        lockRef.current = false
        cooldownRef.current = true
        const tCooldown = window.setTimeout(() => {
          cooldownRef.current = false
        }, T_COOLDOWN_MS)
        timersRef.current.push(tCooldown)
      }, T_TOTAL_MS)

      timersRef.current.push(tOutgoingDone, tUnlock)
    },
    [currentIdx],
  )

  // Wheel: ignore during the 1.8s lock AND the 300ms inertia cooldown.
  // 80ms throttle prevents rapid trackpad bursts from being acted on.
  // delta threshold 30 filters incidental scroll noise.
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (introInputLockedRef.current || lockRef.current || cooldownRef.current) return
      const now = performance.now()
      if (now - lastWheelTimeRef.current < WHEEL_THROTTLE_MS) return
      lastWheelTimeRef.current = now
      if (Math.abs(e.deltaY) < WHEEL_DELTA_THRESHOLD) return
      if (e.deltaY > 0) goTo(currentIdx + 1)
      else goTo(currentIdx - 1)
    }
    window.addEventListener('wheel', handleWheel, { passive: false })
    return () => window.removeEventListener('wheel', handleWheel)
  }, [currentIdx, goTo])

  // Keyboard: arrow / page / space — single fire per keypress (ignore repeat).
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (introInputLockedRef.current || lockRef.current || cooldownRef.current) return
      if (
        e.key === 'ArrowDown' ||
        e.key === 'PageDown' ||
        e.key === ' ' ||
        e.key === 'Spacebar'
      ) {
        e.preventDefault()
        goTo(currentIdx + 1)
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        goTo(currentIdx - 1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        goTo(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        goTo(SECTION_COUNT - 1)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [currentIdx, goTo])

  // Touch swipe (vertical) — single advance per gesture, throttled by lockRef.
  useEffect(() => {
    let startY: number | null = null
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      startY = e.touches[0].clientY
    }
    const onEnd = (e: TouchEvent) => {
      if (startY == null) return
      if (introInputLockedRef.current || lockRef.current || cooldownRef.current) {
        startY = null
        return
      }
      const endY = e.changedTouches[0]?.clientY ?? startY
      const dy = startY - endY
      startY = null
      if (Math.abs(dy) < 60) return
      if (dy > 0) goTo(currentIdx + 1)
      else goTo(currentIdx - 1)
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchend', onEnd, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchend', onEnd)
    }
  }, [currentIdx, goTo])

  const stateFor = (idx: number): SectionState => {
    if (phase === 'idle') {
      if (idx === currentIdx) {
        if (idx === 0 && !loaderExiting) return 'inactive'
        if (idx === 0 && loaderExiting && !introDone) return 'incoming'
        return 'active'
      }
      return 'inactive'
    }
    if (idx === currentIdx) return 'incoming'
    if (idx === prevIdx) return 'outgoing'
    return 'inactive'
  }

  const revealingFor = (idx: number): boolean => {
    if (!bootReady) return false
    return idx === currentIdx || idx === prevIdx
  }

  const interactiveFor = (idx: number): boolean => {
    return interactiveIdx === idx
  }

  const sectionProps = (idx: number) => ({
    state: stateFor(idx),
    revealing: revealingFor(idx),
    interactive: interactiveFor(idx),
  })

  const heroAnimating = currentIdx === 0 && phase === 'idle'

  return (
    <>
      <Starfield
        introDone={introDone}
        transitioning={phase === 'transitioning'}
        currentIdx={currentIdx}
      />
      <AnimatePresence>
        {loaderMounted && (
          <LoravoIntro
            key="intro"
            onExitStart={() => setLoaderExiting(true)}
            onDissolveStart={() => setIntroDone(true)}
            onComplete={() => setLoaderMounted(false)}
          />
        )}
      </AnimatePresence>
      <TopNav
        currentIdx={currentIdx}
        onJump={goTo}
        transitioning={phase === 'transitioning'}
        introDone={introDone}
      />
      <Section2Manifesto
        {...sectionProps(0)}
        heroAnimating={heroAnimating}
        introDone={introDone}
        loaderExiting={loaderExiting}
      />
      <Section1Opening {...sectionProps(1)} />
      <Section3Device {...sectionProps(2)} />
      <Section4Engine {...sectionProps(3)} />
      <Section5Access {...sectionProps(4)} />
      <StageIndicator
        currentIdx={currentIdx}
        transitioning={phase === 'transitioning'}
        onJump={goTo}
        introDone={introDone}
      />
    </>
  )
}
