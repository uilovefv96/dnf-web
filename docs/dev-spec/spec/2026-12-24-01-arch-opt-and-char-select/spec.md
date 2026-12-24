# Spec: 工程架构与性能优化 + 女剑士职业与多角色选角大厅

- **状态**：Draft
- **创建日期**：2026-12-24
- **关联仓库**：`E:\code\games\dnf-web`（`origin: https://github.com/kevinjin1995-cyber/dnf-web.git`）
- **spec 已确认**：[x]

---

## §1 业务规则

### 成功标准
- **R1（已确认）**：完成 P0 性能与构建优化：5 张 1920×1080 背景图转为 WebP，首屏加载显示进度条并仅预加载城镇与主角核心素材（副本地图/BOSS 按进图懒加载）；Vite 构建将 `phaser` 单独拆包。
- **R2（已确认）**：完成 P1 架构拆分与协作工程化：将 `PlayScene.ts`（当前 3,157 行）按职责拆分为独立模块，拆分 `style.css` 与战斗核心子模块，为高频浮字/残影引入轻量对象池；补齐 `.gitattributes`、更新 `.gitignore`（排除 `__pycache__/`）与 `AGENTS.md`。
- **R3（已确认）**：新增第 3 职业「绯刃女剑士」（`HeroClassId = 'blade'`），定位为高速灵动暴击剑士，拥有独立 8 槽专属装备、独立手绘风格立绘/动作帧/技能与装备图标，以及完整 6 技能组（普攻三连、上挑、S1–S4 含觉醒）。
- **R4（已确认）**：升级为 DNF 式多角色槽位系统，进入游戏时展示「角色选择与创建大厅」：支持最多 4 个角色槽位，创建角色时输入昵称并选择职业（银锋圣骑 / 星穹元素法师 / 绯刃女剑士）；每个角色独立保存等级、经验、属性加点、金币、装备、背包、主线与悬赏进度，**64 格储藏箱全账号共享**；城镇内提供「返回选角」入口。
- **R5（已确认）**：完成 P2 体验打磨：背包装备悬停对比当前已穿戴同槽位属性差值；支持装备锁定（锁定后一键卖弱装与一键卖全包自动跳过）；新增设置面板（音效/BGM 独立开关与音量、震屏、精简特效开关）与城镇/副本/BOSS 轻量 WebAudio BGM。

### 失败后果与数据保护
- **R6（已确认）**：旧版 `v1–v4` 存档升级到 `v5` 时，自动无损迁移为 1 号角色（默认昵称沿用职业名，原 `stash` 迁入账号共享 `sharedStash`），迁移过程仍通过主备双槽原子写入（`anxizhen_arpg_save_v1` / `_bak`）；若主存档损坏则自动回退备份槽，若遇到高于 `v5` 的存档版本则拒绝静默降级并提示。
- **R7（已推断）**：删除角色必须经二次确认；若删除后无剩余角色，回到空选角大厅引导创建新角色，但账号共享储藏箱 `sharedStash` 保留不清空（便于小号继承遗产）。
- **R8（已推断）**：懒加载副本素材若因网络/资源缺失失败，不卡死主循环，提示错误并允许退回安息镇。

### 并发预期
- **R9（已推断）**：单机浏览器单标签页游戏，无多端同步需求；每次切换角色、穿脱/强化/锁定装备、通关、存取共享储藏箱时立即原子写盘，最后一次操作生效。

### 兼容与范围
- **R10（已确认）**：`src/core/` 严禁 `import Phaser`，保持纯 TypeScript 可被 `node --test` 无头测试。
- **R11（已推断）**：保留原有 `knight` / `mage` 全部技能手感与装备数值曲线不变；移除 HUD 右上角旧的“局内一键切职业”按钮，改为通过「返回选角大厅」切换角色（避免多角色独立等级/进度与局内切职业语义冲突）。
- **不做什么**：不做后端联机存档、不做移动端虚拟摇杆适配、不引入外部音频 MP3 大文件（BGM 沿用零依赖 WebAudio 合成）。

---

## §2 现状（实证）

