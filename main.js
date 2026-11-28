const { Plugin, PluginSettingTab, Setting, TFile, parseLinktext, Notice, Modal, setIcon, WorkspaceLeaf } = require('obsidian');

// https://obsidian.md/help/file-formats (webm is listed under both audio and video).
const DEFAULT_GROUPS = [
    ['Markdown', ['md']],
    ['Bases', ['base']],
    ['Canvas', ['canvas']],
    ['Images', ['avif', 'bmp', 'gif', 'jpeg', 'jpg', 'png', 'svg', 'webp']],
    ['Audio', ['flac', 'm4a', 'mp3', 'ogg', 'wav', 'webm', '3gp']],
    ['Video', ['mkv', 'mov', 'mp4', 'ogv']],
    ['PDF', ['pdf']]
];

const LOCATIONS = [
    ['bases', 'Bases'],
    ['file-explorer', 'File explorer'],
    ['markdown', 'Markdown notes'],
    ['canvas', 'Canvas'],
    ['search', 'Search results'],
    ['backlink', 'Backlinks'],
    ['outgoing-link', 'Outgoing links'],
    ['bookmarks', 'Bookmarks']
];
const LOCATION_IDS = new Set(LOCATIONS.map(([id]) => id));
const defaultLocations = () => ['bases'];
function readLocations(value) {
    return Array.isArray(value) ? [...new Set(value.filter(id => LOCATION_IDS.has(id)))] : defaultLocations();
}

