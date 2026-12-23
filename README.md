# Kinship Blocks

An Obsidian plugin that shows a person's family and life events inside their note, using the note's own properties.

It only reads. The plugin contains no code that changes your notes, so it cannot rewrite links, reorder properties or "sync" anything behind your back. Edit the properties yourself, and the blocks update.

## Relationships

````
```kinship-relationships
```
````

Lists parents, spouses, children and siblings as links, with their years. It also fills in what only the other person's note records: a child whose note names this person as father or mother is listed even if this note doesn't mention them. Brothers and sisters are worked out from the parents, and half-siblings are marked.

Options, one per line inside the block:

- `include: parents, children`: show only these sections (`parents`, `spouses`, `children`, `siblings`)
- `title: My family`: replace the heading

## Timeline

````
```kinship-timeline
```
````

Lists birth, marriages, deaths of spouses, death and burial in order, with the person's age. Add `sort: reverse` for newest first, or `title:` to change the heading.

If you keep separate event notes, they are included too. An event note has `event_type`, `title`, `date`, `place`, and `persons` (a list of links).

## Media

````
```kinship-media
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

The property names match, so your notes work as they are. To keep the blocks you already have (`charted-roots-relationships`, `charted-roots-timeline`, `charted-roots-media`), turn off the Charted Roots plugin, then turn on "Show Charted Roots blocks" in this plugin's settings. Not every option of those blocks is supported.

This plugin is independent and is not affiliated with Charted Roots. It has no charts, maps, GEDCOM import or note editing; use Charted Roots if you need those.

## Install manually

```
npm install
npm run build
```

Copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/kinship-blocks/`, then enable the plugin in Obsidian's settings.

## Tests

```
npm test
```
