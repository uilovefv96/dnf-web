# 安息镇物语 · 裂空圣剑（HD 2.5D ARPG Web）

## 项目约定
- **引擎**：Phaser 4.3 + TypeScript + Vite（逻辑视口 `1280×720`，全景世界 `1920×1080`，`phaser` 独立分包构建）。
- **逻辑与渲染分离（便于未来迁移 Godot 4）**：
  - `src/core/`：纯 TypeScript 战斗内核、2.5D X/Y/Z 物理与状态机、Hitbox/Hurtbox 纵深判定、Hitstop 与 Trauma 震屏数学、RPG 装备与套装数值、悬赏系统、v5 多角色双槽原子存档（含共享 64 格储藏箱）——**严禁 import Phaser**，必须可用 `node --test` 无头单测。
  - `src/data/`：纯 JSON 配置（`skills.json` / `enemies.json` / `stages.json` / `story.json`）。
  - `src/game/`：Phaser 4 场景层（`BootScene` 带加载进度条与按需懒加载、`PlayScene` 编排层）、子系统（`systems/AssetLoader`、`TownSystem`、`DungeonVfxSystem` 含对象池、`FloorLootSystem`、`SaveManager`）、DOM 覆层控制器（`charSelectOverlay`、`hudOverlay`、`rpgPanels`）与 WebAudio 音效/BGM 合成器（`audio.ts`）。
- **三职业体系**：`knight`（银锋圣骑）、`mage`（星穹元素法师）、`blade`（圣银女剑士 / 剑皇），各自独立 8 槽专属装备。
- **验收标准**：每次迭代必须通过 `npm test`（`node --test` 核心战斗、数值、多角色存档单测）与 `npm run build`（`tsc --noEmit && vite build`），并在本地服务实跑验证。
