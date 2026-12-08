import { useMemo } from "react"
import { Table, type TableColumn } from "@/components/motion/table"

/** PREV-01: minimal CSV parsing (no quoted-comma support) just for a readable preview table. */
function parseCsv(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .slice(0, 500) // NFR-06-style bound: preview loaded rows, don't try to render huge files
    .map((line) => line.split(","))
}

const isNumber = (cell: string | undefined) =>
  cell !== undefined && cell.trim() !== "" && Number.isFinite(Number(cell))

export function CsvTable({ text }: { text: string }) {
  const rows = useMemo(() => parseCsv(text), [text])
  const body = useMemo(() => rows.slice(1), [rows])

  const columns = useMemo<TableColumn<string[]>[]>(() => {
    const header = rows[0] ?? []
    // Wide files keep readable columns and scroll sideways instead of squeezing every column.
    const width = header.length > 5 ? "160px" : undefined
    return header.map((name, i) => {
      const numeric = body.length > 0 && body.every((row) => isNumber(row[i]))
      return {
        key: String(i),
        header: name,
        sortable: true,
        width,
        align: numeric ? "right" : "left",
        cell: (row) => row[i] ?? "",
        sortValue: (row) => (numeric ? Number(row[i]) : (row[i] ?? "")),
      }
    })
  }, [rows, body])

  if (rows.length === 0)
    return <div className="p-4 text-sm text-muted-foreground">Empty file.</div>

  return (
    <Table
      data={body}
      columns={columns}
      resizable
      rowHeight={36}
      height={480}
      emptyState="Only a header row."
    />
  )
}
