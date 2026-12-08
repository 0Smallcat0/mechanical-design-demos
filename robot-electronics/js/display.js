// Only presentation strings pass through here. Wiring IDs and firmware state keep their original values.
export const contestView = typeof location !== 'undefined' && location.hash === '#zaxis';

const contestNames = [
  [/Arduino Uno R3/g, 'Controller board'],
  [/Uno \+ Sensor Shield V5/g, 'Controller + sensor shield'],
  [/Robot Uno Sensor Shield V5 ready\./g, 'Robot controller ready.'],
  [/\buno\b/gi, 'controller'],
  [/Xbox pad/g, 'game pad'],
  [/Xbox bridge/g, 'PC bridge'],
  [/\bEV3\b/g, 'delivery'],
  [/an ESP32/g, 'a wireless board'],
  [/ATmega328P(?:-PU)?/gi, 'microcontroller'],
];

export function displayText(text) {
  if (!contestView) return text;
  for (const [pattern, name] of contestNames) text = text.replace(pattern, name);
  return text.replace(/^(controller|microcontroller)\b/, word => word[0].toUpperCase() + word.slice(1));
}