- `src/game/scenes/BootScene.ts:8-64`：启动时同步预加载 5 张 PNG 背景（共 15.1 MB，占 `public/assets/` 17.94 MB 的 84%）和全部 50+ 精灵图，无加载进度条。
- `vite.config.ts:1-12`：未配置 `manualChunks`，`npm run build` 单包 `index-*.js` 达 `2,099.07 kB`（gzip `487.88 kB`）。
- `src/game/scenes/PlayScene.ts:1-3157`：单文件承载城镇 NPC/寻路、副本主循环、地板掉落、残影/浮字、VFX 绘制（`renderDungeonVfx` 占 ~650 行）、存档同步，双人协作极易冲突。
- `src/core/types.ts:2`：`HeroClassId = 'knight' | 'mage'`；`src/core/rpg.ts:108-127`：`EquipItem` 已有 `heroClass` 字段但尚无 `locked?: boolean` 字段。
- `src/core/save.ts:5-30`：`SAVE_VERSION = 4`，单角色 `SaveSnapshotV1`，主备双槽原子写入（`writeSaveAtomic` / `loadSaveDefensive`）。
- `tests/combat.test.ts`：9 个单测全部通过（229 ms）；`AGENTS.md` 仍写着旧的 `640×360` 分辨率。

---

## §3 决策与机制清单

### 关键设计决策
1. **存档结构升级（`SAVE_VERSION = 4 → 5`）**：
   - 采用 `AccountSaveV5` 包装 `characters: CharacterSaveSlot[]`（上限 4）、`activeCharacterId: string | null`、`sharedStash: EquipItem[]`（上限 64）、`settings: GameSettings`。
   - `validateAndMigrateSave` 同时识别 v1–v4 旧格式（无 `characters` 数组）并自动迁为 1 号角色（`id: 'char_migrated_1'`，昵称取对应职业名，原 `inventory.stash` 迁入 `sharedStash`）。
   - 复用原 `localStorage` 键名（`anxizhen_arpg_save_v1` / `_bak`），保证老玩家无缝升级且回退备份机制不变。
2. **「绯刃女剑士（`blade`）」差异化机制**：
   - 基础属性偏敏捷/暴击（高暴击率加成、略快移速与技能取消窗口），普攻三连「绯影连斩」，上挑「绯樱升龙斩」；
   - 4 个主动技能：`dash_slash` →「瞬影疾风斩」（高速穿刺突进）、`wave_sword` →「绯月弧光斩」（释放高速双段绯红月牙剑气）、`draw_sword` →「幻影十字闪」（拔刀全屏前向交叉斩击 + 霸体）、`dark_tempest` →「觉醒·绯樱千刃舞」（多段高频剑阵 + 绯樱花瓣特效）。
   - 沿用现有 `SkillId` 键位映射，在 `simulation.ts` 中按 `heroClass === 'blade'` 注入女剑士专属动作速度、连段倍率与双月牙投射物逻辑，保持 `src/core/` 架构统一、不破坏现有技能按键契约。
3. **资源优化策略**：
   - 使用 Python Pillow 将 5 张 1920×1080 背景 PNG 转为 `quality=84` 的 `.webp`（删除原 `.png` 避免仓库冗余）；
   - `BootScene` 显示暗黑奇幻风格加载进度条，仅加载城镇背景、NPC 与 3 职业立绘/基础精灵；副本背景与 3 大 BOSS 精灵改为进图前按需 `load.image` + 缓存已加载标记（已加载过的直接秒进）。
4. **`PlayScene.ts` 拆分边界**：
   - `src/game/systems/TownSystem.ts`：城镇 NPC 建模、气泡、点击寻路与交互分发；
   - `src/game/systems/DungeonVfxSystem.ts`：全部副本技能/BOSS 特效渲染（含 `lowVfx` 精简模式）与浮字/残影轻量对象池；
   - `src/game/systems/FloorLootSystem.ts`：地面掉落光柱、磁吸拾取与渲染；
   - `src/game/systems/SaveManager.ts`：账号多角色存档读写、角色切换与设置持久化；
   - `src/game/charSelectOverlay.ts`：DNF 式角色大厅与新建角色 UI 控制器；
   - `src/game/audio.ts`：补轻量 WebAudio BGM 合成器（城镇/副本/BOSS 三套旋律循环）+ 独立音量/静音控制。

