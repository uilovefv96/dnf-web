# 暗月剑影（DNF 风格 2.5D 横版暗黑奇幻动作原型）

For any game-development task, load the `router` skill first and follow the skill it points to.

## 项目约定
- **引擎**：Phaser 4.3 + TypeScript + Vite（像素清晰模式 `pixelArt: true`，逻辑分辨率 `640×360` 整数/自适应居中缩放）。
- **逻辑与渲染分离（便于未来迁移 Godot 4）**：
  - `src/core/`：纯 TypeScript 战斗内核、2.5D X/Y/Z 物理与状态机、Hitbox/Hurtbox 纵深判定、Hitstop 与 Trauma 震屏数学、AI 与房间波次状态机——**严禁 import Phaser**，可用 `node --test` 无头单测。
  - `src/data/`：纯 JSON 配置（`skills.json` / `enemies.json` / `stages.json`），后续换皮 Itch.io 精灵图或迁 Godot 4 时 1:1 复用。
  - `src/game/`：Phaser 4 场景层（`BootScene` / `PlayScene` / `HudScene`）、程序化像素精灵表生成器（后续可零改动替换为外部 PNG 精灵表）、VFX 特效渲染与 Web Audio 音效合成器。
- **验收标准**：每次迭代必须通过 `npm run build`（`tsc --noEmit && vite build`）、`npm test`（`node --test` 核心战斗与顿帧单测），并在浏览器实跑真实按键输入 + 截图检查（遵循 `web-game-playtest`）。
