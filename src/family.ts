import { compareDates, formatAge, formatLifespan, formatYear, parseDate } from './dates';
import type { LifeDate } from './dates';

export type Properties = Record<string, unknown>;

export interface NoteSource {
	/** Every note that has properties. */
	notes(): Iterable<{ path: string; basename: string; properties: Properties }>;
	/** Path of the note a link points to, or null when there is none. */
	resolve(link: string, fromPath: string): string | null;
}

/** A link or plain text taken from a property. `path` is null when no note exists for it. */
export interface Ref {
	path: string | null;
	text: string;
}

export interface Relative extends Ref {
	label: string;
	lifespan: string;
}

export interface Family {
	parents: Relative[];
	spouses: Relative[];
	children: Relative[];
	siblings: Relative[];
}

export interface TimelineEntry {
	year: string;
	age: string;
	title: string;
	/** The other person or the event note the entry is about. */
	link: Ref | null;
	place: Ref | null;
}

interface Marriage {
	spouse: Ref;
	date: LifeDate | null;
	place: Ref | null;
}

interface Note {
	path: string;
	basename: string;
	properties: Properties;
	father: Ref[];
	mother: Ref[];
	parents: Ref[];
	children: Ref[];
	marriages: Marriage[];
}

const SPOUSE_KEY = /^spouse(\d*)$/;

/** Turns a property into links. Handles lists, `[[Note|Name]]`, and unquoted `[[Note]]`, which YAML reads as a nested list. */
export function parseLinks(value: unknown): { link: string; text: string; isLink: boolean }[] {
	if (Array.isArray(value)) return value.flatMap((item) => parseLinks(item));
	if (typeof value !== 'string' && typeof value !== 'number') return [];
	const raw = String(value).trim();
	if (!raw) return [];
	const match = /^\[\[([^\]|]+)(?:\|([^\]]*))?\]\]$/.exec(raw);
	if (!match) return [{ link: raw, text: raw, isLink: false }];
	const link = (match[1] ?? '').trim();
	const fallback = (link.split('/').pop() ?? link).replace(/\.md$/, '');
	return [{ link, text: match[2]?.trim() || fallback, isLink: true }];
}

function first(value: unknown): unknown {
	return Array.isArray(value) ? value[0] : value;
}

