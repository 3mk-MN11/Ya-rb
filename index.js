/**
 * Multi-Feature Discord Bot - Combined Version
 * Features:
 * 1. Advertisement & Giveaway System (index_1758862726885.js)
 * 2. AFK & Snipe System (bot_1758862726500.js)
 * 3. Invite Tracker (invite_tracker_1758862726707.js)
 * 4. Scheduled Messages (time_1758862726826.js)
 * 5. Text Decoration (zakhrafa_1758862726773.js)
 */

const {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, EmbedBuilder,
  ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ModalBuilder,
  TextInputBuilder, TextInputStyle, Events, PermissionsBitField, ChannelType,
  PermissionFlagsBits, ActivityType, Partials, Collection
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const { execSync } = require("child_process");

// Ensure required modules are installed
function ensureModule(name) {
  try {
    require.resolve(name);
  } catch (e) {
    console.log(`📦 Installing missing dependency: ${name}`);
    execSync(`npm install ${name}`, { stdio: "inherit" });
  }
}

["discord.js", "ms"].forEach(ensureModule);
const ms = require("ms");

// Initialize Discord Client with all required intents
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildEmojisAndStickers,
    GatewayIntentBits.GuildInvites
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.GuildMember
  ]
});

client.commands = new Collection();

// Token from environment variables
const TOKEN = process.env.token || process.env.TOKEN || process.env.DISCORD_TOKEN;
if (!TOKEN) {
  console.error('❌ Token مش موجود (set env var token or DISCORD_TOKEN)');
  process.exit(1);
}

// ===============================
// DATA FILES & STORAGE SETUP
// ===============================

// Main data file for advertisement system
const DATA_FILE = path.join(__dirname, 'data.json');
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify({
    guilds: {}, freeUsers: {}, kingsEnabled: {}, giveaways: {}, controlRoles: {}
  }, null, 2), 'utf8');
}

// AFK and deleted messages data
const AFK_FILE = 'afk-data.json';
const DELETED_FILE = 'deleted-messages.json';

// Invite tracker config
const INVITE_CONFIG_FILE = './log_config.json';

// Scheduled messages data
const SCHEDULED_DATA_FILE = "scheduled-data.json";

// Decoration storage
const storageDir = path.join(__dirname, "storage");
if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir);
const DECORATION_USERS_FILE = path.join(storageDir, "decoration-users.json");
if (!fs.existsSync(DECORATION_USERS_FILE)) fs.writeFileSync(DECORATION_USERS_FILE, "{}");

// ===============================
// DATA MANAGEMENT FUNCTIONS
// ===============================

// Main data functions
function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
  } catch (e) {
    return { guilds: {}, freeUsers: {}, kingsEnabled: {}, giveaways: {}, controlRoles: {} }
  }
}

function writeData(d) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(d, null, 2), 'utf8')
  } catch (e) {
    console.error('✖️ Failed to write data.json', e);
  }
}

// AFK data management
let afkData = {};
let deletedMessages = {};

const ensureDataFiles = () => {
  if (!fs.existsSync(AFK_FILE)) {
    fs.writeFileSync(AFK_FILE, '{}');
    console.log('✅ تم إنشاء ملف afk-data.json');
  }

  if (!fs.existsSync(DELETED_FILE)) {
    fs.writeFileSync(DELETED_FILE, '{}');
    console.log('✅ تم إنشاء ملف deleted-messages.json');
  }

  try {
    afkData = JSON.parse(fs.readFileSync(AFK_FILE, 'utf8'));
    deletedMessages = JSON.parse(fs.readFileSync(DELETED_FILE, 'utf8'));
  } catch (error) {
    console.log('⚠️ خطأ في قراءة ملفات البيانات:', error.message);
    afkData = {};
    deletedMessages = {};
  }
};

const saveAFKData = () => {
  try {
    fs.writeFileSync(AFK_FILE, JSON.stringify(afkData, null, 2));
    fs.writeFileSync(DELETED_FILE, JSON.stringify(deletedMessages, null, 2));
  } catch (error) {
    console.log('⚠️ خطأ في حفظ البيانات:', error.message);
  }
};

// Invite tracker functions
function getLogConfig() {
  if (!fs.existsSync(INVITE_CONFIG_FILE)) {
    fs.writeFileSync(INVITE_CONFIG_FILE, JSON.stringify({}, null, 2));
    return {};
  }
  return JSON.parse(fs.readFileSync(INVITE_CONFIG_FILE, 'utf8'));
}

function saveLogConfig(config) {
  fs.writeFileSync(INVITE_CONFIG_FILE, JSON.stringify(config, null, 2));
}

// Scheduled messages functions
let scheduledMessages = {};
let activeIntervals = {};

function loadScheduledData() {
  if (fs.existsSync(SCHEDULED_DATA_FILE)) {
    scheduledMessages = JSON.parse(fs.readFileSync(SCHEDULED_DATA_FILE, "utf8"));
  } else {
    scheduledMessages = {};
    fs.writeFileSync(SCHEDULED_DATA_FILE, JSON.stringify(scheduledMessages, null, 2));
  }
}

function saveScheduledData() {
  fs.writeFileSync(SCHEDULED_DATA_FILE, JSON.stringify(scheduledMessages, null, 2));
}

// Decoration functions
function loadDecorationUsers() {
  return JSON.parse(fs.readFileSync(DECORATION_USERS_FILE, "utf8"));
}

function saveDecorationUsers(data) {
  fs.writeFileSync(DECORATION_USERS_FILE, JSON.stringify(data, null, 2));
}

let userDecorationSelections = loadDecorationUsers();

// ===============================
// CONSTANTS & CONFIGURATIONS
// ===============================

// Advertisement system constants
const PROBOT_ID = "282859044593598464";
const OWNER_FREE_TARGET = '1195273386193064020';
const KINGS_ROLE_ID = '1395909073332863217';

// Invite cache
const inviteCache = new Map();

// Pending decorations
let pendingDecorations = {};

// Pending transfers and giveaway state
let pendingTransfers = {};
let giveawayUpdateIntervals = {};
let countdownIntervals = {};

// ===============================
// UTILITY FUNCTIONS
// ===============================

// Duration parsing and formatting
function parseDuration(str) {
  const m = String(str || '').trim().match(/^(\d+)\s*(s|m|h|d)$/i);
  if (!m) return null;
  const val = parseInt(m[1], 10);
  const unit = m[2].toLowerCase();
  if (unit === 's') return val * 1000;
  if (unit === 'm') return val * 60 * 1000;
  if (unit === 'h') return val * 60 * 60 * 1000;
  if (unit === 'd') return val * 24 * 60 * 60 * 1000;
  return null;
}

function formatDuration(ms) {
  if (!ms || ms <= 0) return '0s';
  let secs = Math.floor(ms / 1000);
  const days = Math.floor(secs / 86400); secs %= 86400;
  const hours = Math.floor(secs / 3600); secs %= 3600;
  const mins = Math.floor(secs / 60); secs %= 60;
  const parts = [];
  if (days) parts.push(days + 'd');
  if (hours) parts.push(hours + 'h');
  if (mins) parts.push(mins + 'm');
  if (secs) parts.push(secs + 's');
  return parts.join(' ');
}

