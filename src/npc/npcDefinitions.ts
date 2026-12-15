export type NpcRole =
  | 'merchant'
  | 'blacksmith'
  | 'alchemist'
  | 'instructor'
  | 'warehouse'
  | 'quest_master'
  | 'priest_master';

export interface NpcDefinition {
  id: string;
  name: string;
  title: string;
  role: NpcRole;
  position: { x: number; z: number };
  facingAngle: number;
  robeColor: number;
  accentColor: number;
  greeting: string;
  shopItemIds?: string[];
}

export const WORLD_NPCS: NpcDefinition[] = [
  {
    id: 'quest_master',
    name: 'Comandante Alistair',
    title: 'Capitán de la Guardia · Misiones',
    role: 'quest_master',
    position: { x: -5.5, z: -4.5 },
    facingAngle: 0.65,
    robeColor: 0x1e3a5f,
    accentColor: 0xf59e0b,
    greeting:
      'Saludos, héroe. Los caminos al sur hierven de goblins, orcos, golems y un dragón ancestral. Acepta un encargo y defiende Valdris.',
  },
  {
    id: 'blacksmith',
    name: 'Herrero Borin',
    title: 'Maestro de la Forja',
    role: 'blacksmith',
    position: { x: 12.5, z: -6.0 },
    facingAngle: -1.15,
    robeColor: 0x451a03,
    accentColor: 0xf97316,
    greeting:
      'El acero frío no vence a la oscuridad. Tráeme oro y Cristales de Forja y templaré tu equipo hasta brillar.',
    shopItemIds: [
      'iron_greatsword',
      'runic_claymore',
      'valdris_plate',
      'aether_plate',
      'crowned_helm',
      'strider_greaves',
      'forge_crystal',
    ],
  },
  {
    id: 'merchant',
    name: 'Mercader Lyra',
    title: 'Comerciante General',
    role: 'merchant',
    position: { x: -12.5, z: -7.5 },
    facingAngle: 1.05,
    robeColor: 0x14532d,
    accentColor: 0xd4a650,
    greeting:
      'Bienvenido a mi puesto. Compro colmillos, reliquias y ofrezco equipo, capas y alas dignas de un héroe.',
    shopItemIds: [
      'crimson_cape',
      'aether_wings',
      'warhorse_seal',
      'aether_fairy_pet',
      'warlord_gauntlets',
      'steel_helm',
      'iron_greaves',
    ],
  },
  {
    id: 'alchemist',
    name: 'Alquimista Isolde',
    title: 'Maestra de Elixires',
    role: 'alchemist',
    position: { x: -11.5, z: 5.5 },
    facingAngle: 1.35,
    robeColor: 0x3b0764,
    accentColor: 0x38bdf8,
    greeting:
      'Nunca salgas a la Pradera sin pociones de vida y maná. Mis destilados te mantendrán en pie en las peores batallas.',
    shopItemIds: ['hp_potion_small', 'hp_potion_major', 'mp_potion_small'],
  },
  {
    id: 'warehouse',
    name: 'Guardián Thoren',
    title: 'Guardián del Almacén',
    role: 'warehouse',
    position: { x: 11.5, z: 5.5 },
    facingAngle: -1.35,
    robeColor: 0x334155,
    accentColor: 0xcbd5e1,
    greeting:
      'Tu bóveda personal en Valdris está sellada con runas. Deposita aquí tus tesoros y materiales valiosos.',
  },
  {
    id: 'instructor',
    name: 'Sir Kaelen',
    title: 'Instructor de Combate',
    role: 'instructor',
    position: { x: 4.5, z: 10.5 },
    facingAngle: -2.4,
    robeColor: 0x7f1d1d,
    accentColor: 0xfbbf24,
    greeting:
      'Recuerda las reglas del acero: selecciona tu objetivo, controla la distancia y encadena tus cuatro habilidades de clase.',
  },
  {
    id: 'priest_master',
    name: 'Sacerdotisa Seraphina',
    title: 'Maestra de Habilidades y Bendiciones',
    role: 'priest_master',
    position: { x: 5.5, z: -4.5 },
    facingAngle: -0.65,
    robeColor: 0xe2e8f0,
    accentColor: 0xfbbf24,
    greeting:
      'Que la luz de Valdris fortalezca tu espíritu. Puedes cambiar entre las diez sendas y entrenar tus habilidades en cualquier momento.',
  },
];
