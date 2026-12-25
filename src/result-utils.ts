import { cell } from "./database/catalog";
function exactDecimal(a: string, b: string) {
  function parts(s: string) {
    const match = s.match(/^([+-]?)(\d+)(?:\.(\d*))?$/);
    if (!match) return;
    const whole = match[2].replace(/^0+(?=\d)/, "");
    const fraction = (match[3] ?? "").replace(/0+$/, "");
    return {
      negative: match[1] === "-" && (whole !== "0" || !!fraction),
      whole,
      fraction,
    };
  }
  const x = parts(a),
    y = parts(b);
  if (!x || !y) return;
  if (x.negative !== y.negative) return x.negative ? -1 : 1;
  const sign = x.negative ? -1 : 1;
  const width = Math.max(x.fraction.length, y.fraction.length);
  return (
    sign *
    (x.whole.length - y.whole.length ||
      x.whole.localeCompare(y.whole) ||
      x.fraction
        .padEnd(width, "0")
        .localeCompare(y.fraction.padEnd(width, "0")))
  );
}
export function compareCells(a: unknown, b: unknown, numeric = false): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  if (numeric) {
    const rank=(v:unknown)=>String(v)==="-Infinity"?0:String(v)==="Infinity"?2:String(v)==="NaN"?3:1;
    const order=rank(a)-rank(b);
    if(order)return order;
    if(rank(a)!==1)return 0;
    const exact = exactDecimal(String(a), String(b));
    if (exact !== undefined) return exact;
    return Number(a) - Number(b);
  }
  return cell(a).localeCompare(cell(b), "pt-BR", { numeric: true });
}
