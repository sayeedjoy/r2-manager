import { useEffect } from "react"
import {
  AlertCircle,
  Check,
  Info,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react"
import { Toaster, toast as sonner, type ExternalToast } from "sonner"
import { useTheme } from "@/components/theme-provider"
import {
  DEFAULT_TOAST_DURATION,
  registerToastBridge,
  type ToastInput,
} from "@/components/toaster"

// Sonner replaces a toast with the same id, so an update re-sends the merged toast. Keep what each one shows.
const live = new Map<string, ToastInput & { id: string }>()

function show(input: ToastInput & { id: string }) {
  live.set(input.id, input)
  const options: ExternalToast = {
    id: input.id,
    description: input.description,
    icon: input.icon,
    dismissible: input.dismissible ?? true,
    closeButton: input.dismissible ?? true,
    duration:
      input.duration === 0
        ? Infinity
        : (input.duration ?? DEFAULT_TOAST_DURATION),
    action: input.action
      ? { label: input.action.label, onClick: input.action.onClick }
      : undefined,
    onDismiss: () => live.delete(input.id),
    onAutoClose: () => live.delete(input.id),
  }
  const status = input.status ?? "neutral"
  if (status === "neutral") sonner(input.title, options)
  else sonner[status](input.title, options)
}

const iconClass = "size-4"

/**
 * Renders toasts bottom-right, above the upload panel when it's open (see upload-queue-panel.tsx).
 * R1.1: loaded on demand from toaster.tsx; toast() calls made before it arrives wait in that queue.
 */
export default function ToasterStack() {
  const { theme } = useTheme()

  useEffect(
    () =>
      registerToastBridge({
        showToast: (input) => {
          const id = input.id ?? crypto.randomUUID()
          show({ ...input, id })
          return id
        },
        updateToast: (id, patch) => {
          const current = live.get(id)
          if (current) show({ ...current, ...patch, id })
        },
        dismissToast: (id) => {
          live.delete(id)
          sonner.dismiss(id)
        },
      }),
    []
  )

  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      visibleToasts={5}
      offset={{
        right: 16,
        bottom: "calc(16px + var(--upload-panel-offset, 0px))",
      }}
      mobileOffset={{ bottom: "calc(16px + var(--upload-panel-offset, 0px))" }}
      icons={{
        success: <Check className={`${iconClass} text-success`} />,
        info: <Info className={`${iconClass} text-primary`} />,
        warning: (
          <TriangleAlert
            className={`${iconClass} text-amber-600 dark:text-amber-400`}
          />
        ),
        error: <AlertCircle className={`${iconClass} text-destructive`} />,
        loading: (
          <LoaderCircle
            className={`${iconClass} animate-spin text-muted-foreground`}
          />
        ),
      }}
      toastOptions={{
        classNames: {
          toast:
            "rounded-xl! border-border! bg-popover! text-popover-foreground! shadow-lg! font-sans!",
          description: "text-muted-foreground!",
          actionButton: "bg-primary! text-primary-foreground!",
          closeButton: "bg-popover! border-border! text-muted-foreground!",
        },
      }}
    />
  )
}
