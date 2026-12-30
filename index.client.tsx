import { messages } from "./client/messages";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { GlobalLabelsScreen, Panel, Settings } from "./client/screens";
import { Pill } from "./client/controls";
import { registerTag } from "./client/label-actions";
export default function contribute(client: PluginClientContext) {
  const title = messages.message("title"),
    icon = "Tags",
    screenId = "global-labels",
    panelId = "workspace-labels";
  client.addScreen({ id: screenId, title, Component: GlobalLabelsScreen });
  client.addSidebarHeaderItem({
    id: screenId,
    title,
    Component: ({ openScreen, currentScreen }) => (
      <SidebarRow
        icon={icon}
        active={currentScreen?.screenId === screenId}
        onPress={() => openScreen({ screenId })}
      />
    ),
  });
  client.addWorkspacePanel({
    id: panelId,
    title,
    icon,
    minWidth: 280,
    locations: ["workspace", "explorer"],
    Component: Panel,
  });
  client.addComposerPillItem({ id: "tags", title, Component: Pill });
  client.addCommandCenterItem({
    id: "global",
    title: messages.message("global"),
    icon,
    context: "global",
    onSelect: ({ openScreen }) => openScreen({ screenId }),
  });
  client.addCommandCenterItem({
    id: "workspace",
    title: messages.message("panel"),
    icon,
    context: "workspace",
    onSelect: ({ workspaceLayout }) => {
      workspaceLayout.open({ panelId });
    },
  });
  client.addSettingsScreen({ id: "catalog", title, icon, Component: Settings });
  registerTag(client);
  return () => {};
}
