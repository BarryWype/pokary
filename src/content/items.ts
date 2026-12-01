import type { GearDef, ItemDef } from '@/game/types';

import { gearItemStats } from '@/game/equipment/budget';

import { GEAR_SLOTS, gearId, gearNames, gearProfiles } from './equipment';

/** Healing potions' share of max HP. */
export const potionHeal = { minor: 0.3, standard: 0.5, greater: 0.7 };
const elixirs = { power: 1.15, magic: 1.15, armour: 1.2, resistance: 1.2, quicksilverSpeed: 2, firebombDamage: 4, smokeBombRetreat: 0.25, reviveHp: 0.3, viperCrit: 10 };

export const MATERIAL_TIERS = [
  { id: 'wood', name: 'Wooden' },
  { id: 'stone', name: 'Stone' },
  { id: 'copper', name: 'Copper' },
  { id: 'iron', name: 'Iron' },
  { id: 'steel', name: 'Steel' },
];

/** Each gear type's icon, one per material tier. */
const GEAR_ICONS: Partial<Record<keyof typeof gearProfiles, GearDef['icon'][]>> = {
  sword: [
    require('../../assets/icons/rpg/sword-worn-shortsword.png'),
    require('../../assets/icons/rpg/sword-shortsword.png'),
    require('../../assets/icons/rpg/sword-leaf-blade.png'),
    require('../../assets/icons/rpg/sword-knight-longsword.png'),
    require('../../assets/icons/rpg/sword-steel-broadsword.png'),
  ],
  axe: [
    require('../../assets/icons/rpg/axe-iron-hatchet.png'),
    require('../../assets/icons/rpg/axe-curved-hook.png'),
    require('../../assets/icons/rpg/axe-crescent-moon.png'),
    require('../../assets/icons/rpg/axe-double-battleaxe.png'),
    require('../../assets/icons/rpg/axe-steel-labrys.png'),
  ],
  mace: [
    require('../../assets/icons/rpg/club-wooden.png'),
    require('../../assets/icons/rpg/club-stone.png'),
    require('../../assets/icons/rpg/mace-flanged.png'),
    require('../../assets/icons/rpg/mace-iron-ball.png'),
    require('../../assets/icons/rpg/mace-spiked-steel-cudgel.png'),
  ],
  dagger: [
    require('../../assets/icons/rpg/dagger-rusty-knife.png'),
    require('../../assets/icons/rpg/dagger-hooked-knife.png'),
    require('../../assets/icons/rpg/dagger-emerald-blade.png'),
    require('../../assets/icons/rpg/dagger-curved-knife.png'),
    require('../../assets/icons/rpg/dagger-steel-dirk.png'),
  ],
  bow: [
    require('../../assets/icons/rpg/bow-short-wooden.png'),
    require('../../assets/icons/rpg/bow-gnarled.png'),
    require('../../assets/icons/rpg/bow-recurve-wooden.png'),
    require('../../assets/icons/rpg/bow-long-wooden.png'),
    require('../../assets/icons/rpg/bow-steel-longbow.png'),
  ],
  spear: [
    require('../../assets/icons/rpg/spear-thorned.png'),
    require('../../assets/icons/rpg/spear-serrated.png'),
    require('../../assets/icons/rpg/spear-winged.png'),
    require('../../assets/icons/rpg/spear-iron.png'),
    require('../../assets/icons/rpg/spear-steel-broadhead.png'),
  ],
  warhammer: [
    require('../../assets/icons/rpg/hammer-iron-mallet.png'),
    require('../../assets/icons/rpg/hammer-ridged-maul.png'),
    require('../../assets/icons/rpg/hammer-war-pick.png'),
    require('../../assets/icons/rpg/hammer-warhammer.png'),
    require('../../assets/icons/rpg/hammer-steel-maul.png'),
  ],
  wand: [
    require('../../assets/icons/magic/wand-leaf.png'),
    require('../../assets/icons/magic/wand-amethyst.png'),
    require('../../assets/icons/magic/wand-ruby.png'),
    require('../../assets/icons/magic/wand-sapphire.png'),
    require('../../assets/icons/magic/wand-violet.png'),
  ],
  staff: [
    require('../../assets/icons/magic/wand-frost.png'),
    require('../../assets/icons/magic/wand-fire.png'),
    require('../../assets/icons/magic/wand-ice.png'),
    require('../../assets/icons/magic/wand-blue-gold.png'),
    require('../../assets/icons/magic/wand-golden-crescent.png'),
  ],
  censer: [
    require('../../assets/icons/relics/incense-bowl.png'),
    require('../../assets/icons/relics/censer-iron-smoking.png'),
    require('../../assets/icons/relics/censer-iron-smoking.png'),
    require('../../assets/icons/relics/censer-gold-smoking.png'),
    require('../../assets/icons/relics/incense-burner-gold.png'),
  ],
  knuckles: [
    require('../../assets/icons/rpg/gloves-hand-wraps.png'),
    require('../../assets/icons/rpg/gloves-banded-leather.png'),
    require('../../assets/icons/rpg/dagger-bronze-knuckle.png'),
    require('../../assets/icons/rpg/gloves-iron-knuckle.png'),
    require('../../assets/icons/rpg/gloves-steel-gauntlets.png'),
  ],
  crossbow: [
    require('../../assets/icons/rpg/crossbow-pale-wooden.png'),
    require('../../assets/icons/rpg/crossbow-long-wooden.png'),
    require('../../assets/icons/rpg/crossbow-spiked-wooden.png'),
    require('../../assets/icons/rpg/crossbow-bone.png'),
    require('../../assets/icons/rpg/crossbow-silver.png'),
  ],
  throwing: [
    require('../../assets/icons/rpg/dual-serrated-knives.png'),
    require('../../assets/icons/rpg/dual-crescent-blades.png'),
    require('../../assets/icons/rpg/dual-iron-battleaxes.png'),
    require('../../assets/icons/rpg/dual-steel-spears.png'),
    require('../../assets/icons/rpg/dual-steel-axes.png'),
  ],
  totem: [
    require('../../assets/icons/relics/totem-green.png'),
    require('../../assets/icons/relics/totem-ox.png'),
    require('../../assets/icons/relics/totem-red.png'),
    require('../../assets/icons/relics/totem-feathered.png'),
    require('../../assets/icons/relics/totem-steel.png'),
  ],
  runestone: [
    require('../../assets/icons/rpg/rune-red-fehu.png'),
    require('../../assets/icons/rpg/rune-orange-serpent.png'),
    require('../../assets/icons/rpg/rune-green-double-cross.png'),
    require('../../assets/icons/rpg/rune-blue-othala.png'),
    require('../../assets/icons/rpg/rune-violet-uruz.png'),
  ],
  flasks: [
    require('../../assets/icons/rpg/bottle-empty-bulb.png'),
    require('../../assets/icons/rpg/potion-green-bulb.png'),
    require('../../assets/icons/rpg/potion-blue-bulb.png'),
    require('../../assets/icons/rpg/potion-orange-bulb.png'),
    require('../../assets/icons/rpg/potion-red-round.png'),
  ],
  plate: [
    require('../../assets/icons/rpg/armor-leather-iron-pauldrons.png'),
    require('../../assets/icons/rpg/armor-mossy-plate.png'),
    require('../../assets/icons/rpg/armor-golden-ruby.png'),
    require('../../assets/icons/rpg/armor-knight-plate.png'),
    require('../../assets/icons/rpg/armor-steel-plate.png'),
  ],
  mail: [
    require('../../assets/icons/rpg/armor-chainmail.png'),
    require('../../assets/icons/rpg/armor-silver-mantle.png'),
    require('../../assets/icons/rpg/armor-spiked-silver.png'),
    require('../../assets/icons/rpg/armor-steel-cuirass.png'),
    require('../../assets/icons/rpg/armor-blue-spiked.png'),
  ],
  leather: [
    require('../../assets/icons/rpg/armor-leather-vest.png'),
    require('../../assets/icons/rpg/armor-strapped-leather.png'),
    require('../../assets/icons/rpg/armor-studded-leather.png'),
    require('../../assets/icons/rpg/armor-dark-leather.png'),
    require('../../assets/icons/rpg/armor-red-caped-leather.png'),
  ],
  robes: [
    require('../../assets/icons/rpg/armor-red-tunic.png'),
    require('../../assets/icons/relics/armor-leather-tunic.png'),
    require('../../assets/icons/rpg/armor-emerald-violet.png'),
    require('../../assets/icons/rpg/armor-crystal-plate.png'),
    require('../../assets/icons/rpg/armor-skull-plate.png'),
  ],
  greatHelm: [
    require('../../assets/icons/rpg/helmet-bronze-nasal.png'),
    require('../../assets/icons/rpg/helmet-iron-spiked.png'),
    require('../../assets/icons/rpg/helmet-iron-crusader.png'),
    require('../../assets/icons/rpg/helmet-steel-bascinet.png'),
    require('../../assets/icons/rpg/helmet-knight-visor.png'),
  ],
  sallet: [
    require('../../assets/icons/rpg/helmet-plumed-bronze.png'),
    require('../../assets/icons/rpg/helmet-chainmail-coif.png'),
    require('../../assets/icons/rpg/helmet-steel-kettle.png'),
    require('../../assets/icons/rpg/helmet-steel-barbute.png'),
    require('../../assets/icons/rpg/helmet-sallet-gilded.png'),
  ],
  hood: [
    require('../../assets/icons/rpg/helmet-leather-cap.png'),
    require('../../assets/icons/rpg/helmet-hood-grey.png'),
    require('../../assets/icons/rpg/helmet-padded-leather.png'),
    require('../../assets/icons/rpg/helmet-hood-dark.png'),
    require('../../assets/icons/rpg/helmet-hood-red.png'),
  ],
  plagueMask: [
    require('../../assets/icons/relics/mask-white.png'),
    require('../../assets/icons/rpg/helmet-skull.png'),
    require('../../assets/icons/relics/mask-silver.png'),
    require('../../assets/icons/rpg/helmet-mask-iron.png'),
    require('../../assets/icons/rpg/helmet-golden-mask.png'),
  ],
  runeCirclet: [
    require('../../assets/icons/rpg/helmet-circlet-grey.png'),
    require('../../assets/icons/rpg/helmet-circlet-teal.png'),
    require('../../assets/icons/rpg/helmet-emerald-violet.png'),
    require('../../assets/icons/rpg/helmet-circlet-blue.png'),
    require('../../assets/icons/rpg/helmet-circlet-rose.png'),
  ],
  shield: [
    require('../../assets/icons/rpg/shield-round-wooden.png'),
    require('../../assets/icons/rpg/shield-studded-wooden.png'),
    require('../../assets/icons/rpg/shield-banded-kite.png'),
    require('../../assets/icons/rpg/shield-iron-heater.png'),
    require('../../assets/icons/rpg/shield-steel-kite.png'),
  ],
  buckler: [
    require('../../assets/icons/rpg/shield-wooden-buckler.png'),
    require('../../assets/icons/rpg/shield-oval-iron.png'),
    require('../../assets/icons/relics/shield-round-sun.png'),
    require('../../assets/icons/relics/shield-round-blue.png'),
    require('../../assets/icons/rpg/shield-spiked-steel.png'),
  ],
  offhandBlade: [
    require('../../assets/icons/rpg/dagger-feather-blade.png'),
    require('../../assets/icons/rpg/sword-spade-tip.png'),
    require('../../assets/icons/rpg/sword-crescent-blade.png'),
    require('../../assets/icons/rpg/sword-serrated-blade.png'),
    require('../../assets/icons/rpg/sword-gilded-sabre.png'),
  ],
  quiver: [
    require('../../assets/icons/rpg/crossbow-light-wooden.png'),
    require('../../assets/icons/rpg/crossbow-heavy-wooden.png'),
    require('../../assets/icons/rpg/crossbow-reinforced.png'),
    require('../../assets/icons/rpg/crossbow-steel.png'),
    require('../../assets/icons/rpg/crossbow-steel-heavy.png'),
  ],
  tome: [
    require('../../assets/icons/rpg/book-leather.png'),
    require('../../assets/icons/rpg/book-green.png'),
    require('../../assets/icons/rpg/book-blue-tome.png'),
    require('../../assets/icons/magic/book-purple.png'),
    require('../../assets/icons/rpg/book-dark-grimoire.png'),
  ],
  focus: [
    require('../../assets/icons/magic/orb-teal.png'),
    require('../../assets/icons/magic/orb-purple.png'),
    require('../../assets/icons/magic/orb-fire.png'),
    require('../../assets/icons/magic/orb-ice.png'),
    require('../../assets/icons/relics/orb-galaxy.png'),
  ],
};