// AFK duration formatting
const formatAFKDuration = (milliseconds) => {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days} يوم و ${hours % 24} ساعة و ${minutes % 60} دقيقة`;
  } else if (hours > 0) {
    return `${hours} ساعة و ${minutes % 60} دقيقة`;
  } else if (minutes > 0) {
    return `${minutes} دقيقة و ${seconds % 60} ثانية`;
  } else {
    return `${seconds} ثانية`;
  }
};

// Invite tracker functions
async function updateInvites(guild) {
  try {
    const invites = await guild.invites.fetch();
    inviteCache.set(guild.id, new Map(invites.map(invite => [invite.code, invite.uses])));
  } catch (error) {
    console.error(`خطأ في تحديث الدعوات للسيرفر ${guild.name}:`, error);
  }
}

// Text decoration functions
function hasArabic(text) {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function isValidResult(text) {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();

  if (trimmed.length === 0) return false;
  if (/^[\s\u200B-\u200D\uFEFF\u180E\u2000-\u200F\u2028-\u202F\u205F-\u206F\uFEFF]*$/.test(trimmed)) return false;
  if (/^[\uD800-\uDFFF\s]+$/.test(trimmed)) return false;

  const readableChars = trimmed.replace(/[\s\u200B-\u200D\uFEFF\u180E\u2000-\u200F\u2028-\u202F\u205F-\u206F\uFEFF\uD800-\uDFFF]/g, '');
  return readableChars.length > 0;
}

function safeStyleApply(txt, styleFunc, fallbackText = null) {
  try {
    if (!txt || txt.trim() === '') return txt;
    const result = styleFunc(txt);
    return isValidResult(result) ? result : (fallbackText || txt);
  } catch (error) {
    console.error('Style application error:', error);
    return fallbackText || txt;
  }
}

// ===============================
// TEXT DECORATION STYLES
// ===============================

const englishStyles = [
  (txt) => safeStyleApply(txt, (text) => `𝓒𝓾𝓻𝓼𝓲𝓿𝓮: ${text}`),
  (txt) => safeStyleApply(txt, (text) => `【★】${text}【★】`),
  (txt) => safeStyleApply(txt, (text) => `◤━━━━━━━━━━━━━━━━━━━━━━━━━━━━━◥\n   ${text}\n◣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━◢`),
  (txt) => safeStyleApply(txt, (text) => `✧･ﾟ: *✧･ﾟ:* ${text} *:･ﾟ✧*:･ﾟ✧`),
  (txt) => safeStyleApply(txt, (text) => `"${text}"`),
  (txt) => safeStyleApply(txt, (text) => `[${text}]`),
  (txt) => safeStyleApply(txt, (text) => {
    return text.replace(/[a-zA-Z]/g, (char) => {
      const smallCaps = "ABCDEFGHIJKLMNOPQRSTUVWXYZᴀʙᴄᴅᴇғɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ";
      const normal = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
      const index = normal.indexOf(char);
      return index !== -1 ? smallCaps[index] : char;
    });
  }),
  (txt) => safeStyleApply(txt, (text) => {
    return text.replace(/[a-zA-Z0-9 ]/g, (char) => {
      const fullwidth = "ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ０１２３４５６７８９　";
      const normal = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ";
      const index = normal.indexOf(char);
      return index !== -1 ? fullwidth[index] : char;
    });
  }),
  (txt) => safeStyleApply(txt, (text) => `⭐ ${text} ⭐`),
  (txt) => safeStyleApply(txt, (text) => `➤ ${text} ⬅`),
  (txt) => safeStyleApply(txt, (text) => `💖 ${text} 💖`),
  (txt) => safeStyleApply(txt, (text) => `🔥 ${text} 🔥`),
  (txt) => safeStyleApply(txt, (text) => `👑 ${text} 👑`),
  (txt) => safeStyleApply(txt, (text) => `💎 ${text} 💎`),
  (txt) => safeStyleApply(txt, (text) => {
    return text.replace(/[a-zA-Z0-9]/g, (char) => {
      const mapping = {
        'A': 'ᴬ', 'B': 'ᴮ', 'C': 'ᶜ', 'D': 'ᴰ', 'E': 'ᴱ', 'F': 'ᶠ', 'G': 'ᴳ', 'H': 'ᴴ', 'I': 'ᴵ', 'J': 'ᴶ',
        'K': 'ᴷ', 'L': 'ᴸ', 'M': 'ᴹ', 'N': 'ᴺ', 'O': 'ᴼ', 'P': 'ᴾ', 'Q': 'Q', 'R': 'ᴿ', 'S': 'ˢ', 'T': 'ᵀ',
        'U': 'ᵁ', 'V': 'ⱽ', 'W': 'ᵂ', 'X': 'ˣ', 'Y': 'ʸ', 'Z': 'ᶻ',
        'a': 'ᵃ', 'b': 'ᵇ', 'c': 'ᶜ', 'd': 'ᵈ', 'e': 'ᵉ', 'f': 'ᶠ', 'g': 'ᵍ', 'h': 'ʰ', 'i': 'ⁱ', 'j': 'ʲ',
        'k': 'ᵏ', 'l': 'ˡ', 'm': 'ᵐ', 'n': 'ⁿ', 'o': 'ᵒ', 'p': 'ᵖ', 'q': 'q', 'r': 'ʳ', 's': 'ˢ', 't': 'ᵗ',
        'u': 'ᵘ', 'v': 'ᵛ', 'w': 'ʷ', 'x': 'ˣ', 'y': 'ʸ', 'z': 'ᶻ',
        '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹'
      };
      return mapping[char] || char;
    });
  }),
  (txt) => safeStyleApply(txt, (text) => {
    return text.replace(/[a-zA-Z0-9]/g, (char) => {
      const mapping = {
        'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ', 'o': 'ₒ',
        'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ',
        '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'
      };
      return mapping[char] || char;
    });
  }),
  (txt) => safeStyleApply(txt, (text) => {
    const flipped = {
      'a': 'ɐ', 'b': 'q', 'c': 'ɔ', 'd': 'p', 'e': 'ǝ', 'f': 'ɟ', 'g': 'ƃ', 'h': 'ɥ',
      'i': 'ᴉ', 'j': 'ɾ', 'k': 'ʞ', 'l': 'l', 'm': 'ɯ', 'n': 'u', 'o': 'o', 'p': 'd',
      'q': 'b', 'r': 'ɹ', 's': 's', 't': 'ʇ', 'u': 'n', 'v': 'ʌ', 'w': 'ʍ', 'x': 'x',
      'y': 'ʎ', 'z': 'z', 'A': '∀', 'B': 'ᗺ', 'C': 'Ɔ', 'D': 'ᗡ', 'E': 'Ǝ', 'F': 'ᖴ',
      'G': 'פ', 'H': 'H', 'I': 'I', 'J': 'ſ', 'K': 'ʞ', 'L': '˥', 'M': 'W', 'N': 'N',
      'O': 'O', 'P': 'Ԁ', 'Q': 'Q', 'R': 'ᴿ', 'S': 'S', 'T': '┴', 'U': '∩', 'V': 'Λ',
      'W': 'M', 'X': 'X', 'Y': '⅄', 'Z': 'Z'
    };
    return text.split('').map(char => flipped[char] || char).reverse().join('');
  }),
  (txt) => safeStyleApply(txt, (text) => text.split('').map(char => char + '\u0336').join('')),
  (txt) => safeStyleApply(txt, (text) => text.split('').map(char => char + '\u0332').join('')),
  (txt) => safeStyleApply(txt, (text) => text.split('').map(char => char + '\u0305').join(''))
];

const arabicStyles = [
  (txt) => `${txt}★`,
  (txt) => `꧁${txt}꧂`,
  (txt) => `✿${txt}✿`,
  (txt) => `❖${txt}❖`,
  (txt) => `⋆${txt}⋆`,
  (txt) => `︵‿︵‿୨♡୧‿︵‿︵ ${txt}`,
  (txt) => `❥${txt}❥`,
  (txt) => `☬${txt}☬`,
  (txt) => `➳${txt}➳`,
  (txt) => `✧${txt}✧`,
  (txt) => `✺${txt}✺`,
  (txt) => `✪${txt}✪`,
  (txt) => `๑${txt}๑`,
  (txt) => `⸙${txt}⸙`,
  (txt) => `⌬${txt}⌬`,
  (txt) => `⌘${txt}⌘`,
  (txt) => `✾${txt}✾`,
  (txt) => `✿✿${txt}✿✿`,
  (txt) => `☾${txt}☽`,
  (txt) => `❂${txt}❂`
];

const generalStyles = [
  (txt) => `★彡${txt}彡★`,
  (txt) => `❣️${txt}❣️`,
  (txt) => `⎛${txt}⎞`,
  (txt) => `☾✹${txt}✹☽`,
  (txt) => `⫷${txt}⫸`,
  (txt) => `ꕥ${txt}ꕥ`,
  (txt) => `♛${txt}♛`,
  (txt) => `✽${txt}✽`,
  (txt) => `✪彡${txt}彡✪`,
  (txt) => `➵${txt}➵`,
  (txt) => `✯${txt}✯`,
  (txt) => `♜${txt}♜`,
  (txt) => `❦${txt}❦`,
  (txt) => `༺${txt}༻`,
  (txt) => `✧${txt}✧彡`,
  (txt) => `⚝${txt}⚝`,
  (txt) => `⌬彡${txt}彡⌬`,
  (txt) => `✿${txt}✿彡`,
  (txt) => `☠${txt}☠`,
  (txt) => `♨${txt}♨`
];

const allStyles = [...englishStyles, ...arabicStyles, ...generalStyles];

const englishStyleNames = [
  'Cursive', 'Fancy', 'Cool', 'Aesthetic', 'Quote',
  'Bracket', 'Small Caps', 'Fullwidth', 'Stars', 'Arrow',
  'Hearts', 'Fire', 'Crown', 'Diamond', 'Superscript',
  'Subscript', 'Inverted', 'Strikethrough', 'Underline', 'Overline'
];

const arabicStyleNames = [
  'نجمة★', '꧁مزخرف꧂', '✿ورود✿', '❖معين❖', '⋆نجوم⋆',
  '♡قلوب♡', '❥سهم قلب❥', '☬رمز☬', '➳سهم➳', '✧نجمة✧',
  '✺زهرة✺', '✪نجمة دائرة✪', '๑تايلندي๑', '⸙نقطة⸙', '⌬مربع⌬',
  '⌘أمر⌘', '✾زهرة كبيرة✾', '✿✿ورود مزدوجة✿✿', '☾قمر☽', '❂زهرة نجمة❂'
];

const generalStyleNames = [
  '★彡نجمة مدببة彡★', '❣️قلب منقط❣️', '⎛أقواس⎞', '☾✹قمر نجوم✹☽', '⫷أقواس مدببة⫸',
  'ꕥرمز أفريقيꕥ', '♛تاج♛', '✽نجمة مفتوحة✽', '✪彡نجمة دائرة مدببة彡✪', '➵سهم طويل➵',
  '✯نجمة مضلعة✯', '♜قلعة♜', '❦قلب زخرفي❦', '༺تبتي༻', '✧نجمة مدببة✧彡',
  '⚝شمس⚝', '⌬彡مربع مدبب彡⌬', '✿ورود مدببة✿彡', '☠جمجمة☠', '♨بخار♨'
];

// ===============================
// SLASH COMMANDS DEFINITION
// ===============================

const commands = [
  // Advertisement System Commands
  new SlashCommandBuilder().setName('room_adds').setDescription('حدد روم المراجعة').addChannelOption(opt => opt.setName('channel').setDescription('قناة').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('new_adds').setDescription('أضف/حدّث إعلانات').addStringOption(opt => opt.setName('ads').setDescription('اسم:سعر, مفصول بفواصل').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('list_adds').setDescription('عرض الإعلانات').toJSON(),
  new SlashCommandBuilder().setName('cat_giv').setDescription('تحديد إعدادات الجيف واي لإعلان')
    .addStringOption(o => o.setName('ad_name').setDescription('اسم الإعلان').setRequired(true))
    .addChannelOption(o => o.setName('category').setDescription('كاتيجوري لجيف واي').setRequired(true))
    .addStringOption(o => o.setName('prize').setDescription('الجائزة (مثال: Nitro أو 50M)').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('المدة: مثال 1m / 2h / 3d').setRequired(true))
    .addIntegerOption(o => o.setName('winners').setDescription('عدد الفائزين').setRequired(true))
    .addStringOption(o => o.setName('delete_after').setDescription('مدة حذف روم الجيف بعد انتهاءه (مثال 1d)').setRequired(false))
    .addStringOption(o => o.setName('mention').setDescription('منشن عند فتح التذكرة').setRequired(false)
      .addChoices(
        { name: '@everyone', value: 'everyone' },
        { name: '@here', value: 'here' },
        { name: 'بدون', value: 'none' }
      )).toJSON(),
  new SlashCommandBuilder().setName('delete_room_adds').setDescription('حذف روم المراجعة المحدد').toJSON(),
  new SlashCommandBuilder().setName('room_win_giv').setDescription('حدد كاتيجوري غرف الفائزين').addChannelOption(opt => opt.setName('category').setDescription('كاتيجوري الفائزين').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('close').setDescription('إغلاق التكت (يحذف الروم الحالي إذا كان روم فوز)').toJSON(),
  new SlashCommandBuilder().setName('set_bank').setDescription('حدد بنك التحويل (عضو يستلم)').addUserOption(o => o.setName('user').setDescription('البنك - اختر عضو').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('choose_role_m').setDescription('اختر رتبة ليتم منشنها في رسالة الترحيب بالتكات').addRoleOption(o => o.setName('role').setDescription('اختر رتبة').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('delete_role_m').setDescription('احذف رتبة المِنشن للترحيب').toJSON(),
  new SlashCommandBuilder()
    .setName('control_role')
    .setDescription('أضف رتبة مسموح لها الكتابة في قنوات الإعلان (giveaway/announcement)')
    .addRoleOption(o => o.setName('role').setDescription('اختر رتبة').setRequired(true))
    .addBooleanOption(o => o.setName('allow_higher').setDescription('هل تسمح للرتب الأعلى بالكتابة؟ (yes -> true, no -> false)').setRequired(true))
    .toJSON(),

  // Invite Tracker Commands
  new SlashCommandBuilder()
    .setName('log_inv')
    .setDescription('تفعيل تسجيل الدعوات في روم معين')
    .addChannelOption(option =>
      option.setName('الروم')
        .setDescription('الروم الذي سيتم تسجيل الدعوات فيه')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)).toJSON(),

  new SlashCommandBuilder()
    .setName('delete_log')
    .setDescription('إيقاف تسجيل الدعوات في السيرفر').toJSON(),

  // Scheduled Messages Commands
  new SlashCommandBuilder()
    .setName("message_room_time")
    .setDescription("جدولة رسالة تتكرر في روم معين")
    .addStringOption(opt =>
      opt.setName("الرسالة").setDescription("الرسالة التي ستتكرر").setRequired(true))
    .addStringOption(opt =>
      opt.setName("المدة").setDescription("المدة (مثال: 10s, 5m, 2h, 1d)").setRequired(true))
    .addChannelOption(opt =>
      opt.setName("الروم").setDescription("الروم الذي ستظهر فيه الرسالة").setRequired(true))
    .addStringOption(opt =>
      opt.setName("المنشن")
        .setDescription("نوع المنشن مع الرسالة")
        .setRequired(true)
        .addChoices(
          { name: "منشن الكل (@everyone)", value: "everyone" },
          { name: "منشن الموجودين (@here)", value: "here" },
          { name: "بدون منشن", value: "none" }
        )).toJSON(),

  new SlashCommandBuilder()
    .setName("message_lista_tim")
    .setDescription("عرض كل الرسائل المجدولة").toJSON(),

  new SlashCommandBuilder()
    .setName("message_time_delete")
    .setDescription("حذف رسالة مجدولة")
    .addStringOption(opt =>
      opt.setName("الرسالة").setDescription("نص الرسالة المراد حذفها").setRequired(true)).toJSON()
];

// ===============================
// GIVEAWAY SYSTEM FUNCTIONS
// ===============================

// Update giveaway message fields
async function updateGiveawayMessage(gid) {
  try {
    const data = readData();
    const gav = data.giveaways?.[gid];
    if (!gav) return;
    const channel = await client.channels.fetch(gav.channelId).catch(() => null);
    if (!channel) return;
    const msg = await channel.messages.fetch(gav.messageId).catch(() => null);
    if (!msg) return;
    const embed = msg.embeds[0] ? EmbedBuilder.from(msg.embeds[0]) : new EmbedBuilder();
    const fields = embed.fields ? [...embed.fields] : [];
    const idxPar = fields.findIndex(f => f.name === 'المشاركون');
    if (idxPar !== -1) fields[idxPar].value = `${gav.participants?.length || 0}`;
    else fields.push({ name: 'المشاركون', value: `${gav.participants?.length || 0}`, inline: true });
    const idxWin = fields.findIndex(f => f.name === 'عدد الفائزين');
    if (idxWin === -1) fields.splice(1, 0, { name: 'عدد الفائزين', value: `${gav.winners || 1}`, inline: true });
    const remainingMs = gav.endsAt - Date.now();
    const remText = remainingMs > 0 ? formatDuration(remainingMs) : '0s';
    const idxEnds = fields.findIndex(f => f.name === 'ينتهي بعد');
    if (idxEnds !== -1) fields[idxEnds].value = `${remText}`;
    else fields.push({ name: 'ينتهي بعد', value: `${remText}`, inline: true });
    embed.setFields(fields);
    await msg.edit({ embeds: [embed], components: msg.components }).catch(() => null);
  } catch (e) {
    console.error('updateGiveawayMessage:', e);
  }
}

// Run giveaway timeout with periodic updates
function runGiveawayTimeout(gid, duration) {
  if (giveawayUpdateIntervals[gid]) return;
  updateGiveawayMessage(gid);
  giveawayUpdateIntervals[gid] = setInterval(() => updateGiveawayMessage(gid), 60 * 1000);

  setTimeout(async () => {
    try {
      if (giveawayUpdateIntervals[gid]) clearInterval(giveawayUpdateIntervals[gid]);
      delete giveawayUpdateIntervals[gid];

      const d = readData();
      const gav = d.giveaways?.[gid];
      if (!gav) return;
      const participants = gav.participants || [];
      const winnersCount = gav.winners || 1;
      const channel = await client.channels.fetch(gav.channelId).catch(() => null);
      if (!channel) {
        delete d.giveaways[gid];
        writeData(d);
        return;
      }
      if (participants.length === 0) {
        await channel.send({ content: `انتهى الجيف واي ولم يسجل أحد.` }).catch(() => null);
        delete d.giveaways[gid];
        writeData(d);
        return;
      }
      const winners = [];
      const pool = [...new Set(participants)];
      while (winners.length < Math.min(winnersCount, pool.length)) {
        const idx = Math.floor(Math.random() * pool.length);
        winners.push(pool.splice(idx, 1)[0]);
      }

      const guildId = gav.guildId;
      const dGuild = d.guilds[guildId] || {};
      const winCategoryId = dGuild.winCategory || null;
      const guild = await client.guilds.fetch(guildId).catch(() => null);
      const roomMentions = [];
      if (guild && winCategoryId) {
        for (const winId of winners) {
          try {
            const roomName = `فاز-${gav.prize}`.replace(/\s+/g, '-').slice(0, 90);
            const overwrites = [{ id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] }];
            overwrites.push({ id: winId, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] });
            const created = await guild.channels.create({
              name: roomName,
              type: ChannelType.GuildText,
              parent: winCategoryId,
              topic: `غرفة لاستلام جائزة ${gav.prize} — الفائز: <@${winId}>`,
              permissionOverwrites: overwrites
            }).catch(() => null);
            if (created) {
              roomMentions.push(`<#${created.id}>`);
              const mentionRoleId = d.guilds[guildId]?.mentionRoleId || null;
              let welcome = `👋 مرحباً بكم!\nارجو الانتظار حتي قدوم الأونر للتسليم\n`;
              if (mentionRoleId) {
                welcome = `${welcome}<@&${mentionRoleId}>`;
              }
              const allowed = {};
              if (mentionRoleId) allowed.roles = [mentionRoleId];
              await created.send({ content: welcome, allowedMentions: allowed }).catch(() => null);
              try {
                const u = await client.users.fetch(winId).catch(() => null);
                if (u) {
                  const url = `https://discord.com/channels/${guildId}/${created.id}`;
                  await u.send(`🎉 مبروك! فزت في الجيف واي: ${gav.prize}\nتوجه الى التذكرة: ${url}`).catch(() => null);
                }
              } catch (e) { }
            }
          } catch (e) {
            console.error(e);
          }
        }
      }

      const mentionWinners = winners.map(id => `<@${id}>`).join(' ، ');
      const roomsText = roomMentions.length ? `\n\nتوجهوا للرومات التالية لاستلام جائزتكم:\n${roomMentions.join('\n')}` : '';
      await channel.send({ content: `🎉 الفائزين: ${mentionWinners}\nالجائزة: ${gav.prize}${roomsText}` }).catch(() => null);

      for (const winId of winners) {
        try {
          const u = await client.users.fetch(winId).catch(() => null);
          if (u) u.send(`🎉 مبروك! فزت في الجيف واي: ${gav.prize}`).catch(() => null);
        } catch (e) { }
      }

      if (gav.deleteAfterMs && gav.deleteAfterMs > 0) {
        setTimeout(async () => {
          try {
            const ch = await client.channels.fetch(gav.channelId).catch(() => null);
            if (ch) await ch.delete().catch(() => null);
          } catch (e) { }
        }, gav.deleteAfterMs);
      }

      delete d.giveaways[gid];
      writeData(d);
    } catch (e) {
      console.error(e);
    }
  }, duration);
}

