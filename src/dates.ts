/** Reads the date styles genealogists write: 1850-03-12, 1850, ABT 1850, BET 1850 AND 1855, 12 MAR 1850. */

type Qualifier = '' | 'about' | 'before' | 'after';

export interface LifeDate {
	year: number;
	month?: number;
	day?: number;
	/** Last year of a range. */
	endYear?: number;
	qualifier: Qualifier;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function parseDate(value: unknown): LifeDate | null {
	if (typeof value !== 'string' && typeof value !== 'number') return null;
	const text = String(value).trim().toUpperCase();
	const years = [...text.matchAll(/(?:^|[^\d])(\d{4})(?!\d)/g)].map((m) => Number(m[1]));
	const year = years[0];
	if (year === undefined) return null;

	let qualifier: Qualifier = '';
	if (/^(ABT|ABOUT|EST|CAL|CIRCA|CA|C|~)(?![A-Z])/.test(text)) qualifier = 'about';
	else if (/^(BEF|BEFORE|<)(?![A-Z])/.test(text)) qualifier = 'before';
	else if (/^(AFT|AFTER|>)(?![A-Z])/.test(text)) qualifier = 'after';

	const date: LifeDate = { year, qualifier };
	const last = years[years.length - 1];
	if (last !== undefined && last > year) {
		date.endYear = last;
		return date;
	}
	if (years.length > 1) return date;

	const iso = /\d{4}-(\d{1,2})(?:-(\d{1,2}))?/.exec(text);
	const gedcom = /(?:(\d{1,2})\s+)?([A-Z]{3})[A-Z]*\.?\s+\d{4}/.exec(text);
	if (iso) {
		setMonth(date, Number(iso[1]), iso[2]);
	} else if (gedcom) {
		setMonth(date, MONTHS.indexOf(gedcom[2] ?? '') + 1, gedcom[1]);
	}
	return date;
}

function setMonth(date: LifeDate, month: number, day: string | undefined): void {
	if (month < 1 || month > 12) return;
	date.month = month;
	const d = Number(day ?? 0);
	if (d >= 1 && d <= 31) date.day = d;
}

const PREFIX: Record<Qualifier, string> = { '': '', about: 'c. ', before: 'bef. ', after: 'aft. ' };

export function formatYear(date: LifeDate): string {
	return PREFIX[date.qualifier] + String(date.year) + (date.endYear ? `–${date.endYear}` : '');
}

/** "(1850–1901)", "(b. 1850)", "(d. 1901)" or "" when neither date is known. */
export function formatLifespan(born: LifeDate | null, died: LifeDate | null): string {
	if (born && died) return `(${formatYear(born)} – ${formatYear(died)})`.replace(/^\((\d{4}) – (\d{4})\)$/, '($1–$2)');
	if (born) return `(b. ${formatYear(born)})`;
	if (died) return `(d. ${formatYear(died)})`;
	return '';
}

export function compareDates(a: LifeDate, b: LifeDate): number {
	return a.year - b.year || (a.month ?? 0) - (b.month ?? 0) || (a.day ?? 0) - (b.day ?? 0);
}

/** Age in full years. "c. 30" when either date is not known to the day; "" when it cannot be told. */
export function formatAge(born: LifeDate | null, at: LifeDate | null): string {
	if (!born || !at) return '';
	const open = (d: LifeDate) => d.qualifier === 'before' || d.qualifier === 'after' || d.endYear !== undefined;
	if (open(born) || open(at)) return '';
	let age = at.year - born.year;
	const exact = isExact(born) && isExact(at);
	if (exact && ((at.month ?? 0) - (born.month ?? 0) || (at.day ?? 0) - (born.day ?? 0)) < 0) age--;
	if (age < 0) return '';
	return exact ? String(age) : `c. ${age}`;
}

function isExact(d: LifeDate): boolean {
	return d.qualifier === '' && d.month !== undefined && d.day !== undefined;
}
