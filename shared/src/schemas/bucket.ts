import { z } from "zod";
import {
  BUCKET_COLORS,
  BUCKET_ICONS,
  type BucketAppearance,
  type CustomColor,
} from "../bucket-appearance";

/** A named color, or a custom "#rrggbb" (any case in, lowercase out). Nothing else, so it is safe to put in a style. */
export const bucketColorSchema = z.union([
  z.enum(BUCKET_COLORS),
  z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .transform((hex) => hex.toLowerCase() as CustomColor),
]);

export const bucketAppearanceSchema: z.ZodType<BucketAppearance, unknown> = z.object({
  icon: z.enum(BUCKET_ICONS),
  color: bucketColorSchema,
});

/** PUT /api/v1/admin/folders/color: a folder's icon color, or `null` for the default. */
export const folderColorRequestSchema = z.object({
  bucket: z.string().min(1),
  /** The folder's key, ending in "/". */
  prefix: z.string().min(1).max(1024),
  color: bucketColorSchema.nullable(),
});
export type FolderColorRequest = z.infer<typeof folderColorRequestSchema>;

/** GET /api/v1/buckets: the buckets this user may browse, and how an admin chose to show them and their folders. */
export const bucketsResponseSchema = z.object({
  buckets: z.array(z.string()),
  appearance: z.record(z.string(), bucketAppearanceSchema),
  /** Bucket → folder key → color, for folders an admin colored. Only folders the user may open are listed. */
  folderColors: z.record(z.string(), z.record(z.string(), bucketColorSchema)),
});
export type BucketsResponse = z.infer<typeof bucketsResponseSchema>;
