// js/levels.js — Phase 1: 5 handcrafted 2D bank-shot levels (plain script)

const LEVELS = [
  {
    id: 1,
    name: 'Easy Pocket',
    maxShots: 5,
    cue: { x: 680, y: 220 },
    balls: [
      { x: 800, y: 140, color: '#ef4444', number: 1 }
    ],
    bumpers: []
  },
  {
    id: 2,
    name: 'Shifting Bank',
    maxShots: 4,
    cue: { x: 220, y: 400 },
    balls: [
      { x: 700, y: 400, color: '#f59e0b', number: 2 }
    ],
    bumpers: [
      { x: 450, y: 220, w: 26, h: 160, moveY: 90, speed: 2.2 }
    ]
  },
  {
    id: 3,
    name: 'Medium Bumpers',
    maxShots: 5,
    cue: { x: 200, y: 305 },
    balls: [
      { x: 680, y: 210, color: '#3b82f6', number: 3 },
      { x: 680, y: 400, color: '#10b981', number: 4 }
    ],
    bumpers: [
      { x: 420, y: 170, w: 24, h: 110 },
      { x: 420, y: 330, w: 24, h: 110 },
      { x: 540, y: 255, w: 24, h: 100 }
    ]
  },
  {
    id: 4,
    name: 'Blocker',
    maxShots: 5,
    cue: { x: 190, y: 180 },
    balls: [
      { x: 740, y: 430, color: '#a855f7', number: 5 },
      { x: 560, y: 180, color: '#ec4899', number: 6 }
    ],
    bumpers: [
      { x: 360, y: 75, w: 24, h: 250 },
      { x: 580, y: 285, w: 24, h: 250 }
    ]
  },
  {
    id: 5,
    name: 'Finale',
    maxShots: 6,
    cue: { x: 200, y: 305 },
    balls: [
      { x: 660, y: 305, color: '#eab308', number: 1 },
      { x: 690, y: 288, color: '#ef4444', number: 2 },
      { x: 690, y: 322, color: '#3b82f6', number: 3 }
    ],
    bumpers: [
      { x: 420, y: 130, w: 22, h: 90 },
      { x: 420, y: 390, w: 22, h: 90 },
      { x: 510, y: 255, w: 22, h: 100, moveY: 70, speed: 2.5 }
    ]
  }
];
