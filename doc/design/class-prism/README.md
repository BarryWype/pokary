# Class prism

A design tool for the hero classes: each class is a pin on four triangles, every triangle summing to 10.

- **Role**: offence / defence / support.
- **Offence**: Power / Magic / Finesse (Speed and Crit).
- **Defence**: Armour / Resistance / Evasion.
- **Support**: Heal / Buff / Hinder.

`classes.csv` is the source of truth: one row per class, with its tier (`base`, `evo1`, `evo2`), the class it evolves from (`parent`), its family tag, the twelve pin values, a `reviewed` flag and notes. `class-prism.html` is a self-contained page that reads the CSV (embedded, or pasted or loaded), edits it, and writes it back.

## Use

Open `class-prism.html` in a browser (no server needed). It starts on the CSV embedded in the page. To work on the current file, load `classes.csv` with the file picker or paste it and press "Apply pasted CSV". When done, press "Copy CSV" and paste it over `classes.csv`. Edits are also kept in the browser between visits.

- Pick a class with the dropdown, Prev / Next or the arrow keys; `#id` in the address opens one class.
- The main triangle shows this class, its evolution line, or all classes with the empty areas shaded and the three biggest gaps numbered.
- Create classes with "+ New class", "Duplicate" or "Create a class here" on a gap.
- The stat bars show the level 1 stats a draft formula gives (constants under "Stat formula"), next to today's values from `src/content/heroes.ts`.

Nothing in the game reads the CSV yet. The plan is to generate the class data from it, the way `specials.csv` feeds `specials.data.ts`. Design context: `hero-progression.md` and `class-pyramid.md` in the project's shared design files.
