import type { ObjectEntry } from "@r2-manager/shared"
import type { FileAction } from "./file-table"

/** Splits an entry's actions so destructive ones sit in their own group, after a separator. */
export function actionGroups(
  actions: FileAction[],
  entry: ObjectEntry
): FileAction[][] {
  const visible = actions.filter(
    (action) => !action.showFor || action.showFor(entry)
  )
  return [
    visible.filter((a) => !a.destructive),
    visible.filter((a) => a.destructive),
  ].filter((group) => group.length > 0)
}
