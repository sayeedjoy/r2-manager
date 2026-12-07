import { useEffect } from "react"
import { AlertCircle, Check, Info, TriangleAlert } from "lucide-react"

import {
  AnimatedToastStack,
  useAnimatedToastStack,
} from "@/components/motion/animated-toast-stack"
import {
  DEFAULT_TOAST_DURATION,
  registerToastBridge,
  type ToastInput,
} from "@/components/toaster"

const iconClass = "size-4"

/* beUI's stack has no warning tone: a warning shows as info with the warning glyph. */
function toStackInput(input: Partial<ToastInput>) {
  const { status, icon, ...rest } = input
  if (status === "warning") {
    return {
      ...rest,
      status: "info" as const,
      icon: icon ?? (
        <TriangleAlert className={`${iconClass} text-warning-text`} />
      ),
    }
  }
  return { ...rest, icon, ...(status ? { status } : {}) }
}

/**
 * Renders toasts bottom-right (beUI animated toast stack), above the upload panel when it's open
 * (see upload-queue-panel.tsx). R1.1: loaded on demand from toaster.tsx; toast() calls made before
 * it arrives wait in that queue.
 */
export default function ToasterStack() {
  const stack = useAnimatedToastStack({
    defaultDuration: DEFAULT_TOAST_DURATION,
    limit: 5,
  })
  const { showToast, updateToast, dismissToast } = stack

  useEffect(
    () =>
      registerToastBridge({
        showToast: (input) => {
          const id = input.id ?? crypto.randomUUID()
          showToast({ ...toStackInput(input), title: input.title, id })
          return id
        },
        updateToast: (id, patch) => updateToast(id, toStackInput(patch)),
        dismissToast: (id) => dismissToast(id),
      }),
    [showToast, updateToast, dismissToast]
  )

  return (
    <AnimatedToastStack
      toasts={stack.toasts}
      onDismiss={dismissToast}
      onPause={stack.pause}
      onResume={stack.resume}
      position="bottom-right"
      fixed
      maxVisible={5}
      className="bottom-[calc(1.5rem+var(--upload-panel-offset,0px))]"
      icons={{
        success: <Check className={`${iconClass} text-success-text`} />,
        info: <Info className={`${iconClass} text-foreground`} />,
        error: <AlertCircle className={`${iconClass} text-danger-text`} />,
      }}
    />
  )
}
