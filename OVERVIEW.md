Session Labels lets you add colored labels to individual agent sessions, filter and group sessions across workspaces, and keep those labels aligned with the Paseo CLI.

## How it works

The plugin starts with an empty global label catalog and no preset tags. Create labels on demand from any entry point; they are stored on the current Paseo daemon and shared across all workspaces on that host.

- **Quick tagging**: A label pill appears above the composer in each active non-background agent session. Click it to toggle existing labels, create a new label and assign it immediately, or jump to label management and global filtering. You can also tag sessions with the `/tag <name>` and `/tag -<name>` slash commands (run `/tag` with no arguments to open the global view) or with the inline **Tag** button on session rows.
- **Global and workspace browsing**: A **Session Labels** entry in the sidebar header opens a cross-workspace screen where you can search by session title, workspace, or label; filter by one or more labels (OR/AND) or show only untagged sessions; group by list, label, or workspace; and open any session directly. A workspace panel in the Explorer (`locations: ["workspace", "explorer"]`) defaults to the current workspace and can toggle to all workspaces or open the global screen. Command Center items are registered for both views.
- **Inline editing and cascading sync**: Rename, recolor (10-color palette adapting to light and dark themes), or delete labels (with a second confirmation click) from the composer pill popover's **Manage** view, the **Manage labels** toolbar toggle in the global view or Explorer panel, or **Settings → Plugins → Session Labels**. Renaming or deleting a label paginates through all unarchived active sessions (including background sessions) on the current host to update both metadata and CLI labels.
- **CLI interoperability**: Each session stores labels in agent `metadata["session-labels.tags"]` and mirrors them to agent `labels` as `tag.<normalized>=true` (set to `false` on removal). Labels added from the CLI with `tag.*=true` appear in the UI automatically, and sessions tagged in the UI can be filtered with `paseo ls --label tag.<key>=true`.

## Setup requirements

- Paseo `>=0.23.1` with plugins enabled.
- No third-party runtime dependencies, no build step, no external shell commands, and no outbound network requests.
- The interface supports English (default) and Simplified Chinese (`zh-CN`), following your Paseo client display language automatically.
- For installation steps, see [README.md](README.md).

## Capabilities, data access, and limitations

- **Data storage and flow**: The global label catalog is stored in host-scoped plugin settings (`catalog`) on your Paseo daemon. Per-session labels are stored in each agent's `metadata` and `labels` fields on the same daemon. All data stays between your Paseo daemon and connected clients.
- **Native tab bar limitation**: The Paseo plugin API cannot modify the native top workspace tab bar, so the plugin does not draw badges on or hide native tabs. Filtering and navigation happen through the global screen, the Explorer panel, and the composer pill popover.
- **Archived sessions**: Cascading updates during label rename and deletion only cover unarchived active sessions on the current host and do not rewrite archived sessions.
- **Label constraints**: Label names must be 1 to 32 characters after trimming whitespace. Two labels cannot share the same normalized CLI key (`tag.<normalized>`).
