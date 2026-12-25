import {
  CLASS_META,
  generateDungeonLoot,
  type EquipItem,
  type RpgInventoryState,
} from './rpg.ts';
import type { HeroClassId } from './types.ts';

export type StoryActorId =
  | 'hero'
  | 'alchemist'
  | 'blacksmith'
  | 'merchant'
  | 'boss_wraith'
  | 'boss_golem'
  | 'boss_malakor'
  | 'boss_apostle'
  | 'boss_frost_queen'
  | 'boss_seraphim'
  | 'narrator';

export type StorySceneId =
  | 'ch0_intro'
  | 'ch1_blacksmith'
  | 'ch2_wilds_clear'
  | 'ch3_crypt_boss'
  | 'ch3_crypt_clear'
  | 'ch4_volcano_boss'
  | 'ch4_volcano_clear'
  | 'ch5_trials_boss'
  | 'ch5_trials_clear'
  | 'ch6_raid_prelude'
  | 'ch6_raid_clear'
  | 'ch9_frost_prelude'
  | 'ch9_frost_clear'
  | 'ch10_skycity_prelude'
  | 'ch10_skycity_clear';

export interface StoryChoiceOption {
  value: string;
  labelZh: string;
  hintZh: string;
  replySpeaker: StoryActorId;
  replyText: string;
  bonusGold?: number;
  bonusSunstone?: number;
  bonusSoulCrystal?: number;
  bonusChaosCore?: number;
}

export interface StoryDialogueLine {
  speaker: StoryActorId;
  side: 'left' | 'right' | 'center';
  leftActor?: StoryActorId;
  rightActor?: StoryActorId;
  moodZh?: string;
  text: string;
  /** Optional interactive branching choice shown on this beat */
  choiceKey?: string;
  choices?: StoryChoiceOption[];
}

export interface StoryChapterMeta {
  id: number; // 0..7
  actLabel: string;
  title: string;
  objective: string;
  hint: string;
  targetZoneHint: string;
}

export interface StorySceneReward {
  gold: number;
  sunstone?: number;
  soulCrystal?: number;
  chaosCore?: number;
  runeStone?: number;
  apostleMarks?: number;
  bonusEquipRarity?: 'rare' | 'epic' | 'legendary' | 'starlight' | 'mythic';
  themeSet?: 'frost' | 'skycity';
  statPoints?: number;
}

export interface StorySceneDef {
  id: StorySceneId;
  chapter: number;
  actCode: string;
  titleZh: string;
  subtitleZh: string;
  backdrop: 'town' | 'crypt' | 'volcano' | 'sanctum' | 'raid' | 'frost' | 'skycity';
  summaryZh: string;
  reward?: StorySceneReward;
  lines: StoryDialogueLine[];
}

export interface ResolvedStoryLine {
  speakerId: StoryActorId;
  speakerName: string;
  speakerTitle: string;
  side: 'left' | 'right' | 'center';
  leftPortrait: string | null;
  leftName: string;
  rightPortrait: string | null;
  rightName: string;
  moodZh?: string;
  text: string;
  choiceKey?: string;
  choices?: Array<StoryChoiceOption & { replySpeakerName: string; replyPortrait: string | null }>;
}

export interface ResolvedStoryScene {
  id: StorySceneId;
  chapter: number;
  actCode: string;
  titleZh: string;
  subtitleZh: string;
  backdrop: StorySceneDef['backdrop'];
  summaryZh: string;
  reward?: StorySceneReward;
  lines: ResolvedStoryLine[];
}

interface ClassLoreProfile {
  classTitle: string;
  weaponName: string;
  originLine: string;
  blacksmithLine: string;
  awakeningLine: string;
}

const CLASS_LORE: Record<HeroClassId, ClassLoreProfile> = {
  knight: {
    classTitle: '银锋圣骑',
    weaponName: '银锋圣剑',
    originLine: '你紧握着残破的银锋圣剑——这柄刻着铁卫团星纹的佩剑，是十年前那场雾夜唯一留给你的遗物。',
    blacksmithLine: '这剑脊上的星纹……错不了，是老团长亲手锻的「银锋」制式！小伙子，你竟然把铁卫团的火种带回来了。',
    awakeningLine: '圣盾与星穹密钥共鸣，十年前沉寂的铁卫圣光再次在你剑锋燃烧！',
  },
  mage: {
    classTitle: '星穹元素法师',
    weaponName: '星穹法杖',
    originLine: '你是从王都星象塔独自南下的元素学者——昨夜星轨骤断，所有预言都指向边境这座紫藤石城。',
    blacksmithLine: '嘿，稀客啊，连王都的星象法师都背着星穹法杖赶来了？正好，我给你把杖头嵌颗晨曦导魔晶！',
    awakeningLine: '星穹密钥在法杖顶端展开三重星阵，冰火雷霆尽归你指尖号令！',
  },
  assassin: {
    classTitle: '影刃刺客',
    weaponName: '幽影双刃',
    originLine: '你本是受雇潜入安息镇调查「使徒残片」的暗影游侠，却在紫藤广场撞见了不该现世的暗月裂隙。',
    blacksmithLine: '好锋利的幽影双刃，刀口还沾着暗影瘴气……别紧张，我不问雇主是谁，先帮你把刃口淬到吹毛断发！',
    awakeningLine: '星穹密钥化作暗影流光缠绕双刃，你的瞬影速度已突破凡人肉眼极限！',
  },
  blade: {
    classTitle: '圣银女剑士',
    weaponName: '帝国绯樱巨剑',
    originLine: '身为帝国流亡的圣银剑皇传人，你循着昔日叛将的踪迹跨越边境，却在安息镇闻到了更危险的深渊气息。',
    blacksmithLine: '帝国王室的绯樱巨剑？！能单手挥动这等重刃的剑士，安息镇十年来你是头一个！来，让我替你开锋！',
    awakeningLine: '绯樱剑意与星穹密钥交融，双段极光剑气已达帝国剑皇境！',
  },
  gunner: {
    classTitle: '银翼枪神',
    weaponName: '银翼双左轮',
    originLine: '你推了推左眼的战术目镜——作为天界边境的传奇漫游枪手，你追踪「第七使徒」的虚空弹痕一路来到安息镇。',
    blacksmithLine: '嚯！天界造的雕花双左轮，左眼还带着战术瞄准镜！来得正好，我给你的弹巢换上秘银穿甲膛线！',
    awakeningLine: '星穹密钥化作湛蓝弹翼涌入双左轮，传说中的「第七翼动」奥义在你掌心苏醒！',
  },
};