// Resolve the clicked view, not the active view (sidebars and embedded Bases differ).
function clickLocation(event) {
    if (!event || event.type !== 'click' || event.button !== 0 || event.detail !== 1 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null;
    const target = event.target;
    if (!target?.closest || target.closest('input, textarea, button, .clickable-icon, .collapse-icon, [contenteditable="true"].nav-file-title')) return null;
    if (target.closest('.bases-view')) return 'bases';
    if (target.closest('.backlink-pane')) return 'backlink';
    if (target.closest('.outgoing-link-pane')) return 'outgoing-link';
    const type = target.closest('.workspace-leaf-content')?.dataset.type;
    if (type === 'file-explorer') return target.closest('.nav-file-title[data-path]') ? type : null;
    return LOCATION_IDS.has(type) ? type : null;
}

function normalizeExtension(value) {
    return value.trim().toLowerCase().replace(/^\./, '');
}

function validExtension(value) {
    return /^[^\s.,/\\:*?"<>|#]+$/.test(value);
}

function readEntries(entries, seen) {
    const result = [];
    for (const entry of entries) {
        if (typeof entry?.extension !== 'string') continue;
        const extension = normalizeExtension(entry.extension);
        if (!validExtension(extension) || seen.has(extension)) continue;
        seen.add(extension);
        result.push({ extension, behavior: entry.behavior === 'system' ? 'system' : 'obsidian', locations: readLocations(entry.locations) });
    }
    return result;
}

function loadGroups(data) {
    const seen = new Set();
    if (Array.isArray(data?.groups)) {
        const names = new Set();
        const groups = [];
        for (const group of data.groups) {
            if (typeof group?.name !== 'string' || !Array.isArray(group.extensions)) continue;
            const name = group.name.trim();
            if (!name || names.has(name.toLowerCase())) continue;
            names.add(name.toLowerCase());
            groups.push({ name, behavior: group.behavior === 'system' || group.behavior === 'obsidian' ? group.behavior : 'individual', locationOverride: group.locationOverride === true, locations: readLocations(group.locations), extensions: readEntries(group.extensions, seen) });
        }
        return groups;
    }
    // Migrate the previous flat settings without restoring deleted extensions.
    let entries;
    if (Array.isArray(data?.fileTypes)) {
        entries = readEntries(data.fileTypes, seen);
    } else {
        const defaults = DEFAULT_GROUPS.flatMap(([, extensions]) => extensions.map(extension => ({ extension, behavior: 'obsidian', locations: defaultLocations() })));
        const whitelist = typeof data?.extensions === 'string'
            ? new Set(data.extensions.split(/[\s,]+/).map(normalizeExtension).filter(validExtension))
            : new Set();
        entries = defaults.map(entry => ({ ...entry, behavior: whitelist.delete(entry.extension) ? 'system' : 'obsidian' }));
        entries.push(...[...whitelist].map(extension => ({ extension, behavior: 'system', locations: defaultLocations() })));
    }
    const groups = DEFAULT_GROUPS.map(([name, extensions]) => ({
        name, behavior: 'individual', locationOverride: false, locations: defaultLocations(), extensions: entries.filter(entry => extensions.includes(entry.extension))
    })).filter(group => group.extensions.length);
    const known = new Set(DEFAULT_GROUPS.flatMap(([, extensions]) => extensions));
    const other = entries.filter(entry => !known.has(entry.extension));
    if (other.length) groups.push({ name: 'Other', behavior: 'individual', locationOverride: false, locations: defaultLocations(), extensions: other });
    return groups;
}

function addBehaviorOptions(dropdown) {
    return dropdown.addOption('obsidian', 'Default Obsidian behavior')
        .addOption('system', 'System default app');
}

// Each list owns its drag state: extensions cannot be dropped into other groups.
class SortableList {
    constructor(items, save) {
        this.items = items;
        this.save = save;
        this.rows = new Map();
    }

    clearIndicator() {
        this.indicator?.classList.remove('olda-drop-before', 'olda-drop-after');
        this.indicator = null;
    }

    finish() {
        this.clearIndicator();
        this.rows.get(this.dragged)?.classList.remove('olda-dragging');
        this.dragged = null;
    }

    move(item, target, after) {
        const from = this.items.indexOf(item);
        const to = this.items.indexOf(target);
        if (from < 0 || to < 0 || item === target) return;
        const destination = to + Number(after) - Number(from < to);
        if (from === destination) return;
        this.items.splice(from, 1);
        this.items.splice(destination, 0, item);
        const row = this.rows.get(item);
        const targetRow = this.rows.get(target);
        const focused = row.ownerDocument.activeElement;
        targetRow.parentElement.insertBefore(row, after ? targetRow.nextSibling : targetRow);
        if (row.contains(focused)) focused.focus({ preventScroll: true });
        void this.save();
    }

    add(item, row, labelEl, label) {
        this.rows.set(item, row);
        const handle = labelEl.createEl('button', { cls: 'olda-drag-handle', attr: {
            type: 'button', draggable: 'true', 'aria-label': label,
            title: `${label} (drag, or use Up/Down keys)`
        }});
        labelEl.prepend(handle);
        setIcon(handle, 'grip-vertical');
        handle.addEventListener('dragstart', event => {
            event.stopPropagation();
            this.dragged = item;
            row.classList.add('olda-dragging');
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', label);
        });
        handle.addEventListener('dragend', event => { event.stopPropagation(); this.finish(); });
        handle.addEventListener('keydown', event => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            event.stopPropagation();
            const down = event.key === 'ArrowDown';
            const target = this.items[this.items.indexOf(item) + (down ? 1 : -1)];
            if (target) this.move(item, target, down);
        });
        const after = event => {
            const bounds = row.getBoundingClientRect();
            return event.clientY >= bounds.top + bounds.height / 2;
        };
        row.addEventListener('dragover', event => {
            if (!this.dragged) return;
            event.preventDefault();
            event.stopPropagation();
            this.clearIndicator();
            if (this.dragged === item) return;
            event.dataTransfer.dropEffect = 'move';
            row.classList.add(after(event) ? 'olda-drop-after' : 'olda-drop-before');
            this.indicator = row;
        });
        row.addEventListener('dragleave', event => {
            if (this.indicator === row && !row.contains(event.relatedTarget)) this.clearIndicator();
        });
        row.addEventListener('drop', event => {
            if (!this.dragged) return;
            event.preventDefault();
            event.stopPropagation();
            const dragged = this.dragged;
            this.finish();
            this.move(dragged, item, after(event));
        });
    }
}

class ExtensionSettings extends PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    nameAvailable(name, except) {
        return name && !this.plugin.groups.some(group => group !== except && group.name.toLowerCase() === name.toLowerCase());
    }

    addTextAction(container, name, placeholder, label, value, action) {
        let input;
        const submit = async () => { await action(input.getValue().trim(), input); };
        new Setting(container).setName(name)
            .addText(text => {
                input = text;
                text.setPlaceholder(placeholder).setValue(value);
                text.inputEl.setAttribute('aria-label', label);
                text.inputEl.addEventListener('keydown', event => {
                    if (event.key === 'Enter') { event.preventDefault(); void submit(); }
                });
            })
            .addButton(button => button.setButtonText(value ? 'Save' : 'Add').onClick(submit));
        return input;
    }

    renameGroup(group) {
        const modal = new Modal(this.app);
        modal.setTitle('Rename group');
        const input = this.addTextAction(modal.contentEl, 'Group name', 'Group name', 'New group name', group.name, async (name, field) => {
            if (!this.nameAvailable(name, group)) { new Notice('Enter a unique group name.'); field.inputEl.focus(); return; }
            group.name = name;
            await this.plugin.saveGroups();
            modal.close();
            this.display();
        });
        modal.open();
        input.inputEl.focus();
        input.inputEl.select();
    }

    deleteGroup(group) {
        const modal = new Modal(this.app);
        modal.setTitle(`Delete ${group.name}?`);
        modal.contentEl.createEl('p', { text: 'All extensions in this group will be removed from the list and return to default Obsidian behavior.' });
        new Setting(modal.contentEl)
            .addButton(button => button.setButtonText('Cancel').onClick(() => modal.close()))
            .addButton(button => button.setButtonText('Delete').setWarning().onClick(async () => {
                this.plugin.groups = this.plugin.groups.filter(item => item !== group);
                await this.plugin.saveGroups();
                modal.close();
                this.display();
            }));
        modal.open();
    }

    addExtension(group) {
        const modal = new Modal(this.app);
        modal.setTitle(`Add extension to ${group.name}`);
        const input = this.addTextAction(modal.contentEl, 'Extension', 'e.g. zip', `New extension in ${group.name}`, '', async (value, field) => {
            const extension = normalizeExtension(value);
            if (!validExtension(extension)) { new Notice('Enter a single file extension, such as zip.'); field.inputEl.focus(); return; }
            const existing = this.plugin.groups.find(item => item.extensions.some(entry => entry.extension === extension));
            if (existing) { new Notice(`.${extension} already belongs to ${existing.name}.`); field.inputEl.focus(); return; }
            group.extensions.push({ extension, behavior: 'obsidian', locations: defaultLocations() });
            await this.plugin.saveGroups();
            modal.close();
            this.display();
        });
        modal.open();
        input.inputEl.focus();
    }

    renameExtension(entry) {
        const modal = new Modal(this.app);
        modal.setTitle(`Rename .${entry.extension}`);
        const input = this.addTextAction(modal.contentEl, 'Extension', 'e.g. jpg', 'New extension', entry.extension, async (value, field) => {
            const extension = normalizeExtension(value);
            if (!validExtension(extension)) { new Notice('Enter a single file extension, such as jpg.'); field.inputEl.focus(); return; }
            const existing = this.plugin.groups.find(group => group.extensions.some(item => item !== entry && item.extension === extension));
            if (existing) { new Notice(`.${extension} already belongs to ${existing.name}.`); field.inputEl.focus(); return; }
            entry.extension = extension;
            await this.plugin.saveGroups();
            modal.close();
            this.display();
        });
        modal.open();
        input.inputEl.focus();
        input.inputEl.select();
    }

    locationSummary(locations) {
        return LOCATIONS.filter(([id]) => locations.includes(id)).map(([, label]) => label).join(', ') || 'None';
    }

    editLocations(group, entry, refresh) {
        const modal = new Modal(this.app);
        const item = entry || group;
        const locations = new Set(item.locations);
        const toggles = [];
        const save = async () => {
            refresh();
            await this.plugin.saveGroups();
        };
        modal.setTitle(`Opening locations: ${entry ? '.' + entry.extension : group.name}`);
        modal.contentEl.createEl('p', { text: 'Select where a normal single click can open files in the system default app. Unselected locations keep native Obsidian behavior.' });
        if (!entry) {
            new Setting(modal.contentEl).setName('Override individual locations')
                .setDesc('Apply this list to every extension without changing its own selected locations.')
                .addToggle(toggle => toggle.setValue(group.locationOverride).onChange(async value => {
                    group.locationOverride = value;
                    for (const toggle of toggles) toggle.setDisabled(!value);
                    await save();
                }));
        } else if (group.locationOverride) {
            modal.contentEl.createEl('p', { text: 'The group currently overrides these locations. You can still edit the saved individual selection.' });
        }
        for (const [id, label] of LOCATIONS) {
            new Setting(modal.contentEl).setName(label).addToggle(toggle => {
                toggles.push(toggle);
                toggle.setValue(locations.has(id)).setDisabled(!entry && !group.locationOverride);
                toggle.toggleEl.setAttribute('aria-label', label);
                toggle.onChange(async value => {
                    if (value) locations.add(id);
                    else locations.delete(id);
                    item.locations = LOCATIONS.filter(([id]) => locations.has(id)).map(([id]) => id);
                    await save();
                });
            });
        }
        modal.open();
    }

    display() {
        const { containerEl, plugin } = this;
        containerEl.empty();
        new Setting(containerEl).setName('File extension groups').setHeading()
            .setDesc('Drag handles to reorder groups or extensions. A group override takes precedence without changing individual settings. Unlisted extensions keep Obsidian’s default behavior.');
        this.addTextAction(containerEl, 'Add group', 'e.g. Documents', 'New group name', '', async (name, input) => {
            if (!this.nameAvailable(name)) { new Notice('Enter a unique group name.'); input.inputEl.focus(); return; }
            plugin.groups.push({ name, behavior: 'individual', locationOverride: false, locations: defaultLocations(), extensions: [] });
            await plugin.saveGroups();
            this.display();
        });
        const list = containerEl.createDiv({ cls: 'olda-groups' });
        const sortable = new SortableList(plugin.groups, () => plugin.saveGroups());
        for (const group of plugin.groups) this.displayGroup(list, group, sortable);
    }

    displayGroup(container, group, groupSortable) {
        const { plugin } = this;
        const section = container.createDiv({ cls: 'olda-group' });
        const dropdowns = [];
        const locationRows = [];
        const refreshGroup = () => {
            const overridden = group.behavior !== 'individual';
            for (const dropdown of dropdowns) dropdown.setDisabled(overridden);
            header.setDesc(`${overridden ? 'Group behavior override active.' : 'Uses individual behaviors.'} Locations: ${group.locationOverride ? this.locationSummary(group.locations) : 'Use individual locations'}.`);
            for (const [entry, row] of locationRows) row.setDesc(`Locations: ${this.locationSummary(entry.locations)}${group.locationOverride ? ' (group override active)' : ''}`);
        };
        const header = new Setting(section).setName(group.name).setHeading();
        groupSortable.add(group, section, header.nameEl, `Reorder group ${group.name}`);
        header.addDropdown(dropdown => {
            dropdown.addOption('individual', 'Use individual settings');
            addBehaviorOptions(dropdown).setValue(group.behavior);
            dropdown.selectEl.setAttribute('aria-label', `Opening behavior for group ${group.name}`);
            dropdown.onChange(async value => {
                group.behavior = value;
                refreshGroup();
                await plugin.saveGroups();
            });
        })
            .addExtraButton(button => button.setIcon('plus').setTooltip(`Add extension to ${group.name}`).onClick(() => this.addExtension(group)))
            .addExtraButton(button => button.setIcon('mouse-pointer-click').setTooltip(`Opening locations for ${group.name}`).onClick(() => this.editLocations(group, null, refreshGroup)))
            .addExtraButton(button => button.setIcon('pencil').setTooltip(`Rename ${group.name}`).onClick(() => this.renameGroup(group)))
            .addExtraButton(button => button.setIcon('trash-2').setTooltip(`Delete group ${group.name}`).onClick(() => this.deleteGroup(group)));

        const list = section.createDiv({ cls: 'olda-extensions' });
        const sortable = new SortableList(group.extensions, () => plugin.saveGroups());
        for (const entry of group.extensions) {
            const { extension } = entry;
            const row = new Setting(list).setName(`.${extension}`)
                .addDropdown(dropdown => {
                    dropdowns.push(addBehaviorOptions(dropdown).setValue(entry.behavior));
                    dropdown.selectEl.setAttribute('aria-label', `Opening behavior for .${extension}`);
                    dropdown.onChange(async value => {
                        entry.behavior = value;
                        await plugin.saveGroups();
                    });
                })
                .addExtraButton(button => button.setIcon('mouse-pointer-click').setTooltip(`Opening locations for .${extension}`).onClick(() => this.editLocations(group, entry, refreshGroup)))
                .addExtraButton(button => button.setIcon('pencil').setTooltip(`Rename .${extension}`).onClick(() => this.renameExtension(entry)))
                .addExtraButton(button => button.setIcon('trash-2').setTooltip(`Delete .${extension}`).onClick(async () => {
                    group.extensions = group.extensions.filter(item => item !== entry);
                    await plugin.saveGroups();
                    this.display();
                }));
            locationRows.push([entry, row]);
            sortable.add(entry, row.settingEl, row.nameEl, `Reorder .${extension}`);
        }
        refreshGroup();
    }

}

