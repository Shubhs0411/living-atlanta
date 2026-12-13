/**
 * Music spots for Living Atlanta (see web/src/live/spots.ts). Bring the camera down over one and it lights up and plays.
 *
 * Every song is streamed from its owner's official YouTube upload in a small player; no audio is stored in this repo:
 * "Ramblin' Wreck" (the Georgia Tech Yellow Jacket Marching Band), "The Avengers" (Alan Silvestri, Marvel Music) and
 * "The Stars and Stripes Forever" ("The President's Own" United States Marine Band), with fireworks over Centennial Park.
 */
import type { Engine } from '../../web/src/engine/engine.ts';
import { musicSpots, type Spot } from '../../web/src/live/spots.ts';

const SPOTS: Spot[] = [
  { label: 'Georgia Tech', song: "Ramblin' Wreck", youtube: 'R6mklkggqKk', lat: 33.7724, lon: -84.3946, radius: 900, far: 3500, colors: [0xb3a369, 0x003057], bpm: 132 },
  { label: 'Porsche Experience Center', song: 'The Avengers', youtube: 'wYIbH2I5GZk', lat: 33.6520391, lon: -84.3985561, radius: 900, far: 3500, colors: [0xc8102e, 0xd4af37], bpm: 104 },
  { label: 'Centennial Olympic Park', song: 'Stars and Stripes Forever', youtube: 'a-7XWhyvIpE', lat: 33.7601442, lon: -84.3934531, radius: 500, far: 3500, colors: [0xb22234, 0x3c3b6e], fireworks: [0xff3b3b, 0xffffff, 0x4a7bff, 0xffd35a], bpm: 120 },
];

export default function atlanta(en: Engine) { musicSpots(en, SPOTS); }
