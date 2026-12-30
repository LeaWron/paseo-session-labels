import type { en } from "./resources";
import { messages } from "./messages";
import { useTranslation } from "@getpaseo/plugin/client";
import {
  settingsRpc,
  type PluginAgentSnapshot as Agent,
} from "@getpaseo/plugin";
import {
  usePaseo,
  useSettings,
  type PluginClientContext,
} from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import {
  catalogSettings,
  metadataKey,
  normalizeLabelName,
  pickNextColor,
  tagsOf,
  toCliLabelKey as key,
  type Label,
  type Color,
} from "../shared/labels";
type Translate = ReturnType<typeof useTranslation<typeof en>>["t"];
class LabelError extends Error {
  constructor(readonly translate: (tr: Translate) => string) {
    super();
  }
}
type Api = ReturnType<typeof usePaseo>;
type Target = Pick<Agent, "id" | "metadata" | "labels">;
export async function activeAgents(p: Api) {
  const agents = new Map<string, Target>();
  let cursor: string | undefined;
  for (;;) {
    const { entries, pageInfo } = await p.agents.list({
      filter: { includeBackground: true, includeArchived: false },
      sort: [{ key: "created_at", direction: "asc" }],
      page: { limit: 200, cursor },
    });
    for (const { agent } of entries)
      agents.set(agent.id, {
        id: agent.id,
        metadata: agent.metadata ?? {},
        labels: agent.labels,
      });
    if (!pageInfo.hasMore) return [...agents.values()];
    if (!pageInfo.nextCursor || cursor === pageInfo.nextCursor)
      throw new LabelError((tr) => tr("incomplete"));
    cursor = pageInfo.nextCursor;
  }
}
function valid(raw: string) {
  const name = normalizeLabelName(raw);
  if (!name || name.length > 32) throw new LabelError((tr) => tr("invalid"));
  return name;
}
async function write(
  p: Api,
  a: Target,
  next: string[],
  old?: string,
  added?: string,
) {
  const ref = p.agents.ref(a.id);
  await ref.setMetadata({ [metadataKey]: next.length ? next : null });
  const patch: Record<string, string> = {};
  if (old) {
    patch[key(old)] = "false";
    for (const k in a.labels)
      if (k.startsWith("tag.") && key(k.slice(4)) === key(old))
        patch[k] = "false";
  }
  if (added) patch[key(added)] = "true";
  await ref.update({ labels: patch });
}
export async function toggleAgentLabel(
  p: Api,
  a: Agent,
  name: string,
  labels: Label[] = [],
) {
  const tags = tagsOf(a, labels);
  const rest = tags.filter((t) => key(t) !== key(name));
  return rest.length === tags.length
    ? write(p, a, [...tags, name], undefined, name)
    : write(p, a, rest, name);
}
type Save = (labels: Label[]) => Promise<void>;
export async function createAndOptionallyAssignLabel(
  p: Api,
  labels: Label[],
  save: Save,
  raw: string,
  color: Color,
  a?: Agent,
) {
  const name = valid(raw);
  const existing = labels.find((l) => key(l.name) === key(name));
  if (existing && existing.name.toLowerCase() !== name.toLowerCase())
    throw new LabelError((tr) => tr("conflict", { name: existing.name }));
  if (existing && !a) throw new LabelError((tr) => tr("duplicate"));
  const next = existing
    ? labels
    : [
        ...labels,
        {
          id:
            Date.now().toString(36) + "-" + Math.random().toString(36).slice(2),
          name,
          color,
        },
      ];
  if (!existing) await save(next);
  if (a) {
    const canonical = existing?.name ?? name;
    if (tagsOf(a, next).includes(canonical)) {
      if (existing) throw new LabelError((tr) => tr("applied"));
    } else await toggleAgentLabel(p, a, canonical, next);
  }
}
async function cascade(
  p: Api,
  agents: Target[],
  labels: Label[],
  old: string,
  name?: string,
) {
  let failed = 0;
  for (const a of agents) {
    const tags = tagsOf(a, labels);
    if (!tags.includes(old)) continue;
    const rest = tags.filter(
      (t) => t !== old && (!name || key(t) !== key(name)),
    );
    try {
      await write(p, a, name ? [...rest, name] : rest, old, name);
    } catch {
      failed++;
    }
  }
  if (failed) throw new LabelError((tr) => tr("failed", { count: failed }));
}
export async function renameCatalogLabel(
  p: Api,
  labels: Label[],
  save: Save,
  item: Label,
  raw: string,
  color: Color,
) {
  const name = valid(raw);
  if (labels.some((l) => l.id !== item.id && key(l.name) === key(name)))
    throw new LabelError((tr) => tr("collision"));
  const agents = item.name !== name ? await activeAgents(p) : [];
  await save(
    labels.map((l) => (l.id === item.id ? { ...item, name, color } : l)),
  );
  if (item.name !== name) await cascade(p, agents, labels, item.name, name);
}
export async function deleteCatalogLabel(
  p: Api,
  labels: Label[],
  save: Save,
  item: Label,
) {
  const agents = await activeAgents(p);
  await save(labels.filter((l) => l.id !== item.id));
  await cascade(p, agents, labels, item.name);
}
export function useCatalog() {
  const { t: tr } = useTranslation(messages);
  const p = usePaseo(),
    s = useSettings(catalogSettings),
    toast = useToast();
  const labels = s.status === "ready" ? s.values.labels : [];
  async function save(labels: Label[]) {
    if (s.status !== "ready" || s.saving)
      throw new LabelError((tr) => tr("notReady"));
    if (!(await s.save({ labels }, s.revision))) {
      await s.reload();
      throw new LabelError((tr) => tr("reload"));
    }
  }
  async function run(fn: () => Promise<void>) {
    try {
      if (s.status !== "ready") throw new LabelError((tr) => tr("notReady"));
      await fn();
      return true;
    } catch (e) {
      toast.error(e instanceof LabelError ? e.translate(tr) : tr("failure"));
      return false;
    }
  }
  return {
    p,
    labels,
    save,
    run,
    status: s.status,
    revision: s.status === "ready" ? s.revision : "",
  };
}
export function registerTag(client: PluginClientContext) {
  client.addSlashCommand({
    context: "agent",
    name: "tag",
    description: messages.message("slash"),
    argumentHint: messages.message("hint"),
    async onSubmit({ args, agent, paseo, rpc, openScreen }) {
      const tr: Translate = (key, ...options) =>
        client.i18n.t(messages, key, ...options);
      try {
        const trimmed = args.trim();
        if (!trimmed) return openScreen({ screenId: "global-labels" });
        const api = settingsRpc(catalogSettings.id),
          s = await rpc(api.read, {});
        if (s.status !== "ready")
          throw new LabelError((tr) => tr("unavailable"));
        const { labels } = catalogSettings.schema.parse(s.values);
        if (trimmed.startsWith("-")) {
          const name = valid(trimmed.slice(1));
          if (!tagsOf(agent, labels).some((t) => key(t) === key(name)))
            throw new LabelError((tr) => tr("missing"));
          return await toggleAgentLabel(paseo, agent, name, labels);
        }
        await createAndOptionallyAssignLabel(
          paseo,
          labels,
          async (labels) => {
            const result = await rpc(api.write, {
              values: { labels },
              revision: s.revision,
            });
            if (result.status !== "saved")
              throw new LabelError((tr) => tr("saveError"));
          },
          trimmed,
          pickNextColor(labels),
          agent,
        );
      } catch (e) {
        throw Error(e instanceof LabelError ? e.translate(tr) : tr("failure"));
      }
    },
  });
}
