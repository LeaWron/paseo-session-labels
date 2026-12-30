import { messages } from "./messages";
import { useTranslation } from "@getpaseo/plugin/client";
import { useState, useEffect, useCallback } from "react";
import { View, Text, Pressable, TextInput } from "react-native";
import type { PluginAgentSnapshot as Agent } from "@getpaseo/plugin";
import {
  type AgentRef,
  type WorkspaceRef,
  useAgent,
  useAgents,
  useWorkspace,
  useWorkspaces,
  type PluginScreenProps,
  type PluginSurfaceProps,
  type PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import {
  ScrollView,
  ProviderIcon,
  SettingsCard,
  SettingsSection,
} from "@getpaseo/plugin/client/ui";
import { Chip, Editor, LabelManager, Picker, wrap, ink } from "./controls";
import { useCatalog } from "./label-actions";
import {
  tagsOf,
  groups,
  modes,
  type Mode,
  matches,
  updateSelection,
  palette,
  fallbackColor,
  toCliLabelKey as key,
} from "../shared/labels";

function WatchAgent({
  reference,
  put,
}: {
  reference: AgentRef;
  put: (id: string, a: Agent | null) => void;
}) {
  const a = useAgent(reference);
  const id = reference.id;
  useEffect(() => put(id, a), [id, a, put]);
  return null;
}
function WatchWorkspace({
  reference,
  put,
}: {
  reference: WorkspaceRef;
  put: (id: string, name: string) => void;
}) {
  const id = reference.id;
  const name = useWorkspace(reference, (w) => w.name) ?? id;
  useEffect(() => put(id, name), [name, id, put]);
  return null;
}
function useDirectory(host: PluginSurfaceProps["host"]) {
  const refs = useAgents({
    hosts: [host.id],
    orderBy: ["lastActivityAt", "desc"],
    where: (a) => !a.background,
  });
  const spaces = useWorkspaces({ hosts: [host.id] });
  const [data, set] = useState<Record<string, Agent | null>>({});
  const [names, update] = useState<Record<string, string>>({});
  const put = useCallback(
    (id: string, a: Agent | null) => set((prev) => ({ ...prev, [id]: a })),
    [],
  );
  const rename = useCallback(
    (id: string, name: string) => update((prev) => ({ ...prev, [id]: name })),
    [],
  );
  const agents = refs.flatMap((r) => data[r.id] ?? []);
  const watchers = (
    <>
      {refs.map((r) => (
        <WatchAgent key={r.key} reference={r} put={put} />
      ))}
      {spaces.map((r) => (
        <WatchWorkspace key={r.key} reference={r} put={rename} />
      ))}
    </>
  );
  return { agents, names, watchers };
}
function useAgo() {
  const { t: tr } = useTranslation(messages);
  return (date: string) => {
    const mins = Math.max(
      0,
      Math.floor((Date.now() - Date.parse(date)) / 60000),
    );
    return !mins
      ? tr("now")
      : mins < 60
        ? tr("minutes", { count: mins })
        : mins < 1440
          ? tr("hours", { count: Math.floor(mins / 60) })
          : tr("days", { count: Math.floor(mins / 1440) });
  };
}
export function GlobalLabelsScreen(props: PluginScreenProps) {
  return <Browser {...props} key={props.host.id} />;
}
export function Panel(props: PluginWorkspacePanelProps) {
  return (
    <Browser {...props} panel={props} key={props.host.id + props.workspaceId} />
  );
}
function Browser({
  theme: t,
  host,
  navigation,
  panel,
}: PluginSurfaceProps & { panel?: PluginWorkspacePanelProps }) {
  const { t: tr } = useTranslation(messages);
  const ago = useAgo();
  const { agents, names, watchers } = useDirectory(host),
    cat = useCatalog();
  const [local, scope] = useState(!!panel),
    [mode, view] = useState<Mode>("list"),
    [query, search] = useState(""),
    [manage, toggle] = useState(false),
    [selected, select] = useState<string[]>([]),
    [all, and] = useState(false),
    [empty, untagged] = useState(false),
    [open, expand] = useState("");
  const rows = agents
    .filter((a) => !local || a.workspaceId === panel?.workspaceId)
    .map((a) => ({
      a,
      workspaceId: a.workspaceId,
      workspace: names[a.workspaceId] ?? a.cwd,
      tags: tagsOf(a, cat.labels),
    }));
  const colors = new Map(cat.labels.map((l) => [l.name, l.color]));
  for (const r of rows)
    for (const n of r.tags) if (!colors.has(n)) colors.set(n, fallbackColor(n));
  const [editorOpen, setEditorOpen] = useState<boolean>();
  const showEditor = !panel || (editorOpen ?? colors.size === 0);
  const chosen = [...colors.keys()].filter((n) => selected.includes(key(n)));
  const filtered = rows.filter(
    (r) =>
      (empty ? !r.tags.length : matches(r.tags, chosen, all)) &&
      [r.a.title ?? tr("untitled"), r.workspace, ...r.tags].some((s) =>
        s.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  function clear() {
    select([]);
    untagged(false);
    and(false);
    search("");
  }
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.colors.surface0 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: panel ? 10 : 18, gap: 12 }}
    >
      {watchers}
      {panel && (
        <View style={wrap}>
          {[tr("current"), tr("workspaces")].map((s, i) => (
            <Chip t={t} key={s} active={local === !i} on={() => scope(!i)}>
              {s}
            </Chip>
          ))}
          <Chip
            t={t}
            on={() => panel.openScreen?.({ screenId: "global-labels" })}
          >
            {tr("globalView")}
          </Chip>
        </View>
      )}
      <TextInput
        value={query}
        onChangeText={search}
        placeholder={tr("search")}
        placeholderTextColor={t.colors.foregroundMuted}
        style={{
          ...ink(t),
          backgroundColor: t.colors.surface1,
          padding: 10,
          borderRadius: 9,
        }}
      />
      <View style={wrap}>
        {modes
          .filter((m) => !panel || m !== "by-workspace")
          .map((s) => (
            <Chip key={s} t={t} active={mode === s} on={() => view(s)}>
              {tr(s)}
            </Chip>
          ))}
        <Chip t={t} on={() => toggle(!manage)}>
          {manage ? tr("finish") : tr("manageLabels")}
        </Chip>
      </View>
      {cat.status !== "ready" ? (
        <Text style={ink(t)}>{tr("notReady")}</Text>
      ) : (
        <>
          {manage && (
            <LabelManager
              t={t}
              cat={cat}
              onChange={(oldName, newName) =>
                select((prev) => updateSelection(prev, oldName, newName))
              }
            />
          )}
          {!colors.size && <Text style={ink(t, true)}>{tr("first")}</Text>}
          {panel && (
            <View style={wrap}>
              <Chip t={t} on={() => setEditorOpen(!showEditor)}>
                {showEditor ? tr("hide") : tr("new")}
              </Chip>
            </View>
          )}
          {showEditor && <Editor t={t} cat={cat} />}
          <View style={wrap}>
            <Chip t={t} active={!chosen.length && !empty} on={clear}>
              {tr("all", { count: rows.length })}
            </Chip>
            <Chip
              t={t}
              active={empty}
              on={() => {
                select([]);
                untagged(!empty);
              }}
            >
              {tr("untaggedCount", {
                count: rows.filter((r) => !r.tags.length).length,
              })}
            </Chip>
            {[...colors].map(([n, c]) => (
              <Chip
                key={n}
                t={t}
                color={c}
                active={chosen.includes(n)}
                on={() => {
                  untagged(false);
                  select(
                    chosen.includes(n)
                      ? selected.filter((x) => x !== key(n))
                      : [...selected, key(n)],
                  );
                }}
              >
                {tr("labelCount", {
                  name: n,
                  count: rows.filter((r) => r.tags.includes(n)).length,
                })}
              </Chip>
            ))}
            {(chosen.length > 0 || empty || query.trim().length > 0) && (
              <Chip t={t} on={clear}>
                {tr("clear")}
              </Chip>
            )}
          </View>
          {chosen.length >= 2 && (
            <View style={wrap}>
              <Chip t={t} active={!all} on={() => and(false)}>
                {tr("any")}
              </Chip>
              <Chip t={t} active={all} on={() => and(true)}>
                {tr("every")}
              </Chip>
            </View>
          )}
          {!filtered.length && <Text style={ink(t, true)}>{tr("none")}</Text>}
          {groups(filtered, mode).map(([k, list]) => (
            <View key={k} style={{ gap: 6 }}>
              {mode !== "list" && (
                <Text style={{ ...ink(t), fontWeight: "600" }}>
                  {tr("groupCount", {
                    name:
                      mode === "by-workspace"
                        ? list[0].workspace
                        : k || tr("untagged"),
                    count: list.length,
                  })}
                </Text>
              )}
              {list.map(({ a, tags, workspace }) => {
                const id = JSON.stringify([k, a.id]);
                const status =
                  a.status === "error"
                    ? "red"
                    : a.requiresAttention
                      ? "amber"
                      : a.status === "running" || a.status === "initializing"
                        ? "green"
                        : a.status === "closed"
                          ? "slate"
                          : "blue";
                return (
                  <View
                    key={a.id}
                    style={{
                      gap: 9,
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: t.colors.surface1,
                    }}
                  >
                    <View style={wrap}>
                      <Pressable
                        style={{ flex: 1, gap: 5 }}
                        onPress={() =>
                          navigation?.openAgent({
                            agentId: a.id,
                            serverId: a.hostId,
                          })
                        }
                      >
                        <View style={wrap}>
                          <View
                            accessibilityLabel={
                              {
                                red: tr("error"),
                                amber: tr("attention"),
                                green: tr("running"),
                                slate: tr("closed"),
                                blue: tr("idle"),
                              }[status]
                            }
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: 4,
                              backgroundColor: palette(
                                status,
                                t.appearance === "light",
                              ).dot,
                            }}
                          />
                          <ProviderIcon
                            provider={a.provider}
                            hostId={a.hostId}
                            size={16}
                          />
                          <Text
                            numberOfLines={2}
                            style={{ ...ink(t), flex: 1, fontWeight: "600" }}
                          >
                            {a.title || tr("untitled")}
                          </Text>
                        </View>
                        <Text style={ink(t, true)} numberOfLines={2}>
                          {tr("activity", {
                            workspace,
                            time: ago(a.lastActivityAt),
                          })}
                        </Text>
                        {!!tags.length && (
                          <View style={wrap}>
                            {tags.map((n) => (
                              <Chip key={n} t={t} color={colors.get(n)}>
                                {n}
                              </Chip>
                            ))}
                          </View>
                        )}
                      </Pressable>
                      <Chip t={t} on={() => expand(open === id ? "" : id)}>
                        {open === id ? tr("collapse") : tr("tag")}
                      </Chip>
                    </View>
                    {open === id && <Picker a={a} cat={cat} t={t} />}
                  </View>
                );
              })}
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
export function Settings({ theme: t }: PluginSurfaceProps) {
  const { t: tr } = useTranslation(messages);
  const cat = useCatalog();
  return (
    <SettingsSection title={tr("catalog")}>
      {cat.status !== "ready" ? (
        <Text style={ink(t)}>{tr("loading")}</Text>
      ) : (
        <SettingsCard>
          <View style={{ padding: 12, gap: 12 }}>
            <Editor t={t} cat={cat} />
            <LabelManager t={t} cat={cat} />
          </View>
        </SettingsCard>
      )}
    </SettingsSection>
  );
}
