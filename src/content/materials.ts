import type { ImageSourcePropType } from 'react-native';

// Materials banked from runs (iron ore from the Collapsed Mine, provisions
// and timber from the Hunting Woods, stone from the Ravine) and spent at the
// inn, the workshop or the shop's upgrades. Only ore sells at the store.

export type MaterialId = 'ore' | 'provisions' | 'timber' | 'stone';

export type MaterialDef = { name: string; emoji: string; icon?: ImageSourcePropType; /** Gold per piece at the store; materials without one don't sell. */ sellPrice?: number };

export const materials: Record<MaterialId, MaterialDef> = {
  ore: { name: 'Iron ore', emoji: '🪨', icon: require('../../assets/icons/materials/iron-ore.png'), sellPrice: 4 },
  provisions: { name: 'Provisions', emoji: '🍖', icon: require('../../assets/icons/materials/provisions.png') },
  timber: { name: 'Timber', emoji: '🪵', icon: require('../../assets/icons/materials/timber.png') },
  stone: { name: 'Stone', emoji: '🪨', icon: require('../../assets/icons/materials/stone.png') },
};

export const materialById = materials;
