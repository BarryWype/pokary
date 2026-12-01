# Pocket Mercenaries: TODO

Ideas and passes to come back to. Not scheduled. Each item gets its own design doc in `doc/design/` when it's picked up.

## Design and systems

### Dungeon rotation and regional resources

*(Clovis, 2026-12-01. Moved here from `doc/design/new-dungeons.md` §7.)*

**The idea**
- Some dungeons give **special resources** that only they drop, and building or renovating some buildings **requires** them, so the player has to rotate between dungeons.
- Enough dungeons to rotate: about **3 hard and 8 normal**, with **1 hard and 2 normal open at a time**.
- Each dungeon has its own resources, **with some overlap**, so there aren't 11 different resources to manage.

**Assessment**
- 3 open dungeons (1 hard, 2 normal) is a good size: enough choice to plan around, small enough to read at a glance.
- Overlapping resources is the right call. Aim for **4 or 5 resources**, each from 2 or 3 dungeons (for example ore, bone, timber, cloth, arcane dust), with the hard dungeons giving a rare one.
- **Content cost:** 11 dungeons is a lot of maps, enemies, bosses and art. Ship 5 or 6 first (2 hard, 4 normal), with only the rotation logic built for more.
- **Getting stuck:** if the one resource the player needs isn't on offer, rotation feels like waiting. Make sure at least one open dungeon always gives every common resource, or let the player reroll the choice for gold.
- **Rotation timing:** tie it to explored rooms, like the shop's restock. Something around 30 rooms would fit.
- **Monster parts:** they already overlap with this. Either make them the resources, or keep them separate as crafting materials, so players don't get two half-systems.

**Links**
- Iron ore (`new-dungeons.md` §2.8) is the first of these resources. The cemetery's would likely be bone.
- The early-game draft (`doc/design/early-game-progression.md` §7) adds provisions and timber from the always-open Act I places, which keeps the common resources out of the rotation.

### Odda's meals before a run

Odda cooks one dish for the next run, paid in **provisions**: for example more max HP, or a little healing after each fight. The Cook class could make it better later. Builds on the hot meals of `doc/design/early-game-progression.md` §3.1b.

### Hero levelling

Heroes level up with a **skill tree**, **passives**, **stats**, and so on.

### Equipment

A **serious pass on the equipment**. (The parked "item stats that fit classes naturally" proposal, with weight, knacks and Luck, is a starting point.)

### Consumables

A **serious pass on the consumables**.

### Hero skills

**Review the heroes' skills.** A few were imported from Pocket Quartermaster as they were and don't work well in Pocket Mercenaries.

### Setting, story and context

Work on **a setting, a story and a context** for the game. The first draft of the opening is in `doc/design/early-game-progression.md`.

## Look and feel

### The map

**Rework the map's look and feel.** Today it's mostly squares, without much soul.

### The interface

**Another pass on the interface.**
