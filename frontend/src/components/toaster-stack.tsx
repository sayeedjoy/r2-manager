import { useEffect } from "react"
import { AnimatedToastStack, useAnimatedToastStack } from "@/components/motion/animated-toast-stack"
import { DEFAULT_TOAST_DURATION, registerToastBridge } from "@/components/toaster"

/**
 * Renders the toast stack bottom-right, above the upload panel when it's open (see upload-queue-panel.tsx).
 * R1.1: loaded on demand from main.tsx, because the stack's animation library is too large for the first
 * load. toast() calls made before it arrives wait in toaster.tsx's queue.
 */
export default function ToasterStack() {
  const { toasts, showToast, updateToast, dismissToast } = useAnimatedToastStack({
    defaultDuration: DEFAULT_TOAST_DURATION,
    limit: 5,
  })

  useEffect(
    () => registerToastBridge({ showToast, updateToast, dismissToast }),
    [showToast, updateToast, dismissToast]
  )

  return (
    <AnimatedToastStack
      toasts={toasts}
      onDismiss={dismissToast}
      position="bottom-right"
      fixed
      className="bottom-[calc(--spacing(4)+var(--upload-panel-offset,0px))]"
    />
  )
}
