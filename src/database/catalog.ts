export const catalogSQL = `SELECT n.nspname AS table_schema,t.relname AS table_name,a.attname AS column_name,format_type(a.atttypid,a.atttypmod) AS data_type,t.relkind AS kind,a.attnotnull AS required,a.attidentity AS identity_mode,a.attgenerated AS generated,pg_get_expr(d.adbin,d.adrelid) AS default_value,col_description(t.oid,a.attnum) AS comment,
EXISTS(SELECT FROM pg_constraint k WHERE k.conrelid=t.oid AND k.contype='p' AND a.attnum=ANY(k.conkey)) AS pk,
EXISTS(SELECT FROM pg_constraint k WHERE k.conrelid=t.oid AND k.contype='f' AND a.attnum=ANY(k.conkey)) AS fk,
(SELECT json_agg(pg_get_constraintdef(k.oid)) FROM pg_constraint k WHERE k.conrelid=t.oid AND k.contype in ('p','u','f','c','x')) as rules
FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_attribute a ON a.attrelid=t.oid
LEFT JOIN pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
WHERE n.nspname NOT IN ('pg_catalog','information_schema','studio_meta') AND n.nspname NOT LIKE 'pg_toast%' AND t.relkind IN ('r','p','v','m','f') AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,2,a.attnum`;
export const relationSQL = `SELECT ns.nspname as src_schema,nt.nspname as dst_schema,s.relname as origem,t.relname as destino,pg_get_constraintdef(k.oid) AS regra,
ARRAY(SELECT attname FROM unnest(k.conkey) WITH ORDINALITY x(num,i) JOIN pg_attribute ON attrelid=s.oid AND attnum=num ORDER BY i) AS src,
ARRAY(SELECT attname FROM unnest(k.confkey) WITH ORDINALITY x(num,i) JOIN pg_attribute ON attrelid=t.oid AND attnum=num ORDER BY i) AS dst,
EXISTS(SELECT FROM pg_constraint u WHERE u.conrelid=s.oid AND u.contype IN ('u','p') AND u.conkey <@ k.conkey) AS single
FROM pg_constraint k JOIN pg_class s ON s.oid=k.conrelid JOIN pg_namespace ns ON ns.oid=s.relnamespace JOIN pg_class t ON t.oid=k.confrelid JOIN pg_namespace nt ON nt.oid=t.relnamespace WHERE k.contype='f'`;
export type Relation = {
  src_schema: string;
  dst_schema: string;
  origem: string;
  destino: string;
  regra: string;
  src: string[];
  dst: string[];
  single: boolean;
};
export const objectsSQL = `SELECT n.nspname AS schema, c.relname AS name, CASE c.relkind WHEN 'i' THEN 'Índices' ELSE 'Sequências' END AS kind, CASE WHEN c.relkind='i' THEN pg_get_indexdef(c.oid) END AS definition, (SELECT t.relname FROM pg_index x JOIN pg_class t ON t.oid=x.indrelid WHERE x.indexrelid=c.oid) AS parent, EXISTS(SELECT FROM pg_constraint k WHERE k.conindid=c.oid AND k.contype IN ('p','u','x')) AS implicit FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('i','S') AND n.nspname !~ '^(pg_|information_schema|studio_meta)'
UNION ALL SELECT n.nspname,p.proname, CASE WHEN p.prokind='p' THEN 'Procedures' ELSE 'Funções' END,pg_get_functiondef(p.oid),NULL,false FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.prokind IN ('f','p') AND n.nspname !~ '^(pg_|information_schema|studio_meta)'
UNION ALL SELECT n.nspname,g.tgname,'Triggers',pg_get_triggerdef(g.oid),c.relname,false FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE NOT g.tgisinternal
UNION ALL SELECT n.nspname,t.typname,'Tipos',CASE t.typtype WHEN 'e' THEN 'CREATE TYPE '||format_type(t.oid,null)||' AS ENUM ('||(SELECT string_agg(quote_literal(e.enumlabel),', ' ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)||')' WHEN 'd' THEN 'CREATE DOMAIN '||format_type(t.oid,null)||' AS '||format_type(t.typbasetype,t.typtypmod)||COALESCE((SELECT string_agg(' '||pg_get_constraintdef(k.oid),'') FROM pg_constraint k WHERE k.contypid=t.oid),'') ELSE '-- '||format_type(t.oid,null) END,NULL,false FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typtype IN ('e','d','r') AND n.nspname !~ '^(pg_|information_schema|studio_meta)' ORDER BY 3,1,2`;
export type DbObject = {
  schema: string;
  name: string;
  kind: string;
  definition?: string;
  /** Table that owns the index or trigger. */
  parent?: string | null;
  /** Index created by a constraint. */
  implicit?: boolean;
};
export type DbFunction = {
  name: string;
  schema: string;
  args: string;
  result: string;
  kind: string;
  doc: string | null;
};
// Operator support, I/O and internal routines are left out of suggestions.
export const functionsSQL = `SELECT p.proname AS name,n.nspname AS schema,pg_get_function_arguments(p.oid) AS args,COALESCE(pg_get_function_result(p.oid),'') AS result,p.prokind AS kind,obj_description(p.oid,'pg_proc') AS doc
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname NOT IN ('information_schema','studio_meta') AND (n.nspname<>'pg_catalog' OR (
 p.proname !~ '^(pg_|_|RI_|binary_upgrade|has_|gin|gist|brin|spg|bt|hash|interval_|numeric_|array_agg_)'
 AND NOT EXISTS(SELECT FROM pg_operator o WHERE o.oprcode=p.oid)
 AND COALESCE(obj_description(p.oid,'pg_proc'),'') !~ '^(I/O|implementation of|internal|aggregate|less-equal|convert)'
 AND NOT ('internal'::regtype=ANY(p.proargtypes::oid[]) OR 'cstring'::regtype=ANY(p.proargtypes::oid[]))
 AND p.prorettype NOT IN ('internal'::regtype,'cstring'::regtype,'trigger'::regtype,'event_trigger'::regtype)))
ORDER BY p.proname,p.pronargs`;
export function qualified(c: Column) {
  return quote(c.table_schema) + "." + quote(c.table_name);
}
export function ddl(cols: Column[]) {
  const defs = cols.map(
    (c) =>
      quote(c.column_name) +
      " " +
      c.data_type +
      (c.generated
        ? " GENERATED ALWAYS AS (" + c.default_value + ") STORED"
        : c.identity_mode
          ? " GENERATED " +
            (c.identity_mode === "a" ? "ALWAYS" : "BY DEFAULT") +
            " AS IDENTITY"
          : c.default_value
            ? " DEFAULT " + c.default_value
            : "") +
      (c.required ? " NOT NULL" : ""),
  );
  return (
    "CREATE TABLE " +
    qualified(cols[0]) +
    " (\n  " +
    defs.concat(cols[0].rules ?? []).join(",\n  ") +
    "\n);"
  );
}
export const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';
export interface Column {
  pk: boolean;
  fk: boolean;
  kind: string;
  required: boolean;
  identity_mode: string;
  generated: string;
  default_value: string | null;
  comment?: string | null;
  rules: string[] | null;
  table_schema: string;
  table_name: string;
  column_name: string;
  data_type: string;
}
export interface Output {
  fields: { name: string; dataTypeID: number }[];
  rows: unknown[][];
  affectedRows?: number;
}
export const bigintJSON = (_key: string, v: unknown) =>
  typeof v === "bigint" ? String(v) : v;
export function cell(v: unknown): string {
  return v === null
    ? "NULL"
    : v instanceof Date
      ? v.toISOString()
      : typeof v === "object"
        ? JSON.stringify(v, bigintJSON)
        : String(v);
}
export function csv(r: Output, separator = ",") {
  const escape = (v: unknown) => {
    let s = cell(v);
    if (typeof v === "string" && /^[\s]*[=+@-]|^[\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return [r.fields.map((f) => f.name), ...r.rows]
    .map((row) => row.map(escape).join(separator))
    .join("\r\n");
}