### 机制清单（按 `mechanism-gate.md`）
| 机制 | 决定 | 理由与防什么失败 |
|---|---|---|
| `AccountSaveV5` 版本迁移与高版本拒载 | **加** | 对应 R6：防旧 v4 存档丢失或高版本存档被低版本静默覆盖。 |
| 浮字与残影轻量数组对象池 | **加** | 对应 R2：战斗密集连招时减少每帧 `Phaser.GameObjects.Text/Image` 创建销毁造成的 GC 抖动。 |
| 副本地图/BOSS 懒加载缓存 Set | **加** | 对应 R1/R8：用 Phaser `textures.exists(key)` 直接判断，零自研复杂缓存结构，避免重复请求。 |
| 多标签页 `storage` 并发锁 / IndexedDB | **不加** | 对应 R9：单机单标签页游玩，无多写入方并发冲突，现有双槽 `localStorage` 原子写已足够。 |
| 独立技能配置表复制 3 份 | **不加** | 复用现有 `skills.json` 键位与 `CLASS_META` 展示覆盖机制，只在 `simulation.ts` 对职业差异参数（女剑士攻速/双剑气/暴击）做轻量分发，避免 3 套重复配置漂移。 |

---

## §4 契约与数据结构变动

### 1. `EquipItem`（`src/core/rpg.ts`）
| 字段 | 类型 | 说明 | 用处 |
|---|---|---|---|
| `locked` | `boolean?` | 默认 `false`，向后兼容旧装备 | R5：背包锁定防误卖（`sellBackpackItems` 跳过） |

### 2. `AccountSaveV5`（`src/core/save.ts`，`SAVE_VERSION = 5`）
| 字段 | 类型 | 说明 | 用处 |
|---|---|---|---|
| `version` | `5` | 存档版本号 | R6：迁移与高版本拒载 |
| `savedAt` | `number` | 时间戳 | R4：选角界面展示最近游玩 |
| `activeCharacterId` | `string \| null` | 当前选中的角色 ID | R4：续玩定位 |
| `sharedStash` | `EquipItem[]` | 账号共享 64 格储藏箱 | R4：多角色共享仓库 |
| `settings` | `{ sfxEnabled, bgmEnabled, sfxVolume, bgmVolume, shakeEnabled, lowVfx }` | 全局偏好设置 | R5：设置面板持久化 |
| `characters` | `CharacterSaveSlot[]` | 最多 4 个角色槽位，每项含 `id, name, heroClass, createdAt, lastPlayedAt` + 原单角色进度字段 | R4：DNF 式多角色 |

---

## §5 风险与回滚
- **风险 1**：`PlayScene.ts` 3,157 行拆分时可能遗漏生命周期清理（如切换角色或回城时残留精灵/事件）。**应对**：严格保持原 `clear*` 清理顺序，拆分后跑完整单测与构建 + 本地实跑验证。
- **风险 2**：背景图替换为 `.webp` 后若有遗留 `.png` 路径引用会导致纹理缺失。**应对**：全局 grep 检查 `assets/bg/` 引用并同步更新。
- **回滚**：所有改动停在本地未提交工作区，可按文件或 `git checkout` 一键回退；`v4` 存档在写入前会先保留至 `SAVE_BACKUP_KEY`。

---

## §6 状态流转（画面主流程）

```mermaid
flowchart LR
  Boot["BootScene (加载进度条)"] --> CharSelect["角色选择与创建大厅"]
  CharSelect -->|"选择角色 / 创建新角色"| Town["安息镇 (Town)"]
  Town -->|"返回选角大厅"| CharSelect
  Town -->|"选择秘境与难度 (按需懒加载)"| Dungeon["副本战斗 (Dungeon)"]
  Dungeon -->|"通关 / 阵亡 / 返回城镇"| Town
```

---

## §7 任务拆解