const ACTOR_META: Record<
  Exclude<StoryActorId, 'hero'>,
  { name: string; title: string; portrait: string | null }
> = {
  alchemist: { name: '炼金师 · 澄月', title: '安息镇守阵人', portrait: './assets/portraits/alchemist_portrait.png' },
  blacksmith: { name: '铁匠 · 铁砧', title: '前铁卫团首席锻造师', portrait: './assets/portraits/blacksmith_portrait.png' },
  merchant: { name: '杂货商 · 阿栗', title: '边境情报通', portrait: './assets/sprites/npc_merchant.png' },
  boss_wraith: { name: '亡灵圣骑 · 瓦尔哈拉', title: '堕落的前代铁卫团长', portrait: './assets/sprites/wraith_hover.png' },
  boss_golem: { name: '熔岩巨像 · 伊格尼斯', title: '虚空熔炉守核者', portrait: './assets/sprites/golem_hover.png' },
  boss_malakor: { name: '暗月领主 · 马拉科尔', title: '暗月王座镇封者', portrait: './assets/sprites/boss_malakor.png' },
  boss_apostle: { name: '虚空织天使 · 萨拉菲尔', title: '第七使徒 · 裂隙真凶', portrait: './assets/sprites/boss_apostle_hover.png' },
  boss_frost_queen: { name: '冰霜女皇 · 弗蕾雅', title: '初代大魔导 · 极寒守誓者', portrait: './assets/portraits/boss_frost_queen_portrait.png' },
  boss_seraphim: { name: '六翼堕天使 · 塞拉菲姆', title: '天界首席裁决者', portrait: './assets/portraits/boss_seraphim_portrait.png' },
  narrator: { name: '编年史旁白', title: '安息镇纪事', portrait: null },
};

export const STORY_CHAPTERS: StoryChapterMeta[] = [
  {
    id: 0,
    actLabel: 'PROLOGUE',
    title: '序章 · 雾夜降临',
    objective: '在中央广场与【炼金师·澄月】交谈，了解昨夜暗月裂隙异变',
    hint: '靠近广场中央澄月按 F/Space 或鼠标点击对话',
    targetZoneHint: '中央广场',
  },
  {
    id: 1,
    actLabel: 'ACT I',
    title: '第一章 · 铁砧的誓言',
    objective: '前往广场左侧铁匠铺找【铁匠·铁砧】淬炼你的{weaponName}',
    hint: '按 B 或点击铁匠铺即可触发剧情并强化武器',
    targetZoneHint: '中央广场 · 铁匠铺',
  },
  {
    id: 2,
    actLabel: 'ACT II',
    title: '第二章 · 血月晨风',
    objective: '从广场右下踏入【晨风原野】3×3 格子迷宫，击败领主调查裂隙源头',
    hint: '清房开启四向传送门，顺路可探索宝箱密室与恢复圣泉',
    targetZoneHint: '晨风原野 (3×3)',
  },
  {
    id: 3,
    actLabel: 'ACT III',
    title: '第三章 · 紫藤亡魂',
    objective: '前往东区【港口】进入【紫藤古墓】3×3 迷宫，净化亡灵圣骑·瓦尔哈拉',
    hint: '在广场往右走进入港口，或点击中央传送石快速传送',
    targetZoneHint: '港口 → 紫藤古墓 (3×3)',
  },
  {
    id: 4,
    actLabel: 'ACT IV',
    title: '第四章 · 熔核觉醒',
    objective: '前往【港口】进入【炽焰矿坑】3×3 迷宫，击碎熔岩巨像·伊格尼斯夺回星穹密钥',
    hint: '通关矿坑后将唤醒二觉共鸣并获得大量强化混元核',
    targetZoneHint: '港口 → 炽焰矿坑 (3×3)',
  },
  {
    id: 5,
    actLabel: 'ACT V',
    title: '第五章 · 暗月决断',
    objective: '踏入广场紫色【试炼回廊】3×3 迷宫，直面暗月领主·马拉科尔揭开十年真相',
    hint: '小心领主 5 管血狂暴与红圈预警，善用闪避与觉醒技破防',
    targetZoneHint: '暗月试炼殿 (3×3)',
  },
  {
    id: 6,
    actLabel: 'ACT VI',
    title: '第六章 · 使徒攻坚战',
    objective: '前往【港口】开启【三阶段使徒团本】，斩落幕后真凶「虚空织天使·萨拉菲尔」',
    hint: '依次击碎深渊柱 → 双虚空能量球 → 走入金色安全区破防虚弱后爆发！',
    targetZoneHint: '港口 → 使徒团本',
  },
  {
    id: 7,
    actLabel: 'ACT VIII',
    title: '第八章 · 安息镇的黎明',
    objective: '安息镇危机暂歇，但北方冰川传来极寒异动——前往【霜月冰川】调查冰封圣约',
    hint: '点击中央传送石或港口传送门即可直达全新 3×3 秘境【❄️ 霜月冰川】',
    targetZoneHint: '传送石 / 港口 → 霜月冰川 (3×3)',
  },
  {
    id: 8,
    actLabel: 'ACT IX',
    title: '第九章 · 霜月圣约',
    objective: '深入【❄️ 霜月冰川】3×3 极寒迷宫，迎战初代大魔导「冰霜女皇 · 弗蕾雅」',
    hint: '小心她的三向冰枪齐射与绝对零度寒潮安全区，通关必出霜月极光神话装！',
    targetZoneHint: '霜月冰川 (3×3)',
  },
  {
    id: 9,
    actLabel: 'ACT X',
    title: '第十章 · 苍穹圣裁',
    objective: '登上【☁️ 天界浮空城】3×3 云端圣殿，斩落幕后真凶「六翼堕天使 · 塞拉菲姆」',
    hint: '规避五向圣羽与天罚光幕安全区，通关解锁终极称号【☁️ 苍穹裁决者】与真结局！',
    targetZoneHint: '天界浮空城 (3×3)',
  },
];

