# Open Files in Default App

Version 0.1.0 (grouped settings and opening locations edition). Desktop Obsidian plugin for opening internal file links, including links in native Bases, in the operating system's default application. No custom links, absolute paths, scripts, or third-party dependencies.

## Installation and updates

Copy the `open-files-in-default-app` folder into your vault's `.obsidian/plugins/` directory (or equivalent custom configuration folder). If updating, replace `main.js`, `manifest.json` and `styles.css` but keep `data.json`. Restart Obsidian and enable the plugin in Settings → Community plugins. The plugin is not published in the community directory; BRAT is not required.

**Upgrading from the old plugin ID:** Disable Open Links in Default App first, rename its existing plugin folder to `open-files-in-default-app`, and replace the packaged files while retaining `data.json`. Reload Obsidian and enable Open Files in Default App. Do not keep both plugins enabled.

## Settings

Open Settings → Open Files in Default App. The 23 unique extensions from the [official file formats documentation](https://obsidian.md/help/file-formats) are initially organized into Markdown, Bases, Canvas, Images, Audio, Video and PDF. `webm` appears once, in Audio. All extensions initially use **Default Obsidian behavior**.

Each extension has two choices:

- **Default Obsidian behavior**: pass the link to Obsidian unchanged.
- **System default app**: open the linked file using the OS's file association.

Each group has its own independent behavior setting:

- **Use individual settings**: each extension follows its saved individual behavior.
- **Default Obsidian behavior**: all extensions in the group follow native behavior.
- **System default app**: all extensions in the group open externally.

The last two options override the effective behavior of every member, including newly added extensions, without modifying any saved individual setting. Individual dropdowns remain visible but disabled while a group override is active. Switching back to Use individual settings restores the original individual choices. New groups start in individual mode; new extensions start with native individual behavior.

Use **Add group** to create a group. The plus icon in a group header opens an add-extension dialog; the pencil renames the group, and the trash icon deletes the group after confirmation. Deleting a group removes all its extensions and restores native behavior for them. The pencil on an individual row renames its extension (preserving its position, behavior and locations); the trash icon deletes it. Leading dots are optional; matching is case-insensitive. Duplicate extensions across groups and duplicate group names are prevented.

Drag the grip handle beside a group or extension name to reorder it. A drop indicator shows the insertion position. Extension dragging is limited to its own group. The existing DOM rows are moved without rebuilding the settings page. For keyboard access, focus a drag handle and press Up or Down. Both group and extension order are saved automatically. There is no move-to-another-group action.

When upgrading from the previous grouped version, group and extension order and saved individual behaviors are preserved. Groups start in individual mode so the effective behavior remains unchanged. The earlier bulk implementation overwrote individual settings; historical values already overwritten cannot be recovered. The previous flat settings list and text whitelist can also be migrated. Deleted entries are not restored when migrating grouped or flat settings. Saved groups replace the defaults, including when all groups have been deleted.

## Opening locations

Click the mouse-pointer icon in a group header or extension row to open its location checklist. Select any combination of Bases, File explorer, Markdown notes, Canvas, Search results, Backlinks, Outgoing links and Bookmarks, or none. The selection is independent of opening behavior: external opening happens only when effective behavior is **System default app** and the clicked location is selected. Unselected locations keep native behavior.

In a group, **Override individual locations** applies the group's location list to every member, without overwriting individual selections. The behavior override and location override are independent. Turning off the location override restores individual selections; the group's last location list is retained. Individual locations can be edited even while a group override is active. Every toggle change is applied and saved automatically, including the group location override. Close the dialog using Escape or its close control; there are no Save or Cancel buttons.

Fresh entries and migrated entries that have no location settings initially select only Bases. This deliberately limits external opening to Bases until other locations are selected. Previous extension behaviors, group overrides, names and orders are preserved. Other views intercepted by older versions may now need to be explicitly selected.

## Scope

The plugin intercepts synchronous native file-opening operations during normal, unmodified single clicks in the selected views. It wraps `Workspace.openLinkText` for internal links and `WorkspaceLeaf.openFile` for direct file opens such as file explorer items. In Markdown Live Preview it also wraps the editor’s internal `triggerClickableToken` method, when available, because Obsidian defers link opening until after the click event has ended. The editor hook is installed as Markdown views become available and removed when the plugin is disabled. Embedded Bases take precedence over the containing Markdown or Canvas view. Normal links in a focused Canvas card work; the plugin does not change the initial click used by Canvas to focus a card. It does not turn unlinked card covers, previews, backgrounds or arbitrary text into links. Quick switcher, graph, keyboard navigation, modified clicks, programmatic opens, and unsupported or unselected views keep their original behavior. External web links are unchanged.

Uses Obsidian's native `app.openWithDefaultApp(file.path, true)` action with a vault-relative path. No custom application launch commands or absolute paths. Disabling the plugin restores all hooks when possible and deactivates their wrappers even if another plugin has subsequently wrapped them. The location classifier relies on Obsidian's view DOM and Chromium's current event; future Obsidian versions may require compatibility updates. Asynchronous or third-party opening handlers that do not dispatch through the two hooks during a click are not covered.

## Verification

The final revision was tested in a running Obsidian 1.15.1 instance on Linux with real mouse interactions, using an instrumented native external-opening method to check the exact vault-relative path and whether the original view remained open.

- Bases Table and Cards, File Explorer, Markdown Reading view and Live Preview, focused Canvas cards, search, bookmarks, backlinks and outgoing links.
- Fresh installation, default behavior, group and extension creation/renaming/deletion, duplicate prevention, drag-and-drop ordering, keyboard reordering and focus retention, independent group overrides, automatic location saving, persistence and plugin reload.
- Legacy whitelist, flat list and grouped configuration migration, empty groups, malformed entries, unlisted/deleted extensions, empty location selections, modified clicks, programmatic opening and hook restoration on disable.
- Live Preview regression: first Markdown view after plugin enable, disabled location, modifier click and native behavior after unload.

The external-opening API was instrumented; actual OS application launching was not tested. macOS, pop-out windows, other Obsidian versions, and interactions with third-party plugins remain unverified. The Live Preview hook uses an internal editor method, so future Obsidian updates may require changes. The plugin leaves normal Canvas card focusing intact.
