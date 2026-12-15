import { RegionId } from '../maps/mapDefinitions';

export type QuestObjectiveType = 'kill' | 'collect' | 'talk' | 'discover';

export interface QuestDefinition {
  id: string;
  regionId: RegionId;
  title: string;
  giverNpcId: string;
  description: string;
  objectiveType: QuestObjectiveType;
  targetId: string; // monsterType | itemId | npcId | regionId
  targetLabel: string;
  requiredCount: number;
  rewardExp: number;
  rewardGold: number;
  rewardItemId?: string;
}

export type QuestStatus = 'available' | 'active' | 'ready' | 'completed';

export interface QuestProgressState {
  questId: string;
  status: QuestStatus;
  progress: number;
}

export const INITIAL_QUESTS: QuestDefinition[] = [
  {
    id: 'quest_blacksmith_audience',
    regionId: 'valdris_city',
    title: 'Audiencia en la Forja',
    giverNpcId: 'quest_master',
    description:
      'Preséntate ante el Herrero Borin en el sector este de la Ciudadela de Valdris para conocer el templado de armas.',
    objectiveType: 'talk',
    targetId: 'blacksmith',
    targetLabel: 'Hablar con el Herrero Borin',
    requiredCount: 1,
    rewardExp: 55,
    rewardGold: 75,
    rewardItemId: 'forge_crystal',
  },
  {
    id: 'quest_prairie_hunt',
    regionId: 'whispering_forest',
    title: 'Cacería en el Bosque de los Susurros',
    giverNpcId: 'quest_master',
    description:
      'Cruza la puerta sur hacia el Bosque de los Susurros y elimina 4 enemigos que acechan los senderos y el río.',
    objectiveType: 'kill',
    targetId: 'any_monster',
    targetLabel: 'Derrotar monstruos en el Bosque',
    requiredCount: 4,
    rewardExp: 140,
    rewardGold: 160,
    rewardItemId: 'warlord_gauntlets',
  },
  {
    id: 'quest_aether_herbs',
    regionId: 'whispering_forest',
    title: 'Esencias del Bosque',
    giverNpcId: 'quest_master',
    description:
      'Recolecta 3 Flores de Aether luminosas que brotan cerca del río y las ruinas del Bosque de los Susurros.',
    objectiveType: 'collect',
    targetId: 'aether_herb',
    targetLabel: 'Recolectar Flores de Aether',
    requiredCount: 3,
    rewardExp: 120,
    rewardGold: 130,
    rewardItemId: 'hp_potion_major',
  },
  {
    id: 'quest_iron_mountains_ore',
    regionId: 'iron_mountains',
    title: 'Fiebre de Hierro Estelar',
    giverNpcId: 'blacksmith',
    description:
      'Explora las Montañas de Hierro al este de Valdris y recolecta 2 Menas de Hierro Estelar en las minas.',
    objectiveType: 'collect',
    targetId: 'iron_ore_vein',
    targetLabel: 'Recolectar Menas en Montañas de Hierro',
    requiredCount: 2,
    rewardExp: 240,
    rewardGold: 260,
    rewardItemId: 'forge_crystal',
  },
  {
    id: 'quest_ashen_desert_relics',
    regionId: 'ashen_desert',
    title: 'Reliquias del Sol Ceniza',
    giverNpcId: 'merchant',
    description:
      'Atraviesa el paso oeste hacia el Desierto de las Cenizas y recupera 2 piezas de Ámbar de Ceniza cerca del Oasis y el Templo.',
    objectiveType: 'collect',
    targetId: 'sun_amber_relic',
    targetLabel: 'Recolectar Ámbar en el Desierto',
    requiredCount: 2,
    rewardExp: 250,
    rewardGold: 290,
    rewardItemId: 'strider_greaves',
  },
  {
    id: 'quest_catacomb_lord',
    regionId: 'forgotten_catacombs',
    title: 'El Señor de las Catacumbas',
    giverNpcId: 'priest_master',
    description:
      'Desciende a las Catacumbas Olvidadas al suroeste del Bosque y derrota al Señor de las Catacumbas en su cámara del trono.',
    objectiveType: 'kill',
    targetId: 'catacomb_lord',
    targetLabel: 'Derrotar al Señor de las Catacumbas',
    requiredCount: 1,
    rewardExp: 480,
    rewardGold: 520,
    rewardItemId: 'aether_plate',
  },
  {
    id: 'quest_abyssal_purge',
    regionId: 'abyssal_lands',
    title: 'Purga de las Tierras del Abismo',
    giverNpcId: 'quest_master',
    description:
      'Adéntrate en las Tierras del Abismo al sureste y derrota a 2 Demonios o al Señor Abisal Malakor.',
    objectiveType: 'kill',
    targetId: 'demon',
    targetLabel: 'Derrotar Demonios en el Abismo',
    requiredCount: 2,
    rewardExp: 540,
    rewardGold: 620,
    rewardItemId: 'sovereign_blade',
  },
];
