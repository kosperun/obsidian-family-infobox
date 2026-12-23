import { describe, expect, it } from 'vitest';
import { formatAge, formatLifespan, formatYear, parseDate } from './dates';

const year = (value: unknown) => {
	const date = parseDate(value);
	return date ? formatYear(date) : null;
};

describe('parseDate', () => {
	it.each([
		['1850-03-12', '1850'],
		[1850, '1850'],
		['1850-03', '1850'],
		['ABT 1850', 'c. 1850'],
		['c.1850', 'c. 1850'],
		['EST 1850-03', 'c. 1850'],
		['BEF 1850-03-12', 'bef. 1850'],
		['AFT 1850', 'aft. 1850'],
		['BET 1850 AND 1855', '1850–1855'],
		['BET JAN 1888 AND DEC 1888', '1888'],
	])('%s', (input, expected) => expect(year(input)).toBe(expected));

	it.each(['', '   ', null, undefined, 'unknown', '12345', {}])('ignores %s', (input) => expect(parseDate(input)).toBeNull());

	it('reads GEDCOM day and month', () => expect(parseDate('12 MAR 1850')).toMatchObject({ year: 1850, month: 3, day: 12 }));
	it('drops impossible months', () => expect(parseDate('1850-13-40')).toEqual({ year: 1850, qualifier: '' }));
});

describe('formatting', () => {
	it('lifespans', () => {
		expect(formatLifespan(parseDate(1850), parseDate(1901))).toBe('(1850–1901)');
		expect(formatLifespan(parseDate('ABT 1850'), parseDate(1901))).toBe('(c. 1850 – 1901)');
		expect(formatLifespan(parseDate(1850), null)).toBe('(b. 1850)');
		expect(formatLifespan(null, parseDate(1901))).toBe('(d. 1901)');
		expect(formatLifespan(null, null)).toBe('');
	});
	it('ages', () => {
		const age = (a: string, b: string) => formatAge(parseDate(a), parseDate(b));
		expect(age('1850-03-12', '1880-03-11')).toBe('29');
		expect(age('1850-03-12', '1880-03-12')).toBe('30');
		expect(age('1850-03-12', '1850-03-20')).toBe('0');
		expect(age('1850', '1880-01-01')).toBe('c. 30');
		expect(age('BEF 1850', '1880-01-01')).toBe('');
		expect(age('1880', '1850')).toBe('');
	});
});
