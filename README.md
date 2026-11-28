# Open Files in Default App

An Obsidian desktop plugin that lets you open files in their system default applications with a single click, including from Bases, the file explorer and Markdown notes.

Choose which file extensions open externally and where this behavior applies. Existing internal links work without modification, and applications are selected by your operating system's file associations.

## Features

- **Per-extension behavior:** choose between Obsidian's native behavior and the system default application.
- **Extension groups:** organize extensions into named groups and override their opening behavior without changing individual settings.
- **Opening locations:** choose where external opening is enabled, independently for each extension or group.
- **Customizable lists:** add, rename, delete and reorder groups and extensions using drag and drop.
- **Automatic saving:** configuration changes take effect immediately and are saved automatically.
- **Native links:** no custom link syntax, absolute paths, external scripts or application-specific configuration required.

## Installation

The plugin is not yet available in the Obsidian Community Plugins directory.

1. Download and extract the plugin ZIP archive from the repository's release assets, if available.
2. Copy the `open-files-in-default-app` folder into your vault's `.obsidian/plugins/` directory (or the corresponding directory in your custom configuration folder).
3. Restart Obsidian.
4. Enable **Open Files in Default App** under **Settings → Community plugins**.

The plugin folder must contain `main.js`, `manifest.json` and `styles.css`. BRAT is not required.

## Configuration

Open **Settings → Open Files in Default App**.

### Opening behavior

Each extension has two options:

| Option | Behavior |
| --- | --- |
| Default Obsidian behavior | Opens the file exactly as Obsidian normally would. |
| System default app | Opens the file in the operating system's default application when clicked in an enabled location. |

Groups have an additional option, **Use individual settings**, which lets each extension use its own configured behavior. Selecting either of the other options overrides the entire group without overwriting individual settings. Switching back restores those settings.

Extensions that are not listed always retain native Obsidian behavior.

### Opening locations

Click the mouse-pointer icon beside a group or extension to select where a normal single click can open files externally.

- Bases
- File explorer
- Markdown notes (Reading view and Live Preview)
- Canvas (links in focused cards)
- Search results
- Backlinks
- Outgoing links
- Bookmarks

Multiple locations can be enabled. External opening requires both **System default app** as the effective behavior and an enabled location.

To apply a shared location list to a group, enable **Override individual locations** in its location dialog. This override is independent of the group's behavior setting and preserves each extension's individual location list.

Location changes are saved automatically. Unselected locations retain native Obsidian behavior.

### Example: Open images externally from Bases

1. Find the **Images** group.
2. Set its behavior to **System default app**.
3. Open the group's location dialog using the mouse-pointer icon.
4. Enable **Override individual locations** and select only **Bases**.

Clicking an existing internal image link in Bases will now request opening the image in your system's default image viewer. Clicking the same link in other locations retains native Obsidian behavior.

### Managing groups and extensions

Use **Add group** to create a group. The plus icon in a group header adds an extension to that group. Use the pencil and trash icons to rename or delete groups and extensions.

Drag the handle next to a group or extension name to reorder it. You can also focus a handle and use the Up and Down arrow keys. Extensions are reordered within their own group.

Extension matching is case-insensitive, and leading dots are optional. Duplicate extensions across groups are not allowed. Deleting an extension or its group restores native behavior for the removed extensions.

### Default configuration

The initial configuration contains 23 unique extensions from the [Obsidian supported file formats documentation](https://obsidian.md/help/file-formats), organized into seven groups:

| Group | Extensions |
| --- | --- |
| Markdown | `md` |
| Bases | `base` |
| Canvas | `canvas` |
| Images | `avif`, `bmp`, `gif`, `jpeg`, `jpg`, `png`, `svg`, `webp` |
| Audio | `flac`, `m4a`, `mp3`, `ogg`, `wav`, `webm`, `3gp` |
| Video | `mkv`, `mov`, `mp4`, `ogv` |
| PDF | `pdf` |

All extensions initially use **Default Obsidian behavior**, and Bases is the only initially selected opening location. The `webm` extension appears only once because it is shared by audio and video formats.

## Compatibility and limitations

- Desktop only. The manifest declares Obsidian 1.9.0 as the minimum version; testing was performed on Obsidian 1.15.1 on Linux.
- Uses Obsidian's native external-opening function. Tests verified the file paths passed to that function, not actual external application launches. macOS, Windows and pop-out windows have not been verified.
- Only normal, unmodified single clicks in enabled locations are redirected. Modified clicks, keyboard navigation, programmatic opening and external web links retain native behavior.
- Unlinked card covers, backgrounds and previews are not made clickable. In Canvas, a card may need to be focused before its links can be opened.
- The plugin relies on internal Obsidian methods and view structure. Future Obsidian releases and third-party plugins may affect compatibility.
