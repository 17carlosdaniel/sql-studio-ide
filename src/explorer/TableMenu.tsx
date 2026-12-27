import { useEffect, useLayoutEffect, useRef, useState } from "react";
export type MenuItem = { label: string; run: () => void; danger?: boolean };
export function TableMenu({
  x,
  y,
  zoom,
  title,
  groups,
  close,
}: {
  x: number;
  y: number;
  zoom: number;
  title: string;
  groups: MenuItem[][];
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [at, move] = useState({ left: x / zoom, top: y / zoom });
  useLayoutEffect(() => {
    const el = ref.current!;
    move({
      left: Math.max(
        4,
        Math.min(x, window.innerWidth - el.offsetWidth * zoom - 8) / zoom,
      ),
      top: Math.max(
        4,
        Math.min(y, window.innerHeight - el.offsetHeight * zoom - 8) / zoom,
      ),
    });
    const previous = document.activeElement as HTMLElement | null;
    el.querySelector("button")?.focus();
    return () => previous?.focus?.();
  }, [x, y, zoom]);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", close);
    };
  }, [close]);
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={"Ações de " + title}
      className="context-menu"
      style={at}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        const items = [...ref.current!.querySelectorAll("button")],
          i = items.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "ArrowDown") items[(i + 1) % items.length].focus();
        else if (e.key === "ArrowUp") items.at(i - 1)?.focus();
        else if (e.key === "Home") items[0].focus();
        else if (e.key === "End") items.at(-1)?.focus();
        else if (e.key === "Escape" || e.key === "Tab") close();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <strong>{title}</strong>
      {groups
        .filter((g) => g.length)
        .map((group, i) => (
          <div role="group" key={i}>
            {group.map((item) => (
              <button
                key={item.label}
                role="menuitem"
                className={item.danger ? "danger" : ""}
                onClick={() => {
                  close();
                  item.run();
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        ))}
    </div>
  );
}
