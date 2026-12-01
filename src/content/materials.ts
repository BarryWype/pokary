import type { ImageSourcePropType } from 'react-native';

// Materials banked from runs (the Collapsed Mine's iron ore), sold at the store.

export type MaterialDef = { name: string; emoji: string; icon?: ImageSourcePropType; sellPrice: number };

export const materials: Record<string, MaterialDef> = {
  ore: { name: 'Iron ore', emoji: '🪨', icon: require('../../assets/icons/materials/iron-ore.png'), sellPrice: 4 },
};

export const materialById = materials;
