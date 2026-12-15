// Tweakable numbers. Change these to tune how the game feels.
window.FC = window.FC || {};
FC.CONFIG = {
  WIDTH: 960, HEIGHT: 640, TILE: 32,
  PIXEL: 3,                 // how chunky the pixels are (1 = smooth, 2, 3, 4 = very chunky)

  PLAYER_SPEED: 150,        // pixels per second
  ATTACK_TIME: 0.24,        // how long one pickaxe swing lasts (seconds)
  ATTACK_COOLDOWN: 0.08,    // pause after a swing before the next one
  PICKAXE_DAMAGE: 1,       // how much a pickaxe hit hurts enemies
  MAX_HP: 6,                // in half hearts (6 = 3 hearts)
  HURT_INVULN: 1.0,         // seconds of blinking after getting hit

  DARKNESS: 0.86,           // 0 = no darkness, 1 = pitch black outside the lights
  FLASHLIGHT_RADIUS: 150,   // the glow all around you
  FLASHLIGHT_REACH: 320,    // how far the phone beam reaches in front of you

  BAT:   { hp: 1, speed: 125, sight: 180, damage: 1 },
  SLIME: { hp: 2, hop: 135, sight: 230, damage: 1 },

  DROP_GEM: 0.45,           // chance an enemy or mushroom drops a gem
  DROP_HEART: 0.18,         // chance it drops a heart instead
  FRIEND: 'Jack',
  REVIVE_TIME: 6,           // 2 players: seconds before a knocked-out hero gets back up
  TORCH_LIGHT: 190,         // how far a placed torch lights up
  SNACK_HEAL: 2,            // half hearts a Cave Snack gives back (2 = one heart)
  SHARP_DAMAGE: 2,          // how much the Sharp Pickaxe hurts enemies          // the friend who dares you
};
