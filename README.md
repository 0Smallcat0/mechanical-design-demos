# Engineering demos · 工程作品集

**▶ Open the website (no download, no install): https://0smallcat0.github.io/mechanical-design-demos/**

Runs in any modern browser. The interactive models are built for desktop; on a phone, watch the films on the project pages.

瀏覽器直接開，免安裝；互動模型建議用電腦看。

**Want one for your product? Order on Fiverr:** [mechanical animation](https://www.fiverr.com/lychnis_/create-a-mechanical-animation-showing-how-your-machine-works) · [product renders](https://www.fiverr.com/lychnis_/do-photorealistic-3d-product-rendering-and-exploded-views-from-your-cad) · [CAD model and drawing](https://www.fiverr.com/lychnis_/convert-your-sketch-or-pdf-into-a-3d-cad-model-and-2d-technical-drawing) · [3D viewer for your website](https://www.fiverr.com/lychnis_/build-an-interactive-3d-product-viewer-for-your-website-with-threejs)

---

## CD-11 cycloidal reducer · CD-11 擺線減速機

[![CD-11 cycloidal reducer with the front cover off, showing the cycloid disc and ring pins](cd11-cycloid-reducer/renders/render_open.png)](https://0smallcat0.github.io/mechanical-design-demos/cd11-cycloid-reducer/live.html)

**▶ [Open the 3D model · 打開 3D 模型](https://0smallcat0.github.io/mechanical-design-demos/cd11-cycloid-reducer/live.html)**  ·  [Project page with video, drawings and CAD files · 專案頁（影片、工程圖、CAD 檔）](https://0smallcat0.github.io/mechanical-design-demos/cd11-cycloid-reducer/)

A gearbox that turns a fast motor (3,000 rpm) into a slow, strong output (272.7 rpm, 11:1). The model moves, and the numbers on both sides (forces, stress, bearing life) are calculated live from the same motion.

11:1 擺線減速機，受力、應力與軸承壽命隨動作即時算出。

How to use:

| Do this | What happens |
| --- | --- |
| Just watch | It starts with an automatic tour |
| Drag with the mouse / scroll | Turn and zoom |
| **EXPLODE** (bottom right) | Pulls the parts apart so you see every piece |
| **CUTAWAY** / **GLASS** | Cuts the housing open / makes it see-through |
| **FORCES** | Shows the force arrows |
| **PAUSE**, **−15° / +15°** (bottom left) | Stop and turn step by step |
| **PLAYBACK** slider | Slow down or speed up |
| **INPUT TORQUE** slider | Load the gearbox harder and watch the forces change |
| **WHY 11:1?** | Explains the gear ratio |

The project page also has a 30-second product film, a 41-second tour of the interactive model, photo-style renders, engineering drawings (PDF) and STEP files that open in any CAD program.

---

## SW-100 strain wave gear · SW-100 諧波減速機

[![Section view of the SW-100 strain wave gear: wave generator, flexspline and circular spline](harmonic-drive/media/og.jpg)](https://0smallcat0.github.io/mechanical-design-demos/harmonic-drive/live.html)

**▶ [Open the 3D model · 打開 3D 模型](https://0smallcat0.github.io/mechanical-design-demos/harmonic-drive/live.html)**  ·  [Project page with video, drawings and CAD files · 專案頁（影片、工程圖、CAD 檔）](https://0smallcat0.github.io/mechanical-design-demos/harmonic-drive/)

The compact gearbox used in robot joints: an oval cam flexes a thin toothed cup (200 teeth) inside a ring with 202, giving 100:1 in one stage. Tooth clearance is checked by code (minimum 0.015 mm, no interference) and the flexspline's fatigue safety factor is 2.03.

100:1 諧波減速機，齒隙與柔輪疲勞由程式驗算。

---

## Print-in-place folding stand · 可列印折疊支架

[![Orange 3D-printed folding phone stand](printable-stand/media/og.jpg)](https://0smallcat0.github.io/mechanical-design-demos/printable-stand/configurator.html)

**▶ [Open the configurator · 打開設計器](https://0smallcat0.github.io/mechanical-design-demos/printable-stand/configurator.html)**  ·  [Project page with video and method · 專案頁（影片與方法）](https://0smallcat0.github.io/mechanical-design-demos/printable-stand/)

A phone or tablet stand that prints in one piece with a working hinge. Set the device size and viewing angle; the model, printability checks (watertight, overhang, hinge clearance) and print-time estimate update live, and **Download STL** gives a file ready for the slicer.

一體列印、鉸鏈直接能轉的支架；網頁改尺寸、檢查可印性、下載 STL。

---

## SolidWorks coursework · 機械畫作業

[![A coffee mug, spur gear, smartphone body and crankshaft modeled in SolidWorks](cad-coursework/media/card.jpg)](https://0smallcat0.github.io/mechanical-design-demos/cad-coursework/)

**▶ [Open the page · 打開頁面](https://0smallcat0.github.io/mechanical-design-demos/cad-coursework/)**

21 SolidWorks models from Mechanical Drawing, led by a V8 engine assembly, a coffee mug, a spur gear, a smartphone body and a crankshaft, plus a propeller, a tow hitch ball, a flange, bolts, shafts, a bearing block and sheet-metal parts. Each has a turntable film and a 3D model you can turn, converted straight from the part file.

機械畫課用 SolidWorks 畫的零件，每件有轉台影片與可旋轉的 3D 模型。

---

## Eight-legged pick-up robot + EV3 transport robot · 八足取物機器人＋EV3 運輸機器人

[![Studio render of the eight-legged pick-up robot](walking-pick-robot/media/render-hero.jpg)](https://0smallcat0.github.io/mechanical-design-demos/walking-pick-robot/live.html)

**▶ [Open the simulation · 打開模擬](https://0smallcat0.github.io/mechanical-design-demos/walking-pick-robot/live.html)**  ·  [Project page with the product film and tour · 專案頁（產品片、導覽影片）](https://0smallcat0.github.io/mechanical-design-demos/walking-pick-robot/)

University capstone (NCKU Mechanical Engineering, ME3173, six-person team). A walking robot picks up a part and hands it to a line-following EV3 robot. I led the team and owned the pick-up robot's electronics and control: Xbox controller → Python bridge → HC-05 Bluetooth → Arduino UNO, with a 500 ms command timeout so a dropped link stops the robot.

成大機械系專題：八足機器人夾取零件、交給循跡的 EV3 送走；我是組長，負責電控。

| Do this | What happens |
| --- | --- |
| Just watch | It plays the whole pick-and-hand-off sequence |
| Click anywhere, then F / B / L / R | Walk |
| U / D, E / Q, A / Z | Arm up/down, rotate, reach |
| O / C, G / K | Gripper open/close, gate open/close |
| **Cut link** (top right) | Cuts the wireless link; the robot stops after 500 ms |
| View buttons: Overview, Gripper, Electronics… (top) | Jump to a camera view |

The key letters are the same as on the real robot.

---

## Pick-up robot electronics · 取物機器人電控接線

[![3D wiring of the pick-up robot: Arduino Uno with Sensor Shield, two L298N drivers, four servos, HC-05 and two battery packs](robot-electronics/media/og.jpg)](https://0smallcat0.github.io/mechanical-design-demos/robot-electronics/live.html)

**▶ [Open the app · 打開互動頁](https://0smallcat0.github.io/mechanical-design-demos/robot-electronics/live.html)**  ·  [Project page with video · 專案頁（影片）](https://0smallcat0.github.io/mechanical-design-demos/robot-electronics/)

The pick-up robot's electronics, wired as in its wiring plan, every board generated in code. Hold a command key and the pins, H-bridges, motors and servos respond as the robot's firmware does; switch off the re-send to see the 500 ms safety stop; colour the wires by supply; or wire it wrong on purpose. Checked against the robot's control program (17 pins, 15 constants, 30 commands); the 50 wires pass a supply check (one common ground).

取物機器人照接線計畫的接線與控制邏輯，可下指令、看腳位、試接錯的後果。

---

## 6-DOF arm: IK and motion planning · 六軸手臂逆運動學與路徑規劃

[![Six-axis arm planning a path over a wall, with the planned route drawn as dots](robot-arm-planning/media/card.jpg)](https://0smallcat0.github.io/mechanical-design-demos/robot-arm-planning/)

**▶ [Open the page · 打開頁面](https://0smallcat0.github.io/mechanical-design-demos/robot-arm-planning/)**

Drag a target and the arm solves inverse kinematics live; ask for a move and it plans a collision-free path over a wall.

拖動目標，手臂即時解逆運動學；要求移動時，規劃一條越過牆的無碰撞路徑。

---

## Warehouse robot: localize, plan, follow · 倉儲機器人定位與路徑規劃

[![Simulated warehouse robot with its lidar rays and a yellow particle cloud](mobile-robot-localization/media/card.jpg)](https://0smallcat0.github.io/mechanical-design-demos/mobile-robot-localization/)

**▶ [Open the page · 打開頁面](https://0smallcat0.github.io/mechanical-design-demos/mobile-robot-localization/)**

A simulated delivery robot with only wheel odometry and a 2D lidar: a particle filter finds where it is, A* plans, pure pursuit drives. In 200 random runs it localized from scratch every time (median 7.9 s) and recovered from a kidnap in 191.

只靠輪速里程計與 2D 光達：粒子濾波定位、A* 規劃、Pure Pursuit 循跡。200 次隨機模擬中，從零定位全部成功，被搬走後重新定位成功 191 次。

---

## Inverted pendulum: PD+cart vs LQR vs RL · 倒單擺控制器比較

[![Three inverted-pendulum panels side by side: PD+cart and RL have fallen, LQR is balancing](inverted-pendulum-control/media/card.jpg)](https://0smallcat0.github.io/mechanical-design-demos/inverted-pendulum-control/)

**▶ [Open the page · 打開頁面](https://0smallcat0.github.io/mechanical-design-demos/inverted-pendulum-control/)**

One cart-pole, three controllers, run side by side in your browser: push them, change the pole, and replay hard cases where only some of them hold.

同一台倒單擺，三種控制器並排比較。

---

## Web 3D example · 網頁互動 3D 範例

Another interactive 3D page, in its own project: [Interactive 3D room: arrange furniture and walk through](https://0smallcat0.github.io/interactive-3d-room/) (drag, rotate and open furniture in the browser).

---

The interactive model pages are built with the MIT-licensed teardown kit (based on [claude-motion](https://github.com/whaleyxbt/claude-motion)); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
