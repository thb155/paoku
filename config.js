window.SweetDash = window.SweetDash || {};

(function (SD) {
  const STORAGE_KEY = 'sweet_dash_save_v2';
  const LEGACY_KEY = 'sweet_dash_save_v1';

  SD.CONST = {
    LANE_WIDTH: 2.35,
    TRACK_HALF_WIDTH: 3.7,
    BASE_SPEED: 26,
    MAX_SPEED: 62,
    SPEED_ACCEL: 0.4,
    GRAVITY: 46,
    JUMP_VEL: 16.6,
    FAST_DROP_VEL: -32,
    ROLL_DURATION: 0.6,
    TRAIN_HEIGHT: 2.35,
    BARRIER_HEIGHT: 1.05,
    ARCH_CLEAR_HEIGHT: 1.05,
    JETPACK_HEIGHT: 5.6,
    DRAW_DISTANCE: 140,
    SPAWN_Z: 132,
    ZONE_LENGTH: 300 // Switch zone every 300m (Temple Run style!)
  };

  SD.CHARACTERS = [
    {
      id: 'sakura',
      name: '元气少女',
      emoji: '🎀',
      desc: '粉色卫衣与元气马尾 · 均衡手感',
      perkText: '天生元气：开局手感轻盈',
      perk: {},
      price: 0,
      colors: {
        hair: '#4a2c40',
        skin: '#ffe0cc',
        outfit: '#ff6b9d',
        accent: '#fff0f5',
        shoes: '#ff477e',
        earType: 'bow',
        earColor: '#ff3b7f'
      }
    },
    {
      id: 'kitty',
      name: '软萌小猫',
      emoji: '🐱',
      desc: '奶油猫耳配天蓝外套 · 轻功小能手',
      perkText: '专属被动：跳跃高度 +8%',
      perk: { jumpBonus: 0.08 },
      price: 120,
      colors: {
        hair: '#fff3d6',
        skin: '#ffe6d5',
        outfit: '#5bc0eb',
        accent: '#ffffff',
        shoes: '#3a86ff',
        earType: 'cat',
        earColor: '#ffd6a5'
      }
    },
    {
      id: 'bunny',
      name: '兔耳甜心',
      emoji: '🐰',
      desc: '软绵绵长兔耳 · 吸金小雷达',
      perkText: '专属被动：磁铁吸附范围 +35%',
      perk: { magnetRangeBonus: 0.35 },
      price: 260,
      colors: {
        hair: '#f4e4ff',
        skin: '#ffe5d9',
        outfit: '#a67cff',
        accent: '#ffd6eb',
        shoes: '#8338ec',
        earType: 'bunny',
        earColor: '#ffffff'
      }
    },
    {
      id: 'bear',
      name: '草莓小熊',
      emoji: '🍓',
      desc: '圆圆小熊耳+草莓围巾 · 财富小熊',
      perkText: '专属被动：宝石金币概率翻倍',
      perk: { gemBonus: 0.08 },
      price: 420,
      colors: {
        hair: '#a66d4f',
        skin: '#ffe1c6',
        outfit: '#ff4d6d',
        accent: '#fff3b0',
        shoes: '#c9184a',
        earType: 'bear',
        earColor: '#b97a57'
      }
    },
    {
      id: 'princess',
      name: '星月公主',
      emoji: '👑',
      desc: '鎏金皇冠与星纱礼裙 · 终极梦幻角色',
      perkText: '专属被动：开局自带护盾 + 得分 +20%',
      perk: { startShield: true, scoreBonus: 0.2 },
      price: 880,
      colors: {
        hair: '#ffd97d',
        skin: '#ffe5d4',
        outfit: '#7b61ff',
        accent: '#fff6cc',
        shoes: '#f72585',
        earType: 'crown',
        earColor: '#ffd166'
      }
    }
  ];

  // Also used as the dynamic Temple-Run style Zones!
  SD.THEMES = [
    {
      id: 'sakura',
      name: '樱花大道',
      emoji: '🌸',
      desc: '蓝天白云与漫天樱花 · 经典均衡赛道',
      zoneTip: '经典热身 · 樱花微风伴你前行',
      zoneRule: 'balanced',
      price: 0,
      skyTop: '#58b4ff',
      skyMid: '#a9dcff',
      skyBottom: '#ffd6e8',
      fogColor: 'rgba(255, 224, 238, 0.72)',
      sunColor: '#fff9d6',
      sunGlow: 'rgba(255, 240, 180, 0.5)',
      cityFar: '#b2a6d8',
      cityNear: '#d6a8cc',
      groundSide: '#86cc92',
      groundStripe: '#78bf84',
      trackBase: '#5d576e',
      trackAlt: '#524c63',
      railColor: '#d9dce6',
      laneLine: 'rgba(255, 255, 255, 0.62)',
      curbA: '#ff8fab',
      curbB: '#ffffff',
      sleeper: '#7c6e8f',
      particleType: 'petal',
      particleColor: '#ffb3c6',
      trainColors: ['#ff758f', '#56b4f5', '#6bcb77', '#ffb74d']
    },
    {
      id: 'sunset',
      name: '落日高架',
      emoji: '🌇',
      desc: '橘子汽水晚霞 · 车顶斜坡狂欢模式',
      zoneTip: '车顶狂欢 · 斜坡列车增多，高空冲刺！',
      zoneRule: 'rooftop',
      price: 180,
      skyTop: '#4c3282',
      skyMid: '#cc628c',
      skyBottom: '#ffae63',
      fogColor: 'rgba(255, 186, 128, 0.65)',
      sunColor: '#ffe082',
      sunGlow: 'rgba(255, 168, 92, 0.6)',
      cityFar: '#6d407c',
      cityNear: '#4a285c',
      groundSide: '#7e527a',
      groundStripe: '#6e456b',
      trackBase: '#493556',
      trackAlt: '#3e2c4a',
      railColor: '#ffd8a8',
      laneLine: 'rgba(255, 224, 178, 0.62)',
      curbA: '#ff9f43',
      curbB: '#fff0d6',
      sleeper: '#6d4e7d',
      particleType: 'sparkle',
      particleColor: '#ffe599',
      trainColors: ['#ff6b6b', '#ffa94d', '#b197fc', '#4dabf7']
    },
    {
      id: 'starlight',
      name: '星光夜市',
      emoji: '🌌',
      desc: '霓虹银河星空 · 动态快车 & 宝石高发',
      zoneTip: '极速快车 · 迎面列车来袭，宝石币翻倍！',
      zoneRule: 'express',
      price: 320,
      skyTop: '#0d0e30',
      skyMid: '#231f5c',
      skyBottom: '#57347d',
      fogColor: 'rgba(110, 68, 158, 0.6)',
      sunColor: '#fff8d6',
      sunGlow: 'rgba(190, 210, 255, 0.42)',
      cityFar: '#272357',
      cityNear: '#19153b',
      groundSide: '#221c4a',
      groundStripe: '#1a153c',
      trackBase: '#272343',
      trackAlt: '#201c38',
      railColor: '#72efdd',
      laneLine: 'rgba(130, 238, 255, 0.68)',
      curbA: '#72efdd',
      curbB: '#ff70a6',
      sleeper: '#3e3769',
      particleType: 'star',
      particleColor: '#fff3b0',
      trainColors: ['#f72585', '#4cc9f0', '#7209b7', '#ffd166']
    },
    {
      id: 'aurora',
      name: '极光冰原',
      emoji: '❄️',
      desc: '极光飘雪与冰晶铁轨 · 冰雪极速滑行',
      zoneTip: '冰晶滑行 · 换道超敏捷，得分 ×1.25！',
      zoneRule: 'ice',
      price: 460,
      skyTop: '#0b2545',
      skyMid: '#1b6b7a',
      skyBottom: '#8ef0d8',
      fogColor: 'rgba(180, 245, 240, 0.58)',
      sunColor: '#e8fbff',
      sunGlow: 'rgba(128, 255, 234, 0.45)',
      cityFar: '#2d6a87',
      cityNear: '#1d4e6b',
      groundSide: '#cdebf5',
      groundStripe: '#bbe0ee',
      trackBase: '#4c7394',
      trackAlt: '#426685',
      railColor: '#ffffff',
      laneLine: 'rgba(220, 252, 255, 0.8)',
      curbA: '#56cfe1',
      curbB: '#ffffff',
      sleeper: '#75a2c2',
      particleType: 'snow',
      particleColor: '#ffffff',
      trainColors: ['#48bfe3', '#7400b8', '#ff758f', '#64dfdf']
    }
  ];

  SD.UPGRADES = [
    {
      id: 'multiplier',
      name: '永久得分倍率',
      emoji: '⭐',
      desc: '永久提升基础得分倍率（冲榜必备）',
      basePrice: 110,
      maxLevel: 6,
      effectText: (lv) => `当前基础倍率 ×${(1 + (lv - 1) * 0.5).toFixed(1)}`
    },
    {
      id: 'gemChance',
      name: '幸运紫宝石',
      emoji: '💎',
      desc: '提高赛道出现紫宝石的概率（1颗=5金币）',
      basePrice: 95,
      maxLevel: 6,
      effectText: (lv) => `宝石出现率 ${Math.round((0.04 + (lv - 1) * 0.035) * 100)}%`
    },
    {
      id: 'magnet',
      name: '超能磁铁',
      emoji: '🧲',
      desc: '延长磁铁吸附金币的持续时间',
      basePrice: 80,
      maxLevel: 6,
      effectText: (lv) => `持续 ${(7 + lv * 1.8).toFixed(1)} 秒`
    },
    {
      id: 'jetpack',
      name: '彩虹喷射',
      emoji: '🚀',
      desc: '延长彩虹喷射飞天与金币雨时间',
      basePrice: 100,
      maxLevel: 6,
      effectText: (lv) => `持续 ${(4.5 + lv * 1.1).toFixed(1)} 秒`
    },
    {
      id: 'shields',
      name: '初始泡泡护盾',
      emoji: '🫧',
      desc: '每局开局自带更多泡泡护盾次数',
      basePrice: 90,
      maxLevel: 5,
      effectText: (lv) => `开局自带 ${1 + lv} 个护盾`
    },
    {
      id: 'boots',
      name: '弹力轻功鞋',
      emoji: '👟',
      desc: '提升跳跃高度与换道响应速度',
      basePrice: 85,
      maxLevel: 5,
      effectText: (lv) => `跳跃 +${(lv - 1) * 4}% · 敏捷 +${(lv - 1) * 8}%`
    }
  ];

  SD.QUESTS = [
    { id: 'dist_500', title: '初次远行', desc: '累计奔跑 500 米', stat: 'totalDistance', target: 500, reward: 60 },
    { id: 'coins_100', title: '小小存钱罐', desc: '累计收集 100 枚金币', stat: 'totalCoins', target: 100, reward: 80 },
    { id: 'zones_3', title: '环游世界', desc: '累计进入 3 次新区域', stat: 'totalZones', target: 3, reward: 120 },
    { id: 'dist_2500', title: '风一样的少女', desc: '累计奔跑 2500 米', stat: 'totalDistance', target: 2500, reward: 180 },
    { id: 'coins_500', title: '金币收割机', desc: '累计收集 500 枚金币', stat: 'totalCoins', target: 500, reward: 220 },
    { id: 'sheep_1', title: '反杀广告王', desc: '通关 1 次羊了个羊假广告', stat: 'sheepWins', target: 1, reward: 150 },
    { id: 'score_8000', title: '星光传说', desc: '单局得分达到 8000 分', stat: 'bestScore', target: 8000, reward: 300 }
  ];

  SD.GREETINGS = [
    '今天也要开开心心，一起去兜风吧 💨',
    '每跑 300 米切换梦幻新场景，越跑越上头 ✨',
    '累了就来跑两圈，把烦恼都甩在身后 🌸',
    '收集金币升级装备，冲向极光冰原吧 ❄️'
  ];

  SD.OVER_QUOTES = [
    '哇，跑得好棒呀！再来一局试试？✨',
    '差一点点就进下一个梦幻区域啦，加油 💪',
    '金币攒了不少，去装扮小屋升级吧 🎀',
    '轻轻松松就能破纪录，再冲一次！🌟',
    '刚才那个躲避太帅啦，继续加油呀 🫧'
  ];

  SD.DEFAULT_SAVE = {
    coins: 80,
    bestScore: 0,
    deathCount: 0,
    debtYuan: 0,
    unlockedChars: ['sakura'],
    selectedChar: 'sakura',
    unlockedThemes: ['sakura'],
    selectedTheme: 'sakura',
    upgrades: {
      multiplier: 1,
      gemChance: 1,
      magnet: 1,
      jetpack: 1,
      shields: 1,
      boots: 1
    },
    stats: {
      totalDistance: 0,
      totalCoins: 0,
      totalZones: 0,
      sheepWins: 0
    },
    claimedQuests: [],
    sfxEnabled: true,
    bgmEnabled: true
  };

  SD.loadSave = function () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
      if (!raw) return cloneSafe(SD.DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      return {
        ...cloneSafe(SD.DEFAULT_SAVE),
        ...parsed,
        upgrades: {
          ...SD.DEFAULT_SAVE.upgrades,
          ...(parsed.upgrades || {})
        },
        stats: {
          ...SD.DEFAULT_SAVE.stats,
          ...(parsed.stats || {})
        },
        claimedQuests: Array.isArray(parsed.claimedQuests) ? parsed.claimedQuests : []
      };
    } catch (_) {
      return cloneSafe(SD.DEFAULT_SAVE);
    }
  };

  SD.saveData = function (data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {
      // Ignore storage quota errors
    }
  };

  function cloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  SD.getCharById = function (id) {
    return SD.CHARACTERS.find((c) => c.id === id) || SD.CHARACTERS[0];
  };

  SD.getThemeById = function (id) {
    return SD.THEMES.find((t) => t.id === id) || SD.THEMES[0];
  };
})(window.SweetDash);
