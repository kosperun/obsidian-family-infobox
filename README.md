# Family Infobox

A genealogy plugin for people who keep their family tree in Obsidian, with one note per person. It shows that person's family relationships and life events in a box inside their note, much like the infobox beside a Wikipedia article. The facts come from the note's own properties.

![A person note with a timeline box and a family box](images/screenshot.png)

It only reads. The plugin contains no code that changes your notes. Edit the properties yourself, and the boxes update. It doesn't draw tree charts, import GEDCOM files or edit relatives for you.

To find relatives, it looks through the properties of all notes in your vault. Everything stays on your device: the plugin makes no network requests.

## Getting started

You need one note per person, in any folder. Paste this into a note, change the names, and link to the notes of the relatives:

````markdown
---
born: 1850-03-12
died: 1901
father: "[[George Reed]]"
mother: "[[Mary Reed]]"
spouse: "[[Ann Hill]]"
---

```family-relationships
```

```family-timeline
```
````

You don't have to fill in both sides. If Joe's note names Tom as his father, Joe appears in Tom's box too. To avoid pasting the blocks each time, put them in a template for the core Templates plugin.

## Why I made it

I kept my family tree in Obsidian with the Charted Roots plugin, and it kept damaging my notes. It rewrote them silently, in the background, and I didn't notice until later. Twice in one week, spouse links disappeared from about 17 of my notes. I traced it to the plugin's relationship sync, which was on by default on my phone.

All I really used was the box listing a person's relatives, and showing that box doesn't require changing a single note. So I made a plugin that shows it and never writes to your notes.

This is my own experience, from December 2026. Charted Roots does far more than this plugin, and yours may behave differently. Whichever plugin you use, keep your vault in git or backed up, so you can see what changed.

## Relationships

````
```family-relationships
```
````

Lists parents, spouses, children and siblings as links, with their years. It also fills in what only the other person's note records: a child whose note names this person as father or mother is listed even if this note doesn't mention them. Brothers and sisters are worked out from the parents, and half-siblings are marked.

Options, one per line inside the block:

- `include: parents, children`: show only these sections (`parents`, `spouses`, `children`, `siblings`)
- `title: My family`: replace the heading

## Timeline

````
```family-timeline
```
````

Lists birth, marriages, deaths of spouses, death and burial in order, with the person's age. Add `sort: reverse` for newest first, or `title:` to change the heading.

If you keep separate event notes, they are included too. An event note has `event_type`, `title`, `date`, `place`, and `persons` (a list of links).

## Media

````
```family-media
```
````

Shows the images linked in the note's `media` property. Shows nothing if there are none.

## Properties

All of them are optional.

```yaml
name: Tom Reed
born: 1850-03-12
died: ABT 1901
birth_place: "[[Oakford]]"
death_place: Milltown
burial_place: "[[Milltown Cemetery]]"
burial_date: 1901-04-02
father: "[[George Reed]]"
mother: "[[Mary Reed]]"
children:
  - "[[Joe Reed]]"
spouse: "[[Ann Hill]]"
spouse_marriage_date: 1875-05-01
spouse_marriage_location: "[[Oakford]]"
```

For several marriages use `spouse1`, `spouse2` and so on, each with its own `spouse1_marriage_date` and `spouse1_marriage_location`. `parents` works as a list when father and mother don't fit.

Dates can be `1850`, `1850-03`, `1850-03-12` or `12 MAR 1850`, with `ABT`, `EST`, `BEF` or `AFT` in front, or `BET 1850 AND 1855`.

## Coming from Charted Roots

This plugin works on its own. If your notes were made with Charted Roots, the property names match, so your notes work as they are. To keep the blocks you already have (`charted-roots-relationships`, `charted-roots-timeline`, `charted-roots-media`), turn off the Charted Roots plugin, then turn on "Show Charted Roots blocks" in this plugin's settings. Not every option of those blocks is supported.

This plugin is independent and is not affiliated with Charted Roots. It has no charts, maps, GEDCOM import or note editing; use Charted Roots if you need those.

## Install manually

```
npm install
npm run build
```

Copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/family-infobox/`, then enable the plugin in Obsidian's settings.

## Tests

```
npm test
```
