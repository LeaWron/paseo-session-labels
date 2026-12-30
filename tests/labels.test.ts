import {
  renameCatalogLabel,
  deleteCatalogLabel,
} from "../client/label-actions";
import test from "node:test";
import assert from "node:assert/strict";
import {
  catalogSettings,
  colors,
  fallbackColor,
  groups,
  matches,
  updateSelection,
  metadataKey,
  normalizeLabelName,
  palette,
  pickNextColor,
  tagsOf,
  toCliLabelKey,
  type Label,
} from "../shared/labels";
const labels: Label[] = [{ id: "1", name: "Code Review", color: "red" }];
test("目录默认为空", () =>
  assert.deepEqual(catalogSettings.schema.parse({}), { labels: [] }));
test("规范化、中文和符号", () => {
  assert.equal(normalizeLabelName("  Code   Review "), "Code Review");
  assert.equal(toCliLabelKey(" 修复  Bug!._- "), "tag.修复-bug._-");
  assert.notEqual(toCliLabelKey("🔥"), "tag.");
});
test("目录规范名称合并 CLI 和元数据", () => {
  assert.deepEqual(
    tagsOf(
      {
        metadata: { [metadataKey]: ["code review", "CODE REVIEW", 4] },
        labels: { "tag.code-review": "true", "tag.bug": "true", other: "true" },
      },
      labels,
    ),
    ["Code Review", "bug"],
  );
});
test("取消后 false 不复活", () => {
  assert.deepEqual(
    tagsOf(
      {
        metadata: { [metadataKey]: null },
        labels: { "tag.code-review": "false" },
      },
      labels,
    ),
    [],
  );
});
test("任一、全部与空选择", () => {
  assert.ok(matches(["a"], ["a", "b"], false));
  assert.ok(!matches(["a"], ["a", "b"], true));
  assert.ok(matches(["b", "a"], ["a", "b"], true));
  assert.ok(matches([], [], false));
});
test("多标签重复分组、未打标与工作区", () => {
  const rows = [
    { tags: ["a", "b"], workspaceId: "w" },
    { tags: [], workspaceId: "w" },
  ];
  assert.deepEqual(
    groups(rows, "by-label").map(([k]) => k),
    ["a", "b", ""],
  );
  assert.equal(groups(rows, "by-workspace")[0][1].length, 2);
  assert.equal(groups(rows, "list")[0][1].length, 2);
});
test("配色均衡、稳定，适配明暗主题", () => {
  assert.equal(pickNextColor(labels), "orange");
  assert.equal(fallbackColor("Bug"), fallbackColor("bug"));
  for (const c of colors)
    assert.notEqual(palette(c, true).dot, palette(c, false).dot);
});
test("改名保留其他筛选并合并重复键", () => {
  const keys = ["tag.code-review", "tag.bug"];
  assert.deepEqual(updateSelection(keys, "Code Review", "新 名"), [
    "tag.新-名",
    "tag.bug",
  ]);
  assert.deepEqual(updateSelection(keys, "Code Review", "Bug"), ["tag.bug"]);
  assert.deepEqual(updateSelection(keys, "Bug", "BUG"), keys);
});
test("删除仅清除对应筛选", () => {
  assert.deepEqual(updateSelection(["tag.a", "tag.b"], "A"), ["tag.b"]);
  assert.deepEqual(updateSelection(["tag.b"], "A"), ["tag.b"]);
  assert.deepEqual(updateSelection(["tag.a"], "A"), []);
});

test("改名和删除都重新分页，包含后台会话并同步两种标签", async () => {
  const rows: Array<
    Parameters<typeof tagsOf>[0] & { id: string; background?: boolean }
  > = [
    {
      id: "a",
      metadata: { [metadataKey]: ["Code Review", "other"] },
      labels: {},
    },
    {
      id: "b",
      background: true,
      metadata: {},
      labels: { "tag.code-review": "true" },
    },
  ];
  const calls: (string | undefined)[] = [];
  const api = {
    agents: {
      async list({
        filter,
        page,
      }: {
        filter: { includeBackground: boolean; includeArchived: boolean };
        page: { cursor?: string };
      }) {
        assert.equal(filter.includeBackground, true);
        assert.equal(filter.includeArchived, false);
        calls.push(page.cursor);
        return {
          entries: [{ agent: rows[page.cursor ? 1 : 0] }],
          pageInfo: {
            hasMore: !page.cursor,
            nextCursor: page.cursor ? null : "next",
          },
        };
      },
      ref(id: string) {
        const row = rows.find((a) => a.id === id)!;
        return {
          async setMetadata(patch: object) {
            Object.assign(row.metadata, patch);
          },
          async update({ labels }: { labels: object }) {
            Object.assign(row.labels, labels);
          },
        };
      },
    },
  } as unknown as Parameters<typeof renameCatalogLabel>[0];
  let catalog = labels;
  const save = async (next: Label[]) => {
    catalog = next;
  };
  await renameCatalogLabel(api, catalog, save, catalog[0], "New", "blue");
  assert.deepEqual(
    rows.map((a) => tagsOf(a, catalog)),
    [["other", "New"], ["New"]],
  );
  assert.equal(catalog[0].color, "blue");
  await deleteCatalogLabel(api, catalog, save, catalog[0]);
  assert.deepEqual(catalog, []);
  assert.deepEqual(
    rows.map((a) => tagsOf(a, catalog)),
    [["other"], []],
  );
  assert.deepEqual(calls, [undefined, "next", undefined, "next"]);
});

import { en, zhCN } from "../client/resources";
test("translations have matching keys, nonempty values and placeholders", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zhCN).sort());
  const placeholders = (s: string) => s.match(/{{[^{}]+}}/g)?.sort() ?? [];
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    assert.ok(en[key].trim() && zhCN[key].trim(), key);
    assert.deepEqual(placeholders(en[key]), placeholders(zhCN[key]), key);
    assert.doesNotMatch(en[key], /\p{Script=Han}/u, key);
  }
});
