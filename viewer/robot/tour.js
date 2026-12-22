// One full run by the operator, 44 s: which pad buttons are held when, where the camera looks, and what is said about it.
// The page plays it through the same pad a visitor uses.
export const LENGTH = 44;
/** [command, from, to] in seconds; C locks, so a tap is enough */
export const HELD = [
  ['D', 1.6, 4.9],
  ['A', 1.6, 3.75],
  ['C', 5.1, 5.3],
  ['U', 6, 11.4],
  ['Z', 6, 9.1],
  ['Q', 10.9, 12.53],
  ['O', 13, 13.5],
  ['F', 15.4, 19.7],
  ['G', 20.8, 22.2],
  ['K', 23.2, 24.6],
  ['C', 24, 24.2],
  ['E', 25, 25.94],
  ['A', 25, 29],
  ['D', 25, 29.6],
  ['U', 29.9, 30.9],
  ['M', 31, 31.2],
];
/** [second, view, what else changes] */
export const LOOK = [
  [2.6, 'gripper'],
  [7.4, 'electronics', {xray: true}],
  [10.2, 'arm', {xray: false}],
  [13.3, 'box'],
  [15, 'legs', {trail: true}],
  [16.8, null, {link: false}],
  [17.7, null, {link: true}],
  [20, 'handoff', {trail: false}],
  [25, 'button'],
  [30.8, 'ev3'],
  [39.4, 'overview'],
];
export const SAY = [
  [0, 'Left: the eight-legged pick-up robot. Right: the EV3 transport robot.'],
  [1.6, 'LT down + RB out: the gripper lines up over a nut on the tray.'],
  [5.1, 'Start: the gripper closes and locks; C is resent every 0.25 s.'],
  [6, 'RT up + LB in: the lead screw raises the arm.'],
  [7.6, 'The UNO receives the character, L298N #2 drives the lift motor.'],
  [10.9, 'Right stick ←: the turntable swings the gripper over the buffer box.'],
  [13, 'Back: the gripper opens and the nut drops into the sloped box.'],
  [15.4, 'Left stick ↑: the Jansen legs on both sides carry the body forward.'],
  [16.8, 'Simulated Bluetooth drop: no F for 500 ms, so walking stops by itself.'],
  [17.9, 'Link restored: the next resent F and it walks again.'],
  [20.8, 'L3: the gate opens and the nut slides down onto the EV3 tray.'],
  [23.2, 'R3 closes the gate; Start closes the gripper to use it as a pusher.'],
  [25, "Rotate, reach, lower: the gripper presses the EV3's button."],
  [31.6, 'One light sensor, proportional steering along the edge of the black line.'],
];
