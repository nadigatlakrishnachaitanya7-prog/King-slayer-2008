import { MissionDefinition } from '../types/game';

export const MISSION_CATALOG: MissionDefinition[] = [
  {
    id: 'helios-sprint',
    title: 'Helios Avenue Circuit',
    district: 'Helios Downtown',
    type: 'race',
    summary: 'Tear through five high-speed street gates across Helios Downtown and the Solara Waterfront before the clock runs out.',
    rewardCredits: 950,
    rewardXp: 320,
    timeLimitSec: 75,
    checkpoints: [
      { x: 0, y: 0.5, z: -60, radius: 11, label: 'Gate 1: Central Spire' },
      { x: 60, y: 0.5, z: -120, radius: 11, label: 'Gate 2: North Boulevard' },
      { x: 120, y: 0.5, z: -60, radius: 11, label: 'Gate 3: Solara Promenade' },
      { x: 120, y: 0.5, z: 60, radius: 11, label: 'Gate 4: Bay Overlook' },
      { x: 0, y: 0.5, z: 0, radius: 12, label: 'Finish: Helios Hub' },
    ],
  },
  {
    id: 'spire-heist',
    title: 'Neon Spire Data Breach',
    district: 'Neon Spire District',
    type: 'heist',
    summary: 'Infiltrate three encrypted relay nodes in the Neon Spire District. Watch for patrolling security drones and NCPD response.',
    rewardCredits: 1350,
    rewardXp: 450,
    checkpoints: [
      { x: -60, y: 0.5, z: -60, radius: 8, label: 'Relay Alpha' },
      { x: -120, y: 0.5, z: -120, radius: 8, label: 'Relay Beta' },
      { x: -60, y: 0.5, z: -120, radius: 8, label: 'Relay Gamma' },
      { x: 30, y: 0.5, z: -30, radius: 12, label: 'Dropoff: Helios Plaza' },
    ],
  },
  {
    id: 'apex-demolition',
    title: 'Apex Kinetic Demolition',
    district: 'Apex Stunt & Industrial',
    type: 'demolition',
    summary: 'Head to Apex Industrial and detonate 5 volatile energy barrels using vehicle impacts or your Kinetic Impulse Launcher.',
    rewardCredits: 1150,
    rewardXp: 380,
    targetCount: 5,
    checkpoints: [
      { x: -68, y: 0.5, z: 88, radius: 28, label: 'Apex Demolition Yard' },
    ],
  },
  {
    id: 'skyline-stunt',
    title: 'Waterfront Stunt Showcase',
    district: 'Solara Waterfront',
    type: 'stunt',
    summary: 'Launch off 3 mega-ramps across Solara Bay and Apex Park, sticking clean landings with at least 1.0s of airtime.',
    rewardCredits: 1250,
    rewardXp: 420,
    targetCount: 3,
    checkpoints: [
      { x: 120, y: 0.5, z: 32, radius: 18, label: 'Solara Pier Launch' },
      { x: -42, y: 0.5, z: 96, radius: 18, label: 'Apex East Mega-Ramp' },
      { x: 0, y: 0.5, z: 30, radius: 18, label: 'Helios Boulevard Ramp' },
    ],
  },
];

let radiantSeq = 1;

export function createRadiantCourierMission(): MissionDefinition {
  const spots = [
    { x: 120, z: -120, name: 'North Bay Terminal' },
    { x: -120, z: 60, name: 'Apex Freight Gate' },
    { x: 60, z: 120, name: 'South Marina Deck' },
    { x: -60, z: -120, name: 'Spire Tower Concourse' },
    { x: 120, z: 120, name: 'Solara Lighthouse Pier' },
    { x: -120, z: -60, name: 'West Tech Corridor' },
  ];
  const pick1 = spots[Math.floor(Math.random() * spots.length)];
  let pick2 = spots[Math.floor(Math.random() * spots.length)];
  if (pick2 === pick1) pick2 = spots[(spots.indexOf(pick1) + 2) % spots.length];

  return {
    id: `courier-${radiantSeq++}`,
    title: `Express Drop: ${pick2.name}`,
    district: 'Solara Bay',
    type: 'courier',
    summary: `Pick up an encrypted package at ${pick1.name} and deliver it rapidly to ${pick2.name}.`,
    rewardCredits: 700,
    rewardXp: 240,
    timeLimitSec: 65,
    checkpoints: [
      { x: pick1.x, y: 0.5, z: pick1.z, radius: 11, label: `Pickup: ${pick1.name}` },
      { x: pick2.x, y: 0.5, z: pick2.z, radius: 11, label: `Deliver: ${pick2.name}` },
    ],
  };
}