export const STORY_SCENES: Record<StorySceneId, StorySceneDef> = {
  ch0_intro: {
    id: 'ch0_intro',
    chapter: 0,
    actCode: 'PROLOGUE',
    titleZh: '序章 · 雾夜降临',
    subtitleZh: '紫藤石城上空的暗月裂隙',
    backdrop: 'town',
    summaryZh: '主角抵达安息镇，炼金师澄月道出昨夜暗月裂隙重启的危机，并埋下十年前铁卫团覆灭的悬念。',
    reward: { gold: 180, sunstone: 4 },
    lines: [
      {
        speaker: 'narrator',
        side: 'center',
        text: '边境石城「安息镇」——十年前曾因「暗月之夜」险些化作焦土，如今紫藤花开满钟楼，却在昨夜子时被一道血紫色裂隙再次撕开天幕。',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '凝视裂隙',
        text: '{originLine}',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '急切',
        text: '你终于赶到了，{heroName}！我是安息镇的守阵炼金师澄月。昨夜东边晨风原野的封印石柱突然崩碎，魔物正借着血月潮汐涌向城门。',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '冷静',
        text: '这股紫黑色的深渊气息绝非普通哥布林能掀起的。十年前安息镇究竟埋着什么？',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '欲言又止',
        text: '……那是禁忌的旧事，现在城墙撑不了太久。请先去广场左侧找【铁匠·铁砧】替你的{weaponName}淬火，再去晨风原野查明裂隙源头——一切真相，都会在原野尽头显露。',
      },
    ],
  },

  ch1_blacksmith: {
    id: 'ch1_blacksmith',
    chapter: 1,
    actCode: 'ACT I',
    titleZh: '第一章 · 铁砧的誓言',
    subtitleZh: '旧战友的叹息与开锋之火',
    backdrop: 'town',
    summaryZh: '铁匠铁砧认出主角兵器，透露暗月领主马拉科尔曾是十年前守城的英雄战友，并赠予淬火材料。',
    reward: { gold: 260, sunstone: 6, soulCrystal: 3 },
    lines: [
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '豪爽惊叹',
        text: '{blacksmithLine}',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '追问',
        text: '铁砧大叔，澄月不肯细说十年前的事。那个被镇民称作「暗月领主」的马拉科尔，究竟是什么人？',
      },
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '沉重',
        text: '……唉。十年前暗月降临时，马拉科尔曾是挡在所有人最前面的铁卫副团长。为了把裂隙堵回试炼回廊，他和团长瓦尔哈拉一起冲进了黑雾——可出来的，只剩下披着暗月铠甲的怪物。',
      },
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '坚定',
        text: '拿好这袋晨曦石和魂晶！把{weaponName}强化起来，去东边的【晨风原野】劈开血雾吧——如果他还剩一丝清醒，也一定希望有人替他斩断那道诅咒。',
      },
    ],
  },

  ch2_wilds_clear: {
    id: 'ch2_wilds_clear',
    chapter: 2,
    actCode: 'ACT II',
    titleZh: '第二章 · 血月晨风',
    subtitleZh: '深渊残片上的使徒徽记',
    backdrop: 'town',
    summaryZh: '晨风原野清剿完毕，从深渊残骸中发现了刻有「第七使徒」符文的紫晶碎片，线索指向港口外的紫藤古墓。',
    reward: { gold: 420, sunstone: 8, soulCrystal: 5, chaosCore: 2, statPoints: 3 },
    lines: [
      {
        speaker: 'merchant',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'merchant',
        moodZh: '震惊',
        text: '乖乖！{heroName}你真把晨风原野的深渊柱给掀了？等等——你手里捡回来的这块紫晶残片，上面刻的不是暗月徽章……',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '脸色骤变',
        text: '七翼炽天使纹章……不可能！「第七使徒 · 虚空织天使」早在百年前就该被放逐到次元裂隙之外了！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '锐利',
        text: '也就是说，马拉科尔背后还有真正的操盘手。这块紫晶的魔力波动正指向东区港口外的【紫藤古墓】。',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '沉声',
        text: '紫藤古墓埋葬着十年前阵亡的铁卫团先烈……甚至包括老团长瓦尔哈拉的陵寝。{heroName}，去港口乘渡船前往【紫藤古墓】吧，绝不能让使徒亵渎英灵！',
      },
    ],
  },

  ch3_crypt_boss: {
    id: 'ch3_crypt_boss',
    chapter: 3,
    actCode: 'ACT III',
    titleZh: '紫藤古墓 · 英灵悲歌',
    subtitleZh: '亡灵圣骑 · 瓦尔哈拉现身',
    backdrop: 'crypt',
    summaryZh: '在紫藤古墓最深处，遭遇被虚空魔力强行唤醒的前代铁卫团长瓦尔哈拉。',
    lines: [
      {
        speaker: 'boss_wraith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_wraith',
        moodZh: '痛苦嘶鸣',
        text: '擅闯陵寝者……退下！我的躯壳已被虚空丝线束缚……快逃，别靠近王座……！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_wraith',
        moodZh: '决意',
        text: '你是铁卫团老团长瓦尔哈拉！别怕，用我的{weaponName}替你斩断使徒的傀儡丝线！',
      },
    ],
  },

  ch3_crypt_clear: {
    id: 'ch3_crypt_clear',
    chapter: 3,
    actCode: 'ACT III',
    titleZh: '第三章 · 紫藤亡魂的遗言',
    subtitleZh: '尘封十年的惊天反转',
    backdrop: 'crypt',
    summaryZh: '击败亡灵圣骑后，瓦尔哈拉恢复片刻清明，道出马拉科尔其实是甘愿以身镇魔的守门人，并指向炽焰矿坑的虚空熔炉。',
    reward: { gold: 650, soulCrystal: 6, chaosCore: 3, runeStone: 2, statPoints: 3 },
    lines: [
      {
        speaker: 'boss_wraith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_wraith',
        moodZh: '释然',
        text: '咳……好凌厉的身手。谢谢你，{classTitle}……在我彻底消散前，记住这个真相：十年前，马拉科尔没有背叛安息镇！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_wraith',
        moodZh: '震动',
        text: '什么？！镇上人人都以为是他引来了暗月之灾！',
      },
      {
        speaker: 'boss_wraith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_wraith',
        moodZh: '嘱托',
        text: '真正的灾难是第七使徒「萨拉菲尔」。马拉科尔自愿吞下暗月核心，用自己的身躯把使徒锁死在王座之下……但地底【炽焰矿坑】的虚空熔炉正在强行抽干他的封印！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_wraith',
        moodZh: '抉择时刻',
        text: '面对即将消散的昔日英雄瓦尔哈拉，你决定如何送他最后一程？',
        choiceKey: 'crypt_verdict',
        choices: [
          {
            value: 'absolve',
            labelZh: '✦ 举起兵器行骑士礼，以星光安魂超度',
            hintZh: '额外获赠 魂晶×6 + 晨曦石×8（铁卫英灵祝福）',
            replySpeaker: 'boss_wraith',
            replyText: '「……多谢你的敬意。愿铁卫的星光永远护佑你的背影。去炽焰矿坑，粉碎那座熔炉吧！」',
            bonusSoulCrystal: 6,
            bonusSunstone: 8,
          },
          {
            value: 'execute',
            labelZh: '⚔ 誓言血债血偿，取下他的战勋作为讨伐使徒的证物',
            hintZh: '额外获赠 金币+450 G + 混元核×2（复仇烈焰）',
            replySpeaker: 'boss_wraith',
            replyText: '「哈哈……好一个狠绝的战意！带上我的战勋，连同铁卫团未尽的怒火，一起轰穿使徒的胸膛！」',
            bonusGold: 450,
            bonusChaosCore: 2,
          },
        ],
      },
    ],
  },

  ch4_volcano_boss: {
    id: 'ch4_volcano_boss',
    chapter: 4,
    actCode: 'ACT IV',
    titleZh: '炽焰矿坑 · 熔核咆哮',
    subtitleZh: '熔岩巨像 · 伊格尼斯苏醒',
    backdrop: 'volcano',
    summaryZh: '炽焰矿坑深处，守护虚空能量熔炉的熔岩巨像苏醒阻拦。',
    lines: [
      {
        speaker: 'boss_golem',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_golem',
        moodZh: '地动山摇',
        text: '轰隆隆——凡人休想靠近星穹熔炉！此地热量皆献祭于七翼使徒降临大典！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_golem',
        moodZh: '冷笑',
        text: '献祭？今天我就把你连同这座熔炉一起拆成废铁！',
      },
    ],
  },

  ch4_volcano_clear: {
    id: 'ch4_volcano_clear',
    chapter: 4,
    actCode: 'ACT IV',
    titleZh: '第四章 · 熔核觉醒',
    subtitleZh: '星穹密钥重光与二觉共鸣',
    backdrop: 'volcano',
    summaryZh: '击碎熔岩巨像夺回星穹密钥，主角力量实现二觉级跃迁，准备踏入暗月试炼殿直面马拉科尔。',
    reward: { gold: 880, chaosCore: 4, runeStone: 4, bonusEquipRarity: 'starlight', statPoints: 4 },
    lines: [
      {
        speaker: 'narrator',
        side: 'center',
        text: '熔岩巨像轰然崩塌，一枚灼热璀璨的蓝金晶体——「星穹密钥」从熔核中腾空而起，化作流光没入你的体内！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '力量沸腾',
        text: '{awakeningLine}',
      },
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '狂喜',
        text: '好家伙！连我在安息镇广场都感觉到了地底的星光震动！{heroName}，这股境界已经触及传说中的「二次真觉醒」了！',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '肃穆',
        text: '熔炉虽毁，但暗月王座的封印已到达极限……{heroName}，是时候踏入广场上的紫色【试炼回廊】了。无论里面等待着什么，我会用全部星辰炼金术守在门外。',
      },
    ],
  },

  ch5_trials_boss: {
    id: 'ch5_trials_boss',
    chapter: 5,
    actCode: 'ACT V',
    titleZh: '暗月王座 · 宿命拔刃',
    subtitleZh: '暗月领主 · 马拉科尔',
    backdrop: 'sanctum',
    summaryZh: '主角与暗月领主马拉科尔在王座正面对决。',
    lines: [
      {
        speaker: 'boss_malakor',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_malakor',
        moodZh: '威压全开',
        text: '你终究走到了这里，{classTitle}……瓦尔哈拉那家伙，把真相都告诉你了吧？',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_malakor',
        moodZh: '直视',
        text: '你独自扛了十年的骂名与侵蚀！现在停手吧，我们一起重新加固封印！',
      },
      {
        speaker: 'boss_malakor',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_malakor',
        moodZh: '狂笑悲壮',
        text: '晚了！暗月已噬尽我的理智——若你连现在的我都斩不断，又凭什么去面对即将破封的第七使徒？！拔出你的{weaponName}，全力证明给我看！！',
      },
    ],
  },

  ch5_trials_clear: {
    id: 'ch5_trials_clear',
    chapter: 5,
    actCode: 'ACT V',
    titleZh: '第五章 · 暗月决断与使徒降临',
    subtitleZh: '十年守护落幕，第七使徒撕裂天穹',
    backdrop: 'sanctum',
    summaryZh: '马拉科尔欣慰倒下并托付最后星力，澄月赶到道出十年苦衷；高空裂隙骤然洞开，第七使徒·虚空织天使正式宣战！',
    reward: { gold: 1200, chaosCore: 5, runeStone: 5, apostleMarks: 3, statPoints: 4 },
    lines: [
      {
        speaker: 'boss_malakor',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_malakor',
        moodZh: '解脱微笑',
        text: '……好一击。十年了，我终于可以卸下这副沉重的暗月铠甲了。澄月……这孩子，比我们当年更强啊……',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '含泪',
        text: '马拉科尔……！对不起，{heroName}，我一直瞒着你。十年前正是我亲手协助他设下活人封印，因为我怕一旦说出真相，镇民会陷入绝望……',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '直面澄月',
        text: '面对一直独自背负秘密的炼金师澄月，你作何回应？',
        choiceKey: 'moon_trust',
        choices: [
          {
            value: 'trust',
            labelZh: '✦ 伸手扶起她：「你们已经守住了十年，剩下的交给我」',
            hintZh: '澄月感动赠予【星辉护佑】混元核×4 + 魂晶×8',
            replySpeaker: 'alchemist',
            replyText: '「……谢谢你，{heroName}。从这一刻起，我不再隐瞒任何秘密——我的全部炼金法阵都将为你开启！」',
            bonusChaosCore: 4,
            bonusSoulCrystal: 8,
          },
          {
            value: 'question',
            labelZh: '⚡ 冷静直视：「别再独自决定别人的牺牲，这次我们并肩正面击溃它」',
            hintZh: '澄月幡然醒悟，全额取出镇库军资 金币+800 G + 晨曦石×10',
            replySpeaker: 'alchemist',
            replyText: '「你说得对……逃避与隐瞒换不来真正的黎明。拿上镇库全部军资，这一战，安息镇全员与你并肩！」',
            bonusGold: 800,
            bonusSunstone: 10,
          },
        ],
      },
      {
        speaker: 'boss_apostle',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_apostle',
        moodZh: '灭世降临',
        text: '——可笑的虫豸。锁链既断，吾「第七使徒 · 虚空织天使萨拉菲尔」重临世间！安息镇将在虚空圣光中化作尘埃！',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '全员备战',
        text: '它在东区港口上空展开了「虚空使徒圣殿」！{heroName}，请前往港口开启【三阶段使徒团本】，给十年前的噩梦画上真正的句号！',
      },
    ],
  },

  ch6_raid_prelude: {
    id: 'ch6_raid_prelude',
    chapter: 6,
    actCode: 'ACT VI',
    titleZh: '第六章 · 使徒攻坚战',
    subtitleZh: '安息镇全员总动员',
    backdrop: 'raid',
    summaryZh: '全镇伙伴支援出征，主角踏入虚空使徒圣殿直面三阶段使徒萨拉菲尔。',
    lines: [
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '热血呐喊',
        text: '炉火烧到最旺了！{heroName}，你只管往前冲，把那只自以为是的七翼鸟人从天上轰下来！',
      },
      {
        speaker: 'merchant',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'merchant',
        moodZh: '豪气',
        text: '今天的药水算我阿栗请客！打完记得活着回来喝庆功酒啊！',
      },
      {
        speaker: 'boss_apostle',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_apostle',
        moodZh: '俯视众生',
        text: '先能击碎吾之深渊柱与双生虚空能量球再说吧——凡人，沐浴在终焉裁决的紫光下颤抖吧！',
      },
    ],
  },

  ch6_raid_clear: {
    id: 'ch6_raid_clear',
    chapter: 7,
    actCode: 'EPILOGUE',
    titleZh: '终章 · 安息镇的黎明',
    subtitleZh: '弑神凯旋与新的远征',
    backdrop: 'town',
    summaryZh: '虚空织天使彻底陨落，安息镇重迎晨曦；全镇欢庆，开启无尽深渊塔与星渊轮回终局挑战！',
    reward: {
      gold: 2200,
      chaosCore: 8,
      runeStone: 8,
      apostleMarks: 5,
      bonusEquipRarity: 'mythic',
      statPoints: 6,
    },
    lines: [
      {
        speaker: 'boss_apostle',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_apostle',
        moodZh: '难以置信',
        text: '不可能……区区凡人之躯，竟能斩断第七使徒的虚空光翼……！安息镇的星火……竟如此灼人……！',
      },
      {
        speaker: 'narrator',
        side: 'center',
        text: '随着虚空织天使化作万千光尘消散，盘踞在安息镇上空长达十年的血色阴霾轰然散尽。第一缕金色晨光洒在紫藤钟楼与中央罗盘广场之上。',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '喜极而泣',
        text: '{epilogueAlchemistLine}',
      },
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '大笑',
        text: '老团长瓦尔哈拉和马拉科尔在天之灵，今天终于能安心喝上一杯了！{heroName}，这件由使徒核心锻成的【毕业神话神装】，只有你配得上！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '望向远方',
        text: '这只是新的起点。港口外的「霜月冰川」与云端的「天界浮空城」正传来奇异的共鸣——我的冒险，绝不止步于此！',
      },
    ],
  },

  ch9_frost_prelude: {
    id: 'ch9_frost_prelude',
    chapter: 8,
    actCode: 'ACT IX',
    titleZh: '第九章 · 冰封的圣约',
    subtitleZh: '霜月冰川 · 初代大魔导的悲歌',
    backdrop: 'frost',
    summaryZh: '踏入极光笼罩的霜月冰川，澄月揭晓冰霜女皇弗蕾雅竟是百年前以身镇封寒潮的初代大魔导！',
    reward: { gold: 650, chaosCore: 3, runeStone: 3 },
    lines: [
      {
        speaker: 'narrator',
        side: 'center',
        text: '越过边境冰峡，极光在墨蓝夜幕中如绸带流淌。整座古代神殿被万年蓝冰冻结，唯有符文火盆仍在寒风中幽幽燃烧。',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '震惊',
        text: '{heroName}，这股冰晶魔力……竟然和古籍里记载的「初代星穹大魔导 · 弗蕾雅」一模一样！百年前为了阻止天界失控的寒潮，她将自己连同裂隙一起冰封在此！',
      },
      {
        speaker: 'boss_frost_queen',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_frost_queen',
        moodZh: '冰冷回响',
        text: '……擅闯霜月圣约的凡人……既然你们击碎了暗月与虚空，那便用你们手中的{weaponName}证明——你们有资格直面云端之上的「六翼裁决者」！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_frost_queen',
        moodZh: '迎战',
        text: '云端之上还有真正的幕后黑手？好——弗蕾雅，让我斩碎困住你百年的寒冰吧！',
      },
    ],
  },

  ch9_frost_clear: {
    id: 'ch9_frost_clear',
    chapter: 8,
    actCode: 'ACT IX',
    titleZh: '第九章 · 破冰抉择',
    subtitleZh: '霜月极光套装与天界坐标',
    backdrop: 'frost',
    summaryZh: '冰霜女皇弗蕾雅的寒冰王座崩解，她将通往天界浮空城的云桥密钥交予主角，等待主角做出霜月抉择。',
    reward: {
      gold: 2600,
      chaosCore: 8,
      runeStone: 8,
      apostleMarks: 3,
      bonusEquipRarity: 'mythic',
      themeSet: 'frost',
      statPoints: 5,
    },
    lines: [
      {
        speaker: 'boss_frost_queen',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_frost_queen',
        moodZh: '神智清明',
        text: '……好温暖的战意。百年寒霜终于松动了。听着，{classTitle}——十年前降下暗月、指使第七使徒的真正源头，是盘踞在【天界浮空城】的堕落首席天使「塞拉菲姆」。',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_frost_queen',
        moodZh: '霜月抉择',
        text: '弗蕾雅胸口的「绝对零度神核」正在缓缓剥离。你要如何处置这份百年冰霜之力？',
        choiceKey: 'frost_oath',
        choices: [
          {
            value: 'awaken',
            labelZh: '❄️ 以星火融冰，唤醒弗蕾雅并邀她守护安息镇',
            hintZh: '仁慈线：获得 +600 G 与 魂晶×8，天界终章将得弗蕾雅极光援护！',
            replySpeaker: 'boss_frost_queen',
            replyText: '……竟然愿意为一个被世界遗忘百年的冰霜魔女留下一缕余温？好，这件【霜月极光神话装】归你，登天之战，我的极光将为你照亮云桥！',
            bonusGold: 600,
            bonusSoulCrystal: 8,
          },
          {
            value: 'seize',
            labelZh: '💎 彻底汲取绝对零度神核，化作弑神极限战力',
            hintZh: '霸道线：获得 +600 G 与 混元核×6，以绝对冰霜威压直逼天界！',
            replySpeaker: 'boss_frost_queen',
            replyText: '哼……果决如刀。想要弑杀天界六翼，确实需要这份冷酷的觉悟！拿去吧，连同我百年的执念一起，去捅穿那座伪善的浮空圣殿！',
            bonusGold: 600,
            bonusChaosCore: 6,
          },
        ],
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '仰望云端',
        text: '云桥密钥已激活！{heroName}，港口飞空艇与世界传送石已锁定【☁️ 天界浮空城】的坐标——最终决战就在云端之上！',
      },
    ],
  },

  ch10_skycity_prelude: {
    id: 'ch10_skycity_prelude',
    chapter: 9,
    actCode: 'ACT X',
    titleZh: '第十章 · 云端圣殿',
    subtitleZh: '天界浮空城 · 堕翼裁决者现身',
    backdrop: 'skycity',
    summaryZh: '登上云海之上的黄金大理石浮空城，六翼堕天使塞拉菲姆现身宣判人间试炼的最终真相！',
    reward: { gold: 880, chaosCore: 4, runeStone: 4 },
    lines: [
      {
        speaker: 'narrator',
        side: 'center',
        text: '万丈云海翻涌，金纹大理石云桥悬于天穹。圣洁的天使浮雕列队两侧，远处浮空岛瀑布如银河倾泻——然而空气中却弥漫着令人窒息的紫金神威。',
      },
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '震撼',
        text: '老天爷……传说中诸神居所「天界浮空城」竟然真的存在！可你看前面那个六翼身影——他的光环已经碎裂，下翼沾满了深渊紫血！',
      },
      {
        speaker: 'boss_seraphim',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_seraphim',
        moodZh: '冷傲俯视',
        text: '凡尘的{classTitle}，你能踏碎暗月、虚空与霜月站到云桥之上，确实超出了天界的演算。所谓的灾厄，不过是筛选「新神容器」的熔炉！',
      },
      {
        speaker: 'hero',
        side: 'left',
        leftActor: 'hero',
        rightActor: 'boss_seraphim',
        moodZh: '剑指苍穹',
        text: '拿整座安息镇的性命当筛选熔炉？！塞拉菲姆，今天我就用凡人的{weaponName}，把你这六只伪神的羽翼全部斩落！',
      },
    ],
  },

  ch10_skycity_clear: {
    id: 'ch10_skycity_clear',
    chapter: 9,
    actCode: 'TRUE END',
    titleZh: '真结局 · 苍穹裁决者',
    subtitleZh: '堕翼陨落，凡尘纪元开启',
    backdrop: 'skycity',
    summaryZh: '六翼堕天使塞拉菲姆陨落云海，主角加冕终极称号【☁️ 苍穹裁决者】，迎来由全部三大剧情分支共同铸就的真结局！',
    reward: {
      gold: 3500,
      chaosCore: 12,
      runeStone: 12,
      apostleMarks: 6,
      bonusEquipRarity: 'mythic',
      themeSet: 'skycity',
      statPoints: 8,
    },
    lines: [
      {
        speaker: 'boss_seraphim',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'boss_seraphim',
        moodZh: '释然崩解',
        text: '……碎裂的光环……竟被凡人之手彻底斩断了……原来不需要神谕，你们自己就足以照亮苍穹……去吧，新的「苍穹裁决者」……',
      },
      {
        speaker: 'narrator',
        side: 'center',
        text: '六翼堕天使化作漫天金羽散入云海，困扰安息镇百年的天界枷锁轰然粉碎。阳光穿透云层，将整片大陆照得通透如金。',
      },
      {
        speaker: 'alchemist',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'alchemist',
        moodZh: '热泪盈眶',
        text: '{trueEndingLine}',
      },
      {
        speaker: 'blacksmith',
        side: 'right',
        leftActor: 'hero',
        rightActor: 'blacksmith',
        moodZh: '豪迈大笑',
        text: '痛快！！收下这件由天界神钢锻造的【天界圣裁·终极神话神装】和【☁️ 苍穹裁决者】称号吧！全大陆都会记住你的名字，{heroName}！',
      },
    ],
  },
};

