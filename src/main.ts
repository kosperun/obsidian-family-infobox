import { debounce, Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';
import type { SettingDefinitionItem } from 'obsidian';
import { FamilyBlock } from './block';
import type { BlockKind } from './block';
import { FamilyIndex } from './family';
import type { NoteSource } from './family';

interface FamilyRelationshipsSettings {
	showSiblings: boolean;
	chartedRootsBlocks: boolean;
}

const DEFAULT_SETTINGS: FamilyRelationshipsSettings = { showSiblings: true, chartedRootsBlocks: false };

const KINDS: BlockKind[] = ['relationships', 'timeline', 'media'];

export default class FamilyRelationshipsPlugin extends Plugin {
	settings: FamilyRelationshipsSettings = DEFAULT_SETTINGS;
	readonly blocks = new Set<FamilyBlock>();
	private cached: FamilyIndex | null = null;
	private chartedRootsRegistered = false;

	async onload(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, (await this.loadData()) as Partial<FamilyRelationshipsSettings> | null);
		this.addSettingTab(new FamilyRelationshipsSettingTab(this));
		for (const kind of KINDS) this.registerBlock(`family-${kind}`, kind);
		if (this.settings.chartedRootsBlocks) this.registerChartedRootsBlocks();

		const redraw = debounce(() => this.refreshBlocks(), 300, true);
		const changed = () => {
			this.cached = null;
			redraw();
		};
		this.registerEvent(this.app.metadataCache.on('changed', changed));
		this.registerEvent(this.app.metadataCache.on('deleted', changed));
		this.registerEvent(this.app.metadataCache.on('resolved', changed));
		this.registerEvent(this.app.vault.on('rename', changed));
	}

	/** Built on first use and thrown away whenever a note changes. */
	index(): FamilyIndex {
		return (this.cached ??= new FamilyIndex(this.noteSource()));
	}

	refreshBlocks(): void {
		for (const block of this.blocks) block.refresh();
	}

	async updateSetting(key: string, value: unknown): Promise<void> {
		if (key === 'showSiblings') this.settings.showSiblings = value === true;
		else if (key === 'chartedRootsBlocks') this.settings.chartedRootsBlocks = value === true;
		else return;
		await this.saveData(this.settings);
		if (key === 'chartedRootsBlocks') {
			if (value === true) this.registerChartedRootsBlocks();
			else new Notice('Restart Obsidian to stop showing Charted Roots blocks.');
		}
		this.refreshBlocks();
	}

	private noteSource(): NoteSource {
		const { vault, metadataCache } = this.app;
		return {
			*notes() {
				for (const file of vault.getMarkdownFiles()) {
					const properties = metadataCache.getFileCache(file)?.frontmatter;
					if (properties) yield { path: file.path, basename: file.basename, properties };
				}
			},
			resolve: (link, fromPath) => metadataCache.getFirstLinkpathDest(link.replace(/#.*$/, ''), fromPath)?.path ?? null,
		};
	}

	private registerBlock(language: string, kind: BlockKind): void {
		this.registerMarkdownCodeBlockProcessor(language, (source, el, ctx) => {
			ctx.addChild(new FamilyBlock(el, this, kind, source, ctx.sourcePath));
		});
	}

	private registerChartedRootsBlocks(): void {
		if (this.chartedRootsRegistered) return;
		try {
			for (const kind of KINDS) this.registerBlock(`charted-roots-${kind}`, kind);
			this.chartedRootsRegistered = true;
		} catch {
			// Obsidian allows one plugin per block name.
			new Notice('Family Relationships: turn off the Charted Roots plugin first, then restart Obsidian.');
		}
	}
}

const SIBLINGS = { name: 'Show siblings', desc: 'List brothers and sisters in relationships blocks. A block with its own "include" line ignores this.' };
const CHARTED_ROOTS = {
	name: 'Show Charted Roots blocks',
	desc: 'Also draw the relationships, timeline and media blocks written for the Charted Roots plugin. Turn that plugin off first.',
};

class FamilyRelationshipsSettingTab extends PluginSettingTab {
	constructor(private readonly plugin: FamilyRelationshipsPlugin) {
		super(plugin.app, plugin);
	}

	// Obsidian 1.13+ reads this; display() is the fallback for older versions.
	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{ ...SIBLINGS, control: { type: 'toggle', key: 'showSiblings' } },
			{ ...CHARTED_ROOTS, control: { type: 'toggle', key: 'chartedRootsBlocks' } },
		];
	}

	getControlValue(key: string): unknown {
		return this.plugin.settings[key as keyof FamilyRelationshipsSettings];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		await this.plugin.updateSetting(key, value);
	}

	display(): void {
		this.containerEl.empty();
		for (const [key, { name, desc }] of [['showSiblings', SIBLINGS], ['chartedRootsBlocks', CHARTED_ROOTS]] as const) {
			new Setting(this.containerEl)
				.setName(name)
				.setDesc(desc)
				.addToggle((toggle) => toggle.setValue(this.plugin.settings[key]).onChange((value) => this.plugin.updateSetting(key, value)));
		}
	}
}
