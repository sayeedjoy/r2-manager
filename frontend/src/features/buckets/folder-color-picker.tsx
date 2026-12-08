import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { BucketColor, BucketsResponse } from "@r2-manager/shared"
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
import { ColorSwatches, EditableIconTile } from "./appearance-controls"
import { useFolderColor } from "./bucket-appearance"
import { FolderIcon } from "./folder-icon"

/**
 * FILE-01: admins pick the color a folder's icon shows in, in the listing, the sidebar tree, the header and recent
 * folders. It replaces the folder page's icon tile, like the bucket picker does on the bucket page. Changes apply
 * as they're picked.
 */
export function FolderColorPicker({
  bucket,
  prefix,
  name,
}: {
  bucket: string
  /** The folder's key, ending in "/". */
  prefix: string
  name: string
}) {
  const queryClient = useQueryClient()
  const current = useFolderColor(bucket, prefix)

  const save = useMutation({
    mutationFn: async (color: BucketColor | null): Promise<void> => {
      await api.setFolderColor({ bucket, prefix, color })
    },
    // The new color shows at once everywhere the folder appears; a failure puts the old one back.
    onMutate: async (color) => {
      await queryClient.cancelQueries({ queryKey: ["buckets"] })
      const previous = queryClient.getQueryData<BucketsResponse>(["buckets"])
      queryClient.setQueryData<BucketsResponse>(["buckets"], (data) => {
        if (!data) return data
        const inBucket = { ...data.folderColors[bucket] }
        if (color && color !== "neutral") inBucket[prefix] = color
        else delete inBucket[prefix]
        return {
          ...data,
          folderColors: { ...data.folderColors, [bucket]: inBucket },
        }
      })
      return { previous }
    },
    onError: (err, _color, context) => {
      if (context?.previous)
        queryClient.setQueryData(["buckets"], context.previous)
      notifyError("Couldn't change the folder's color", err)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["buckets"] }),
  })

  return (
    <Popover>
      <PopoverTrigger
        render={<EditableIconTile aria-label={`Change ${name}'s color`} />}
      >
        <FolderIcon bucket={bucket} prefix={prefix} />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(18rem,calc(100vw-2rem))]">
        <PopoverHeader>
          <PopoverTitle>Folder color</PopoverTitle>
          <PopoverDescription>
            Everyone sees it on {name} across the app.
          </PopoverDescription>
        </PopoverHeader>
        <ColorSwatches
          value={current}
          onChange={(color) => save.mutate(color === "neutral" ? null : color)}
        />
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-muted-foreground">
            Changes save as you pick.
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={current === "neutral" || save.isPending}
            onClick={() => save.mutate(null)}
          >
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
