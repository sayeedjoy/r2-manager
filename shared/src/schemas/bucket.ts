import { z } from "zod";
import { BUCKET_COLORS, BUCKET_ICONS, type BucketAppearance } from "../bucket-appearance";

export const bucketAppearanceSchema: z.ZodType<BucketAppearance> = z.object({
  icon: z.enum(BUCKET_ICONS),
  color: z.enum(BUCKET_COLORS),
});

/** GET /api/v1/buckets: the buckets this user may browse, and how an admin chose to show any of them. */
export const bucketsResponseSchema = z.object({
  buckets: z.array(z.string()),
  appearance: z.record(z.string(), bucketAppearanceSchema),
});
export type BucketsResponse = z.infer<typeof bucketsResponseSchema>;
