import { describe, expect, it } from 'vitest';
import { FamilyIndex, parseLinks } from './family';
import type { Properties } from './family';

/** All people here are invented. Note names stand in for paths. */
function index(vault: Record<string, Properties>): FamilyIndex {
	return new FamilyIndex({
		notes: () => Object.entries(vault).map(([basename, properties]) => ({ path: basename, basename, properties })),
		resolve: (link) => (link in vault ? link : null),
	});
}

const names = (people: { text: string }[]) => people.map((p) => p.text);

describe('parseLinks', () => {
	it('reads links, aliases, lists and unquoted YAML links', () => {
		expect(parseLinks('[[A|Ann]]')).toEqual([{ link: 'A', text: 'Ann', isLink: true }]);
		expect(parseLinks('[[People/A]]')[0]?.text).toBe('A');
		expect(parseLinks([['A']])[0]?.link).toBe('A');
		expect(parseLinks(['[[A]]', '', null, '[[B]]'])).toHaveLength(2);
	});
});

describe('family', () => {
	const vault = {
		Tom: { name: 'Tom Reed', born: 1850, spouse1: '[[Ann]]', spouse2: '[[Eve]]', children: ['[[Joe]]', '[[Sam]]'] },
		Ann: { name: 'Ann Hill', spouse: '[[Tom]]', spouse_marriage_date: '1875-05-01', spouse_marriage_location: 'Oakford' },
		Eve: { name: 'Eve Marsh' },
		Joe: { name: 'Joe Reed', born: 1880, father: '[[Tom]]', mother: '[[Ann]]' },
		Sam: { name: 'Sam Reed', born: 1878, father: '[[Tom]]', mother: '[[Ann]]' },
		// Not in Tom's children list: found from the child's own note.
		Lee: { name: 'Lee Reed', born: 1890, father: '[[Tom]]', mother: '[[Eve]]' },
	};

	it('lists parents with labels', () => {
		expect(index(vault).family('Joe').parents).toMatchObject([
			{ label: 'Father', text: 'Tom Reed', lifespan: '(b. 1850)' },
			{ label: 'Mother', text: 'Ann Hill', lifespan: '' },
		]);
	});
	it('sorts children by birth and finds unlisted ones', () => {
		expect(names(index(vault).family('Tom').children)).toEqual(['Sam Reed', 'Joe Reed', 'Lee Reed']);
	});
	it('marks half-siblings', () => {
		expect(index(vault).family('Joe').siblings).toMatchObject([
			{ text: 'Sam Reed', label: '' },
			{ text: 'Lee Reed', label: 'Half-sibling' },
		]);
	});
	it('finds a spouse recorded only on the other side', () => {
		expect(names(index(vault).family('Eve').spouses)).toEqual(['Tom Reed']);
	});
	it('lists a repeated spouse once', () => {
		const family = index({ A: { spouse: '[[B]]', spouse1: '[[B|Bee]]', spouse2: '[[B]]' }, B: {} }).family('A');
		expect(family.spouses).toHaveLength(1);
	});
	it('keeps relatives without a note as plain text', () => {
		expect(index({ A: { father: '[[Lost|Lost Man]]' } }).family('A').parents).toMatchObject([{ path: null, text: 'Lost Man' }]);
	});
	it('is empty for an unknown note', () => expect(index({}).family('X').parents).toEqual([]));
});

describe('timeline', () => {
	it('takes marriage details from the spouse and orders events', () => {
		const vault = {
			Tom: { born: '1850-02-01', birth_place: '[[Oakford]]', died: 'ABT 1901', spouse: '[[Ann]]' },
			Ann: { name: 'Ann Hill', spouse: '[[Tom]]', spouse_marriage_date: '1875-05-01' },
			Oakford: {},
			Move: { event_type: 'residence', title: 'Moved to town', date: 1890, persons: ['[[Tom]]'] },
			Birth: { event_type: 'birth', title: 'Birth of Tom', date: 1850, persons: ['[[Tom]]'] },
		};
		const rows = index(vault).timeline('Tom').map((e) => [e.year, e.title, e.link?.text, e.place?.text, e.age]);
		expect(rows).toEqual([
			['1850', 'Born', undefined, 'Oakford', ''],
			['1875', 'Married', 'Ann Hill', undefined, '25'],
			['1890', '', 'Moved to town', undefined, 'c. 40'],
			['c. 1901', 'Died', undefined, undefined, 'c. 51'],
		]);
	});
	it('includes the death of a spouse who died first', () => {
		const vault = { A: { died: 1880, spouse: '[[B]]' }, B: { died: 1870 } };
		expect(index(vault).timeline('A').map((e) => `${e.year} ${e.title}`)).toEqual(['1870 Death of', '1880 Died']);
		expect(index(vault).timeline('B').map((e) => `${e.year} ${e.title}`)).toEqual(['1870 Died']);
	});
	it('keeps a second marriage that only an event note records', () => {
		const event = (date: number) => ({ event_type: 'marriage', title: `Marriage ${date}`, date, persons: ['[[A]]'] });
		const rows = index({ A: { spouse: '[[B]]', spouse_marriage_date: 1880 }, B: {}, M1: event(1880), M2: event(1890) }).timeline('A');
		expect(rows.map((e) => e.link?.text)).toEqual(['B', 'Marriage 1890']);
	});
	it('does not guess which of several spouses one date belongs to', () => {
		const rows = index({ A: { spouse: ['[[B]]', '[[C]]'], spouse_marriage_date: 1880 }, B: {}, C: {} }).timeline('A');
		expect(rows).toEqual([]);
	});
});
