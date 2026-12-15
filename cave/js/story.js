// All the words in the game. {me} = player 1's hero, {other} = player 2's hero (2-player games),
// {friend} = the friend who dared you.
// Each line is [who is talking (or null for no name), what they say, and optionally 'one' or 'two'
// to show it only in 1-player or only in 2-player games].
FC.STORY = {
  heroes: {
    otis:   { name: 'Otis',   blurb: ["Can't say no to a dare.", 'Never goes anywhere without his backpack.'] },
    violet: { name: 'Violet', blurb: ['Curious about everything.', 'First one through any door.'] },
  },

  intro: [
    { scene: 'dare', lines: [
      ['{friend}', "See that construction site? Nobody's worked there for MONTHS."],
      ['{friend}', 'People say the whole crew ran off one night and never came back.'],
      ['{friend}', "I dare you to go in. All the way to the middle. Unless you're scared...", 'one'],
      ['{me}', 'Scared? Ha! Watch me.', 'one'],
      ['{friend}', "I dare you TWO to go in. All the way to the middle. Unless you're scared...", 'two'],
      ['{me}', 'Scared? Ha! Come on, {other}!', 'two'],
      ['{other}', "Wait for me!", 'two'],
    ] },
    { scene: 'site', lines: [
      ['{me}', 'See? Nothing out here but dirt and some old...'],
      [null, '*CRRRRACK*'],
      ['{me}', 'Uh oh.', 'one'],
      ['{other}', '{me}... the ground is moving...', 'two'],
      ['{me}', 'Uh oh.', 'two'],
    ] },
    { scene: 'fall', lines: [
      ['{me}', 'AAAAAAAAAAAH!'],
      ['{other}', 'AAAAAAAAAAAAAAAH!', 'two'],
    ] },
  ],

  wake: [
    ['{me}', 'Ugh... my head...'],
    ['{me}', '{other}! Are you okay?', 'two'],
    ['{other}', "I think so... Where ARE we?", 'two'],
    ['{me}', "That hole is WAY too high to climb. {friend}! Can you hear me?!"],
    ['{me}', '...Nothing. And my phone has no signal. At least the flashlight still works.', 'one'],
    ['{other}', '...Nothing. Our phones have no signal either. At least the flashlights work.', 'two'],
    ['{me}', "I've got to find another way out of here.", 'one'],
    ['{me}', "Stick together. We'll find another way out.", 'two'],
  ],
  wakeHint: 'Arrows or WASD to walk  ·  E to look at things',
  wakeHint2: 'Violet: WASD, Space swing, E look  ·  Otis: Arrows, / swing, Enter look',

  chest: [
    [null, 'An old chest, covered in dust. Somebody left it here a long time ago.'],
    [null, 'Inside is a DULL PICKAXE!', 'one'],
    ['{me}', "It's pretty beat up... but I bet I can dig my way through this place with it.", 'one'],
    [null, 'Inside are TWO DULL PICKAXES!', 'two'],
    ['{other}', "They're pretty beat up... but we can dig our way through this place with these!", 'two'],
  ],
  pickHint: 'SPACE to swing the pickaxe: break blocks and bop enemies',
  tooHard: 'Too hard for a dull pickaxe!',
  tooHardSharp: 'Even the sharp pickaxe can\'t break that!',
  crafted: {
    torch: 'You made a TORCH! Press T to put it down.',
    snack: 'You made a CAVE SNACK! Press H to eat it.',
    sharp: [[null, 'You crafted a SHARP PICKAXE!'], ['{me}', 'Now THIS can break through stone!']],
  },
  noRoom: 'There is already a torch here.',
  fullHealth: "You're not hungry right now.",
  bedrock: "Solid bedrock. Nothing's getting through that.",

  // The old foreman's notes, found around the cave.
  notes: {
    1: [[null, "A dusty clipboard. \"FOREMAN'S LOG, page 1. Day 12. The drill broke through into empty space 40 feet down. Told the crew to keep quiet about it.\""]],
    2: [[null, '"Page 2. Something down here GLOWS. Crystals, mushrooms... Marco swears the walls hum at night."']],
    3: [[null, '"Page 3. We found four huge stone doors. No handles. No hinges. Each one has a symbol carved into it: fire, wind, earth and water."']],
    4: [[null, '"Page 4. There\'s one giant door near where we came in. Four empty holes in it, like it needs four keys. We\'re shutting the site down. NOBODY else should come down here."'],
        ['{me}', 'Four doors... four keys... and a giant door. Maybe THAT is the way out!']],
  },

  doors: {
    1: [[null, 'A huge stone door with a glowing FLAME carved into it. It\'s hot to the touch. The FIRE dungeon?'], [null, '(This dungeon is coming soon!)']],
    2: [[null, 'A huge stone door with a glowing swirl of WIND carved into it. A whistling breeze leaks out from under it.'], [null, '(This dungeon is coming soon!)']],
    3: [[null, 'A huge stone door with a glowing LEAF carved into it. Roots have grown all over it. The EARTH dungeon?'], [null, '(This dungeon is coming soon!)']],
    4: [[null, 'A huge stone door with a glowing WATER DROP carved into it. The stone is cold and dripping wet.'], [null, '(This dungeon is coming soon!)']],
    F: [[null, 'An enormous door covered in old carvings. There are four empty holes in it: a flame, a swirl of wind, a leaf and a water drop.'],
        ['{me}', 'I can feel fresh air coming through the cracks... This has to be the way out!']],
  },

  gameOver: 'You blacked out...',
  gameOver2: 'You both blacked out...',
  knockedOut: 'Knocked out!',
  areaNames: true,
};

// What each dungeon door looks like (used for the doors and the key slots on screen).
FC.DOOR_LOOK = {
  1: { element: 'Fire',  shape: 'flame', color: '#ff7a3c' },
  2: { element: 'Wind',  shape: 'cloud', color: '#d8f4ff' },
  3: { element: 'Earth', shape: 'leaf',  color: '#6be07a' },
  4: { element: 'Water', shape: 'drop',  color: '#4aa8ff' },
};

// Things you can craft in your inventory (press I). Costs are in emeralds (green) and sapphires (blue).
FC.RECIPES = [
  { id: 'torch', name: 'Torch',         green: 2,  blue: 0, about: 'Lights up the cave for good. Press T to place it.' },
  { id: 'snack', name: 'Cave Snack',    green: 3,  blue: 0, about: 'Gives back a heart. Press H to eat it.' },
  { id: 'sharp', name: 'Sharp Pickaxe', green: 15, blue: 3, about: 'Breaks STONE and hits enemies twice as hard.', once: true },
];
