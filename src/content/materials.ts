import type { ImageSourcePropType } from 'react-native';

// Materials banked from runs (the Collapsed Mine's iron ore). Their icon is
// filled in with the art stage; until then they show their emoji.

export type MaterialDef = { name: string; emoji: string; icon?: ImageSourcePropType; sellPrice: number };

export const materials: Record<string, MaterialDef> = {
  ore: { name: 'Iron ore', emoji: '🪨', sellPrice: 4 },
};

export const materialById = materials;