export const STORY_SCENE_ORDER: StorySceneId[] = [
  'ch0_intro',
  'ch1_blacksmith',
  'ch2_wilds_clear',
  'ch3_crypt_boss',
  'ch3_crypt_clear',
  'ch4_volcano_boss',
  'ch4_volcano_clear',
  'ch5_trials_boss',
  'ch5_trials_clear',
  'ch6_raid_prelude',
  'ch6_raid_clear',
  'ch9_frost_prelude',
  'ch9_frost_clear',
  'ch10_skycity_prelude',
  'ch10_skycity_clear',
];

function getActorInfo(actor: StoryActorId, heroClass: HeroClassId, heroName: string): { name: string; title: string; portrait: string | null } {
  if (actor === 'hero') {
    const meta = CLASS_META[heroClass];
    return {
      name: heroName || meta.nameZh,
      title: CLASS_LORE[heroClass].classTitle,
      portrait: meta.portraitSrc,
    };
  }
  return ACTOR_META[actor];
}

function fillTemplate(
  raw: string,
  heroClass: HeroClassId,
  heroName: string,
  choices: Record<string, string>,
): string {
  const lore = CLASS_LORE[heroClass];
  const trusted = choices.moon_trust !== 'question';
  const absolved = choices.crypt_verdict !== 'execute';
  const frostAwakened = choices.frost_oath !== 'seize';
  const epilogueAlchemistLine = trusted
    ? `我们真的赢了，${heroName || lore.classTitle}！${absolved ? '你在古墓送给瓦尔哈拉团长的星光安魂礼，此刻仿佛化作了整座安息镇的晨风。' : '你带着铁卫团的战勋击穿了使徒，用最耀眼的方式完成了复仇与救赎。'}谢谢你愿意相信我，守护了我们所有人的黎明！`
    : `你兑现了在王座上的诺言，${heroName || lore.classTitle}——不再有任何人需要独自承担牺牲！${absolved ? '瓦尔哈拉与马拉科尔的星光终于得以安息。' : '铁卫团十年的血债终于得以彻底清算。'}从今天起，安息镇永远是你的归处！`;
  const trueEndingLine = `${frostAwakened ? '弗蕾雅大魔导正用极光修复边境天幕，' : '你体内澎湃的绝对零度神核已震慑整个天穹，'}${trusted ? '安息镇的每一盏灯火都在为你欢呼！' : '所有旧日阴谋已被你亲手粉碎！'}${absolved ? '瓦尔哈拉与马拉科尔的英魂在星空中微笑——' : '铁卫团十年的血誓已响彻苍穹——'}欢迎凯旋，${heroName || lore.classTitle}！`;

  return raw
    .replace(/\{heroName\}/g, heroName || lore.classTitle)
    .replace(/\{classTitle\}/g, lore.classTitle)
    .replace(/\{weaponName\}/g, lore.weaponName)
    .replace(/\{originLine\}/g, lore.originLine)
    .replace(/\{blacksmithLine\}/g, lore.blacksmithLine)
    .replace(/\{awakeningLine\}/g, lore.awakeningLine)
    .replace(/\{epilogueAlchemistLine\}/g, epilogueAlchemistLine)
    .replace(/\{trueEndingLine\}/g, trueEndingLine);
}

