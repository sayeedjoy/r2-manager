import { useNavigate } from "react-router-dom"
import { NotFoundGlitch } from "@/components/motion/not-found/glitch"

export function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <NotFoundGlitch
      title="Page not found"
      description="This address doesn't match anything in R2 Manager."
      homeHref="/"
      homeLabel="Go to your files"
      hideBrowse
      onNavigate={(href) => navigate(href)}
    />
  )
}
