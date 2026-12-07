import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Pencil } from "lucide-react"
import {
  BUCKET_COLORS,
  BUCKET_ICONS,
  DEFAULT_BUCKET_APPEARANCE,
  type BucketAppearance,
  type BucketsResponse,
} from "@r2-manager/shared"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { api } from "@/lib/api"
import { notifyError } from "@/lib/notify"
import { cn } from "@/lib/utils"
import {
  BUCKET_COLOR_SWATCH,
  BUCKET_ICON_COMPONENTS,
  useBucketAppearance,
} from "./bucket-appearance"
import { BucketIcon } from "./bucket-icon"

const LABEL: Record<string, string> = {
  "hard-drive": "Hard drive",
  "file-text": "Document",
}
const label = (name: string) =>
  LABEL[name] ?? name.charAt(0).toUpperCase() + name.slice(1)

/**
 * FILE-01: admins pick the icon and color a bucket shows with in the sidebar, the header, the overview and the
 * palette. It replaces the bucket page's icon tile, so it sits where the icon is. Changes apply as they're picked.
 */
export function BucketAppearancePicker({ bucket }: { bucket: string }) {
  const queryClient = useQueryClient()
  const current = useBucketAppearance(bucket)
  const isDefault =
    current.icon === DEFAULT_BUCKET_APPEARANCE.icon &&
    current.color === DEFAULT_BUCKET_APPEARANCE.color

  const save = useMutation({
    mutationFn: async (next: BucketAppearance | null): Promise<void> => {
      if (next) await api.setBucketAppearance(bucket, next)
      else await api.resetBucketAppearance(bucket)
    },
    // The new look shows at once everywhere the bucket appears; a failure puts the old one back.
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: ["buckets"] })
      const previous = queryClient.getQueryData<BucketsResponse>(["buckets"])
      queryClient.setQueryData<BucketsResponse>(["buckets"], (data) => {
        if (!data) return data
        const appearance = { ...data.appearance }
        if (next) appearance[bucket] = next
        else delete appearance[bucket]
        return { ...data, appearance }
      })
      return { previous }
    },
    onError: (err, _next, context) => {
      if (context?.previous)
        queryClient.setQueryData(["buckets"], context.previous)
      notifyError("Couldn't change the bucket's look", err)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["buckets"] }),
  })

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`Change ${bucket}'s icon and color`}
            className="group/appearance relative grid size-11 shrink-0 place-items-center rounded-full bg-card ring-1 ring-border transition-colors duration-150 outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid [&_svg]:size-5"
          />
        }
      >
        <BucketIcon bucket={bucket} className="text-ink-2" />
        <span
          aria-hidden
          className="absolute -right-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full bg-background text-muted-foreground opacity-0 ring-1 ring-border transition-opacity duration-150 group-hover/appearance:opacity-100 group-focus-visible/appearance:opacity-100 pointer-coarse:opacity-100 [&_svg]:size-2.5!"
        >
          <Pencil />
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(18rem,calc(100vw-2rem))]">
        <PopoverHeader>
          <PopoverTitle>Bucket icon</PopoverTitle>
          <PopoverDescription>
            Everyone sees it beside {bucket} across the app.
          </PopoverDescription>
        </PopoverHeader>
        <div
          role="radiogroup"
          aria-label="Icon"
          className="grid grid-cols-5 gap-1"
        >
          {BUCKET_ICONS.map((name) => {
            const Icon = BUCKET_ICON_COMPONENTS[name]
            const checked = current.icon === name
            return (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={label(name)}
                title={label(name)}
                onClick={() => save.mutate({ ...current, icon: name })}
                className={cn(
                  "grid aspect-square place-items-center rounded-lg text-ink-2 transition-colors duration-150 outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid [&_svg]:size-4",
                  checked &&
                    "bg-primary text-primary-foreground hover:bg-primary"
                )}
              >
                <Icon aria-hidden />
              </button>
            )
          })}
        </div>
        <div
          role="radiogroup"
          aria-label="Color"
          className="flex flex-wrap gap-1 pt-1"
        >
          {BUCKET_COLORS.map((color) => {
            const checked = current.color === color
            return (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={label(color)}
                title={label(color)}
                onClick={() => save.mutate({ ...current, color })}
                className={cn(
                  "grid size-6.5 place-items-center rounded-full ring-offset-2 ring-offset-popover transition-shadow duration-150 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid",
                  checked ? "ring-2 ring-foreground" : "ring-1 ring-border"
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-4.5 rounded-full",
                    BUCKET_COLOR_SWATCH[color]
                  )}
                />
              </button>
            )
          })}
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-muted-foreground">
            Changes save as you pick.
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={isDefault || save.isPending}
            onClick={() => save.mutate(null)}
          >
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
