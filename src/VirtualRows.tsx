import { useState } from "react";
import { cell, type Output } from "./database/catalog";
export function VirtualRows({
  rows,
  fields,
  visible,
  inspect,
}: {
  rows: { id: number; row: unknown[] }[];
  fields: Output["fields"];
  visible: number[];
  inspect: (value: unknown) => void;
}) {
  const [top, T] = useState(0),
    height = 34,
    start = Math.max(0, Math.floor(top / height) - 5),
    slice = rows.slice(start, start + 35),
    template = "70px " + visible.map(() => "minmax(160px,1fr)").join(" ");
  return (
    <div
      className="virtual-results"
      onScroll={(e) => T(e.currentTarget.scrollTop)}
      role="table"
      aria-label="Resultado virtualizado"
      aria-rowcount={rows.length + 1}
    >
      <div
        role="row"
        className="virtual-head"
        style={{ gridTemplateColumns: template }}
      >
        <b role="columnheader">#</b>
        {visible.map((i) => (
          <b key={i} role="columnheader">
            {fields[i].name}
          </b>
        ))}
      </div>
      <div
        style={{
          height: rows.length * height,
          position: "relative",
          minWidth: 70 + visible.length * 160,
        }}
      >
        {slice.map(({ row, id }, j) => (
          <div
            className="virtual-row"
            role="row"
            key={id}
            aria-rowindex={start + j + 2}
            style={{
              top: (start + j) * height,
              height,
              gridTemplateColumns: template,
            }}
          >
            <span role="cell">{start + j + 1}</span>
            {visible.map((i) => (
              <button
                role="cell"
                key={i}
                onClick={() => inspect(row[i])}
                title={cell(row[i])}
              >
                {cell(row[i])}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