// Apply control roles to channel
async function applyControlRolesToChannel(guildId, channel) {
  try {
    if (!channel || !channel.guild) return;
    const d = readData();
    const configs = d.controlRoles?.[guildId] || [];

    await channel.permissionOverwrites.edit(channel.guild.roles.everyone, {
      ViewChannel: true,
      SendMessages: false,
      CreatePublicThreads: false,
      CreatePrivateThreads: false,
      SendMessagesInThreads: false
    }).catch(() => null);

    for (const cfg of configs) {
      try {
        const role = channel.guild.roles.cache.get(cfg.roleId) || await channel.guild.roles.fetch(cfg.roleId).catch(() => null);
        if (!role) continue;
        await channel.permissionOverwrites.edit(role, {
          ViewChannel: true,
          SendMessages: true,
          CreatePublicThreads: true,
          CreatePrivateThreads: true,
          SendMessagesInThreads: true
        }).catch(() => null);

        if (cfg.allowHigher) {
          const higherRoles = channel.guild.roles.cache.filter(r => r.position > role.position);
          for (const hr of higherRoles.values()) {
            await channel.permissionOverwrites.edit(hr, {
              ViewChannel: true,
              SendMessages: true,
              CreatePublicThreads: true,
              CreatePrivateThreads: true,
              SendMessagesInThreads: true
            }).catch(() => null);
          }
        }
      } catch (e) {
        console.error('applyControlRolesToChannel err', e);
      }
    }

    console.log(`🔧 تم ضبط صلاحيات الروم ${channel.id} بنجاح`);
  } catch (e) {
    console.error('applyControlRolesToChannel top err', e);
  }
}

// ===============================
// DELETED MESSAGE PROCESSING
// ===============================

async function processDeletedMessage(message) {
  if (message.author && message.author.bot) return;

  const guildId = message.guild?.id;
  const userId = message.author?.id;

  if (!guildId || !message.author) return;

  if (!deletedMessages[guildId]) {
    deletedMessages[guildId] = {};
  }

  if (!deletedMessages[guildId][userId]) {
    deletedMessages[guildId][userId] = [];
  }

  deletedMessages[guildId][userId].unshift({
    content: message.content || '[محتوى غير نصي]',
    author: message.author.tag,
    channel: message.channel?.name || 'قناة غير معروفة',
    timestamp: new Date().toISOString(),
    attachments: message.attachments?.size > 0 ? `[${message.attachments.size} مرفقات]` : null
  });

  if (deletedMessages[guildId][userId].length > 10) {
    deletedMessages[guildId][userId] = deletedMessages[guildId][userId].slice(0, 10);
  }

  if (!deletedMessages[guildId]['server_global']) {
    deletedMessages[guildId]['server_global'] = [];
  }

  deletedMessages[guildId]['server_global'].unshift({
    content: message.content || '[محتوى غير نصي]',
    author: message.author.tag,
    authorId: message.author.id,
    channel: message.channel?.name || 'قناة غير معروفة',
    timestamp: new Date().toISOString(),
    attachments: message.attachments?.size > 0 ? `[${message.attachments.size} مرفقات]` : null
  });

  if (deletedMessages[guildId]['server_global'].length > 10) {
    deletedMessages[guildId]['server_global'] = deletedMessages[guildId]['server_global'].slice(0, 10);
  }

  saveAFKData();
}

// ===============================
// SCHEDULED MESSAGES FUNCTIONS
// ===============================

function startScheduledTasks() {
  for (const guildId in scheduledMessages) {
    if (!activeIntervals[guildId]) activeIntervals[guildId] = {};

    for (const messageText in scheduledMessages[guildId]) {
      const task = scheduledMessages[guildId][messageText];

      let finalMessage = task.message;
      if (task.mentionType === "everyone") {
        finalMessage = "@everyone " + task.message;
      } else if (task.mentionType === "here") {
        finalMessage = "@here " + task.message;
      } else if (task.finalMessage) {
        finalMessage = task.finalMessage;
      }

      activeIntervals[guildId][messageText] = setInterval(() => {
        const channel = client.channels.cache.get(task.channelId);
        if (channel) channel.send(finalMessage).catch(console.error);
      }, task.interval);
    }
  }
}

// ===============================
// COMMAND REGISTRATION
// ===============================

const rest = new REST({ version: '10' }).setToken(TOKEN);
(async () => {
  try {
    const app = await rest.get(Routes.oauth2CurrentApplication());
    const appId = app?.id;
    if (!appId) throw new Error('No app id');
    await rest.put(Routes.applicationCommands(appId), { body: commands });
    console.log('✅ Slash commands registered');
  } catch (e) {
    console.error(e)
  }
})();

// ===============================
// EVENT HANDLERS
// ===============================

client.once('ready', async () => {
  console.log(`🤖 Multi-Feature Bot ${client.user.tag} أصبح جاهزاً!`);

  // Set bot activity
  client.user.setActivity('!afk | !snape | !altras | !zakhrafa', { type: ActivityType.Watching });

  // Initialize data files
  ensureDataFiles();
  loadScheduledData();
  startScheduledTasks();

  // Update invites for all guilds
  for (const guild of client.guilds.cache.values()) {
    await updateInvites(guild);
  }

  console.log('✅ جميع الأنظمة جاهزة ومتصلة!');
});

// Helper function to calculate ProBot tax based on correct Nova system
function calculateProbotTax(amount) {
  // ProBot's actual behavior for small amounts - EXACT MATCH FOR ALL AMOUNTS

  if (amount < 5) {
    return 0; // No tax for amounts under 5 credits
  } else if (amount < 10) {
    // For amounts 5-9: ProBot charges 1 credit fixed tax (8->1, 9->1)
    return 1;
  } else if (amount < 100) {
    // For amounts 10-99: ProBot charges exact 10% tax rounded up (15->2, 16->2, 17->2, 18->2, 19->2, 20->2)
    return Math.ceil(amount * 0.1);
  } else if (amount < 1000) {
    // For amounts 100-999: exact 5.375% tax (800->43)
    return Math.floor(amount * 0.05375);
  } else if (amount < 10000) {
    // For 1K-9K: 5.25% tax
    return Math.floor(amount * 0.0525);
  } else if (amount < 100000) {
    // For 10K-99K: 5.27% tax
    return Math.floor(amount * 0.0527);
  } else if (amount < 1000000) {
    // For 100K-999K: 5.263% tax
    return Math.floor(amount * 0.05263);
  } else {
    // For 1M+: Nova uses approximately 5.266% for very large amounts (555M->29.2M)
    return Math.floor(amount * 0.05266);
  }
}

