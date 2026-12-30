import { messages } from "./messages";
import { useTranslation } from "@getpaseo/plugin/client";
import { useEffect, useState, type ReactNode } from "react";
import { Text, TextInput, View, Pressable } from "react-native";
import type {
  PluginAgentSnapshot as Agent,
  PluginTheme as Theme,
} from "@getpaseo/plugin";
import {
  useAgent,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import {
  colors,
  fallbackColor,
  palette,
  pickNextColor,
  tagsOf,
  type Color,
  type Label,
} from "../shared/labels";
import {
  createAndOptionallyAssignLabel,
  activeAgents,
  renameCatalogLabel,
  deleteCatalogLabel,
  toggleAgentLabel,
  useCatalog,
} from "./label-actions";
export type Props = { t: Theme };
export const wrap = {
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 6,
} as const;
export function ink(t: Theme, small = false) {
  return {
    color: small ? t.colors.foregroundMuted : t.colors.foreground,
    fontSize: small ? (t.fontSize?.sm ?? 12) : (t.fontSize?.base ?? 14),
  };
}
export function Chip({
  t,
  children,
  color,
  on,
  active = false,
}: {
  children: ReactNode;
  color?: Color;
  on?: () => void;
  active?: boolean;
} & Props) {
  const c = color ? palette(color, t.appearance === "light") : null;
  const body = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: active ? t.colors.accent : (c?.border ?? t.colors.border),
        backgroundColor:
          c?.bg ?? (active ? t.colors.surface2 : t.colors.surface1),
        paddingHorizontal: 9,
        paddingVertical: on ? 6 : 2,
      }}
    >
      {c && (
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: c.dot,
          }}
        />
      )}
      <Text
        style={{ ...ink(t), flexShrink: 1, fontWeight: active ? "600" : "400" }}
      >
        {active ? "✓ " : ""}
        {children}
      </Text>
    </View>
  );
  return on ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{ maxWidth: "100%" }}
      onPress={on}
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}
type Catalog = ReturnType<typeof useCatalog>;
export function Editor({
  t,
  cat,
  a,
  item,
  edit,
  cancel,
}: {
  cat: Catalog;
  a?: Agent;
  item?: Label;
  cancel?: () => void;
  edit?: (name: string, color: Color) => Promise<void>;
} & Props) {
  const { t: tr } = useTranslation(messages);
  const [name, set] = useState(item?.name ?? ""),
    [color, pick] = useState<Color | undefined>(item?.color),
    [busy, wait] = useState(false);
  const chosen = color ?? pickNextColor(cat.labels);
  async function submit() {
    if (busy) return;
    wait(true);
    const ok = await cat.run(() =>
      edit
        ? edit(name, chosen)
        : createAndOptionallyAssignLabel(
            cat.p,
            cat.labels,
            cat.save,
            name,
            chosen,
            a,
          ),
    );
    if (ok && !edit) {
      set("");
      pick(undefined);
    }
    wait(false);
  }
  return (
    <View style={{ gap: 6 }}>
      <View style={wrap}>
        <TextInput
          value={name}
          editable={!busy}
          maxLength={32}
          onChangeText={set}
          onSubmitEditing={submit}
          placeholder={a ? tr("newAssign") : tr("newName")}
          placeholderTextColor={t.colors.foregroundMuted}
          style={{
            ...ink(t),
            flex: 1,
            minWidth: 110,
            borderColor: t.colors.border,
            borderWidth: 1,
            borderRadius: 8,
            padding: 8,
          }}
        />
        <Chip t={t} on={submit}>
          {busy
            ? tr("saving")
            : edit
              ? tr("save")
              : a
                ? tr("add")
                : tr("create")}
        </Chip>
        {cancel && !busy && (
          <Chip t={t} on={cancel}>
            {tr("cancel")}
          </Chip>
        )}
      </View>
      <View style={{ ...wrap, gap: 1 }}>
        {colors.map((c) => (
          <Pressable
            key={c}
            accessibilityLabel={tr(c)}
            accessibilityState={{ selected: c === chosen }}
            onPress={() => pick(c)}
            style={{
              padding: 4,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: c === chosen ? t.colors.foreground : "transparent",
            }}
          >
            <View
              style={{
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: palette(c, t.appearance === "light").dot,
              }}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export function Picker({ t, a, cat }: { a: Agent; cat: Catalog } & Props) {
  const { t: tr } = useTranslation(messages);
  const tags = tagsOf(a, cat.labels);
  const names = [...new Set([...cat.labels.map((l) => l.name), ...tags])];
  return (
    <View style={{ gap: 12 }}>
      <View style={wrap}>
        {names.length === 0 && (
          <Text style={ink(t, true)}>{tr("emptyPicker")}</Text>
        )}
        {names.map((n) => (
          <Chip
            key={n}
            t={t}
            color={
              cat.labels.find((l) => l.name === n)?.color ?? fallbackColor(n)
            }
            active={tags.includes(n)}
            on={() => cat.run(() => toggleAgentLabel(cat.p, a, n, cat.labels))}
          >
            {n}
          </Chip>
        ))}
      </View>
      <Editor t={t} a={a} cat={cat} />
    </View>
  );
}
export function LabelManager({
  t,
  cat,
  onChange,
}: Props & {
  cat: Catalog;
  onChange?: (oldName: string, newName?: string) => void;
}) {
  const { t: tr } = useTranslation(messages);
  const [action, setAction] = useState<{
    id: string;
    mode: "edit" | "delete";
  }>();
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Map<string, number>>();
  const { p, labels, revision } = cat;
  useEffect(() => {
    let current = true;
    setCounts(undefined);
    if (!busy && labels.length)
      activeAgents(p)
        .then((agents) => {
          if (!current) return;
          const next = new Map<string, number>();
          for (const a of agents)
            for (const name of tagsOf(a, labels))
              next.set(name, (next.get(name) ?? 0) + 1);
          setCounts(next);
        })
        .catch((error) => console.warn(tr("countsError"), error));
    return () => {
      current = false;
    };
  }, [p, revision, busy]);
  async function change(item: Label, edit?: { name: string; color: Color }) {
    if (busy) return;
    setBusy(true);
    async function save(next: Label[]) {
      await cat.save(next);
      onChange?.(item.name, next.find((l) => l.id === item.id)?.name);
      setAction(undefined);
    }
    try {
      if (edit)
        await renameCatalogLabel(p, labels, save, item, edit.name, edit.color);
      else await deleteCatalogLabel(p, labels, save, item);
    } finally {
      setBusy(false);
    }
  }
  if (!labels.length) return <Text style={ink(t, true)}>{tr("empty")}</Text>;
  return (
    <View style={{ gap: 10 }}>
      {busy && <Text style={ink(t, true)}>{tr("sync")}</Text>}
      {labels.map((item) => {
        const mode = action?.id === item.id ? action.mode : undefined;
        return (
          <View key={item.id} style={{ gap: 6 }}>
            <View style={wrap}>
              <View style={{ flex: 1, minWidth: 80, alignItems: "flex-start" }}>
                <Chip t={t} color={item.color}>
                  {item.name}
                </Chip>
              </View>
              {counts && (
                <Text style={ink(t, true)}>
                  {tr("sessions", { count: counts.get(item.name) ?? 0 })}
                </Text>
              )}
              {!busy &&
                (!mode ? (
                  <>
                    <Chip
                      t={t}
                      on={() => setAction({ id: item.id, mode: "edit" })}
                    >
                      {tr("edit")}
                    </Chip>
                    <Chip
                      t={t}
                      on={() => setAction({ id: item.id, mode: "delete" })}
                    >
                      {tr("delete")}
                    </Chip>
                  </>
                ) : mode === "delete" ? (
                  <>
                    <Chip t={t} on={() => cat.run(() => change(item))}>
                      {tr("confirm")}
                    </Chip>
                    <Chip t={t} on={() => setAction(undefined)}>
                      {tr("cancel")}
                    </Chip>
                  </>
                ) : null)}
            </View>
            {mode === "edit" && (
              <Editor
                t={t}
                cat={cat}
                item={item}
                cancel={() => setAction(undefined)}
                edit={(name, color) => change(item, { name, color })}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}
function Pop({
  theme: t,
  agentId,
  openScreen,
  close,
}: PluginComposerPillPopoverProps) {
  const { t: tr } = useTranslation(messages);
  const [manage, toggle] = useState(false);
  const a = useAgent(agentId),
    cat = useCatalog();
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View
        style={{
          ...wrap,
          padding: 14,
          paddingBottom: 0,
          justifyContent: "space-between",
        }}
      >
        <Text style={{ ...ink(t), fontWeight: "600" }}>{tr("title")}</Text>
        <View style={wrap}>
          <Chip t={t} on={() => toggle(!manage)}>
            {manage ? tr("done") : tr("manage")}
          </Chip>
          <Chip
            t={t}
            on={() => {
              openScreen({ screenId: "global-labels" });
              close();
            }}
          >
            {tr("filter")}
          </Chip>
        </View>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 14, gap: 12 }}
      >
        {a && cat.status === "ready" ? (
          manage ? (
            <>
              <LabelManager t={t} cat={cat} />
              <Editor t={t} cat={cat} a={a} />
            </>
          ) : (
            <Picker t={t} a={a} cat={cat} />
          )
        ) : (
          <Text style={ink(t)}>{tr("waiting")}</Text>
        )}
      </ScrollView>
    </View>
  );
}
export function Pill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const { t: tr } = useTranslation(messages);
  const a = useAgent(agentId),
    cat = useCatalog();
  if (!a || a.background) return null;
  const tags = tagsOf(a, cat.labels);
  return (
    <ComposerPill
      icon="Tag"
      label={
        tags.slice(0, 2).join(" · ") +
          (tags.length > 2 ? " +" + (tags.length - 2) : "") || tr("labels")
      }
      onPress={() => openPopover(Pop)}
    />
  );
}
