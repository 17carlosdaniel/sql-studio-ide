import { saveLocal, removeLocal } from "./storage";
import { useEffect, useState, useMemo, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  Position,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  qualified,
  quote,
  ddl,
  type Column,
  type Relation,
} from "./database/catalog";
import { read } from "./Workspace";
import { download } from "./Results";
export function Diagram({
  cols,
  relations,
  prefix,
  open,
}: {
  cols: Column[];
  relations: Relation[];
  prefix: string;
  open: (s: string) => void;
}) {
  const tables = [...new Set(cols.map(qualified))],
    storage = prefix + "layout",
    ref = useRef<HTMLDivElement>(null),
    [from, F] = useState(""),
    [to, T] = useState(""),
    [error, E] = useState(""),
    [selected, S] = useState(""),
    instance = useRef<{ fitView: () => unknown } | null>(null);
  const nodes = useMemo(() => {
    const saved = read<Record<string, { x: number; y: number }>>(storage, {});
    return [...new Set(cols.map(qualified))].map((id, i) => ({
      id,
      position: saved[id] ?? { x: (i % 3) * 400, y: Math.floor(i / 3) * 240 },
      targetPosition: Position.Left,
      sourcePosition: Position.Right,
      data: {
        label: (
          <div>
            <strong>{id}</strong>
            {cols
              .filter((c) => qualified(c) === id)
              .map((c) => (
                <div key={c.column_name}>
                  {c.pk ? "PK " : ""}
                  {c.fk ? "FK " : ""}
                  {c.column_name} · {c.data_type}
                  {c.required ? " *" : ""}
                </div>
              ))}
          </div>
        ),
      },
      style: {
        width: 210,
        background: "var(--panel)",
        color: "var(--text)",
        border: "1px solid var(--line)",
        textAlign: "left" as const,
      },
    }));
  }, [cols]);
  const [live, setNodes, onNodesChange] = useNodesState(nodes);
  useEffect(() => setNodes(nodes), [nodes]);
  const edges = relations.map((r, i) => ({
    id: String(i),
    source: quote(r.src_schema) + "." + quote(r.origem),
    target: quote(r.dst_schema) + "." + quote(r.destino),
    label: (r.single ? "1:1" : "N:1") + " · " + r.src.join(", "),
    ariaLabel: r.regra,
    style: { stroke: "#a18cda" },
  }));
  function options() {
    return cols.map((c, i) => (
      <option key={i} value={i}>
        {qualified(c)} · {c.column_name}
      </option>
    ));
  }
  return (
    <>
      <div className="inline diagramBar">
        <button
          onClick={() => {
            removeLocal(storage);
            setNodes(
              nodes.map((n, i) => ({
                ...n,
                position: { x: (i % 3) * 400, y: Math.floor(i / 3) * 240 },
              })),
            );
            requestAnimationFrame(() => void instance.current?.fitView());
          }}
        >
          Organizar
        </button>
        <button
          onClick={async () => {
            try {
              const { toPng } = await import("html-to-image");
              const url = await toPng(ref.current!, {
                pixelRatio: 2,
                backgroundColor: "#17191f",
                filter: (el) => !el.classList?.contains("react-flow__controls"),
              });
              const a = document.createElement("a");
              a.href = url;
              a.download = "diagrama.png";
              a.click();
            } catch (e) {
              E(String(e));
            }
          }}
        >
          PNG ↓
        </button>
        <select
          aria-label="Chave estrangeira"
          value={from}
          onChange={(e) => F(e.target.value)}
        >
          <option value="">Coluna de origem</option>
          {options()}
        </select>
        <select
          aria-label="Chave de destino"
          value={to}
          onChange={(e) => T(e.target.value)}
        >
          <option value="">Chave de destino</option>
          {options()}
        </select>
        <button
          disabled={!from || !to || from === to}
          onClick={() => {
            const a = cols[+from],
              b = cols[+to];
            open(
              "ALTER TABLE " +
                qualified(a) +
                " ADD FOREIGN KEY (" +
                quote(a.column_name) +
                ") REFERENCES " +
                qualified(b) +
                " (" +
                quote(b.column_name) +
                ");",
            );
          }}
        >
          Gerar vínculo
        </button>
        {tables.includes(selected) &&
          cols.find((c) => qualified(c) === selected)?.kind === "r" && (
            <button
              onClick={() =>
                open(ddl(cols.filter((c) => qualified(c) === selected)))
              }
            >
              SQL da tabela
            </button>
          )}
        {error}
      </div>
      <div style={{ minHeight: 165, flex: 1 }} ref={ref}>
        <ReactFlow
          nodes={live}
          edges={edges}
          onInit={(i) => {
            instance.current = i;
          }}
          onNodeClick={(_, n) => S(n.id)}
          onNodesChange={onNodesChange}
          onNodeDragStop={(_, n) =>
            saveLocal(
              storage,
              JSON.stringify({ ...read(storage, {}), [n.id]: n.position }),
            )
          }
          fitView
          nodesConnectable={false}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </>
  );
}