export function getChapterMeta(chapter: number, heroClass: HeroClassId): StoryChapterMeta {
  const idx = Math.max(0, Math.min(STORY_CHAPTERS.length - 1, chapter));
  const raw = STORY_CHAPTERS[idx];
  const lore = CLASS_LORE[heroClass];
  return {
    ...raw,
    objective: raw.objective.replace(/\{weaponName\}/g, lore.weaponName),
    hint: raw.hint.replace(/\{weaponName\}/g, lore.weaponName),
  };
}

export function resolveStoryScene(
  sceneId: StorySceneId,
  heroClass: HeroClassId,
  heroName: string,
  choices: Record<string, string> = {},
): ResolvedStoryScene {
  const def = STORY_SCENES[sceneId];
  const lines: ResolvedStoryLine[] = def.lines.map((ln) => {
    const sp = getActorInfo(ln.speaker, heroClass, heroName);
    const leftInfo = ln.leftActor ? getActorInfo(ln.leftActor, heroClass, heroName) : null;
    const rightInfo = ln.rightActor ? getActorInfo(ln.rightActor, heroClass, heroName) : null;
    return {
      speakerId: ln.speaker,
      speakerName: sp.name,
      speakerTitle: sp.title,
      side: ln.side,
      leftPortrait: leftInfo?.portrait ?? null,
      leftName: leftInfo?.name ?? '',
      rightPortrait: rightInfo?.portrait ?? null,
      rightName: rightInfo?.name ?? '',
      moodZh: ln.moodZh,
      text: fillTemplate(ln.text, heroClass, heroName, choices),
      choiceKey: ln.choiceKey,
      choices: ln.choices?.map((ch) => {
        const rep = getActorInfo(ch.replySpeaker, heroClass, heroName);
        return {
          ...ch,
          replyText: fillTemplate(ch.replyText, heroClass, heroName, choices),
          replySpeakerName: rep.name,
          replyPortrait: rep.portrait,
        };
      }),
    };
  });

  return {
    id: def.id,
    chapter: def.chapter,
    actCode: def.actCode,
    titleZh: def.titleZh,
    subtitleZh: def.subtitleZh,
    backdrop: def.backdrop,
    summaryZh: def.summaryZh,
    reward: def.reward,
    lines,
  };
}