function asText(value: unknown): string {
	return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

/** Everything the blocks need to know about the family notes in a vault. Read-only: it only ever looks at properties. */
export class FamilyIndex {
	private readonly notes = new Map<string, Note>();
	private readonly childrenOf = new Map<string, Set<string>>();
	private readonly spousesOf = new Map<string, Set<string>>();
	private readonly eventsOf = new Map<string, Set<string>>();

	constructor(private readonly source: NoteSource) {
		for (const { path, basename, properties } of source.notes()) {
			const note: Note = {
				path,
				basename,
				properties,
				father: this.refs(properties['father'], path),
				mother: this.refs(properties['mother'], path),
				parents: this.refs(properties['parents'], path),
				children: this.refs(properties['children'], path),
				marriages: this.readMarriages(properties, path),
			};
			this.notes.set(path, note);
			for (const parent of [...note.father, ...note.mother, ...note.parents]) add(this.childrenOf, parent.path, path);
			for (const { spouse } of note.marriages) add(this.spousesOf, spouse.path, path);
			if (properties['event_type'] !== undefined) {
				for (const person of this.refs(properties['persons'], path)) add(this.eventsOf, person.path, path);
			}
		}
	}

	family(path: string): Family {
		const note = this.notes.get(path);
		if (!note) return { parents: [], spouses: [], children: [], siblings: [] };
		const parents = this.parentsOf(note);
		return {
			parents: parents.map(({ ref, label }) => this.relative(ref, label)),
			spouses: this.marriagesOf(note).map(({ spouse }) => this.relative(spouse)),
			children: this.sortByBirth(this.childRefs(note)).map((ref) => this.relative(ref)),
			siblings: this.siblingsOf(note, parents.map(({ ref }) => ref)),
		};
	}

	timeline(path: string): TimelineEntry[] {
		const note = this.notes.get(path);
		if (!note) return [];
		const p = note.properties;
		const born = parseDate(p['born']);
		const rows: { order: number; date: LifeDate | null; title: string; link: Ref | null; place: Ref | null }[] = [];
		const known = new Set<string>();
		const push = (kind: string, order: number, title: string, date: LifeDate | null, place: Ref | null, link: Ref | null = null) => {
			if (!date && !place) return;
			known.add(kind);
			rows.push({ order, date, title, link, place });
		};

		push('birth', 0, 'Born', born, this.place(p['birth_place'], path));
		for (const m of this.marriagesOf(note)) push('marriage', 1, 'Married', m.date, m.place, this.named(m.spouse));
		const died = parseDate(p['died']);
		for (const { spouse } of this.marriagesOf(note)) {
			const lost = spouse.path ? parseDate(this.notes.get(spouse.path)?.properties['died']) : null;
			if (lost && !(died && compareDates(lost, died) > 0)) {
				rows.push({ order: 2, date: lost, title: 'Death of', link: this.named(spouse), place: null });
			}
		}
		push('death', 3, 'Died', died, this.place(p['death_place'], path));
		push('burial', 4, 'Buried', parseDate(p['burial_date']), this.place(p['burial_place'], path));

		const marriageYears = new Set(rows.filter((row) => row.title === 'Married').map((row) => row.date?.year));
		for (const eventPath of this.eventsOf.get(path) ?? []) {
			const event = this.notes.get(eventPath);
			if (!event) continue;
			const type = asText(event.properties['event_type']).toLowerCase();
			// The person's own properties win over a separate note about the same event.
			const date = parseDate(event.properties['date']);
			if (type === 'marriage' ? marriageYears.has(date?.year) : known.has(type)) continue;
			const title = asText(event.properties['title']) || event.basename;
			const order = type === 'birth' ? 0 : type === 'death' ? 3 : type === 'burial' ? 4 : 2;
			rows.push({
				order,
				date,
				title: '',
				link: { path: eventPath, text: title },
				place: this.place(event.properties['place'], eventPath),
			});
		}

		return rows.sort(compareRows).map((row) => ({
			year: row.date ? formatYear(row.date) : '?',
			age: row.order === 0 || row.order === 4 ? '' : formatAge(born, row.date),
			title: row.title,
			link: row.link,
			place: row.place,
		}));
	}

	media(path: string): Ref[] {
		return this.refs(this.notes.get(path)?.properties['media'], path);
	}

	private refs(value: unknown, fromPath: string): Ref[] {
		return parseLinks(value).map(({ link, text }) => ({ path: this.source.resolve(link, fromPath), text }));
	}

	private place(value: unknown, fromPath: string): Ref | null {
		const parsed = parseLinks(value)[0];
		if (!parsed) return null;
		return { path: parsed.isLink ? this.source.resolve(parsed.link, fromPath) : null, text: parsed.text };
	}

	/** `spouse`, then `spouse1`, `spouse2`… each with its own `_marriage_date` and `_marriage_location`. */
	private readMarriages(properties: Properties, path: string): Marriage[] {
		const keys = Object.keys(properties)
			.filter((key) => SPOUSE_KEY.test(key))
			.sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
		const found: Marriage[] = [];
		for (const key of keys) {
			const spouses = this.refs(properties[key], path);
			const dates = properties[`${key}_marriage_date`];
			const places = properties[`${key}_marriage_location`];
			spouses.forEach((spouse, i) => {
				// One date next to several spouses does not say whose wedding it was.
				const pick = (value: unknown): unknown => (Array.isArray(value) ? (value as unknown[])[i] : spouses.length === 1 ? value : undefined);
				mergeMarriage(found, { spouse, date: parseDate(pick(dates)), place: this.place(pick(places), path) });
			});
		}
		return found;
	}

	/** Own marriages, completed with what the spouse's note says about the same couple. */
	private marriagesOf(note: Note): Marriage[] {
		const result: Marriage[] = [];
		for (const m of note.marriages) mergeMarriage(result, { ...m });
		for (const path of this.spousesOf.get(note.path) ?? []) {
			const theirs = this.notes.get(path)?.marriages.find((m) => m.spouse.path === note.path);
			if (theirs) mergeMarriage(result, { ...theirs, spouse: { path, text: this.notes.get(path)?.basename ?? path } });
		}
		return result.filter((m) => m.spouse.path !== note.path);
	}

	private parentsOf(note: Note): { ref: Ref; label: string }[] {
		const result: { ref: Ref; label: string }[] = [];
		const push = (refs: Ref[], label: string) => {
			for (const ref of refs) if (!result.some((r) => same(r.ref, ref))) result.push({ ref, label });
		};
		push(note.father, 'Father');
		push(note.mother, 'Mother');
		push(note.parents, 'Parent');
		return result;
	}

	private childRefs(note: Note): Ref[] {
		const listed = [...note.children];
		for (const path of this.childrenOf.get(note.path) ?? []) listed.push({ path, text: this.notes.get(path)?.basename ?? path });
		return unique(listed).filter((ref) => ref.path !== note.path);
	}

	private siblingsOf(note: Note, parents: Ref[]): Relative[] {
		const siblings: Ref[] = [];
		for (const parent of parents) {
			const parentNote = parent.path ? this.notes.get(parent.path) : undefined;
			if (parentNote) siblings.push(...this.childRefs(parentNote));
		}
		return this.sortByBirth(unique(siblings).filter((ref) => ref.path !== note.path)).map((ref) => {
			const other = ref.path ? this.notes.get(ref.path) : undefined;
			const differs = (mine: Ref | undefined, theirs: Ref | undefined) => !!mine && !!theirs && !same(mine, theirs);
			const half = !!other && (differs(note.father[0], other.father[0]) || differs(note.mother[0], other.mother[0]));
			return this.relative(ref, half ? 'Half-sibling' : '');
		});
	}

	private sortByBirth(refs: Ref[]): Ref[] {
		const born = new Map(refs.map((ref) => [ref, this.bornOf(ref)]));
		return [...refs].sort((a, b) => {
			const x = born.get(a);
			const y = born.get(b);
			if (x && y) return compareDates(x, y);
			return x ? -1 : y ? 1 : 0;
		});
	}

	private bornOf(ref: Ref): LifeDate | null {
		return ref.path ? parseDate(this.notes.get(ref.path)?.properties['born']) : null;
	}

	private named(ref: Ref): Ref {
		const name = ref.path ? asText(first(this.notes.get(ref.path)?.properties['name'])) : '';
		return { path: ref.path, text: name || ref.text };
	}

	private relative(ref: Ref, label = ''): Relative {
		const died = ref.path ? parseDate(this.notes.get(ref.path)?.properties['died']) : null;
		return { ...this.named(ref), label, lifespan: formatLifespan(this.bornOf(ref), died) };
	}
}

function compareRows(a: { order: number; date: LifeDate | null }, b: { order: number; date: LifeDate | null }): number {
	// Birth opens the list and death and burial close it, even when their dates are missing or vague.
	const stage = (order: number) => (order === 0 ? 0 : order >= 3 ? order : 1);
	const byStage = stage(a.order) - stage(b.order);
	if (byStage) return byStage;
	if (a.date && b.date) return compareDates(a.date, b.date) || a.order - b.order;
	return a.date ? -1 : b.date ? 1 : a.order - b.order;
}

function mergeMarriage(list: Marriage[], marriage: Marriage): void {
	const existing = list.find((m) => same(m.spouse, marriage.spouse));
	if (!existing) {
		list.push(marriage);
		return;
	}
	existing.date ??= marriage.date;
	existing.place ??= marriage.place;
}

function same(a: Ref, b: Ref): boolean {
	return a.path || b.path ? a.path === b.path : a.text === b.text;
}

function unique(refs: Ref[]): Ref[] {
	return refs.filter((ref, i) => refs.findIndex((other) => same(ref, other)) === i);
}

function add(map: Map<string, Set<string>>, key: string | null, value: string): void {
	if (!key) return;
	const set = map.get(key);
	if (set) set.add(value);
	else map.set(key, new Set([value]));
}
