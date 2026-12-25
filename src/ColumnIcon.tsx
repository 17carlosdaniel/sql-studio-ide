import {
  Braces,
  CalendarDays,
  Hash,
  KeyRound,
  Link2,
  ToggleLeft,
  Type,
} from "lucide-react";
import type { Column } from "./database/catalog";
export const isNumeric = (c: Column) =>
  /^(smallint|integer|bigint|numeric|real|double|money)/.test(c.data_type);
export const shortType = (type: string) =>
  type
    .replace("character varying", "varchar")
    .replace(" without time zone", "")
    .replace("timestamp with time zone", "timestamptz")
    .replace("double precision", "double");
export function ColumnIcon({ column: c }: { column: Column }) {
  const [Icon, label, kind] = c.pk
    ? [KeyRound, "Chave primária", "is-pk"]
    : c.fk
      ? [Link2, "Chave estrangeira", "is-fk"]
      : isNumeric(c)
        ? [Hash, "Número", ""]
        : /^(date|time|interval)/.test(c.data_type)
          ? [CalendarDays, "Data ou hora", ""]
          : c.data_type === "boolean"
            ? [ToggleLeft, "Booleano", ""]
            : /^json/.test(c.data_type)
              ? [Braces, "JSON", ""]
              : [Type, "Texto", ""];
  return (
    <span className={"col-icon " + kind} title={label}>
      <Icon size={13} aria-hidden />
    </span>
  );
}
