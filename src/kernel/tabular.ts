/**
 * Layer 4 Pure Circle-0 Module: Typed Tabular Lakehouse Exporter (Arrow/Parquet Schema & CSV)
 *
 * Derives deterministic column schemas directly from `CompiledCellSchema` so Cells
 * feed DuckDB, Arrow, Parquet, and BI tools with zero manual ETL.
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import type { CellProjection, CompiledCellSchema, FieldType } from "./ir";

export type TabularPhysicalType = "boolean" | "int64" | "float64" | "utf8" | "timestamp" | "json";

export interface TabularColumnSpec {
  name: string;
  physicalType: TabularPhysicalType;
  nullable: boolean;
}

export interface TabularEntitySchema {
  entityId: string;
  columns: TabularColumnSpec[];
}

export interface TabularEntityExport {
  format: "sovereign-cell-tabular/v1";
  entityId: string;
  schema: TabularEntitySchema;
  rows: Array<Record<string, unknown>>;
}

function mapFieldTypeToPhysical(type: FieldType | string): TabularPhysicalType {
  switch (type) {
    case "boolean":
      return "boolean";
    case "integer":
      return "int64";
    case "number":
    case "currency":
      return "float64";
    case "date":
      return "timestamp";
    case "list":
    case "struct":
      return "json";
    default:
      return "utf8";
  }
}

export function buildTabularSchema(
  entityId: string,
  schema: CompiledCellSchema,
): TabularEntitySchema {
  const def = schema.entities[entityId];
  const columns: TabularColumnSpec[] = [
    { name: "_id", physicalType: "utf8", nullable: false },
    { name: "_entityId", physicalType: "utf8", nullable: false },
    { name: "_createdAt", physicalType: "timestamp", nullable: false },
    { name: "_updatedAt", physicalType: "timestamp", nullable: false },
    { name: "_createdBy", physicalType: "utf8", nullable: false },
  ];
  for (const field of def?.fields ?? []) {
    columns.push({
      name: field.name,
      physicalType: mapFieldTypeToPhysical(field.type),
      nullable: !field.required,
    });
  }
  return { entityId, columns };
}

export function buildParquetSchemaSpec(
  schema: CompiledCellSchema,
): Record<string, TabularEntitySchema> {
  const out: Record<string, TabularEntitySchema> = {};
  for (const entityId of Object.keys(schema.entities ?? {}).sort()) {
    out[entityId] = buildTabularSchema(entityId, schema);
  }
  return out;
}

export function exportEntityTable(
  entityId: string,
  projection: CellProjection,
  schema: CompiledCellSchema,
): TabularEntityExport {
  const tableSchema = buildTabularSchema(entityId, schema);
  const bucket = projection.entities?.[entityId] ?? {};
  const rows = Object.values(bucket)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((rec) => {
      const row: Record<string, unknown> = {
        _id: rec.id,
        _entityId: entityId,
        _createdAt: rec.createdAt,
        _updatedAt: rec.updatedAt,
        _createdBy: rec.createdBy,
      };
      for (const col of tableSchema.columns) {
        if (col.name.startsWith("_")) continue;
        const val = rec.data?.[col.name];
        row[col.name] =
          val === undefined
            ? null
            : col.physicalType === "json" && typeof val === "object" && val !== null
              ? JSON.stringify(val)
              : val;
      }
      return row;
    });

  return {
    format: "sovereign-cell-tabular/v1",
    entityId,
    schema: tableSchema,
    rows,
  };
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function formatEntityCsv(table: TabularEntityExport): string {
  const headers = table.schema.columns.map((c) => c.name);
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of table.rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(","));
  }
  return `${lines.join("\n")}\n`;
}
