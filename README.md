# Session Labels

Colored labels for individual Paseo agent sessions, with cross-workspace filtering, grouping, inline management, and CLI interoperability.

The interface follows your Paseo display language automatically, with English (`en`, default) and Simplified Chinese (`zh-CN`) built in.

![Session Labels English preview](docs/session-labels-en.png)

## Features

- **Per-session colored labels**: Tag individual agent sessions using a 10-color palette that adapts to light and dark themes. The global catalog starts empty with no preset tags.
- **Quick tagging**:
  - **Composer pill**: Click the label pill above any active session composer to toggle labels, create a new label and assign it immediately, or open management and global filtering.
  - **Slash command**: Use `/tag <name>` to add a label, `/tag -<name>` to remove one, or `/tag` with no arguments to open the global view.
  - **Inline row action**: Use the **Tag** button on session rows in the global view or Explorer panel.
- **Global and workspace views**:
  - **Sidebar header**: Click **Session Labels** to open the cross-workspace view with search (session title, workspace, or label), multi-label filtering (OR/AND), untagged filtering, grouping (list, by label, or by workspace), and one-click navigation to any session.
  - **Explorer panel**: Opens scoped to the current workspace by default, with a toggle for all workspaces and a shortcut to the global view.
  - **Command Center**: Registered commands to open the global view and the workspace panel.
- **Inline label management**: Rename, recolor, and delete labels (with confirmation) from the composer pill popover, the global/Explorer toolbar, or **Settings → Plugins → Session Labels**. Renaming and deleting automatically paginate through all unarchived active sessions (including background sessions) on the current host to keep metadata and CLI labels in sync.
- **CLI interoperability**: Labels are stored in `metadata["session-labels.tags"]` and mirrored to `labels` as `tag.<normalized>=true` (set to `false` on removal).

## Requirements

- Paseo `>=0.23.1` with plugins enabled.
- Zero third-party runtime dependencies, no build step, no external shell commands, and no outbound network requests.

## Installation

Install from the official Paseo plugin registry:

```bash
paseo plugin add leawron/session-labels
```

Or install directly from GitHub:

```bash
paseo plugin add git:LeaWron/paseo-session-labels
```

## CLI interoperability

Filter sessions by tag from the command line:

```bash
paseo ls --label tag.<key>=true
```

`<key>` is the normalized label name (lowercased, spaces replaced with `-`, unsupported punctuation stripped, truncated to 60 characters). Labels applied via the CLI with `tag.<key>=true` also show up automatically in the UI.

## Data storage and limitations

- The global label catalog is stored in host-scoped plugin settings (`catalog`) on your Paseo daemon. Per-session labels live in each agent's `metadata` and `labels` fields on the same daemon. All data stays between your daemon and connected clients.
- Because the plugin API cannot modify the native top workspace tab bar, the plugin does not draw badges on or hide native tabs. Filtering and navigation happen through the global screen, Explorer panel, and composer pill popover.
- Cascading updates during label rename and deletion only apply to unarchived active sessions on the current host and do not modify archived sessions.

## Local development

```bash
npm install
npm run typecheck
```

Then install or link the local directory in Paseo with **Settings → Plugins** enabled.