// Helper function to calculate ProBot tax with middleman tax (Nova system)
function calculateNovaTaxes(baseAmount) {
  // Calculate ProBot tax with exact Nova rates
  let probotTax;
  if (baseAmount < 5) {
    probotTax = 0;
  } else if (baseAmount < 10) {
    probotTax = 1; // ProBot charges 1 credit for amounts 5-9
  } else if (baseAmount < 100) {
    probotTax = Math.ceil(baseAmount * 0.1); // 10% tax for amounts 10-99 rounded up (15->2, 16->2, 17->2, 18->2, 19->2, 20->2)
  } else if (baseAmount < 1000) {
    probotTax = Math.floor(baseAmount * 0.05375); // Exact match for Nova (800->43)
  } else if (baseAmount < 10000) {
    probotTax = Math.floor(baseAmount * 0.0525); // 1K-9K
  } else if (baseAmount < 100000) {
    probotTax = Math.floor(baseAmount * 0.0527); // 10K-99K
  } else if (baseAmount < 1000000) {
    probotTax = Math.floor(baseAmount * 0.05263); // 100K-999K
  } else {
    probotTax = Math.floor(baseAmount * 0.05266); // 1M+ (matches Nova large amounts)
  }

  const amountWithProbotTax = baseAmount + probotTax;

  // Nova system: middleman gets the amount WITH ProBot tax, no additional tax
  // The "middleman tax" in Nova is just for display, actual transfer is amountWithProbotTax
  const additionalTaxRate = 2.0; // 2% additional tax
  const additionalTax = Math.floor(amountWithProbotTax * (additionalTaxRate / 100));
  const totalAmountWithAdditionalTax = amountWithProbotTax + additionalTax;

  return {
    baseAmount: baseAmount,
    probotTax: probotTax,
    amountWithProbotTax: amountWithProbotTax,
    additionalTaxRate: additionalTaxRate.toFixed(1),
    additionalTax: additionalTax,
    totalAmountWithAdditionalTax: totalAmountWithAdditionalTax // This is what you actually send!
  };
}


// Helper function to get tax rate for a given amount (Nova system)
function getTaxRate(amount) {
  if (amount < 5) return 0;             // 0%
  if (amount < 10) return 1/amount;     // Fixed 1 credit tax for 5-9 (rate varies)
  if (amount < 100) return 0.1;         // 10% for amounts 10-99 (exact ProBot match)
  if (amount < 1000) return 0.05375;    // 5.375% (exact Nova match)
  if (amount < 10000) return 0.0525;    // 5.25%
  if (amount < 100000) return 0.0527;   // 5.27%
  if (amount < 1000000) return 0.05263; // 5.263% for 100K-999K
  return 0.05266; // 5.266% for 1M+ (matches Nova large amounts)
}

// Helper function to parse price with units
function parsePrice(priceStr) {
  const match = priceStr.match(/^(\d+(?:\.\d+)?)\s*([kmb]?)$/i);
  if (!match) return null;

  const number = parseFloat(match[1]);
  const unit = match[2].toLowerCase();

  switch (unit) {
    case 'k': return number * 1000;
    case 'm': return number * 1000000;
    case 'b': return number * 1000000000;
    default: return number;
  }
}

// PROBOT message monitor for transfer validation
client.on('messageCreate', msg => {
  try {
    if (msg.author?.id !== PROBOT_ID) return;
    const text = String(msg.content || '');

    // Updated regex based on the new ProBot message format
    if (!/قام\s+بتحويل|\$\d+|\bـ\s*\.\w+\.,/.test(text) && (!msg.embeds || msg.embeds.length === 0)) return;

    function parseTransferMessage(msg, expectedBankId, expectedSenderId) {
      try {
        const text = String(msg.content || '');
        let amount = null;
        let senderId = null;
        let receiverId = null;

        // Parse the new ProBot format: "ـ .mn11., قام بتحويل `$1` لـ <@!1294256280617091072>"
        const probotMatch = text.match(/ـ\s*\.(\w+)\.,\s+قام\s+بتحويل\s+`?\$\s*([0-9,]+(?:\.[0-9]+)?)`?\s+لـ\s+<@!?(\d{17,19})>/);

        if (probotMatch) {
          const senderName = probotMatch[1];
          amount = parseFloat(probotMatch[2].replace(/,/g, ''));
          receiverId = probotMatch[3];

          // Try to find sender ID by username (this is approximate)
          // In a real scenario, you might need to maintain a username->ID mapping
          senderId = expectedSenderId; // We'll use the expected sender ID
        }

        // Fallback: try old parsing methods
        if (!amount) {
          const dollar = text.match(/\$\s*([0-9,]+(?:\.[0-9]+)?)/);
          if (dollar) amount = parseFloat(dollar[1].replace(/,/g, ''));
        }

        if (!amount) {
          const m = text.match(/(?:قام\s+ب?تحويل|تحويل(?:ً|ًا)?)[^\d]*([0-9,]+(?:\.[0-9]+)?)/i);
          if (m) amount = parseFloat(m[1].replace(/,/g, ''));
        }

        // Get all mentioned user IDs
        const mentionedUsers = (msg.mentions && msg.mentions.users) ? msg.mentions.users.map(u => u.id) : [];
        const regexIds = [];
        for (const mm of text.matchAll(/<@!?(\d{17,19})>/g)) regexIds.push(mm[1]);

        const allMentions = Array.from(new Set([...mentionedUsers, ...regexIds]));

        // Check if expected bank is mentioned
        const bankMatched = allMentions.includes(String(expectedBankId));

        // Verify sender (if we have it) and receiver
        const senderMatched = !expectedSenderId || senderId === String(expectedSenderId);
        const receiverMatched = receiverId === String(expectedBankId) || bankMatched;

        const matched = !!(amount !== null && receiverMatched && senderMatched);

        return {
          matched,
          amount: amount === null ? null : amount,
          senderId: senderId || expectedSenderId,
          receiverId: receiverId || (bankMatched ? expectedBankId : null)
        };
      } catch (e) {
        console.error('parseTransferMessage error', e);
        return { matched: false, amount: null, senderId: null, receiverId: null };
      }
    }

    for (const key in pendingTransfers) {
      const p = pendingTransfers[key];
      if (!p) continue;
      const data = readData();
      const expectedBank = data.guilds[p.guildId]?.bankUserId || null;
      if (!expectedBank) continue;

      const result = parseTransferMessage(msg, expectedBank, p.userId);

      // Check if transfer is valid (amount should be >= expected amount including tax)
      if (result.matched && result.amount >= p.expectedAmountWithTax && Date.now() < p.expiresAt) {
        p.valid = true;
        console.log(`🔔 Confirmed transfer for pending ${key}: amount=${result.amount} from ${result.senderId} to ${result.receiverId}`);
      }
    }
  } catch (e) {
    console.error('PROBOT monitor error', e);
  }
});

// Message deletion handlers
client.on('messageDelete', async (message) => {
  if (message.partial) {
    try {
      await message.fetch();
    } catch (error) {
      const simpleMessage = {
        author: { id: 'unknown', tag: 'مستخدم غير معروف', bot: false },
        guild: { id: message.guildId },
        channel: { name: 'قناة غير معروفة' },
        content: '[رسالة محذوفة - محتوى غير متاح]',
        attachments: { size: 0 }
      };
      await processDeletedMessage(simpleMessage);
      return;
    }
  }
  await processDeletedMessage(message);
});

client.on('messageDeleteBulk', async (messages) => {
  for (const [id, message] of messages) {
    if (message.partial) {
      try {
        await message.fetch();
      } catch (error) {
        const simpleMessage = {
          author: { id: 'unknown', tag: 'مستخدم غير معروف', bot: false },
          guild: { id: message.guildId },
          channel: { name: 'قناة غير معروفة' },
          content: '[رسالة محذوفة جماعياً - محتوى غير متاح]',
          attachments: { size: 0 }
        };
        await processDeletedMessage(simpleMessage);
        continue;
      }
    }
    await processDeletedMessage(message);
  }
});

// Guild member add (invite tracking)
client.on('guildMemberAdd', async (member) => {
  const config = getLogConfig();
  const guildConfig = config[member.guild.id];

  if (!guildConfig || !guildConfig.logChannelId) return;

  try {
    const logChannel = member.guild.channels.cache.get(guildConfig.logChannelId);
    if (!logChannel) return;

    let cachedInvites = inviteCache.get(member.guild.id);

    if (!cachedInvites) {
      await updateInvites(member.guild);
      cachedInvites = inviteCache.get(member.guild.id);
    }

    let inviter = null;

    try {
      const newInvites = await member.guild.invites.fetch();

      for (const [code, invite] of newInvites) {
        const cachedUses = cachedInvites?.get(code) || 0;
        if (invite.uses > cachedUses) {
          inviter = invite.inviter;
          break;
        }
      }

      await updateInvites(member.guild);

    } catch (fetchError) {
      console.error('خطأ في جلب الدعوات - قد يكون البوت يحتاج صلاحية Manage Server:', fetchError);
    }

    const embed = new EmbedBuilder()
      .setColor(0x00AE86)
      .setTitle('📥 عضو جديد انضم للسيرفر!')
      .setThumbnail(member.user.displayAvatarURL())
      .setTimestamp()
      .setFooter({ text: member.guild.name, iconURL: member.guild.iconURL() });

    if (inviter) {
      embed.setDescription(`${member} انضم للسيرفر بدعوة من ${inviter}`)
        .addFields({ name: 'الداعي', value: `${inviter}`, inline: true });
    } else {
      embed.setDescription(`${member} انضم للسيرفر`)
        .addFields({ name: 'ملاحظة', value: 'لم يتم تحديد من دعاه', inline: true });
    }

    embed.addFields(
      { name: 'العضو الجديد', value: `${member}`, inline: true },
      { name: 'تاريخ إنشاء الحساب', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true }
    );

    await logChannel.send({ embeds: [embed] });

  } catch (error) {
    console.error('خطأ في تسجيل الدعوة:', error);
  }
});

// Invite create/delete handlers
client.on('inviteCreate', async (invite) => {
  await updateInvites(invite.guild);
});

client.on('inviteDelete', async (invite) => {
  await updateInvites(invite.guild);
});

