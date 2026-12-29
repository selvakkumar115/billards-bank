// js/config.js — Global configuration & constants (plain script)
const CONFIG = {
  CANVAS_WIDTH: 960,
  CANVAS_HEIGHT: 600,

  // Table playfield bounds inside the 960x600 canvas
  TABLE: {
    X: 70,
    Y: 75,
    WIDTH: 820,
    HEIGHT: 460,
    RAIL_THICKNESS: 28,
    CORNER_RADIUS: 18
  },

  // Physics constants
  PHYSICS: {
    BALL_RADIUS: 13,
    POCKET_RADIUS: 22,
    FRICTION: 0.986,
    MIN_SPEED: 0.08,
    RESTITUTION_BALL: 0.94,
    RESTITUTION_WALL: 0.86,
    MAX_SHOT_POWER: 18,
    MIN_DRAG_DIST: 12,
    MAX_DRAG_DIST: 160,
    SUBSTEPS: 3
  },

  COLORS: {
    BG: '#0e131a',
    RAIL_OUTER: '#3b2314',
    RAIL_INNER: '#5a361e',
    FELT: '#0f5c3a',
    FELT_LIGHT: '#136e46',
    POCKET: '#070a0d',
    POCKET_RIM: '#222b35',
    CUE_BALL: '#f8fafc',
    CUE_STICK: '#d9a05b',
    AIM_LINE: 'rgba(255, 255, 255, 0.55)',
    TEXT_PRIMARY: '#f8fafc',
    TEXT_MUTED: '#94a3b8',
    ACCENT: '#fbbf24',
    DANGER: '#ef4444',
    SUCCESS: '#22c55e'
  }
};
