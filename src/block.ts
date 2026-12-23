import { Keymap, MarkdownRenderChild, TFile } from 'obsidian';
import type KinshipBlocksPlugin from './main';
import type { Ref, Relative } from './family';

export type BlockKind = 'relationships' | 'timeline' | 'media';

const IMAGE = /^(avif|bmp|gif|jpe?g|png|svg|webp)$/i;

/** Options written inside a block, one `key: value` per line. */
function parseOptions(source: string): Map<string, string> {
	const options = new Map<string, string>();
	for (const line of source.split('\n')) {
		const match = /^\s*(\w+)\s*:\s*(.*?)\s*$/.exec(line);
		if (match?.[1]) options.set(match[1].toLowerCase(), match[2] ?? '');
	}
	return options;
}

export class KinshipBlock extends MarkdownRenderChild {
	private readonly options: Map<string, string>;
	private drawn = '';

	constructor(
		containerEl: HTMLElement,
		private readonly plugin: KinshipBlocksPlugin,
		private readonly kind: BlockKind,
		source: string,
		private readonly path: string
	) {
		super(containerEl);
		this.options = parseOptions(source);
	}

	onload(): void {
		this.plugin.blocks.add(this);
		this.refresh();
	}

	onunload(): void {
		this.plugin.blocks.delete(this);
	}

	/** Redraws only when something this block shows has changed. */
	refresh(): void {
		if (this.kind === 'relationships') this.update(this.relationships(), (sections) => this.drawRelationships(sections));
		else if (this.kind === 'timeline') this.update(this.timeline(), (entries) => this.drawTimeline(entries));
		else this.update(this.plugin.index().media(this.path), (items) => this.drawMedia(items));
	}

	private update<T>(data: T, draw: (data: T) => void): void {
		const key = JSON.stringify(data);
		if (key === this.drawn) return;
		this.drawn = key;
		this.containerEl.empty();
		this.containerEl.addClass('kinship-block');
		draw(data);
	}

	private relationships(): { heading: string; people: Relative[] }[] {
		const family = this.plugin.index().family(this.path);
		const include = (this.options.get('include') ?? '').toLowerCase().match(/[a-z]+/g);
		const wanted = (name: string, byDefault = true) => (include ? include.includes(name) : byDefault);
		return [
			{ heading: 'Parents', people: wanted('parents') ? family.parents : [] },
			{ heading: family.spouses.length > 1 ? 'Spouses' : 'Spouse', people: wanted('spouses') || include?.includes('spouse') ? family.spouses : [] },
			{ heading: 'Children', people: wanted('children') ? family.children : [] },
			{ heading: 'Siblings', people: wanted('siblings', this.plugin.settings.showSiblings) ? family.siblings : [] },
		].filter(({ people }) => people.length > 0);
	}

	private timeline() {
		const entries = this.plugin.index().timeline(this.path);
		return this.options.get('sort') === 'reverse' ? entries.reverse() : entries;
	}

	private drawRelationships(sections: { heading: string; people: Relative[] }[]): void {
		this.drawTitle('Family');
		if (!sections.length) this.drawEmpty('No family relationships found.');
		for (const { heading, people } of sections) {
			const section = this.containerEl.createDiv({ cls: 'kinship-section' });
			section.createDiv({ cls: 'kinship-heading', text: heading });
			const list = section.createEl('ul', { cls: 'kinship-list' });
			for (const person of people) {
				const item = list.createEl('li');
				if (person.label) item.createSpan({ cls: 'kinship-muted', text: `${person.label}: ` });
				this.drawRef(item, person);
				if (person.lifespan) item.createSpan({ cls: 'kinship-muted', text: ` ${person.lifespan}` });
			}
		}
	}

	private drawTimeline(entries: ReturnType<KinshipBlock['timeline']>): void {
		this.drawTitle('Timeline');
		if (!entries.length) this.drawEmpty('No dated events found.');
		const list = this.containerEl.createEl('ul', { cls: 'kinship-list kinship-timeline' });
		for (const entry of entries) {
			const item = list.createEl('li');
			item.createSpan({ cls: 'kinship-year', text: entry.year });
			const text = item.createSpan();
			if (entry.title) text.appendText(entry.link ? `${entry.title} ` : entry.title);
			if (entry.link) this.drawRef(text, entry.link);
			if (entry.place) {
				text.appendText(', ');
				this.drawRef(text, entry.place);
			}
			if (entry.age) text.createSpan({ cls: 'kinship-muted', text: ` (age ${entry.age})` });
		}
	}

	private drawMedia(items: Ref[]): void {
		if (!items.length) return;
		const gallery = this.containerEl.createDiv({ cls: 'kinship-gallery' });
		for (const item of items) {
			const file = item.path ? this.plugin.app.vault.getAbstractFileByPath(item.path) : null;
			if (file instanceof TFile && IMAGE.test(file.extension)) {
				const link = this.drawRef(gallery, { path: item.path, text: '' });
				link.createEl('img', { attr: { src: this.plugin.app.vault.getResourcePath(file), alt: file.basename, loading: 'lazy' } });
			} else {
				this.drawRef(gallery, item);
			}
		}
	}

	private drawTitle(fallback: string): void {
		this.containerEl.createDiv({ cls: 'kinship-title', text: this.options.get('title') || fallback });
	}

	private drawEmpty(text: string): void {
		this.containerEl.createDiv({ cls: 'kinship-muted', text });
	}

	private drawRef(parent: HTMLElement, ref: Ref): HTMLElement {
		const target = ref.path;
		if (!target) return parent.createSpan({ text: ref.text });
		const { workspace } = this.plugin.app;
		const link = parent.createEl('a', { cls: 'internal-link', text: ref.text, href: target, attr: { 'data-href': target } });
		const open = (event: MouseEvent) => {
			// Handled here so it works the same in reading view and live preview, and opens only once.
			event.preventDefault();
			event.stopPropagation();
			void workspace.openLinkText(target, this.path, Keymap.isModEvent(event));
		};
		link.addEventListener('click', open);
		link.addEventListener('auxclick', (event) => {
			if (event.button === 1) open(event);
		});
		link.addEventListener('mouseover', (event) => {
			workspace.trigger('hover-link', { event, source: 'preview', hoverParent: this, targetEl: link, linktext: target, sourcePath: this.path });
		});
		return link;
	}
}