// Main message handler
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  const userId = message.author.id;
  const guildId = message.guild?.id;

  // AFK System
  if (afkData[userId] && !message.content.startsWith('!afk')) {
    const afkTime = Date.now() - afkData[userId].timestamp;
    const duration = formatAFKDuration(afkTime);

    message.reply(`🟢 مرحباً بعودتك! مضى ${duration} منذ غيابك`);
    delete afkData[userId];
    saveAFKData();
    return;
  }

  // AFK mention check
  if (message.mentions.users.size > 0) {
    message.mentions.users.forEach(user => {
      if (afkData[user.id] && user.id !== userId) {
        const afkTime = Date.now() - afkData[user.id].timestamp;
        const duration = formatAFKDuration(afkTime);
        const reason = afkData[user.id].reason || 'لا يوجد';

        message.reply(`⏰ ${user.tag} في وضع AFK منذ ${duration}\nالسبب: ${reason}`);
      }
    });
  }

  // Text decoration pending check
  if (pendingDecorations[message.author.id] !== undefined) {
    const styleData = pendingDecorations[message.author.id];
    const styleIndex = styleData.index;
    const styleType = styleData.type;

    if (styleType === 'english' && hasArabic(message.content)) {
      message.reply("❌ **هذه زخرفة إنجليزية لا يُسمح بالعربي بها**\nاستخدم القسم العربي أو العام للنصوص العربية.");
      return;
    }

    try {
      const decorated = allStyles[styleIndex](message.content);

      if (!isValidResult(decorated)) {
        message.reply("❌ **حدث خطأ في الزخرفة**\nجرب ستايل آخر أو تأكد إن النص يحتوي على أحرف صحيحة.");
        delete pendingDecorations[message.author.id];
        return;
      }

      await message.reply(decorated);
      delete pendingDecorations[message.author.id];

    } catch (error) {
      console.error('Error in decoration:', error);
      message.reply("❌ **حدث خطأ في الزخرفة**\nجرب مرة أخرى أو اختر ستايل مختلف.");
      delete pendingDecorations[message.author.id];
    }
    return;
  }

  // Commands processing
  if (!message.content.startsWith('!')) return;

  const args = message.content.slice(1).trim().split(/ +/);
  const command = args.shift().toLowerCase();

  // AFK command
  if (command === 'afk') {
    const reason = args.join(' ');

    afkData[userId] = {
      timestamp: Date.now(),
      reason: reason || null
    };

    saveAFKData();

    if (reason) {
      message.reply(`😴 تم تعيينك في وضع AFK\nالسبب: ${reason}`);
    } else {
      message.reply('😴 تم تعيينك في وضع AFK');
    }
  }

  // Snipe commands
  else if (command === 'snape' || command === 'سنايب') {
    const target = message.mentions.users.first();
    const isAll = args.includes('all') || args.includes('الجميع') || args.includes('الكل');

    if (!deletedMessages[guildId]) {
      return message.reply('❌ لا توجد رسائل محذوفة مسجلة في هذا السيرفر');
    }

    if (isAll) {
      if (target) {
        const userDeleted = deletedMessages[guildId][target.id];
        if (!userDeleted || userDeleted.length === 0) {
          return message.reply(`❌ لا توجد رسائل محذوفة مسجلة للمستخدم ${target.tag}`);
        }

        const embed = new EmbedBuilder()
          .setTitle(`📋 آخر ${userDeleted.length} رسائل محذوفة لـ ${target.tag}`)
          .setColor('#ff6b6b')
          .setTimestamp();

        userDeleted.forEach((msg, index) => {
          const time = new Date(msg.timestamp).toLocaleString('ar-EG');
          embed.addFields({
            name: `${index + 1}. ${target.tag} في #${msg.channel}`,
            value: `${msg.content.substring(0, 200)}${msg.content.length > 200 ? '...' : ''}\n${msg.attachments || ''}\n⏰ ${time}`,
            inline: false
          });
        });

        message.reply({ embeds: [embed] });
      } else {
        const serverDeleted = deletedMessages[guildId]['server_global'];
        if (!serverDeleted || serverDeleted.length === 0) {
          return message.reply('❌ لا توجد رسائل محذوفة مسجلة في هذا السيرفر');
        }

        const embed = new EmbedBuilder()
          .setTitle(`📋 آخر ${Math.min(serverDeleted.length, 10)} رسائل محذوفة في السيرفر`)
          .setColor('#ff6b6b')
          .setTimestamp();

        serverDeleted.slice(0, 10).forEach((msg, index) => {
          const time = new Date(msg.timestamp).toLocaleString('ar-EG');
          embed.addFields({
            name: `${index + 1}. ${msg.author} في #${msg.channel}`,
            value: `${msg.content.substring(0, 200)}${msg.content.length > 200 ? '...' : ''}\n${msg.attachments || ''}\n⏰ ${time}`,
            inline: false
          });
        });

        message.reply({ embeds: [embed] });
      }
    } else if (target) {
      const userDeleted = deletedMessages[guildId][target.id];
      if (!userDeleted || userDeleted.length === 0) {
        return message.reply(`❌ لا توجد رسائل محذوفة مسجلة للمستخدم ${target.tag}`);
      }

      const lastDeleted = userDeleted[0];
      const time = new Date(lastDeleted.timestamp).toLocaleString('ar-EG');

      const embed = new EmbedBuilder()
        .setTitle(`🗑️ آخر رسالة محذوفة لـ ${target.tag}`)
        .setDescription(lastDeleted.content)
        .addFields(
          { name: 'المستخدم', value: target.tag, inline: true },
          { name: 'القناة', value: `#${lastDeleted.channel}`, inline: true },
          { name: 'الوقت', value: time, inline: true }
        )
        .setColor('#ff6b6b')
        .setTimestamp();

      if (lastDeleted.attachments) {
        embed.addFields({ name: 'المرفقات', value: lastDeleted.attachments, inline: false });
      }

      message.reply({ embeds: [embed] });
    } else {
      const serverDeleted = deletedMessages[guildId]['server_global'];
      if (!serverDeleted || serverDeleted.length === 0) {
        return message.reply('❌ لا توجد رسائل محذوفة مسجلة في هذا السيرفر');
      }

      const lastDeleted = serverDeleted[0];
      const time = new Date(lastDeleted.timestamp).toLocaleString('ar-EG');

      const embed = new EmbedBuilder()
        .setTitle('🗑️ آخر رسالة محذوفة في السيرفر')
        .setDescription(lastDeleted.content)
        .addFields(
          { name: 'المستخدم', value: lastDeleted.author, inline: true },
          { name: 'القناة', value: `#${lastDeleted.channel}`, inline: true },
          { name: 'الوقت', value: time, inline: true }
        )
        .setColor('#ff6b6b')
        .setTimestamp();

      if (lastDeleted.attachments) {
        embed.addFields({ name: 'المرفقات', value: lastDeleted.attachments, inline: false });
      }

      message.reply({ embeds: [embed] });
    }
  }

  // Role icon command
  else if (command === 'altras') {
    if (!message.member.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
      return message.reply('❌ ليس لديك صلاحية إدارة الأدوار');
    }

    if (args.length < 2) {
      return message.reply('❌ الاستخدام الصحيح: `!altras [id الدور] [الإيموجي]`');
    }

    const roleId = args[0];
    const emoji = args[1];

    try {
      const role = await message.guild.roles.fetch(roleId);
      if (!role) {
        return message.reply('❌ لم يتم العثور على الدور المحدد');
      }

      const serverBoostLevel = message.guild.premiumTier;
      const serverBoostCount = message.guild.premiumSubscriptionCount || 0;

      if (serverBoostLevel < 2 || serverBoostCount < 7) {
        return message.reply(`⚠️ السيرفر أقل من عدد البوستات المطلوب\nأيقونات الأدوار تحتاج إلى Boost Level 2 (7 boosts على الأقل)\nالسيرفر الحالي: Level ${serverBoostLevel} مع ${serverBoostCount} boosts\nيمكنك إضافة الجوهرة الوردية 💎 كأيقونة عندما يصل السيرفر للمستوى المطلوب`);
      }

      let iconToSet;

      const customEmojiMatch = emoji.match(/<a?:(\w+):(\d+)>/);
      if (customEmojiMatch) {
        const emojiId = customEmojiMatch[2];
        const guildEmoji = message.guild.emojis.cache.get(emojiId);

        if (!guildEmoji) {
          return message.reply('❌ الإيموجي المخصص غير موجود في هذا السيرفر');
        }

        iconToSet = emojiId;
      } else {
        iconToSet = emoji;
      }

      await role.setIcon(iconToSet);
      message.reply(`✅ تم تعيين الإيموجي ${emoji} للدور ${role.name} بنجاح!`);

    } catch (error) {
      console.error('خطأ في أمر altras:', error);

      if (error.code === 50035) {
        message.reply('❌ الإيموجي المحدد غير صالح أو غير مدعوم\nتأكد من أن الإيموجي يدعم استخدامه كأيقونة للدور');
      } else if (error.code === 50013) {
        message.reply('❌ ليس لدي صلاحية كافية لتعديل هذا الدور\nتأكد من أن دور البوت أعلى من الدور المراد تعديله');
      } else if (error.code === 50001) {
        message.reply('❌ ليس لدي صلاحية الوصول لهذا الدور');
      } else if (error.code === 30003) {
        message.reply('❌ وصلت لحد الحد الأقصى لاستخدام هذه الميزة');
      } else {
        message.reply(`❌ حدث خطأ أثناء تعيين الإيموجي للدور\nكود الخطأ: ${error.code || 'غير معروف'}`);
      }
    }
  }

  // Text decoration command
  else if (command === 'zakhrafa') {
    const englishRows = [];
    const arabicRows = [];
    const generalRows = [];

    for (let i = 0; i < 20; i += 5) {
      const row = new ActionRowBuilder();
      for (let j = i; j < Math.min(i + 5, 20); j++) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`english_${j}`)
            .setLabel(englishStyleNames[j])
            .setStyle(ButtonStyle.Primary)
        );
      }
      englishRows.push(row);
    }

    for (let i = 0; i < 20; i += 5) {
      const row = new ActionRowBuilder();
      for (let j = i; j < Math.min(i + 5, 20); j++) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`arabic_${j}`)
            .setLabel(arabicStyleNames[j])
            .setStyle(ButtonStyle.Success)
        );
      }
      arabicRows.push(row);
    }

    for (let i = 0; i < 20; i += 5) {
      const row = new ActionRowBuilder();
      for (let j = i; j < Math.min(i + 5, 20); j++) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`general_${j}`)
            .setLabel(generalStyleNames[j])
            .setStyle(ButtonStyle.Secondary)
        );
      }
      generalRows.push(row);
    }

    let content = "🎨 **اختر قسم الزخرفة:**\n\n";
    content += "📝 **القسم الإنجليزي** (للنصوص الإنجليزية فقط):\n";

    await message.reply({ content: content, components: englishRows });

    setTimeout(async () => {
      await message.channel.send({ content: "\n🎭 **القسم العربي** (للنصوص العربية):", components: arabicRows });
    }, 1000);

    setTimeout(async () => {
      await message.channel.send({ content: "\n🌟 **القسم العام** (لجميع اللغات):", components: generalRows });
    }, 2000);
  }

  // Advertisement system message commands
  const data = readData();
  if (message.content === '!free') {
    if (message.author.id !== OWNER_FREE_TARGET && !message.member?.permissions?.has?.(PermissionsBitField.Flags.ManageGuild)) {
      return message.reply('❌ لا تملك صلاحية تفعيل هذا الأمر');
    }
    data.freeUsers = data.freeUsers || {};
    data.freeUsers[OWNER_FREE_TARGET] = true;
    writeData(data);
    return message.reply('✅ تم تفعيل وضع الفري للمستخدم المحدد');
  }
  if (message.content === '!offfree') {
    if (message.author.id !== OWNER_FREE_TARGET && !message.member?.permissions?.has?.(PermissionsBitField.Flags.ManageGuild)) {
      return message.reply('❌ لا تملك صلاحية');
    }
    data.freeUsers = data.freeUsers || {};
    delete data.freeUsers[OWNER_FREE_TARGET];
    writeData(data);
    return message.reply('✅ تم إلغاء وضع الفري للمستخدم المحدد');
  }
  if (message.content === '!kings') {
    if (!message.member) return message.reply('❌ هذا الأمر داخل سيرفر فقط');
    if (!message.member.roles.cache.has(KINGS_ROLE_ID)) return message.reply('❌ يجب أن تمتلك رتبة الكينج لتفعيل هذا الأمر');
    data.kingsEnabled = data.kingsEnabled || {};
    data.kingsEnabled[guildId] = true;
    writeData(data);
    return message.reply('✅ تم تفعيل وضع الكينج لهذا السيرفر');
  }
  if (message.content === '!unkings') {
    if (!message.member) return message.reply('❌ هذا الأمر داخل سيرفر فقط');
    if (!message.member.roles.cache.has(KINGS_ROLE_ID)) return message.reply('❌ يجب أن تمتلك رتبة الكينج لإيقاف هذا الأمر');
    data.kingsEnabled = data.kingsEnabled || {};
    delete data.kingsEnabled[guildId];
    writeData(data);
    return message.reply('✅ تم إيقاف وضع الكينج لهذا السيرفر');
  }
});

// ===============================
// INTERACTION HANDLERS
// ===============================