/** One item per gear type and tier (160 pieces), stats from the budget maths. */
const gear: GearDef[] = (Object.keys(gearProfiles) as (keyof typeof gearProfiles)[]).flatMap((type) => {
  const profile = gearProfiles[type];
  return [1, 2, 3, 4, 5].map((tier): GearDef => ({
    id: gearId(type, tier),
    name: gearNames[type][tier - 1],
    emoji: profile.emoji,
    ...(GEAR_ICONS[type] ? { icon: GEAR_ICONS[type]![tier - 1] } : {}),
    slot: GEAR_SLOTS[type],
    gearType: type,
    stats: gearItemStats(profile, tier),
    tier,
    ...(profile.twoHanded ? { twoHanded: true } : {}),
    keywords: profile.keywords,
    ...(profile.heavy ? { heavy: true } : {}),
    ...(profile.concealed ? { concealed: true } : {}),
    ...(profile.damageStat ? { damageStat: profile.damageStat } : {}),
  }));
});

export const items: ItemDef[] = [
  // Consumables, one per hero's slot.
  { id: 'healingPotion', name: 'Minor healing potion', emoji: '🧪', icon: require('../../assets/icons/rpg/potion-red-vial.png'), description: 'Heals 30% of max HP.', slot: 'consumable', heal: potionHeal.minor, when: 'lowHp' },
  { id: 'standardHealingPotion', name: 'Healing potion', emoji: '🧪', icon: require('../../assets/icons/rpg/potion-red-flask.png'), description: 'Heals 50% of max HP.', slot: 'consumable', heal: potionHeal.standard, when: 'lowHp' },
  { id: 'greaterHealingPotion', name: 'Greater healing potion', emoji: '🧪', icon: require('../../assets/icons/rpg/potion-red-bulb.png'), description: 'Heals 70% of max HP.', slot: 'consumable', heal: potionHeal.greater, when: 'lowHp' },
  { id: 'strengthDraught', name: 'Strength draught', emoji: '💪', icon: require('../../assets/icons/alchemy/potion-cone-red.png'), description: '+15% Power for the rest of the fight.', slot: 'consumable', elixir: { kind: 'stat', stat: 'power', multiplier: elixirs.power } },
  { id: 'arcaneTonic', name: 'Arcane tonic', emoji: '🔮', icon: require('../../assets/icons/alchemy/potion-cone-violet.png'), description: '+15% Magic for the rest of the fight.', slot: 'consumable', elixir: { kind: 'stat', stat: 'magic', multiplier: elixirs.magic } },
  { id: 'ironskinBrew', name: 'Ironskin brew', emoji: '🛡️', icon: require('../../assets/icons/alchemy/potion-brown.png'), description: '+20% Armour for the rest of the fight.', slot: 'consumable', elixir: { kind: 'stat', stat: 'armour', multiplier: elixirs.armour } },
  { id: 'nullrootTincture', name: 'Nullroot tincture', emoji: '🌿', icon: require('../../assets/icons/alchemy/root-mandrake-dark.png'), description: '+20% Resistance for the rest of the fight.', slot: 'consumable', elixir: { kind: 'stat', stat: 'resistance', multiplier: elixirs.resistance } },
  { id: 'quicksilver', name: 'Quicksilver', emoji: '🌀', icon: require('../../assets/icons/magic/elixir-clear.png'), description: 'Acts 25% faster for the rest of the fight.', slot: 'consumable', elixir: { kind: 'speed', add: elixirs.quicksilverSpeed } },
  { id: 'firebomb', name: 'Firebomb', emoji: '💣', icon: require('../../assets/icons/relics/bomb-black.png'), description: 'Fire damage to every enemy.', slot: 'consumable', elixir: { kind: 'firebomb', damage: elixirs.firebombDamage } },
  { id: 'holyWater', name: 'Holy water', emoji: '💧', icon: require('../../assets/icons/rpg/potion-blue-bulb.png'), description: 'Consecrates the fight: the fallen stay down, and the undead are scalded.', slot: 'consumable', elixir: { kind: 'consecrate', damage: elixirs.firebombDamage } },
  { id: 'emberOil', name: 'Ember oil', emoji: '🔥', icon: require('../../assets/icons/alchemy/potion-round-red.png'), description: 'Infuses the weapon with fire for the rest of the fight.', slot: 'consumable', elixir: { kind: 'oil', element: 'fire' } },
  { id: 'tideOil', name: 'Tide oil', emoji: '💧', icon: require('../../assets/icons/alchemy/potion-round-blue.png'), description: 'Infuses the weapon with water for the rest of the fight.', slot: 'consumable', elixir: { kind: 'oil', element: 'water' } },
  { id: 'stormOil', name: 'Storm oil', emoji: '⚡', icon: require('../../assets/icons/alchemy/potion-round-yellow.png'), description: 'Infuses the weapon with lightning for the rest of the fight.', slot: 'consumable', elixir: { kind: 'oil', element: 'electric' } },
  { id: 'stoneOil', name: 'Stone oil', emoji: '🪨', icon: require('../../assets/icons/alchemy/potion-round-sand.png'), description: 'Infuses the weapon with stone for the rest of the fight.', slot: 'consumable', elixir: { kind: 'oil', element: 'stone' } },
  { id: 'thornOil', name: 'Thorn oil', emoji: '🌵', icon: require('../../assets/icons/alchemy/potion-round-green.png'), description: 'Infuses the weapon with thorns for the rest of the fight.', slot: 'consumable', elixir: { kind: 'oil', element: 'grass' } },
  { id: 'smokeBomb', name: 'Smoke bomb', emoji: '💨', icon: require('../../assets/icons/relics/bomb-iron.png'), description: 'Every enemy restarts its gauge from 0.', slot: 'consumable', elixir: { kind: 'smokeBomb', retreatBonus: elixirs.smokeBombRetreat } },
  { id: 'revivalDraught', name: 'Revival draught', emoji: '✨', icon: require('../../assets/icons/magic/elixir-golden-glow.png'), description: 'Gets a fallen ally back up at 30% HP.', slot: 'consumable', elixir: { kind: 'revive', hp: elixirs.reviveHp } },
  { id: 'viperOil', name: 'Viper oil', emoji: '🐍', icon: require('../../assets/icons/relics/flask-green-poison.png'), description: `+${elixirs.viperCrit}% critical hit chance for the rest of the fight.`, slot: 'consumable', elixir: { kind: 'crit', add: elixirs.viperCrit } },

  ...gear,
];