export interface GrantStoryRewardResult {
  granted: boolean;
  gold: number;
  statPoints: number;
  apostleMarks: number;
  equip: EquipItem | null;
  summaryParts: string[];
}

export function grantStorySceneReward(
  sceneId: StorySceneId,
  seenScenes: string[],
  inv: RpgInventoryState,
  heroClass: HeroClassId,
  rng: () => number = Math.random,
): GrantStoryRewardResult {
  if (seenScenes.includes(sceneId)) {
    return { granted: false, gold: 0, statPoints: 0, apostleMarks: 0, equip: null, summaryParts: [] };
  }
  seenScenes.push(sceneId);
  const reward = STORY_SCENES[sceneId].reward;
  if (!reward) {
    return { granted: true, gold: 0, statPoints: 0, apostleMarks: 0, equip: null, summaryParts: [] };
  }

  const parts: string[] = [];
  if (reward.gold > 0) parts.push(`+${reward.gold} G`);
  if (reward.sunstone) {
    inv.materials.sunstone += reward.sunstone;
    parts.push(`晨曦石×${reward.sunstone}`);
  }
  if (reward.soulCrystal) {
    inv.materials.soulCrystal += reward.soulCrystal;
    parts.push(`魂晶×${reward.soulCrystal}`);
  }
  if (reward.chaosCore) {
    inv.materials.chaosCore += reward.chaosCore;
    parts.push(`混元核×${reward.chaosCore}`);
  }
  if (reward.runeStone) {
    inv.materials.runeStone += reward.runeStone;
    parts.push(`律石×${reward.runeStone}`);
  }
  const marks = reward.apostleMarks ?? 0;
  if (marks > 0) {
    inv.apostleMarks = (inv.apostleMarks ?? 0) + marks;
    parts.push(`使徒印记×${marks}`);
  }
  if (reward.statPoints) {
    parts.push(`自由属性点+${reward.statPoints}`);
  }

  let equip: EquipItem | null = null;
  if (reward.bonusEquipRarity) {
    equip = generateDungeonLoot(
      true,
      reward.bonusEquipRarity === 'mythic' ? 'inferno' : 'abyss',
      rng,
      heroClass,
      reward.bonusEquipRarity === 'mythic' ? 8 : 3,
      reward.themeSet,
    );
    equip.rarity = reward.bonusEquipRarity;
    if (reward.bonusEquipRarity === 'mythic') {
      equip.name = equip.name.replace(/^[^·]+·/, '神话 ·');
      equip.enhance = Math.max(equip.enhance, 12);
      equip.baseAtk = Math.round(equip.baseAtk * 1.28);
      equip.baseHp = Math.round(equip.baseHp * 1.24);
    } else if (reward.bonusEquipRarity === 'starlight') {
      equip.name = equip.name.replace(/^[^·]+·/, '星辉 ·');
      equip.enhance = Math.max(equip.enhance, 8);
    }
    if (inv.backpack.length < 24) inv.backpack.push(equip);
    else if (inv.stash.length < 64) inv.stash.push(equip);
    parts.push(`【${equip.name} +${equip.enhance}】`);
  }

  return {
    granted: true,
    gold: reward.gold,
    statPoints: reward.statPoints ?? 0,
    apostleMarks: marks,
    equip,
    summaryParts: parts,
  };
}