client.on(Events.InteractionCreate, async interaction => {
  try {
    // Slash command handling
    if (interaction.isChatInputCommand()) {
      const guildId = interaction.guildId;
      const data = readData();
      if (!data.guilds[guildId]) data.guilds[guildId] = {
        ads: [], reviewChannel: null, postedMessageId: null, points: {}, giveawaySettings: {},
        winCategory: null, bankUserId: null, mentionRoleId: null
      };

      // Advertisement System Commands
      if (interaction.commandName === 'room_adds') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const channel = interaction.options.getChannel('channel', true);
        data.guilds[guildId].reviewChannel = channel.id;
        writeData(data);
        return interaction.reply({ content: `✅ تم حفظ روم المراجعة`, ephemeral: true });
      }

      if (interaction.commandName === 'new_adds') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const raw = interaction.options.getString('ads', true);
        function normalizeAdsInput(raw) {
          if (!raw) return '';
          let s = String(raw).trim();
          s = s.replace(/\u00A0/g, ' ').replace(/\u200B/g, '').replace(/\uFEFF/g, '');
          s = s.replace(/[٠-٩]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x0660 + 48));
          s = s.replace(/[۰-۹]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x06F0 + 48));
          s = s.replace(/\s+/g, ' ').trim();
          const firstToken = s.split(/\s+/, 1)[0] || '';
          const colonCount = (firstToken.match(/:/g) || []).length;
          if (/^\s*ads\s*(?:[:=：])\s*/i.test(s) && colonCount >= 2) {
            s = s.replace(/^\s*ads\s*(?:[:=：])\s*/i, '');
          }
          return s;
        }
        const cleaned = normalizeAdsInput(raw);
        const parts = cleaned.split(/\s+/).filter(Boolean);
        const matches = [];
        const errors = [];

        for (const p of parts) {
          const m = p.match(/^([^:]+):(.+)$/);
          if (m) {
            const name = m[1].trim();
            const priceStr = m[2].trim();
            const price = parsePrice(priceStr);

            if (price === null) {
              errors.push(`❌ خطأ في صيغة السعر: "${priceStr}" - يُسمح فقط بـ k, m, b مع الأرقام`);
            } else {
              matches.push({ name, price, displayPrice: priceStr });
            }
          }
        }

        if (errors.length > 0) {
          return interaction.reply({ content: errors.join('\n'), ephemeral: true });
        }

        data.guilds[guildId].ads = matches;
        writeData(data);
        const embed = new EmbedBuilder().setTitle('اختر إعلانك').setTimestamp();
        const options = matches.slice(0, 25).map((a, i) => ({ label: a.name, description: `السعر: ${a.price}`, value: `${i}` }));
        const row = new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`select_add_${guildId}`).setPlaceholder('اختر...').addOptions(options));
        const sent = await interaction.channel.send({ embeds: [embed], components: [row] });
        data.guilds[guildId].postedMessageId = sent.id;
        writeData(data);
        return interaction.reply({ content: '✅ تم نشر الإعلانات', ephemeral: true });
      }

      if (interaction.commandName === 'list_adds') {
        const ads = data.guilds[guildId]?.ads || [];
        if (ads.length === 0) return interaction.reply({ content: 'لا يوجد إعلانات', ephemeral: true });
        const lines = ads.map(a => `• **${a.name}** — ${a.price}`);
        return interaction.reply({ content: lines.join('\n'), ephemeral: true });
      }

      if (interaction.commandName === 'cat_giv') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const adName = interaction.options.getString('ad_name', true);
        const category = interaction.options.getChannel('category', true);
        if (category.type !== ChannelType.GuildCategory) return interaction.reply({ content: '⚠️ اختر كاتيجوري صحيح', ephemeral: true });
        const prize = interaction.options.getString('prize', true);
        const durationStr = interaction.options.getString('duration', true);
        const winners = interaction.options.getInteger('winners', true);
        const deleteAfterStr = interaction.options.getString('delete_after', false) || null;
        const mentionType = (interaction.options.getString('mention', false) || 'none').toLowerCase();
        const durationMs = parseDuration(durationStr);
        const deleteAfterMs = deleteAfterStr ? parseDuration(deleteAfterStr) : null;
        if (durationMs === null) return interaction.reply({ content: '⚠️ صيغة مدة خاطئة. مثال: 1m 2h 3d', ephemeral: true });
        data.guilds[guildId].giveawaySettings[adName] = { categoryId: category.id, prize, durationMs, winners, deleteAfterMs, mentionType };
        writeData(data);
        return interaction.reply({ content: `✅ تم ضبط الجيف واي للإعلان ${adName}`, ephemeral: true });
      }

      if (interaction.commandName === 'delete_room_adds') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const reviewChannelId = data.guilds[guildId]?.reviewChannel;
        if (!reviewChannelId) return interaction.reply({ content: '⚠️ لا يوجد روم مراجعة مضبوط', ephemeral: true });
        delete data.guilds[guildId].reviewChannel;
        writeData(data);
        return interaction.reply({ content: '✅ تم حذف روم المراجعة من الإعدادات', ephemeral: true });
      }

      if (interaction.commandName === 'room_win_giv') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const category = interaction.options.getChannel('category', true);
        if (category.type !== ChannelType.GuildCategory) return interaction.reply({ content: '⚠️ اختر كاتيجوري صحيح', ephemeral: true });
        data.guilds[guildId].winCategory = category.id;
        writeData(data);
        return interaction.reply({ content: '✅ تم ضبط كاتيجوري غرف الفائزين', ephemeral: true });
      }

      if (interaction.commandName === 'close') {
        const data2 = readData();
        const winCat = data2.guilds[guildId]?.winCategory;
        if (!winCat) return interaction.reply({ content: '⚠️ لا يوجد كاتيجوري للفائزين مضبوط', ephemeral: true });
        const ch = interaction.channel;
        if (!ch || ch.parentId !== winCat) return interaction.reply({ content: '⚠️ هذا ليس روم فوز (تكت).', ephemeral: true });
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        try { await ch.delete().catch(() => null); } catch (e) { }
        return;
      }

      if (interaction.commandName === 'set_bank') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const user = interaction.options.getUser('user', true);
        data.guilds[guildId].bankUserId = user.id;
        writeData(data);
        return interaction.reply({ content: `✅ تم ضبط البنك ليكون: <@${user.id}>`, ephemeral: true });
      }

      if (interaction.commandName === 'choose_role_m') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const role = interaction.options.getRole('role', true);
        data.guilds[guildId].mentionRoleId = role.id;
        writeData(data);
        return interaction.reply({ content: `✅ تم ضبط رتبة المنشن: <@&${role.id}>`, ephemeral: true });
      }

      if (interaction.commandName === 'delete_role_m') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        delete data.guilds[guildId].mentionRoleId;
        writeData(data);
        return interaction.reply({ content: `✅ تم حذف رتبة المنشن`, ephemeral: true });
      }

      if (interaction.commandName === 'control_role') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: '❌ صلاحيات', ephemeral: true });
        const role = interaction.options.getRole('role', true);
        const allowHigher = interaction.options.getBoolean('allow_higher', true);
        const d = readData();
        d.controlRoles = d.controlRoles || {};
        d.controlRoles[guildId] = d.controlRoles[guildId] || [];
        const existing = d.controlRoles[guildId].find(r => r.roleId === role.id);
        if (existing) {
          existing.allowHigher = !!allowHigher;
        } else {
          d.controlRoles[guildId].push({ roleId: role.id, allowHigher: !!allowHigher });
        }
        writeData(d);
        return interaction.reply({ content: `✅ تم ضبط صلاحية الكتابة للرتبة: <@&${role.id}> (allowHigher: ${!!allowHigher})`, ephemeral: true });
      }

      // Invite Tracker Commands
      if (interaction.commandName === 'log_inv') {
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return await interaction.reply({
            content: '❌ يجب أن تكون مدير في السيرفر لاستخدام هذا الأمر!',
            flags: 64
          });
        }

        const channel = interaction.options.getChannel('الروم');

        const botMember = interaction.guild.members.me;
        if (!botMember.permissions.has(PermissionFlagsBits.ManageGuild)) {
          return await interaction.reply({
            content: '❌ البوت يحتاج صلاحية "Manage Server" لتتبع الدعوات!\nيرجى منح البوت هذه الصلاحية أولاً.',
            flags: 64
          });
        }

        const botPermissions = channel.permissionsFor(interaction.guild.members.me);
        if (!botPermissions.has(PermissionFlagsBits.SendMessages)) {
          return await interaction.reply({
            content: '❌ البوت لا يملك صلاحية الكتابة في هذا الروم!',
            flags: 64
          });
        }

        const config = getLogConfig();
        config[interaction.guild.id] = {
          logChannelId: channel.id,
          guildName: interaction.guild.name,
          setupBy: interaction.user.tag,
          setupAt: new Date().toISOString()
        };
        saveLogConfig(config);

        await interaction.reply({
          content: `✅ تم تفعيل تسجيل الدعوات في الروم ${channel}!\n📝 سيتم إرسال رسالة في هذا الروم كلما انضم عضو جديد للسيرفر.`
        });

        try {
          await updateInvites(interaction.guild);
        } catch (error) {
          console.error('خطأ في تحديث cache الدعوات:', error);
        }

        try {
          await channel.send('🎉 **تم تفعيل تسجيل الدعوات في هذا الروم!**\n📥 سيتم إرسال رسالة هنا كلما انضم عضو جديد للسيرفر.');
        } catch (error) {
          console.error('خطأ في إرسال رسالة التأكيد:', error);
        }
      }

      if (interaction.commandName === 'delete_log') {
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return await interaction.reply({
            content: '❌ يجب أن تكون مدير في السيرفر لاستخدام هذا الأمر!',
            flags: 64
          });
        }

        const config = getLogConfig();
        if (!config[interaction.guild.id]) {
          return await interaction.reply({
            content: '❌ لا يوجد تسجيل دعوات مفعل في هذا السيرفر!',
            flags: 64
          });
        }

        const oldChannelId = config[interaction.guild.id].logChannelId;

        delete config[interaction.guild.id];
        saveLogConfig(config);

        await interaction.reply({
          content: '✅ تم إيقاف تسجيل الدعوات في السيرفر!\n📝 لن يتم إرسال رسائل اللوق بعد الآن.'
        });

        try {
          const oldChannel = interaction.guild.channels.cache.get(oldChannelId);
          if (oldChannel) {
            await oldChannel.send('❌ **تم إيقاف تسجيل الدعوات في هذا الروم!**\n📝 لن يتم إرسال رسائل اللوق هنا بعد الآن.');
          }
        } catch (error) {
          console.error('خطأ في إرسال رسالة الإيقاف:', error);
        }
      }

      // Scheduled Messages Commands
      if (interaction.commandName === "message_room_time") {
        const message = interaction.options.getString("الرسالة");
        const duration = interaction.options.getString("المدة");
        const channel = interaction.options.getChannel("الروم");
        const mentionType = interaction.options.getString("المنشن");

        let interval;
        try {
          interval = ms(duration);
          if (!interval || interval < 1000) throw new Error();

          const maxDuration = ms("10d");
          if (interval > maxDuration) {
            return interaction.reply({
              content: "⚠️ الحد الأقصى للمدة هو 10 أيام فقط! 🙄",
              ephemeral: true
            });
          }
        } catch {
          return interaction.reply({ content: "⚠️ صيغة المدة غير صحيحة. استعمل: 10s, 5m, 2h, 1d", ephemeral: true });
        }

        if (!scheduledMessages[guildId]) scheduledMessages[guildId] = {};
        if (scheduledMessages[guildId][message]) {
          return interaction.reply({ content: "⚠️ هذه الرسالة مجدولة بالفعل.", ephemeral: true });
        }

        let mentionText = "";
        if (mentionType === "everyone") {
          mentionText = "@everyone ";
        } else if (mentionType === "here") {
          mentionText = "@here ";
        }

        const finalMessage = mentionText + message;

        if (!activeIntervals[guildId]) activeIntervals[guildId] = {};

        activeIntervals[guildId][message] = setInterval(() => {
          const ch = client.channels.cache.get(channel.id);
          if (ch) ch.send(finalMessage).catch(console.error);
        }, interval);

        scheduledMessages[guildId][message] = {
          message,
          interval,
          channelId: channel.id,
          mentionType,
          finalMessage
        };

        saveScheduledData();

        const mentionDesc = mentionType === "everyone" ? "مع منشن الكل" :
          mentionType === "here" ? "مع منشن الموجودين" : "بدون منشن";

        await interaction.reply(`✅ تم جدولة الرسالة: \`${message}\` كل **${duration}** في الروم <#${channel.id}> ${mentionDesc}`);
      }

      if (interaction.commandName === "message_lista_tim") {
        if (!scheduledMessages[guildId] || Object.keys(scheduledMessages[guildId]).length === 0) {
          return interaction.reply("⚠️ لا توجد رسائل مجدولة حاليا.");
        }

        const embed = new EmbedBuilder()
          .setTitle("📋 الرسائل المجدولة")
          .setColor("Blue");

        for (const key in scheduledMessages[guildId]) {
          const data = scheduledMessages[guildId][key];
          const mentionDesc = data.mentionType === "everyone" ? "🔔 مع منشن الكل" :
            data.mentionType === "here" ? "🔔 مع منشن الموجودين" : "🔕 بدون منشن";

          embed.addFields({
            name: `📝 ${data.message}`,
            value: `⏳ كل: **${ms(data.interval, { long: true })}**\n📌 في الروم: <#${data.channelId}>\n${mentionDesc}`,
          });
        }

        await interaction.reply({ embeds: [embed] });
      }

      if (interaction.commandName === "message_time_delete") {
        const message = interaction.options.getString("الرسالة");

        if (!scheduledMessages[guildId] || !scheduledMessages[guildId][message]) {
          return interaction.reply({ content: "⚠️ لا توجد رسالة مجدولة بهذا النص.", ephemeral: true });
        }

        if (activeIntervals[guildId] && activeIntervals[guildId][message]) {
          clearInterval(activeIntervals[guildId][message]);
          delete activeIntervals[guildId][message];
        }
        delete scheduledMessages[guildId][message];

        saveScheduledData();
        await interaction.reply(`🗑️ تم حذف الرسالة المجدولة: \`${message}\``);
      }
    }

    // Select menu handling (advertisement system)
    if (interaction.isStringSelectMenu()) {
      if (!interaction.customId.startsWith('select_add_')) return;
      const guildId = interaction.guildId;
      const data = readData();
      const ads = data.guilds[guildId]?.ads || [];
      const idx = parseInt(interaction.values[0], 10);
      const ad = ads[idx];
      if (!ad) return interaction.reply({ content: 'خطأ', ephemeral: true });

      const key = `${interaction.user.id}*${guildId}*${idx}`;
      const freeMode = data.freeUsers?.[OWNER_FREE_TARGET] === true && OWNER_FREE_TARGET === interaction.user.id;
      const kingModeEnabled = data.kingsEnabled?.[guildId] === true;
      const hasKingsRole = interaction.member.roles ? interaction.member.roles.cache.has(KINGS_ROLE_ID) : false;
      const kingApplies = kingModeEnabled && hasKingsRole;
      const taxInfo = calculateNovaTaxes(ad.price); // Use the new function

      pendingTransfers[key] = {
        price: ad.price,
        expectedAmountWithTax: ad.price, // User only needs to pay base price to get points
        expiresAt: Date.now() + 120000,
        valid: false,
        userId: interaction.user.id,
        guildId,
        idx
      };

      const embed = new EmbedBuilder()
        .setTitle(`الإعلان: ${ad.name}`)
        .setDescription(`السعر الأساسي: ${taxInfo.baseAmount}\nضريبة ProBot: ${taxInfo.probotTax}\nالمبلغ مع ضريبة ProBot: ${taxInfo.amountWithProbotTax}\nضريبة إضافية (${taxInfo.additionalTaxRate}%): ${taxInfo.additionalTax}\n**المبلغ المطلوب الإجمالي: ${taxInfo.totalAmountWithAdditionalTax}**\nالوقت المتبقي: 120s`)
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`paid_${guildId}_${idx}`).setLabel('لقد حولت').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`points_${guildId}_${idx}`).setLabel('نقاطي').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`request_${guildId}_${idx}`).setLabel('طلب إعلان').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`retry_${guildId}_${idx}`).setLabel('محاولة أخرى').setStyle(ButtonStyle.Secondary)
      );

      await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });

      const data2 = readData();
      const bankId = data2.guilds[guildId]?.bankUserId || "???";
      await interaction.followUp({
        content: `c ${bankId} ${taxInfo.totalAmountWithAdditionalTax}`, // Send total amount with ProBot tax + 2% additional
        ephemeral: true
      });

      let secondsLeft = 120;

      const intervalId = setInterval(async () => {
        secondsLeft -= 1;
        if (secondsLeft <= 0) {
          clearInterval(intervalId);
          const pending = pendingTransfers[key];
          if (pending) delete pendingTransfers[key];
          try {
            await interaction.followUp({ content: 'انتهت المهلة الزمنية - استخدم زر "محاولة أخرى" للمحاولة مرة أخرى', ephemeral: true });
          } catch (e) { }
          return;
        }
        // Update embed with new tax info
        const updatedTaxInfo = calculateNovaTaxes(ad.price);
        const upEmbed = new EmbedBuilder()
          .setTitle(`الإعلان: ${ad.name}`)
          .setDescription(`السعر الأساسي: ${updatedTaxInfo.baseAmount}\nضريبة ProBot: ${updatedTaxInfo.probotTax}\nالمبلغ مع ضريبة ProBot: ${updatedTaxInfo.amountWithProbotTax}\nضريبة إضافية (${updatedTaxInfo.additionalTaxRate}%): ${updatedTaxInfo.additionalTax}\n**المبلغ المطلوب الإجمالي: ${updatedTaxInfo.totalAmountWithAdditionalTax}**\nالوقت المتبقي: ${secondsLeft}s`)
          .setTimestamp();
        try {
          await interaction.editReply({ embeds: [upEmbed], components: [row] }).catch(() => null);
        } catch (e) { }
      }, 1000);
      countdownIntervals[key] = intervalId;
      return;
    }

    // Button handling
    if (interaction.isButton()) {
      // Text decoration buttons
      if (interaction.customId.startsWith('english_') || interaction.customId.startsWith('arabic_') || interaction.customId.startsWith('general_')) {
        try {
          const [type, indexStr] = interaction.customId.split("_");
          const index = parseInt(indexStr, 10);

          let styleIndex;
          let example;
          let styleType = type;

          if (type === "english") {
            styleIndex = index;
            example = englishStyles[index]("Bot Text");
          } else if (type === "arabic") {
            styleIndex = index + 20;
            example = arabicStyles[index]("بوت");
          } else if (type === "general") {
            styleIndex = index + 40;
            example = generalStyles[index]("بوت");
          }

          if (!isValidResult(example)) {
            await interaction.reply({ content: "❌ هذا الستايل غير متاح حاليا، جرب ستايل آخر.", ephemeral: true });
            return;
          }

          pendingDecorations[interaction.user.id] = {
            index: styleIndex,
            type: styleType
          };

          await interaction.reply(`✅ اخترت ستايل رقم ${index + 1} من قسم ${type === 'english' ? 'الإنجليزي' : type === 'arabic' ? 'العربي' : 'العام'}\nمثال: ${example}\nاكتب كلمتك أو جملتك التالية وسأزخرفها لك.`);

        } catch (error) {
          console.error('Error in interaction:', error);
          await interaction.reply({ content: "❌ حدث خطأ، جرب مرة أخرى.", ephemeral: true });
        }
        return;
      }

      // Advertisement system buttons
      if (interaction.customId.startsWith('paid_') || interaction.customId.startsWith('points_') || interaction.customId.startsWith('request_') || interaction.customId.startsWith('retry_')) {
        const [action, guildId, idx] = interaction.customId.split('_');
        const data = readData();
        if (!data.guilds[guildId]) return interaction.reply({ content: 'خطأ', ephemeral: true });
        const ad = data.guilds[guildId].ads[parseInt(idx)];
        if (!ad) return interaction.reply({ content: 'خطأ', ephemeral: true });

        if (action === "paid") {
          await interaction.deferUpdate().catch(() => null);
          const key = interaction.user.id + "*" + guildId + "*" + idx;
          const freeMode = data.freeUsers?.[OWNER_FREE_TARGET] === true && OWNER_FREE_TARGET === interaction.user.id;
          const kingModeEnabled = data.kingsEnabled?.[guildId] === true;
          const hasKingsRole = interaction.member.roles ? interaction.member.roles.cache.has(KINGS_ROLE_ID) : false;
          const kingApplies = kingModeEnabled && hasKingsRole;
          // Check if pending transfer exists and is valid
          const pending = pendingTransfers[key];
          if (freeMode || kingApplies || (pending && pending.valid && Date.now() < pending.expiresAt)) {
            if (!data.guilds[guildId].points[interaction.user.id]) data.guilds[guildId].points[interaction.user.id] = {};
            data.guilds[guildId].points[interaction.user.id][ad.name] = (data.guilds[guildId].points[interaction.user.id][ad.name] || 0) + 1;
            writeData(data);
            if (countdownIntervals[key]) {
              clearInterval(countdownIntervals[key]);
              delete countdownIntervals[key];
            }
            delete pendingTransfers[key];
            return interaction.followUp({ content: "✅ تمت إضافة نقطة", ephemeral: true });
          } else {
            return interaction.followUp({ content: "❌ لم يتم تأكيد التحويل أو انتهت المهلة الزمنية", ephemeral: true });
          }
        }

        if (action === "points") {
          await interaction.deferUpdate().catch(() => null);
          const pts = data.guilds[guildId].points?.[interaction.user.id]?.[ad.name] || 0;
          return interaction.followUp({ content: `رصيدك من ${ad.name}: ${pts}`, ephemeral: true });
        }

        if (action === "retry") {
          // Clear existing countdown and transfer data
          const key = interaction.user.id + "*" + guildId + "*" + idx;
          if (countdownIntervals[key]) {
            clearInterval(countdownIntervals[key]);
            delete countdownIntervals[key];
          }
          delete pendingTransfers[key];

          // Restart the selection process
          const taxInfo = calculateNovaTaxes(ad.price); // Recalculate taxes for retry

          pendingTransfers[key] = {
            price: ad.price,
            expectedAmountWithTax: ad.price, // User only needs to pay base price to get points
            expiresAt: Date.now() + 120000,
            valid: false,
            userId: interaction.user.id,
            guildId,
            idx
          };

          const embed = new EmbedBuilder()
            .setTitle(`الإعلان: ${ad.name}`)
            .setDescription(`السعر الأساسي: ${taxInfo.baseAmount}\nضريبة ProBot: ${taxInfo.probotTax}\nالمبلغ مع ضريبة ProBot: ${taxInfo.amountWithProbotTax}\nضريبة إضافية (${taxInfo.additionalTaxRate}%): ${taxInfo.additionalTax}\n**المبلغ المطلوب الإجمالي: ${taxInfo.totalAmountWithAdditionalTax}**\nالوقت المتبقي: 120s`)
            .setTimestamp();

          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`paid_${guildId}_${idx}`).setLabel('لقد حولت').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`points_${guildId}_${idx}`).setLabel('نقاطي').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`request_${guildId}_${idx}`).setLabel('طلب إعلان').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`retry_${guildId}_${idx}`).setLabel('محاولة أخرى').setStyle(ButtonStyle.Secondary)
          );

          await interaction.update({ embeds: [embed], components: [row] });

          const bankId = data.guilds[guildId]?.bankUserId || "???";
          await interaction.followUp({
            content: `c ${bankId} ${taxInfo.totalAmountWithAdditionalTax}`, // Send total amount with ProBot tax + 2% additional
            ephemeral: true
          });

          // Start new countdown
          let secondsLeft = 120;
          const intervalId = setInterval(async () => {
            secondsLeft -= 1;
            if (secondsLeft <= 0) {
              clearInterval(intervalId);
              const pending = pendingTransfers[key];
              if (pending) delete pendingTransfers[key];
              try {
                await interaction.followUp({ content: 'انتهت المهلة الزمنية - استخدم زر "محاولة أخرى" للمحاولة مرة أخرى', ephemeral: true });
              } catch (e) { }
              return;
            }
            // Update embed with new tax info
            const updatedTaxInfo = calculateNovaTaxes(ad.price);
            const upEmbed = new EmbedBuilder()
              .setTitle(`الإعلان: ${ad.name}`)
              .setDescription(`السعر الأساسي: ${updatedTaxInfo.baseAmount}\nضريبة ProBot: ${updatedTaxInfo.probotTax}\nالمبلغ مع ضريبة ProBot: ${updatedTaxInfo.amountWithProbotTax}\nضريبة إضافية (${updatedTaxInfo.additionalTaxRate}%): ${updatedTaxInfo.additionalTax}\n**المبلغ المطلوب الإجمالي: ${updatedTaxInfo.totalAmountWithAdditionalTax}**\nالوقت المتبقي: ${secondsLeft}s`)
              .setTimestamp();
            try {
              await interaction.editReply({ embeds: [upEmbed], components: [row] }).catch(() => null);
            } catch (e) { }
          }, 1000);
          countdownIntervals[key] = intervalId;
          return;
        }

        if (action === "request") {
          const pts = data.guilds[guildId].points?.[interaction.user.id]?.[ad.name] || 0;
          if (pts <= 0) return interaction.reply({ content: "❌ لا تملك نقاط", ephemeral: true });

          const modal = new ModalBuilder()
            .setCustomId(`submit_ad_${guildId}_${idx}_${interaction.user.id}_${Date.now()}`)
            .setTitle(`طلب — ${ad.name}`);
          const inputDesc = new TextInputBuilder().setCustomId('desc').setLabel('الوصف').setStyle(TextInputStyle.Paragraph).setRequired(true);
          const inputInfo = new TextInputBuilder().setCustomId('info').setLabel('معلومات إضافية').setStyle(TextInputStyle.Short).setRequired(false);
          modal.addComponents(new ActionRowBuilder().addComponents(inputDesc), new ActionRowBuilder().addComponents(inputInfo));

          await interaction.showModal(modal);
          return;
        }
      }

      // Approve/reject buttons in review channel
      if (interaction.customId.startsWith('approve_') || interaction.customId.startsWith('reject_')) {
        await interaction.deferUpdate().catch(() => null);
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return interaction.followUp({ content: '❌ صلاحيات', ephemeral: true });
        const parts = interaction.customId.split('_');
        const action = parts[0];
        const requestUserId = parts[2];

        if (action === 'approve') {
          try {
            const user = await client.users.fetch(requestUserId);
            await user.send("✅ تم الموافقة على اعلانك✅").catch(() => null);
          } catch (e) { }
          const originalEmbed = interaction.message.embeds[0] || new EmbedBuilder();
          const newEmbed = EmbedBuilder.from(originalEmbed).setColor(0x00FF00).setTimestamp();
          try {
            const data = readData();
            const guildId = interaction.guildId;
            let adName = (originalEmbed.title || '').replace(/^طلب —\s*/i, '') || null;
            if (!adName) {
              adName = Object.keys(data.guilds[guildId].giveawaySettings || {})[0] || null;
            }
            const desc = originalEmbed.description || (originalEmbed.fields?.find(f => f.name === 'معلومات إضافية')?.value) || '';
            const giveawaySetting = data.guilds[guildId].giveawaySettings?.[adName] || null;
            const prize = giveawaySetting?.prize || '';
            const categoryId = giveawaySetting?.categoryId || null;
            const giveawayDuration = giveawaySetting?.durationMs || null;
            const winnersCount = giveawaySetting?.winners || 1;
            const deleteAfterMs = giveawaySetting?.deleteAfterMs || null;
            const mentionType = (giveawaySetting?.mentionType || 'none');

            if (categoryId && giveawayDuration) {
              const guild = await client.guilds.fetch(guildId);
              const cat = guild.channels.cache.get(categoryId) || await guild.channels.fetch(categoryId).catch(() => null);
              if (cat && cat.type === ChannelType.GuildCategory) {
                const sanitized = String(prize).replace(/\s+/g, '-').slice(0, 90);
                const channelName = (`${sanitized}`).toLowerCase().slice(0, 90);
                const overwrites = [];
                if (cat.permissionOverwrites && cat.permissionOverwrites.cache) {
                  for (const po of cat.permissionOverwrites.cache.values()) {
                    if (po.type === 'role' || po.type === 0) {
                      const allow = po.allow?.has?.(PermissionsBitField.Flags.ViewChannel) || (po.allow && (po.allow & PermissionsBitField.Flags.ViewChannel));
                      if (allow) {
                        overwrites.push({ id: po.id, allow: [PermissionsBitField.Flags.ViewChannel] });
                      }
                    }
                  }
                }
                const createdChannel = await guild.channels.create({
                  name: channelName,
                  type: ChannelType.GuildText,
                  parent: categoryId,
                  topic: desc || `Giveaway for ${adName || 'item'}`,
                  permissionOverwrites: overwrites
                }).catch(() => null);

                if (createdChannel) {
                  if (desc || mentionType !== 'none') {
                    if (mentionType === 'everyone') {
                      await createdChannel.send({
                        content: `${desc || ''}\n@everyone`,
                        allowedMentions: { parse: ['everyone'] }
                      }).catch(() => null);
                    } else if (mentionType === 'here') {
                      await createdChannel.send({
                        content: `${desc || ''}\n@here`,
                        allowedMentions: { parse: ['everyone'] }
                      }).catch(() => null);
                    } else {
                      if (desc && desc.trim().length > 0) {
                        await createdChannel.send({ content: desc }).catch(() => null);
                      }
                    }
                  }

                  const gEmbed = new EmbedBuilder()
                    .setTitle(`${prize}`)
                    .addFields(
                      { name: 'الجائزة', value: `${prize}`, inline: true },
                      { name: 'عدد الفائزين', value: `${winnersCount}`, inline: true },
                      { name: 'المشاركون', value: `0`, inline: true },
                      { name: 'ينتهي بعد', value: `${formatDuration(giveawayDuration)}`, inline: true }
                    )
                    .setTimestamp();
                  const joinBtn = new ButtonBuilder().setCustomId(`join_giv_${guildId}_${createdChannel.id}`).setLabel('🎉 اشترك').setStyle(ButtonStyle.Primary);
                  const gRow = new ActionRowBuilder().addComponents(joinBtn);
                  const sent = await createdChannel.send({ embeds: [gEmbed], components: [gRow] }).catch(() => null);
                  if (sent) {
                    const gid = sent.id;
                    if (!data.giveaways) data.giveaways = {};
                    data.giveaways[gid] = { guildId, channelId: createdChannel.id, messageId: sent.id, prize, endsAt: Date.now() + giveawayDuration, winners: winnersCount, participants: [], deleteAfterMs, mentionType, adName };
                    writeData(data);

                    await applyControlRolesToChannel(guildId, createdChannel).catch(() => null);

                    runGiveawayTimeout(gid, giveawayDuration);
                  }
                }
              }
            }
          } catch (e) { console.error(e); }
          return interaction.message.edit({ embeds: [newEmbed], components: [] }).catch(() => null);
        } else {
          try {
            const user = await client.users.fetch(requestUserId);
            await user.send("❌ تم رفض اعلانك ❌").catch(() => null);
          } catch (e) { }
          const originalEmbed = interaction.message.embeds[0] || new EmbedBuilder();
          const newEmbed = EmbedBuilder.from(originalEmbed).setColor(0xFF0000).setTimestamp();
          return interaction.message.edit({ embeds: [newEmbed], components: [] }).catch(() => null);
        }
      }

      // Join giveaway button
      if (interaction.customId.startsWith('join_giv_')) {
        await interaction.deferUpdate().catch(() => null);
        const d = readData();
        const gav = d.giveaways[interaction.message.id];
        if (!gav) return interaction.followUp({ content: '⚠️ هذا الجيف واي انتهى أو غير موجود', ephemeral: true });
        if (Date.now() > gav.endsAt) return interaction.followUp({ content: '⚠️ هذا الجيف واي انتهى', ephemeral: true });
        if (!gav.participants.includes(interaction.user.id)) {
          gav.participants.push(interaction.user.id);
          writeData(d);
          try {
            const msg = await interaction.message.fetch();
            const embed = msg.embeds[0] ? EmbedBuilder.from(msg.embeds[0]) : new EmbedBuilder();
            const fields = embed.fields || [];
            const idx = fields.findIndex(f => f.name === 'المشاركون');
            if (idx !== -1) {
              fields[idx].value = `${gav.participants.length}`;
            } else {
              fields.push({ name: 'المشاركون', value: `${gav.participants.length}`, inline: true });
            }
            if (!fields.find(f => f.name === 'عدد الفائزين')) {
              fields.splice(1, 0, { name: 'عدد الفائزين', value: `${gav.winners || 1}`, inline: true });
            }
            const remainingMs = gav.endsAt - Date.now();
            const remText = remainingMs > 0 ? formatDuration(remainingMs) : '0s';
            const idxEnds = fields.findIndex(f => f.name === 'ينتهي بعد');
            if (idxEnds !== -1) {
              fields[idxEnds].value = `${remText}`;
            } else {
              fields.push({ name: 'ينتهي بعد', value: `${remText}`, inline: true });
            }
            embed.setFields(fields);
            await msg.edit({ embeds: [embed], components: msg.components }).catch(() => null);
          } catch (e) { console.error(e); }
          return interaction.followUp({ content: '✅ تم اشتراكك في الجيف واي', ephemeral: true });
        } else {
          return interaction.followUp({ content: '⚠️ أنت بالفعل مشترك', ephemeral: true });
        }
      }
    }

    // Modal submit handling
    if (interaction.isModalSubmit() && interaction.customId.startsWith('submit_ad_')) {
      const parts = interaction.customId.split('_');
      const guildId = parts[2];
      const idx = parseInt(parts[3], 10);
      const requestUserId = parts[4];
      const data = readData();
      const ad = data.guilds[guildId]?.ads?.[idx];
      if (!ad) return interaction.reply({ content: 'خطأ', ephemeral: true });

      const pts = data.guilds[guildId].points?.[requestUserId]?.[ad.name] || 0;
      if (pts <= 0) return interaction.reply({ content: "❌ لا تملك نقاط كافية لإرسال هذا الطلب", ephemeral: true });

      if (!data.guilds[guildId].points[requestUserId]) data.guilds[guildId].points[requestUserId] = {};
      data.guilds[guildId].points[requestUserId][ad.name] = pts - 1;
      writeData(data);
      const desc = interaction.fields.getTextInputValue('desc');
      const info = interaction.fields.getTextInputValue('info') || 'لا شيء';
      const reviewEmbed = new EmbedBuilder()
        .setTitle(`طلب — ${ad.name}`)
        .setDescription(desc)
        .addFields(
          { name: 'السعر', value: `${ad.price}`, inline: true },
          { name: 'مقدّم الطلب', value: `<@${requestUserId}>`, inline: true },
          { name: 'معلومات إضافية', value: info }
        )
        .setTimestamp();
      const approveBtn = new ButtonBuilder().setCustomId(`approve_${guildId}_${requestUserId}_${Date.now()}`).setLabel('موافق ✅').setStyle(ButtonStyle.Success);
      const rejectBtn = new ButtonBuilder().setCustomId(`reject_${guildId}_${requestUserId}_${Date.now()}`).setLabel('رفض ❌').setStyle(ButtonStyle.Danger);
      const row = new ActionRowBuilder().addComponents(approveBtn, rejectBtn);
      const reviewChannelId = data.guilds[guildId]?.reviewChannel;
      if (!reviewChannelId) return interaction.reply({ content: '⚠️ لا يوجد روم مراجعة', ephemeral: true });
      const reviewChannel = await client.channels.fetch(reviewChannelId).catch(() => null);
      if (!reviewChannel) return interaction.reply({ content: '⚠️ خطأ في الروم', ephemeral: true });
      await reviewChannel.send({ embeds: [reviewEmbed], components: [row] });
      return interaction.reply({ content: '✅ تم الإرسال للمراجعة', ephemeral: true });
    }

  } catch (err) {
    console.error('Interaction error:', err);
  }
});

// ===============================
// ERROR HANDLERS & CLEANUP
// ===============================

client.on('error', (error) => {
  console.error('خطأ في البوت:', error);
});

client.on('warn', (warning) => {
  console.warn('تحذير:', warning);
});

process.on('SIGINT', () => {
  console.log('\n🔄 إغلاق البوت...');
  saveAFKData();
  saveScheduledData();
  saveDecorationUsers(userDecorationSelections);
  client.destroy();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🔄 إغلاق البوت...');
  saveAFKData();
  saveScheduledData();
  saveDecorationUsers(userDecorationSelections);
  client.destroy();
  process.exit(0);
});

// ===============================
// BOT LOGIN
// ===============================

client.login(TOKEN).catch((error) => {
  console.error('❌ خطأ في تسجيل الدخول:', error.message);
  process.exit(1);
});