| ID | 类型 | 产物 | 可写文件（相对项目根） | 依赖 | 并发组 | 验收方式 |
|---|---|---|---|---|---|---|
| T1 | 工程配置 | `.gitattributes`、`.gitignore`、`AGENTS.md`、`vite.config.ts` 分包 | `.gitattributes`, `.gitignore`, `AGENTS.md`, `vite.config.ts` | 无 | G1 | `npm run build` 产独立 `phaser` chunk |
| T2 | 资源与启动 | 5 张背景转 WebP + `BootScene.ts` 进度条与按需懒加载工具 | `public/assets/bg/*`, `src/game/scenes/BootScene.ts`, `src/game/systems/AssetLoader.ts` | 无 | G1 | 背景总体积 < 3 MB，无失效路径 |
| T3 | 新职业美术 | 女剑士立绘、待机/行走/攻击精灵帧、4 技能图标、专属武器/防具图标 | `public/assets/portraits/blade_*`, `public/assets/sprites/blade_*`, `public/assets/icons/*blade*`, `scripts/process_blade_assets.py` | 无 | G1 | 透明通道校验通过，尺寸对齐现有职业 |
| T4 | 核心层升级 | 第 3 职业 `blade` + 装备锁定 + `AccountSaveV5` 多角色迁移与共享储藏箱 | `src/core/types.ts`, `src/core/rpg.ts`, `src/core/simulation.ts`, `src/core/save.ts` | 无 | G2 | `npm test` 含新增单测全过，`src/core/` 零 Phaser 引用 |
| T5 | 场景重构与音效 | 拆分 `PlayScene.ts`（Town/Vfx+对象池/Loot/Save）+ BGM 合成器与设置 | `src/game/scenes/PlayScene.ts`, `src/game/systems/*`, `src/game/audio.ts` | T2, T3, T4 | G3 | `tsc --noEmit` 通过，城镇/副本/懒加载正常 |
| T6 | 选角大厅与体验 | 角色选择/创建大厅 UI、装备对比与锁定、设置面板、CSS 拆分 | `index.html`, `src/style.css`, `src/styles/*`, `src/game/charSelectOverlay.ts`, `src/game/hudOverlay.ts`, `src/game/rpgPanels.ts` | T4, T5 | G4 | 全流程 UI 交互与样式正常 |
| T7 | 集成与验收 | 补齐聚焦单测 + 全量测试/构建 + 重启本地服务验证 | `tests/combat.test.ts` | T1–T6 | G5 | `npm test` + `npm run build` + 本地实测全部通过 |

---

## §8 验收与执行入口

### 新增验收用例
1. **旧存档迁移（R6）**：写入 `SAVE_VERSION = 4` 存档（含装备与储藏箱物品）→ `loadSaveDefensive` → 升级为 `version: 5`，生成 1 号角色且原储藏箱物品进入 `sharedStash`，无数据丢失。
2. **多角色与共享储藏箱（R4/R7）**：创建圣骑 + 女剑士 2 个角色 → 1 号角色存装备进 `sharedStash` → 切 2 号角色取出 → 两个角色各自等级/金币/背包独立且共享仓库一致；删除角色后 `sharedStash` 保留。
3. **绯刃女剑士战斗与装备隔离（R3）**：创建 `blade` 角色进入副本 → 普攻三连、上挑、S1–S4 均可命中并按 `atkPower` 线性缩放；无法穿戴 `knight`/`mage` 装备。
4. **装备锁定防误卖（R5）**：将背包一件装备设为 `locked: true` → 执行 `sellBackpackItems(..., 'all')` 与 `'weak'` → 锁定装备保留在背包中，未锁定装备正常售出。
5. **构建与资源（R1/R2）**：`npm run build` 通过且 `phaser` 独立分包；`public/assets/bg/` 均为 `.webp` 且总大小显著下降；`npm test` 全部通过。

### 执行入口
- **项目根**：`E:\code\games\dnf-web`（分支 `main`）
- **必跑命令**：`npm test`、`npm run build`
- **本地开发服务**：`npm run dev`（`http://127.0.0.1:5180/`）