export interface DungeonUnlockState {
  wilds: boolean;
  crypt: boolean;
  volcano: boolean;
  trials: boolean;
  raid: boolean;
  tower: boolean;
  rift: boolean;
  arena: boolean;
  frost: boolean;
  skycity: boolean;
}

/**
 * Progressive story-gated dungeon visibility.
 * Dungeons whose main story chapter has not been reached yet remain completely hidden
 * unless `unlockAll` (the optional Settings test toggle) is enabled.
 */
export function getDungeonUnlocks(opts: {
  chapter: number;
  wildsCleared: boolean;
  bossCleared: boolean;
  apostleCleared: boolean;
  storySeen?: string[];
  unlockAll?: boolean;
}): DungeonUnlockState {
  if (opts.unlockAll) {
    return {
      wilds: true,
      crypt: true,
      volcano: true,
      trials: true,
      raid: true,
      tower: true,
      rift: true,
      arena: true,
      frost: true,
      skycity: true,
    };
  }
  const seen = opts.storySeen ?? [];
  const ch = opts.chapter;
  const wilds = ch >= 2 || opts.wildsCleared || seen.includes('ch1_blacksmith');
  const crypt = ch >= 3 || opts.wildsCleared || seen.includes('ch2_wilds_clear');
  const volcano = ch >= 4 || seen.includes('ch3_crypt_clear');
  const trials = ch >= 5 || opts.bossCleared || seen.includes('ch4_volcano_clear');
  const raid = ch >= 6 || opts.apostleCleared || seen.includes('ch5_trials_clear');
  const frost = ch >= 8 || opts.apostleCleared || seen.includes('ch6_raid_clear');
  const skycity = ch >= 9 || seen.includes('ch9_frost_clear');
  return {
    wilds,
    crypt,
    volcano,
    trials,
    raid,
    tower: raid,
    rift: raid,
    arena: wilds,
    frost,
    skycity,
  };
}
