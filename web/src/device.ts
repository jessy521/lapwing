/**
 * What kind of device this page is on. Phones get the layout and gestures of the phone app (mobile/lib); the
 * choice is made here once and put on <html data-phone>, so the stylesheet and the code can't disagree.
 */
import { useSyncExternalStore } from 'react'

export interface Screenish {
  width: number
  height: number
  touch: boolean
}

/** A touch device small in either direction: a phone upright, or on its side. (iPads keep the wide layout.) */
export const isPhoneSize = (s: Screenish) => s.touch && (s.width <= 760 || s.height <= 500)

const hasDom = typeof window !== 'undefined' && typeof matchMedia !== 'undefined'

/** The main way of pointing is a finger (a laptop with a touch screen says no). */
export const isTouch = () => hasDom && navigator.maxTouchPoints > 0 && (matchMedia('(pointer: coarse)').matches || /iPhone|iPad|Android/.test(navigator.userAgent))

/** iPhone or iPad, in any browser (iPadOS calls itself a Mac, but Macs have no touch points). */
export const isIOS = (ua = navigator.userAgent, platform = navigator.platform, points = navigator.maxTouchPoints) =>
  /iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && points > 1)

/** Opened from the Home Screen icon (its own window), not in a browser tab. */
export const isStandalone = () =>
  hasDom && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)

let phone = false
const listeners = new Set<() => void>()

function measure() {
  // the layout size, not the visible one: the on-screen keyboard must not turn a tablet into a phone
  const next = isPhoneSize({ width: innerWidth, height: innerHeight, touch: isTouch() })
  document.documentElement.toggleAttribute('data-phone', next)
  document.documentElement.toggleAttribute('data-touch', isTouch())
  if (next !== phone) {
    phone = next
    listeners.forEach((l) => l())
  }
}

/** How far down the visible part of the page starts. With the on-screen keyboard open, at most as far as the part
 * it covers; anything beyond that is iOS bouncing the page at its end (it reports the bounce here too), and following
 * it would move the page against the finger. */
export const visibleTop = (offsetTop: number, visibleHeight: number, layoutHeight: number) =>
  Math.round(Math.min(Math.max(offsetTop, 0), Math.max(layoutHeight - visibleHeight, 0)))

/** iOS slides the on-screen keyboard over the page instead of shrinking it, so the visible part is given to the
 * stylesheet as --vvh (height) and --vvt (how far down it starts). */
function visible() {
  const v = window.visualViewport
  if (!v) return
  const root = document.documentElement
  const height = v.height * v.scale
  root.style.setProperty('--vvh', `${Math.round(height)}px`)
  root.style.setProperty('--vvt', `${v.scale > 1.01 ? 0 : visibleTop(v.offsetTop, height, root.clientHeight)}px`)
}

export function watchDevice() {
  if (!hasDom) return
  measure()
  visible()
  addEventListener('resize', () => (measure(), visible()))
  window.visualViewport?.addEventListener('resize', visible)
  window.visualViewport?.addEventListener('scroll', visible)
}

/** Whether to show the phone layout; changes when the window does. */
export const usePhone = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => phone,
  )
