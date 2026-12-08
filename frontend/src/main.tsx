import { StrictMode } from "react"
import { LazyMotion } from "motion/react"
import { createRoot } from "react-dom/client"
import { QueryClientProvider } from "@tanstack/react-query"
import { createQueryClient } from "@/lib/query-client"

import "./index.css"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { Toaster } from "@/components/toaster"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ConfirmProvider } from "@/components/confirm-dialog"
import { UploadQueueProvider } from "@/features/upload/upload-queue"
import { FileClipboardProvider } from "@/features/files/file-clipboard"
import { SoundProvider } from "@/lib/sound"

const queryClient = createQueryClient()

// R1.2: animation features load after the first render (see lib/motion-lazy.ts).
const loadMotionFeatures = () =>
  import("@/lib/motion-features").then((mod) => mod.default)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LazyMotion features={loadMotionFeatures}>
      {/* beUI components can play UI sounds; this app keeps them off everywhere. */}
      <SoundProvider enabled={false}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <TooltipProvider>
              <ConfirmProvider>
                <UploadQueueProvider>
                  <FileClipboardProvider>
                    <App />
                  </FileClipboardProvider>
                </UploadQueueProvider>
              </ConfirmProvider>
              <Toaster />
            </TooltipProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SoundProvider>
    </LazyMotion>
  </StrictMode>
)
