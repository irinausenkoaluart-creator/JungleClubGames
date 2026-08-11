export type VowelKey = "A" | "E" | "I" | "O" | "U" | "Y";

export type SoundLevel = {
  letter: VowelKey;
  sounds: [string, string];
  labels: [string, string];
  groups: [string[], string[]];
  target: 0 | 1;
};

export const SOUND_LEVELS: SoundLevel[] = [
  {
    letter: "A",
    sounds: ["/æ/", "/eɪ/"],
    labels: ["short A", "long A"],
    groups: [["cat", "hat", "map", "cap"], ["cake", "game", "name", "gate"]],
    target: 0,
  },
  {
    letter: "E",
    sounds: ["/e/", "/iː/"],
    labels: ["short E", "long E"],
    groups: [["pet", "bed", "hen", "ten"], ["he", "me", "these", "theme"]],
    target: 1,
  },
  {
    letter: "I",
    sounds: ["/ɪ/", "/aɪ/"],
    labels: ["short I", "long I"],
    groups: [["sit", "pig", "fish", "big"], ["kite", "bike", "five", "time"]],
    target: 0,
  },
  {
    letter: "O",
    sounds: ["/ɒ/", "/oʊ/"],
    labels: ["short O", "long O"],
    groups: [["hot", "dog", "box", "pot"], ["home", "nose", "rope", "rose"]],
    target: 1,
  },
  {
    letter: "U",
    sounds: ["/ʌ/", "/juː/"],
    labels: ["short U", "long U"],
    groups: [["sun", "cup", "bus", "run"], ["cube", "cute", "tube", "mule"]],
    target: 0,
  },
  {
    letter: "Y",
    sounds: ["/iː/", "/aɪ/"],
    labels: ["happy Y", "sky Y"],
    groups: [["happy", "funny", "sunny", "baby"], ["my", "fly", "sky", "cry"]],
    target: 1,
  },
];

export const TEMPLE_LEVELS: SoundLevel[] = [
  {
    letter: "A",
    sounds: ["/æ/", "/eɪ/"],
    labels: ["short A", "long A"],
    groups: [["jam", "bag", "van"], ["wave", "lake", "rain"]],
    target: 0,
  },
  {
    letter: "E",
    sounds: ["/e/", "/iː/"],
    labels: ["short E", "long E"],
    groups: [["red", "leg", "bell"], ["she", "we", "even"]],
    target: 0,
  },
  {
    letter: "I",
    sounds: ["/ɪ/", "/aɪ/"],
    labels: ["short I", "long I"],
    groups: [["lip", "kid", "ship"], ["nine", "line", "smile"]],
    target: 0,
  },
  {
    letter: "O",
    sounds: ["/ɒ/", "/oʊ/"],
    labels: ["short O", "long O"],
    groups: [["fox", "log", "rock"], ["go", "boat", "coat"]],
    target: 0,
  },
  {
    letter: "U",
    sounds: ["/ʌ/", "/juː/"],
    labels: ["short U", "long U"],
    groups: [["duck", "bug", "jump"], ["music", "human", "unicorn"]],
    target: 0,
  },
  {
    letter: "Y",
    sounds: ["/iː/", "/aɪ/"],
    labels: ["happy Y", "sky Y"],
    groups: [["candy", "puppy", "party"], ["try", "why", "dry"]],
    target: 0,
  },
];

export type MagicPair = { base: string; magic: string; icon: string };

export const MAGIC_LEVELS: {
  letter: Exclude<VowelKey, "E" | "Y">;
  pairs: MagicPair[];
}[] = [
  {
    letter: "A",
    pairs: [
      { base: "cap", magic: "cape", icon: "🦸" },
      { base: "tap", magic: "tape", icon: "🎁" },
      { base: "mad", magic: "made", icon: "✨" },
      { base: "can", magic: "cane", icon: "🍭" },
      { base: "plan", magic: "plane", icon: "✈️" },
      { base: "hat", magic: "hate", icon: "🎩" },
    ],
  },
  {
    letter: "I",
    pairs: [
      { base: "kit", magic: "kite", icon: "🪁" },
      { base: "pin", magic: "pine", icon: "🌲" },
      { base: "rid", magic: "ride", icon: "🚲" },
      { base: "fin", magic: "fine", icon: "👍" },
      { base: "bit", magic: "bite", icon: "🍎" },
      { base: "hid", magic: "hide", icon: "🙈" },
    ],
  },
  {
    letter: "O",
    pairs: [
      { base: "hop", magic: "hope", icon: "🌟" },
      { base: "rob", magic: "robe", icon: "🥋" },
      { base: "not", magic: "note", icon: "🎵" },
      { base: "rod", magic: "rode", icon: "🚴" },
    ],
  },
  {
    letter: "U",
    pairs: [
      { base: "cub", magic: "cube", icon: "🧊" },
      { base: "tub", magic: "tube", icon: "🧪" },
      { base: "cut", magic: "cute", icon: "🥰" },
      { base: "hug", magic: "huge", icon: "🐘" },
    ],
  },
];

export const GAME_INSTRUCTIONS = {
  hunt: [
    "Посмотри на звук в верхней части экрана.",
    "Нажимай только на слова, которые читаются с этим звуком.",
    "За правильные ответы ты получаешь очки.",
    "Собирай серии ответов и звёзды. У тебя есть 3 жизни.",
  ],
  magic: [
    "Перетащи волшебную букву E в конец слова.",
    "Посмотри, как меняется слово и звук гласной.",
    "Нажми на динамик, чтобы услышать слова.",
    "Проходи задания, собирай очки и звёзды.",
  ],
  temple: [
    "Прочитай слово и выбери дверь с правильным звуком.",
    "Если ответ верный, дверь откроется.",
    "Ты пройдёшь дальше по храму.",
    "Пройди все комнаты и найди сокровище Phonics Temple!",
  ],
} as const;