module.exports = class OpenFilesInDefaultApp extends Plugin {
    async onload() {
        this.groups = loadGroups(await this.loadData());
        this.updateExtensions();
        const workspace = this.app.workspace;
        const plugin = this;
        this.patch(workspace, 'openLinkText', function (original, args) {
            const [linktext, sourcePath, newLeaf] = args;
            const location = plugin.currentLocation();
            if (location && !newLeaf && plugin.systemExtensions.size) {
                const { path } = parseLinktext(linktext);
                const file = plugin.app.metadataCache.getFirstLinkpathDest(path, sourcePath);
                if (plugin.shouldOpen(file, location)) return plugin.openExternally(file);
            }
            return original.apply(this, args);
        });
        // File explorer and several other native views bypass Workspace.openLinkText.
        this.patch(WorkspaceLeaf.prototype, 'openFile', function (original, args) {
            const [file] = args;
            if (this.app === plugin.app && plugin.shouldOpen(file, plugin.currentLocation())) {
                return plugin.openExternally(file);
            }
            return original.apply(this, args);
        });
        // Live Preview defers openLinkText by a timer, after the click event has
        // ended. Intercept its token dispatch while the actual click is current.
        // Only patch the editor implementation if this Obsidian version exposes it.
        const editorPrototypes = new Set();
        const hookEditors = () => {
            for (const leaf of workspace.getLeavesOfType('markdown')) {
                const editor = leaf.view.editMode;
                const prototype = editor && Object.getPrototypeOf(editor);
                if (!prototype || editorPrototypes.has(prototype) ||
                    typeof prototype.triggerClickableToken !== 'function') continue;
                this.patch(prototype, 'triggerClickableToken', function (original, args) {
                    const [token, newLeaf] = args;
                    const location = plugin.currentLocation();
                    if (this.app === plugin.app && location === 'markdown' && !newLeaf &&
                        token?.type === 'internal-link' && typeof token.text === 'string' &&
                        typeof this.path === 'string' && plugin.systemExtensions.size) {
                        const { path } = parseLinktext(token.text);
                        const file = plugin.app.metadataCache.getFirstLinkpathDest(path, this.path);
                        if (plugin.shouldOpen(file, location)) {
                            void plugin.openExternally(file);
                            return;
                        }
                    }
                    return original.apply(this, args);
                });
                editorPrototypes.add(prototype);
            }
        };
        hookEditors();
        this.registerEvent(workspace.on('layout-change', hookEditors));
        this.registerEvent(workspace.on('file-open', hookEditors));
        this.registerEvent(workspace.on('active-leaf-change', hookEditors));
        // A newly constructed editor may not be ready at the layout event.
        this.registerDomEvent(document, 'click', event => {
            if (clickLocation(event) === 'markdown') hookEditors();
        }, true);
        this.addSettingTab(new ExtensionSettings(this.app, this));
    }

    patch(target, name, intercept) {
        const original = target[name];
        const descriptor = Object.getOwnPropertyDescriptor(target, name);
        let enabled = true;
        function wrapper(...args) {
            return enabled ? intercept.call(this, original, args) : original.apply(this, args);
        }
        target[name] = wrapper;
        this.register(() => {
            enabled = false;
            if (target[name] !== wrapper) return;
            if (descriptor) Object.defineProperty(target, name, descriptor);
            else delete target[name];
        });
    }

    currentLocation() {
        // Chromium exposes the currently dispatched event in its own window.
        // Only actual synchronous click handling is eligible, not programmatic or keyboard opens.
        const event = (typeof activeWindow !== 'undefined' && activeWindow.event) || window.event;
        return clickLocation(event);
    }

    shouldOpen(file, location) {
        return location && file instanceof TFile && this.systemExtensions.get(file.extension.toLowerCase())?.has(location);
    }

    updateExtensions() {
        this.systemExtensions = new Map();
        for (const group of this.groups) {
            for (const entry of group.extensions) {
                if ((group.behavior === 'individual' ? entry.behavior : group.behavior) !== 'system') continue;
                const locations = group.locationOverride ? group.locations : entry.locations;
                this.systemExtensions.set(entry.extension, new Set(locations));
            }
        }
    }

    async saveGroups() {
        this.updateExtensions();
        const groups = this.groups.map(group => ({ name: group.name, behavior: group.behavior, locationOverride: group.locationOverride, locations: [...group.locations], extensions: group.extensions.map(entry => ({ ...entry, locations: [...entry.locations] })) }));
        this.pendingSave = (this.pendingSave || Promise.resolve()).catch(() => {}).then(() => this.saveData({ groups }));
        try { await this.pendingSave; }
        catch (error) { new Notice('Could not save extension settings.'); console.error('Open Files in Default App:', error); }
    }

    async openExternally(file) {
        try { await this.app.openWithDefaultApp(file.path, true); }
        catch (error) { new Notice(`Could not open ${file.name} in the default app.`); console.error('Open Files in Default App:', error); }
    }
};
