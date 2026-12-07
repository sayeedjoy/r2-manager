/* eslint-disable react-refresh/only-export-components */
import { lazy, Suspense, type ReactNode } from "react"
export type ToastStatus =
  | "neutral"
  | "info"
  | "loading"
  | "success"
  | "warning"
  | "error"

export interface ToastInput {
  id?: string
  title: ReactNode
  description?: ReactNode
  status?: ToastStatus
  icon?: ReactNode
  action?: { label: ReactNode; onClick: () => void }
  /** Milliseconds before it closes itself; 0 keeps it open. */
  duration?: number
  dismissible?: boolean
}

type ToastMessage = string | { title: ReactNode; description?: ReactNode }

interface ToastBridge {
  showToast: (input: ToastInput) => string
  updateToast: (id: string, patch: Partial<ToastInput>) => void
  dismissToast: (id: string) => void
}

export const DEFAULT_TOAST_DURATION = 5000
const DEFAULT_DURATION = DEFAULT_TOAST_DURATION

// The renderer (Sonner, in toaster-stack.tsx) loads on demand to keep it out of the first load.
// Calls made before it mounts (or before its code has loaded) wait here.
let bridge: ToastBridge | null = null
const pending: ((b: ToastBridge) => void)[] = []

function run(op: (b: ToastBridge) => void) {
  if (bridge) op(bridge)
  else pending.push(op)
}

/** Called by the mounted stack: drains the queued calls, and returns the cleanup for when it unmounts. */
export function registerToastBridge(next: ToastBridge): () => void {
  bridge = next
  pending.splice(0).forEach((op) => op(next))
  return () => {
    if (bridge === next) bridge = null
  }
}

function toInput(
  message: ToastMessage
): Pick<ToastInput, "title" | "description"> {
  return typeof message === "string" ? { title: message } : message
}

/** App-wide toasts, callable from anywhere (event handlers, plain functions), rendered by <Toaster>. */
export const toast = {
  add(input: ToastInput): string {
    const id = input.id ?? crypto.randomUUID()
    run((b) => b.showToast({ ...input, id }))
    return id
  },

  update(id: string, patch: Partial<ToastInput>) {
    run((b) => b.updateToast(id, patch))
  },

  close(id: string) {
    run((b) => b.dismissToast(id))
  },

  /** Shows a spinner while the promise runs, then its outcome in the same toast. Resolves or rejects like the promise. */
  async promise<T>(
    promise: Promise<T>,
    messages: {
      loading: ToastMessage
      success: ToastMessage | ((value: T) => ToastMessage)
      error: ToastMessage | ((err: unknown) => ToastMessage)
    }
  ): Promise<T> {
    const id = toast.add({
      ...toInput(messages.loading),
      status: "loading",
      duration: 0,
      dismissible: false,
    })
    try {
      const value = await promise
      const message =
        typeof messages.success === "function"
          ? messages.success(value)
          : messages.success
      // A new duration restarts the auto-dismiss timer from now.
      toast.update(id, {
        description: undefined,
        ...toInput(message),
        status: "success",
        duration: DEFAULT_DURATION,
        dismissible: true,
      })
      return value
    } catch (err) {
      const message =
        typeof messages.error === "function"
          ? messages.error(err)
          : messages.error
      toast.update(id, {
        description: undefined,
        ...toInput(message),
        status: "error",
        duration: DEFAULT_DURATION,
        dismissible: true,
      })
      throw err
    }
  },
}

const ToasterStack = lazy(() => import("@/components/toaster-stack"))

/** Mounts the toast stack. Nothing is shown while its code loads; toasts raised meanwhile appear once it has. */
export function Toaster() {
  return (
    <Suspense fallback={null}>
      <ToasterStack />
    </Suspense>
  )
}
