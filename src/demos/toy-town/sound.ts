import { onRunningChange, isRunning } from '../../shared/visibility'

export type Cue =
  | 'talk'
  | 'door'
  | 'step'
  | 'rustle'
  | 'jump'
  | 'land'
  | 'kick'
  | 'fall'
  | 'bell'
  | 'spring'
  | 'splash'
  | 'bark'
  | 'chirp'
export type Play = (cue: Cue) => void

export function effects(button: HTMLButtonElement) {
  let context: AudioContext | undefined
  let enabled = true
  let ambient: BiquadFilterNode | undefined
  let outdoors = false
  function muffle(inside: boolean) {
    if (ambient && context)
      ambient.frequency.setTargetAtTime(
        inside ? 430 : 18000,
        context.currentTime,
        0.06,
      )
  }
  function unlock() {
    if (!enabled || !isRunning() || !window.AudioContext) return
    if (!context) {
      context = new AudioContext()
      ambient = context.createBiquadFilter()
      ambient.type = 'lowpass'
      ambient.frequency.value = 18000
      ambient.connect(context.destination)
    }
    if (context.state === 'suspended') void context.resume()
  }
  onRunningChange((running) => {
    if (!context) return
    if (running && enabled) void context.resume()
    else void context.suspend()
  })
  function tone(
    start: number,
    end: number,
    length: number,
    volume: number,
    delay = 0,
    type: OscillatorType = 'sine',
  ) {
    const ctx = context
    if (!enabled || !ctx || !isRunning()) return
    const t = ctx.currentTime + delay
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(start, t)
    oscillator.frequency.exponentialRampToValueAtTime(end, t + length)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    oscillator
      .connect(gain)
      .connect(outdoors && ambient ? ambient : ctx.destination)
    oscillator.start(t)
    oscillator.stop(t + length)
  }
  const last = new Map<Cue, number>()
  const play: Play = (cue) => {
    if (!context || !enabled) return
    const time = context.currentTime
    if (time - (last.get(cue) ?? -1) < 0.11) return
    last.set(cue, time)
    outdoors = ['bark', 'chirp', 'splash', 'kick', 'spring'].includes(cue)
    switch (cue) {
      case 'talk':
        tone(640, 860, 0.054, 0.028)
        break
      case 'door':
        tone(158, 72, 0.116, 0.12, 0, 'triangle')
        tone(987, 987, 0.38, 0.047, 0.043)
        tone(1318, 1318, 0.31, 0.031, 0.11)
        break
      case 'step':
        tone(180 + Math.random() * 55, 65, 0.085, 0.042, 0, 'triangle')
        break
      case 'rustle':
        tone(1900 + Math.random() * 700, 900, 0.05, 0.012, 0, 'triangle')
        tone(150 + Math.random() * 40, 70, 0.07, 0.026, 0, 'triangle')
        break
      case 'jump':
        tone(280, 810, 0.21, 0.08)
        break
      case 'land':
        tone(164, 46, 0.16, 0.12, 0, 'triangle')
        break
      case 'kick':
        tone(390, 83, 0.17, 0.105)
        break
      case 'fall':
        tone(241, 65, 0.11, 0.09, 0, 'triangle')
        tone(142, 70, 0.1, 0.06, 0.12)
        break
      case 'bell':
        tone(880, 880, 0.48, 0.07)
        tone(1320, 1320, 0.37, 0.05, 0.11)
        break
      case 'spring':
        tone(148, 784, 0.24, 0.13, 0, 'triangle')
        tone(522, 1046, 0.2, 0.04, 0.14)
        break
      case 'splash':
        for (let i = 0; i < 6; i++)
          tone(370 + i * 93, 1120 + i * 130, 0.13, 0.038, i * 0.058)
        break
      case 'bark':
        for (const d of [0, 0.17]) tone(488, 174, 0.12, 0.077, d, 'triangle')
        break
      case 'chirp':
        tone(1540, 2340, 0.12, 0.036)
        tone(2040, 1340, 0.1, 0.032, 0.14)
        break
    }
  }
  button.addEventListener('click', () => {
    enabled = !enabled
    button.setAttribute('aria-pressed', String(enabled))
    if (enabled) {
      unlock()
      play('bell')
    } else if (context) void context.suspend()
  })
  return { play, unlock, muffle }
}
