import { afterEach, describe, expect, it } from 'vitest'
import { landing, newborn, ringPath } from './waitingScene'

describe('the waiting scene when the data lands', () => {
  it('has nothing to finish before the first shot or between shots', () => {
    expect(landing(100)).toEqual({ finish: null, rest: 100 })
    // the first shot went in at 200 + 140 + 620 = 960; the second sets at 1240
    expect(landing(1100)).toEqual({ finish: null, rest: 1100 })
  })

  it('never takes a shot that is still dipping before its release', () => {
    expect(landing(1300)).toEqual({ finish: null, rest: 1239 })
  })

  it('lets a ball in the air finish, in a quarter second at most, and rests on its make', () => {
    // the first flight runs 340..960: at 400 it has 560ms left, cut to 240
    const early = landing(400)
    expect(early.rest).toBe(960)
    expect(early.finish?.i).toBe(0)
    expect(early.finish?.ms).toBe(240)
    // 60ms from the make it takes just those 60ms
    const late = landing(900)
    expect(late.finish?.ms).toBeCloseTo(60, 5)
    expect(late.rest).toBe(960)
  })

  it('finishes the heat check too', () => {
    // the heat check flies 3640..4790
    const l = landing(4000)
    expect(l.finish?.i).toBe(3)
    expect(l.rest).toBe(4790)
    expect(landing(5200)).toEqual({ finish: null, rest: 5200 })
  })
})

describe('the pen ring', () => {
  it('is the same loop every time for the same seed, and closes past its own start', () => {
    const a = ringPath(100, 50, 30, 12, 3)
    expect(ringPath(100, 50, 30, 12, 3)).toBe(a)
    expect(ringPath(100, 50, 30, 12, 4)).not.toBe(a)
    expect(a.startsWith('M')).toBe(true)
    expect(a.split('Q')).toHaveLength(16)
  })
})

describe('what waits for the make', () => {
  const real = document.getAnimations
  afterEach(() => {
    document.getAnimations = real
  })
  const anim = (animationName: string | undefined, currentTime: number | null, playState = 'running') =>
    ({ animationName, currentTime, playState }) as unknown as Animation

  it('is only the arrival that was born with the data: a rise or a pen stroke at its very start', () => {
    const rise = anim('arrive-rise', 0)
    const stroke = anim('pen-draw', null)
    document.getAnimations = () => [
      rise,
      stroke,
      // already on its way when the data landed: the head that stood through the wait
      anim('arrive-rise', 180),
      // somebody else is holding it
      anim('arrive-rise', 0, 'paused'),
      // not an arrival
      anim('room-open-a', 0),
      anim(undefined, 0),
    ]
    expect(newborn()).toEqual([rise, stroke])
  })

  it('is nothing where the browser cannot list animations', () => {
    document.getAnimations = undefined as unknown as typeof document.getAnimations
    expect(newborn()).toEqual([])
  })
})
