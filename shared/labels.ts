import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
export const colors = [
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "indigo",
  "purple",
  "pink",
  "slate",
] as const;
export const LabelColorSchema = z.enum(colors);
export type Color = (typeof colors)[number];
const schema = z.object({
  labels: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(32),
        color: LabelColorSchema,
      }),
    )
    .default([]),
});
export const catalogSettings = defineSettings({
  id: "catalog",
  scope: "host",
  version: 1,
  schema,
});
export type Label = z.output<typeof schema>["labels"][number];
const light = [
  "#b91c1c",
  "#c2410c",
  "#92400e",
  "#15803d",
  "#0f766e",
  "#1d4ed8",
  "#4338ca",
  "#7e22ce",
  "#be185d",
  "#475569",
];
const dark = [
  "#fca5a5",
  "#fdba74",
  "#fcd34d",
  "#86efac",
  "#5eead4",
  "#93c5fd",
  "#a5b4fc",
  "#d8b4fe",
  "#f9a8d4",
  "#cbd5e1",
];
export function palette(color: Color, isLight: boolean) {
  const dot = (isLight ? light : dark)[colors.indexOf(color)];
  return { dot, bg: dot + "18", border: dot + "80", text: dot };
}
export const normalizeLabelName = (raw: string) =>
  raw.trim().replace(/\s+/g, " ");
const lower = (s: string) => normalizeLabelName(s).toLowerCase();
function hash(s: string) {
  let n = 0;
  for (const c of lower(s)) n = (n * 31 + c.codePointAt(0)!) >>> 0;
  return n;
}
export const fallbackColor = (s: string) => colors[hash(s) % colors.length];
export function pickNextColor(labels: Label[]) {
  const count = (c: Color) => labels.filter((l) => l.color === c).length;
  return colors.reduce((a, b) => (count(a) <= count(b) ? a : b));
}
export function toCliLabelKey(name: string) {
  const key = lower(name)
    .replace(/ /g, "-")
    .replace(/[^a-z0-9\u3400-\u9fff._-]/g, "")
    .slice(0, 60);
  return "tag." + (key || "u-" + hash(name).toString(36));
}
export const metadataKey = "session-labels.tags";
type Source = {
  metadata: Readonly<Record<string, unknown>>;
  labels: Readonly<Record<string, string>>;
};
export function tagsOf(a: Source, labels: Label[]) {
  const names = new Map<string, string>();
  const catalog = new Map(labels.map((l) => [toCliLabelKey(l.name), l.name]));
  const raw = a.metadata[metadataKey];
  function add(name: string) {
    const key = toCliLabelKey(name);
    if (!names.has(key))
      names.set(key, catalog.get(key) ?? normalizeLabelName(name));
  }
  if (Array.isArray(raw))
    for (const name of raw)
      if (typeof name === "string" && name.trim()) add(name);
  for (const [key, value] of Object.entries(a.labels))
    if (key.startsWith("tag.") && value === "true" && key.slice(4).trim())
      add(key.slice(4));
  return [...names.values()];
}
export function matches(tags: string[], selected: string[], all: boolean) {
  const has = (name: string) => tags.includes(name);
  return !selected.length || (all ? selected.every(has) : selected.some(has));
}
export const modes = ["list", "by-label", "by-workspace"] as const;
export type Mode = (typeof modes)[number];
export function groups<T extends { tags: string[]; workspaceId: string }>(
  rows: T[],
  mode: Mode,
) {
  const result = new Map<string, T[]>();
  for (const row of rows) {
    const keys =
      mode === "by-label"
        ? row.tags.length
          ? row.tags
          : [""]
        : [mode === "list" ? "" : row.workspaceId];
    for (const k of keys) {
      const list = result.get(k) ?? [];
      list.push(row);
      result.set(k, list);
    }
  }
  return [...result];
}

export function updateSelection(
  selected: string[],
  oldName: string,
  newName?: string,
) {
  const oldKey = toCliLabelKey(oldName);
  if (!selected.includes(oldKey)) return selected;
  return [
    ...new Set(
      selected.flatMap((k) =>
        k !== oldKey ? [k] : newName ? [toCliLabelKey(newName)] : [],
      ),
    ),
  ];
}
