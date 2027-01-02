import { useCallback, useEffect, useRef } from 'react'

// Touch-only screens have no hover, so tooltips open on tap there.
export const TIP_TRIGGER = typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches ? 'click' : 'hover'

// The one chart on the page whose details box is open (recharts chart instance).
let openChart = null

/**
 * Recharts draws the box, cursor line and active dots from its own `isTooltipActive` state. The Tooltip's
 * `active` prop does not reach the dots, so closing has to reset that state.
 */
function close() {
  const chart = openChart
  openChart = null
  chart?.throttleTriggeredAfterMouseMove?.cancel?.()
  chart?.setState({ isTooltipActive: false })
}

function onPointerDown(e) {
  if (!openChart) return
  const inPlot = openChart.container?.contains(e.target) && openChart.getMouseInfo(e)
  if (!inPlot) close()
}

// Recharts opens the first point whenever its surface gets focus. Keep that for the keyboard only, so a tap
// beside the plot, or coming back to the app, does not open a box.
function onFocusCapture(e) {
  if (e.target.classList?.contains('recharts-surface') && !e.target.matches(':focus-visible')) e.stopPropagation()
}

function onBlur(e) {
  if (openChart?.container?.contains(e.target)) close()
}

/** Spread on an element around charts that use `accessibilityLayer`. */
export const tipFocusProps = { onFocusCapture, onBlur }

/**
 * One details box at a time, closed by a press anywhere outside its plot. Returns `tip(id)`: props to spread
 * on a recharts chart. A chart with its own onClick must call `tip(id).onClick(state)` from it.
 */
export function useTapTip() {
  const cache = useRef(new Map())

  useEffect(() => {
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  return useCallback((id) => {
    let props = cache.current.get(id)
    if (!props) {
      let chart = null
      const opened = (state) => {
        if (!state?.isTooltipActive || openChart === chart) return
        close()
        openChart = chart
      }
      props = {
        ref: (instance) => {
          if (!instance && openChart === chart) openChart = null
          chart = instance
        },
        onClick: opened, onMouseEnter: opened, onMouseMove: opened,
      }
      cache.current.set(id, props)
    }
    return props
  }, [])
}
