/* ============================================================
   HeyChum v2 — original HeyChum social chat with real accounts
   Username + password (Firebase Auth), chatrooms, peoples,
   feed, friends, gifts, levels, daily spin. All live via
   Firebase Realtime Database. No demo data.
   ============================================================ */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCY-2TEWppk-NMo5OAXCpPu2xQHILzjNHQ",
  authDomain: "heychum-5cc41.firebaseapp.com",
  databaseURL: "https://heychum-5cc41-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "heychum-5cc41",
  storageBucket: "heychum-5cc41.firebasestorage.app",
  messagingSenderId: "916351324169",
  appId: "1:916351324169:web:e4c5d0d681a425efcd68d8"
};

firebase.initializeApp(FIREBASE_CONFIG);
const auth = firebase.auth();
const db = firebase.database();

/* ---------------- Static data ---------------- */
/* Room structure (owner direction 2026-12-18): country rooms +
   official game rooms only as defaults. Each official game room
   allows ONLY its own game. Country rooms have NO games by
   default; only Owner/Staff/Admin can enable games there, stored at
   roomSettings/{roomId}/games. Personal (custom) rooms carry
   the owner's game preference at customRooms/{id}/games. */
const GAME_DEFS = {
  lowcard:    { label: "🃏 LowCard" },
  cricketbot: { label: "🏏 Cricket Bot" },
  ludo:       { label: "🏁 Ludo" },
  gurkha:     { label: "⚔️ Gurkha Battle" },
  patti:      { label: "🗡️ Gurkha Patti" },
  dice:       { label: "🎲 Dice" },
  cricket:    { label: "🏏 Cricket Solo" },
  lucky:      { label: "🍀 Lucky Number" },
  slot:       { label: "🎰 Slot" }
};
const ALL_GAME_KEYS = Object.keys(GAME_DEFS);
// New personal rooms start with LowCard + Cricket Bot on
// (Ludo and the solo games are opt-in per room).
const DEFAULT_ROOM_GAMES = {
  lowcard: true, cricketbot: true, dice: false,
  cricket: false, lucky: false, slot: false, ludo: false, gurkha: false,
  patti: false
};
const COUNTRY_ROOMS = [
  { id: "nepal",     name: "Nepal",     icon: "🇳🇵", color: "#5b2333", kind: "country", desc: "Namaste! Nepali friends here" },
  { id: "japan",     name: "Japan",     icon: "🇯🇵", color: "#5b2a4a", kind: "country", desc: "Life in Japan, work & study" },
  { id: "india",     name: "India",     icon: "🇮🇳", color: "#5b3a1e", kind: "country", desc: "Namaste! Indian friends here" },
  { id: "usa",       name: "USA",       icon: "🇺🇸", color: "#1e3a5f", kind: "country", desc: "Friends in the USA" },
  { id: "uk",        name: "UK",        icon: "🇬🇧", color: "#2d2a5b", kind: "country", desc: "Friends in the United Kingdom" },
  { id: "australia", name: "Australia", icon: "🇦🇺", color: "#14532d", kind: "country", desc: "Friends in Australia" },
  { id: "korea",     name: "Korea",     icon: "🇰🇷", color: "#4a2a5b", kind: "country", desc: "Friends in Korea" },
  { id: "malaysia",  name: "Malaysia",  icon: "🇲🇾", color: "#5b1e2e", kind: "country", desc: "Friends in Malaysia" },
  { id: "qatar",     name: "Qatar",     icon: "🇶🇦", color: "#5b2333", kind: "country", desc: "Friends in Qatar" },
  { id: "uae",       name: "UAE",       icon: "🇦🇪", color: "#1e4634", kind: "country", desc: "Friends in the UAE" }
];
const GAME_ROOMS = [
  { id: "game-lowcard",        name: "Official LowCard",        icon: "🃏", color: "#57451a", kind: "game", game: "lowcard",    official: true, desc: "👑 Official · LowCard only" },
  { id: "game-cricket",        name: "Official Cricket",        icon: "🏏", color: "#14532d", kind: "game", game: "cricketbot", official: true, desc: "👑 Official · Cricket Bot only" },
  { id: "game-ludo",           name: "Official Ludo",           icon: "🏁", color: "#1e3a5f", kind: "game", game: "ludo",       official: true, desc: "👑 Official · Ludo only" },
  { id: "game-gurkha",           name: "Official Gurkha Battle",  icon: "⚔️", color: "#7f1d2d", kind: "game", game: "gurkha",     official: true, desc: "👑 Official · 🏔️🇳🇵 Gurkha Battle only" },
  { id: "game-patti",          name: "Official Gurkha Patti",   icon: "🗡️", color: "#1e3a8a", kind: "game", game: "patti",      official: true, desc: "👑 Official · 🏔️🇳🇵 Gurkha Patti only" },
  { id: "game-dice",           name: "Official Dice",           icon: "🎲", color: "#5b2a4a", kind: "game", game: "dice",       official: true, desc: "👑 Official · Dice only" },
  { id: "game-single-cricket", name: "Official Single Cricket", icon: "🏏", color: "#1e4634", kind: "game", game: "cricket",    official: true, desc: "👑 Official · Cricket Solo only" },
  { id: "game-slot",           name: "Official Slot",           icon: "🎰", color: "#5b2333", kind: "game", game: "slot",       official: true, desc: "👑 Official · Slot only" }
];
const ROOMS = [...GAME_ROOMS, ...COUNTRY_ROOMS];
// Owner/Staff/Admin game switches for country rooms, live from
// roomSettings/{roomId}/games (no entry = games off).
let roomSettings = {};    // roomId -> { games: {key: bool} }
// Which games may be played in a room. Official game room: only
// its game. Country room: only games Owner/Staff/Admin enabled in
// roomSettings (default none). Personal room: owner's preference
// (legacy rooms with no preference saved keep all games).
function roomGames(room) {
  if (!room) return [];
  if (room.kind === "game" && room.game) return [room.game];
  if (room.kind === "country") {
    const g = roomSettings[room.id] && roomSettings[room.id].games;
    return (g && typeof g === "object")
      ? ALL_GAME_KEYS.filter(k => g[k]) : [];
  }
  if (room.custom && room.games && typeof room.games === "object")
    return ALL_GAME_KEYS.filter(k => room.games[k]);
  return [...ALL_GAME_KEYS];
}
const isGameEnabledInRoom = (room, key) => roomGames(room).includes(key);
function gamesBlockedMessage(room) {
  const enabled = roomGames(room);
  if (!enabled.length) return "🎮 Games are off in this room.";
  return "🚫 Only " + enabled.map(k => GAME_DEFS[k].label).join(", ") +
    " can be played in this room.";
}
/* Store catalogue (v19z7): defaults below merge with RTDB
   storeGifts/storeFrames. Owner+Staff add custom items there;
   removing a default writes {removed:true} (tombstone), removing
   a custom item deletes its node. Premium gifts animate across
   the chat (GIF-style CSS) and count for seller renewal. */
const DEFAULT_GIFTS = [
  { id: "rose",    emoji: "🌹", name: "Rose",    price: 10, popular: true },
  { id: "coffee",  emoji: "☕", name: "Coffee",  price: 15 },
  { id: "heart",   emoji: "❤️", name: "Heart",   price: 20, popular: true },
  { id: "cake",    emoji: "🍰", name: "Cake",    price: 30 },
  { id: "crown",   emoji: "👑", name: "Crown",   price: 100, special: true },
  { id: "diamond", emoji: "💎", name: "Diamond", price: 250, special: true },
  { id: "best-sis", emoji: "👭", label: "BEST SISTER", name: "Best Sister", price: 300, popular: true },
  { id: "you-are-mine", emoji: "💍", label: "FOREVER YOURS", name: "Forever Yours", price: 400, special: true },
  { id: "love-brother", emoji: "👬", label: "BEST BROTHER", name: "Best Brother", price: 400 },
  { id: "donut", emoji: "🍩", name: "Donut", price: 250, popular: true },
  { id: "goodbye", emoji: "👋", label: "GOODBYE", name: "Goodbye", price: 350 },
  { id: "good-luck", emoji: "🍀", label: "GOOD LUCK", name: "Good Luck", price: 500, special: true },
  { id: "good-morning", emoji: "☀️", label: "GOOD MORNING", name: "Good Morning", price: 300, popular: true },
  { id: "good-night", emoji: "🌙", label: "GOOD NIGHT", name: "Good Night", price: 400 },
  { id: "good-friday", emoji: "🎉", label: "GOOD FRIDAY", name: "Good Friday", price: 500, special: true },
  { id: "hello-cutie", emoji: "🥰", label: "HELLO SWEETIE", name: "Hello Sweetie", price: 450, popular: true },
  { id: "slap", emoji: "🖐️", label: "SLAP!", name: "Slap", price: 350, special: true },
  { id: "my-janu", emoji: "💖", label: "MY DEAR", name: "My Dear", price: 600, special: true },
  { id: "i-will-save-you", emoji: "🦸", label: "HERO RESCUE", name: "Hero Rescue", price: 700, special: true },
  { id: "stupid", emoji: "🤪", label: "SILLY YOU", name: "Silly You", price: 350 },
  { id: "thank-you", emoji: "🙏", label: "THANK YOU", name: "Thank You", price: 300, popular: true },
  { id: "sorry", emoji: "🥺", label: "SORRY", name: "Sorry", price: 300 },
  { id: "miss-you", emoji: "💌", label: "MISS YOU", name: "Miss You", price: 450, special: true },
  { id: "happy-birthday", emoji: "🎂", label: "HAPPY BIRTHDAY", name: "Happy Birthday", price: 800, popular: true, special: true },
  { id: "congratulations", emoji: "🏆", label: "CONGRATS", name: "Congratulations", price: 1000, special: true },
  { id: "best-friend", emoji: "🤝", label: "BEST FRIEND", name: "Best Friend", price: 500, popular: true },
  { id: "i-love-you", emoji: "💘", label: "I LOVE YOU", name: "I Love You", price: 900, special: true },
  { id: "teddy", emoji: "🧸", name: "Teddy", price: 650, popular: true },
  { id: "bouquet", emoji: "💐", name: "Bouquet", price: 550 },
  { id: "helicopter", emoji: "🚁", name: "Helicopter", price: 50000, premium: true, anim: "fly" },
  { id: "plane",      emoji: "✈️", name: "Plane",      price: 100000, premium: true, anim: "fly" },
  { id: "supercar",   emoji: "🏎️", name: "Super Car",  price: 150000, premium: true, anim: "drive" },
  { id: "yacht",      emoji: "🛥️", name: "Yacht",      price: 200000, premium: true, anim: "sail" },
  { id: "private-jet", emoji: "🛩️", name: "Private Jet", price: 500000, premium: true, anim: "fly" }
];
const FRAME_GRADIENTS = {
  pink: "linear-gradient(135deg,#ff2e7e,#ff7eb0,#ff2e7e)",
  gold: "linear-gradient(135deg,#b8860b,#ffd54d,#fff3b0,#ffd54d)",
  diamond: "linear-gradient(135deg,#00c2ff,#b3f0ff,#7c3aed,#00c2ff)",
  purple: "linear-gradient(135deg,#7c3aed,#c084fc,#7c3aed)",
  rainbow: "conic-gradient(#ff2e7e,#ff7a00,#ffd54d,#2ee66b,#00c2ff,#7c3aed,#ff2e7e)",
  ocean: "linear-gradient(135deg,#0891b2,#22d3ee,#2563eb)",
  fire: "linear-gradient(135deg,#dc2626,#ff7a00,#ffd54d,#dc2626)",
  silver: "linear-gradient(135deg,#64748b,#f8fafc,#94a3b8,#e2e8f0)",
  sapphire: "linear-gradient(135deg,#1d4ed8,#38bdf8,#172554,#60a5fa)",
  ruby: "linear-gradient(135deg,#881337,#fb7185,#7f1d1d,#f43f5e)",
  cyan: "linear-gradient(135deg,#06b6d4,#a5f3fc,#0891b2)",
  starlight: "conic-gradient(#172554,#facc15,#312e81,#fde68a,#172554)",
  sparkle: "conic-gradient(#f59e0b,#fff7cc,#d97706,#fde68a,#f59e0b)",
  galaxy: "conic-gradient(#7c3aed,#2563eb,#ec4899,#312e81,#7c3aed)",
  frost: "linear-gradient(135deg,#bae6fd,#ffffff,#38bdf8,#e0f2fe)",
  royal: "conic-gradient(#92400e,#fde68a,#b45309,#fff3b0,#92400e)",
  wreath: "conic-gradient(#166534,#22c55e,#dc2626,#14532d,#facc15,#166534)",
  official: "conic-gradient(#ff2e7e,#facc15,#fff7cc,#ff7a00,#ec4899,#fde68a,#ff2e7e)",
  vipSilver: "conic-gradient(#2563eb,#f8fafc,#dc2626,#16a34a,#facc15,#cbd5e1,#2563eb)",
  vipGold: "conic-gradient(#dc2626,#facc15,#fff7cc,#2563eb,#f59e0b,#16a34a,#dc2626)",
  vipDiamond: "conic-gradient(#7c3aed,#38bdf8,#ffffff,#ec4899,#facc15,#2563eb,#7c3aed)"
};
/* Legacy frame ids are re-themed to the expanded catalogue so
   anyone who already bought Pink/Gold/Diamond keeps a frame. */
const DEFAULT_FRAMES = [
  { id: "frame-heychum-official", name: "HeyChum Official", gradient: "official", price: 250000, effect: "royal" },
  { id: "frame-gold", name: "Chum Gold", gradient: "gold", price: 30000 },
  { id: "frame-silver-halo", name: "Moon Silver", gradient: "silver", price: 30000, effect: "glow" },
  { id: "frame-sapphire", name: "Himalaya Blue", gradient: "sapphire", price: 50000 },
  { id: "frame-ruby", name: "Ruby Heart", gradient: "ruby", price: 50000 },
  { id: "frame-neon-cyan", name: "Neon Sky", gradient: "cyan", price: 75000, effect: "glow" },
  { id: "frame-pink", name: "Neon Rose", gradient: "pink", price: 75000, effect: "glow" },
  { id: "frame-starlight", name: "Star Dust", gradient: "starlight", price: 120000, effect: "sparkle" },
  { id: "frame-sparkle-gold", name: "Golden Spark", gradient: "sparkle", price: 120000, effect: "sparkle" },
  { id: "frame-diamond", name: "Galaxy Dream", gradient: "galaxy", price: 120000, effect: "sparkle" },
  { id: "frame-frost", name: "Frost Snow", gradient: "frost", price: 120000, effect: "sparkle" },
  { id: "frame-kingmaker", name: "King Crown", gradient: "royal", price: 50000, effect: "royal" },
  { id: "frame-royal", name: "Royal Wings", gradient: "royal", price: 200000, effect: "royal" },
  { id: "frame-vip-silver", name: "Star VIP Silver", gradient: "vipSilver", price: 0, effect: "glow", vipTier: "silver" },
  { id: "frame-vip-gold", name: "Star VIP Gold", gradient: "vipGold", price: 0, effect: "sparkle", vipTier: "gold" },
  { id: "frame-vip-diamond", name: "Star VIP Diamond", gradient: "vipDiamond", price: 0, effect: "royal", vipTier: "diamond" },
  { id: "frame-christmas-wreath", name: "Winter Wreath", gradient: "wreath",
    price: 25000, effect: "sparkle", seasonal: true, days: 30,
    saleUntil: "12-31" }
];
const BUBBLE_STYLES = ["gradient","ocean","hearts","ice","sparkle","sakura","gold","party","vip-silver","vip-gold","vip-diamond"];
const DEFAULT_BUBBLES = [
  { id: "bubble-gradient-pill", name: "Rainbow Entry", icon: "💫", style: "gradient", price: 15000 },
  { id: "bubble-ocean-wave", name: "Ocean Entry", icon: "🌊", style: "ocean", price: 20000 },
  { id: "bubble-hearts", name: "Heart Entry", icon: "💖", style: "hearts", price: 25000 },
  { id: "bubble-ice", name: "Ice Entry", icon: "❄️", style: "ice", price: 25000 },
  { id: "bubble-sparkle", name: "Sparkle Entry", icon: "✨", style: "sparkle", price: 30000 },
  { id: "bubble-sakura", name: "Sakura Entry", icon: "🌸", style: "sakura", price: 30000 },
  { id: "bubble-neon-party", name: "Party Neon", icon: "🎉", style: "party", price: 35000 },
  { id: "bubble-royal-gold", name: "Royal Entry", icon: "👑", style: "gold", price: 40000 },
  { id: "bubble-vip-silver", name: "Star Silver Entry", icon: "🥈", style: "vip-silver", price: 0, vipTier: "silver" },
  { id: "bubble-vip-gold", name: "Star Gold Entry", icon: "🥇", style: "vip-gold", price: 0, vipTier: "gold" },
  { id: "bubble-vip-diamond", name: "Star Diamond Entry", icon: "💎", style: "vip-diamond", price: 0, vipTier: "diamond" }
];
const DEFAULT_EMOJI_PACKS = [
  { id: "pack-love", name: "Chum Love Pack", icon: "💖", price: 10000,
    emojis: ["💘","💝","💞","💓","💗","💖","💕","🫰","😍","🥰","😘","💋"] },
  { id: "pack-funny", name: "Chum Funny Pack", icon: "🤣", price: 10000,
    emojis: ["🤣","😂","🤪","😜","🙃","🤡","👻","💀","🫠","🤭","😹","🙈"] },
  { id: "pack-nepal", name: "Himalaya Pack", icon: "🇳🇵", price: 15000,
    emojis: ["🇳🇵","🏔️","🙏","🛕","🌺","🍵","🥟","🎶","🪔","🌄","🦏","🐯"] },
  { id: "pack-party", name: "Chum Party Pack", icon: "🎉", price: 15000,
    emojis: ["🎉","🥳","🎊","🍾","🥂","🎂","🎁","🪩","🎤","💃","🕺","🔥"] }
];
let storeGiftOverrides = {};   // storeGifts node (custom + tombstones)
let storeFrameOverrides = {};  // storeFrames node
let storeBubbleOverrides = {}; // storeBubbles node
let storeEmojiPackOverrides = {}; // storeEmojiPacks node
let storeGiftStats = {};       // giftStats node: sent counts (Popular)
let storeGiftsRef = null, storeFramesRef = null;
let storeBubblesRef = null, storeEmojiPacksRef = null, giftStatsRef = null;
let storeTab = "gifts";
let storeGiftFilter = "all";   // all | premium | popular | special
let storeGiftSearch = "";
let storeGiftSort = "featured"; // featured | low | high
const validStorePrice = (v) => Number.isInteger(Number(v)) &&
  Number(v) >= 1 && Number(v) <= 10000000;
function mergedStoreItems(defaults, overrides, kind) {
  const map = (overrides && typeof overrides === "object") ? overrides : {};
  const out = [];
  const seen = {};
  for (const d of defaults) {
    seen[d.id] = true;
    const o = map[d.id];
    if (o && o.removed) continue;
    out.push({ ...d });
  }
  for (const id of Object.keys(map)) {
    if (seen[id]) continue;
    const o = map[id];
    if (!o || o.removed || !o.name || !validStorePrice(o.price)) continue;
    const base = { id, name: String(o.name).slice(0, 30),
      price: Number(o.price), custom: true };
    if (kind === "gift")
      out.push({ ...base,
        emoji: String(o.emoji || "🎁").slice(0, 8),
        label: String(o.label || "").slice(0, 18),
        premium: !!o.premium, popular: !!o.popular,
        special: !!o.special,
        anim: o.premium ? "bounce" : "" });
    else if (kind === "frame")
      out.push({ ...base,
        gradient: FRAME_GRADIENTS[o.gradient] ? o.gradient : "pink",
        effect: ["glow","sparkle","royal"].includes(o.effect) ? o.effect : "",
        seasonal: !!o.seasonal,
        days: o.seasonal ? Math.min(365, Math.max(1, Math.floor(Number(o.days) || 30))) : 0,
        saleUntil: o.seasonal ? String(o.saleUntil || "12-31").slice(0, 5) : "" });
    else if (kind === "bubble")
      out.push({ ...base,
        icon: String(o.icon || "💬").slice(0, 8),
        style: BUBBLE_STYLES.includes(o.style) ? o.style : "gradient" });
    else if (kind === "emojiPack")
      out.push({ ...base,
        icon: String(o.icon || "😀").slice(0, 8),
        emojis: (Array.isArray(o.emojis) ? o.emojis : [])
          .map(e => String(e).slice(0, 8)).filter(Boolean).slice(0, 24) });
  }
  return out;
}
const storeGifts = () => mergedStoreItems(DEFAULT_GIFTS, storeGiftOverrides, "gift");
const storeFrames = () => mergedStoreItems(DEFAULT_FRAMES, storeFrameOverrides, "frame");
const storeBubbles = () => mergedStoreItems(DEFAULT_BUBBLES, storeBubbleOverrides, "bubble");
const storeEmojiPacks = () => mergedStoreItems(DEFAULT_EMOJI_PACKS, storeEmojiPackOverrides, "emojiPack");
const giftById = (id) => storeGifts().find(g => g.id === id) || null;
const frameById = (id) => storeFrames().find(f => f.id === id) || null;
const bubbleById = (id) => storeBubbles().find(b => b.id === id) || null;
const emojiPackById = (id) => storeEmojiPacks().find(p => p.id === id) || null;
const frameGradientCSS = (frame) =>
  FRAME_GRADIENTS[frame && frame.gradient] || FRAME_GRADIENTS.pink;
const giftSentCount = (g) => Math.max(0, Math.floor(Number(
  storeGiftStats && storeGiftStats[g.id] &&
  storeGiftStats[g.id].sentCount) || 0));
/* Frame ownership: true = forever; {expiresAt} = seasonal.
   Expired seasonal frames stay in Mine but cannot equip. */
function frameOwnership(frame, user, atTs) {
  if (!frame || !user) return null;
  if (frame.vipTier) {
    const vip = typeof vipOf === "function" ? vipOf(user, atTs) : null;
    return vip && vip.rank >= (VIP_TIERS[frame.vipTier] || {}).rank
      ? { owned: true, forever: false, expiresAt: vip.expiresAt,
          expired: false, vip: true }
      : null;
  }
  if (!user.ownedFrames) return null;
  const own = user.ownedFrames[frame.id];
  if (!own) return null;
  const at = atTs || Date.now();
  if (own === true) return { owned: true, forever: true, expired: false };
  const expiresAt = Number(own.expiresAt) || 0;
  return { owned: true, forever: false, expiresAt,
    expired: !!expiresAt && expiresAt <= at };
}
function frameSaleOpen(frame, atTs) {
  if (!frame || !frame.seasonal) return true;
  const at = new Date(atTs || Date.now());
  const m = /^(\d{2})-(\d{2})$/.exec(frame.saleUntil || "12-31");
  if (!m) return true;
  // Seasonal sale runs Nov 1 through the sale-until date (Dec 31).
  const start = new Date(at.getFullYear(), 10, 1).getTime();
  const end = new Date(at.getFullYear(), Number(m[1]) - 1,
    Number(m[2]), 23, 59, 59, 999).getTime();
  return at.getTime() >= start && at.getTime() <= end;
}
function bubbleOwned(bubble, user, atTs) {
  if (!bubble || !user) return false;
  if (bubble.vipTier) {
    const vip = typeof vipOf === "function" ? vipOf(user, atTs) : null;
    return !!(vip && vip.rank >= (VIP_TIERS[bubble.vipTier] || {}).rank);
  }
  return !!(user.ownedBubbles && user.ownedBubbles[bubble.id]);
}
const AVATARS = ["😀","😎","🥰","😇","🤩","😺","🦁","🐼","🦊","🐸","🌸","⭐","🔥","💎","🎧","⚽","🚀","🍀","🦋","🐯"];
const COLORS = ["#ff2e7e","#2563eb","#7c3aed","#059669","#d97706","#dc2626","#0891b2","#db2777"];
const EMOJIS = ["😀","😂","🥰","😍","😎","🤔","😢","😡","👍","👏","🙏","🔥","❤️","💔","🎉","🌹","☕","🍰","👑","💎","⭐","🌙","☀️","🇳🇵","🇯🇵","👋","🤝","💪","🎵","⚽","🚀","😴","😘","🥳","😇","🤩","😜","🤗","🫶","💯"];
const COUNTRIES = [
  ["Nepal","🇳🇵"],["Japan","🇯🇵"],["India","🇮🇳"],["Bangladesh","🇧🇩"],["Pakistan","🇵🇰"],
  ["Sri Lanka","🇱🇰"],["Bhutan","🇧🇹"],["Myanmar","🇲🇲"],["Thailand","🇹🇭"],["Vietnam","🇻🇳"],
  ["Philippines","🇵🇭"],["Indonesia","🇮🇩"],["Malaysia","🇲🇾"],["Singapore","🇸🇬"],["China","🇨🇳"],
  ["South Korea","🇰🇷"],["Australia","🇦🇺"],["United States","🇺🇸"],["United Kingdom","🇬🇧"],
  ["Canada","🇨🇦"],["Germany","🇩🇪"],["France","🇫🇷"],["Italy","🇮🇹"],["Spain","🇪🇸"],
  ["UAE","🇦🇪"],["Qatar","🇶🇦"],["Saudi Arabia","🇸🇦"],["Kuwait","🇰🇼"],["Brazil","🇧🇷"],["Other","🌍"]
];
const flagOf = (country) => (COUNTRIES.find(c => c[0] === country) || ["","🌍"])[1];

/* Welcome + referral (owner direction 2026-12-18): every NEW user
   starts with 30,000 credits. Referral code = username; link
   https://halojuwa.com/?ref={username}. With a valid referral,
   after the new user verifies email BOTH get +20,000 (new user
   total 50,000), unlimited referrals, referrer must be email-
   verified (grandfathered pre-verification accounts count).
   Daily Bonus is gone — bonus is registration-only; Daily Spin
   stays daily. No retroactive rewards for existing users. */
const WELCOME_CREDITS = 30000;
const REFERRAL_REWARD_CREDITS = 20000;
const REFERRAL_SINCE = 1797602400000; // 2026-12-18 23:00 JST deploy
// REFERRAL_PURE_START
function normalizeReferralCode(raw) {
  const code = String(raw == null ? "" : raw).trim().toLowerCase()
    .replace(/^@+/, "");
  return /^[a-z0-9_]{3,20}$/.test(code) ? code : "";
}
function referralLinkFor(username) {
  return "https://halojuwa.com/?ref=" +
    encodeURIComponent(String(username || "").toLowerCase());
}
function profileEmailVerified(profile, verificationSince) {
  if (!profile) return false;
  if (profile.emailVerified === true) return true;
  // Grandfathered: created before verification existed, no flag.
  return profile.emailVerified === undefined &&
    (profile.createdAt || 0) < verificationSince;
}
// Decide a referral reward. Returns {eligible, reason} where
// reason: ok | no_code | invalid | self | referrer_unverified.
function referralDecision(opts) {
  const code = normalizeReferralCode(opts && opts.code);
  if (!code) return { eligible: false, reason: "no_code" };
  if (code === String((opts && opts.username) || "").toLowerCase())
    return { eligible: false, reason: "self" };
  if (!opts.referrerUid) return { eligible: false, reason: "invalid" };
  if (opts.referrerUid === opts.uid)
    return { eligible: false, reason: "self" };
  if (!profileEmailVerified(opts.referrerProfile, opts.verificationSince))
    return { eligible: false, reason: "referrer_unverified" };
  return { eligible: true, reason: "ok" };
}
function referralTotals(records) {
  const list = Array.isArray(records) ? records : [];
  const rewarded = list.filter(r => r && r.rewarded).length;
  return { joined: list.length, rewarded,
    earned: rewarded * normalizeCoinControl(
      typeof coinControl !== "undefined" ? coinControl : null).referralBonus };
}
// REFERRAL_PURE_END

/* Seller renewal + tags/trail (owner direction 2026-12-18):
   HMT/MT/Merchant keep their role by earning points in a 30-day
   cycle (from roleSince). Minimum 300 pts to renew; below that
   at cycle end the role is removed (coins kept/frozen).
   Tagging chain (owner correction 2026-12-19): HMT tags Mentor,
   Mentor tags Merchant, Merchant tags blue (normal) user; HMT
   is tagged under the Owner/app system. A coin sale only tags
   a blue buyer under a Merchant seller — never seller-to-seller.
   A tagged user's gift spending + game bets pay 5% trail to
   their tagger's coins (Owner too). */
// RENEWAL_PURE_START
const CYCLE_MS = 30 * 24 * 60 * 60 * 1000;
const RENEWAL_MIN_POINTS = 300;
const TRAIL_RATE = 0.05;
const TAG_MS = 30 * 24 * 60 * 60 * 1000;
/* Role colour tiers (owner direction 2026-12-18): a seller's
   chatroom ID colour follows cycle points — 300 🟣 Purple,
   600 🩷 Pink, 1,000 🔴 Red. Below 300 the normal role colour
   shows (HMT black / MT red / M purple) and the role is at
   risk: 300 is also the minimum to renew. */
const RENEWAL_TIERS = [
  { key: "starter", icon: "🌱", label: "Starter", min: 0 },
  { key: "purple",  icon: "🟣", label: "Purple",  min: 300 },
  { key: "pink",    icon: "🩷", label: "Pink",    min: 600 },
  { key: "red",     icon: "🔴", label: "Red",     min: 1000 }
];
function tierForPoints(points) {
  const pts = Number(points) || 0;
  let tier = RENEWAL_TIERS[0];
  for (const t of RENEWAL_TIERS) if (pts >= t.min) tier = t;
  return tier;
}
function nextTierForPoints(points) {
  const pts = Number(points) || 0;
  return RENEWAL_TIERS.find(t => pts < t.min) || null;
}
// Points from raw task counters (owner's exact rates
// 2026-12-18). Caps keep any single task from carrying a
// renewal alone; trail is unlimited. (Sell-coins task removed
// 2026-12-18 — selling still tags buyers and earns trail.)
//   Send gifts:     100 pts for 100,000 gift value sent (cap 100)
//   Receive gifts:  100 pts for 100,000 value received (cap 100)
//   Play games:     200 pts for 3,500 games (cap 200)
//   Premium gifts:  200 pts for 10 premium gifts sent (cap 200)
//   Invite friends: 100 pts for 5 verified friends (20 each, cap 100)
//   Trail received: 20 pts per 100,000, unlimited
// Legacy counters migrate without losing or double-counting
// points: giftSentValue (first version) is already a value;
// giftsSentCount (second version, 1 gift = 1 pt) converts at
// 1,000 value per gift, which preserves its points exactly
// under the value rule. The new counter, once present, wins.
const giftsSentValueOf = (t) => {
  if (!t) return 0;
  if (t.giftsSentValue != null) return Number(t.giftsSentValue) || 0;
  if (t.giftSentValue != null) return Number(t.giftSentValue) || 0;
  return (Number(t.giftsSentCount) || 0) * 1000;
};
const gamesCountOf = (t) => t && t.gamesCount != null
  ? Number(t.gamesCount) || 0
  : Number(t && t.gamesPlayed) || 0;
function renewalTaskPoints(tasks) {
  const t = tasks || {};
  const giftSent = Math.min(100,
    Math.floor(giftsSentValueOf(t) / 1000));
  const giftReceived = Math.min(100,
    Math.floor((Number(t.giftReceivedValue) || 0) / 1000));
  const games = Math.min(200,
    Math.floor(gamesCountOf(t) * 200 / 3500));
  const premium = Math.min(200,
    (Number(t.premiumSentCount) || 0) * 20);
  const invites = Math.min(100, (Number(t.invitesVerified) || 0) * 20);
  const trail = Math.floor((Number(t.trailCommission) || 0) / 100000) * 20;
  return { giftSent, giftReceived, games, premium, invites,
    trail, total: giftSent + giftReceived + games + premium +
      invites + trail };
}
// Chatroom ID colour class for a seller by cycle points, or ""
// below 300 (normal role colour then). Badge is unchanged.
function tierColourClass(role, points) {
  if (!["head_mentor", "mentor", "merchant"].includes(role)) return "";
  const pts = Number(points) || 0;
  if (pts >= 1000) return "id-tier-red";
  if (pts >= 600) return "id-tier-pink";
  if (pts >= 300) return "id-tier-purple";
  return "";
}
/* Tagging chain: HMT -> Mentor -> Merchant -> blue user, and
   HMT -> Owner/app system. Trail flows UP one level: blue
   spending pays their Merchant, Merchant pays their Mentor,
   Mentor pays their HMT, HMT pays the Owner. */
const CHAIN_RANK = { merchant: 1, mentor: 2, head_mentor: 3,
  founder: 4 };
const chainRank = (role) => CHAIN_RANK[role] || 0;
const isBlueUserRole = (role) => !role;
// Who must tag a user of this role (null = nobody: admin etc.).
function expectedTaggerRole(taggedRole) {
  if (!taggedRole) return "merchant"; // blue user under Merchant
  return { merchant: "mentor", mentor: "head_mentor",
    head_mentor: "founder" }[taggedRole] || null;
}
const isChainTag = (taggedRole, taggerRole) =>
  !!taggerRole && expectedTaggerRole(taggedRole) === taggerRole;
// A coin sale creates a tag ONLY for a blue buyer buying from
// a Merchant. Seller-to-seller sales never tag (their chain tag
// comes from role approval / upline, not from a sale).
const saleCreatesTag = (sellerRole, buyerRole) =>
  sellerRole === "merchant" && isBlueUserRole(buyerRole);
// Which blue-buyer tags must be (re)created from my sales
// records. buyerRoles must prove the buyer is blue (no role);
// unknown/seller buyers are skipped, so a sale like Kushma
// (Mentor) -> Gaurav (HMT) can never create a tag. A newer tag
// by another Merchant is never stolen; an existing tag of mine
// covering the latest sale is left alone (idempotent).
function planTagBackfill(sales, existingTags, sellerUid, sellerName,
    at, buyerRoles, sellerRole) {
  if (sellerRole && sellerRole !== "merchant") return [];
  const latest = {};
  for (const sale of sales || []) {
    if (!sale || !sale.buyerUid || sale.buyerUid === sellerUid)
      continue;
    if ((sale.sellerUid || sale.merchantUid) !== sellerUid) continue;
    if (!buyerRoles || !isBlueUserRole(buyerRoles[sale.buyerUid]) ||
        !(sale.buyerUid in buyerRoles)) continue;
    const ts = Number(sale.ts) || 0;
    if (!ts || ts > at || at - ts > TAG_MS) continue;
    if (!latest[sale.buyerUid] || ts > latest[sale.buyerUid].ts)
      latest[sale.buyerUid] = { ...sale, ts };
  }
  const plan = [];
  for (const buyerUid of Object.keys(latest)) {
    const sale = latest[buyerUid];
    const cur = existingTags && existingTags[buyerUid];
    const expiresAt = sale.ts + TAG_MS;
    if (cur && cur.sellerUid === sellerUid &&
        (Number(cur.expiresAt) || 0) >= expiresAt) continue;
    if (cur && cur.sellerUid !== sellerUid &&
        (Number(cur.taggedAt) || 0) > sale.ts) continue;
    const keep = cur && cur.sellerUid === sellerUid &&
      tagIsActive(cur, at);
    plan.push({ buyerUid, tag: {
      sellerUid, sellerName: sellerName || "",
      sellerRole: "merchant", buyerRole: "", kind: "sale",
      buyerName: sale.buyerName || (cur && cur.buyerName) || "",
      taggedAt: keep ? (cur.taggedAt || sale.ts) : sale.ts,
      expiresAt,
      spending: keep ? (Number(cur.spending) || 0) : 0,
      spendingGift: keep ? (Number(cur.spendingGift) || 0) : 0,
      spendingGame: keep ? (Number(cur.spendingGame) || 0) : 0,
      ...(keep && cur.trailAccrued != null
        ? { trailAccrued: Number(cur.trailAccrued) || 0 } : {})
    } });
  }
  return plan;
}
// Chain tags to (re)create from uplineUid: my direct downline
// sellers (Mentor under HMT, Merchant under Mentor, HMT under
// Owner). Idempotent: an active tag of mine is left alone; a
// missing/expired/wrong-tagger tag is rebuilt for 30 days.
function planChainTagBackfill(users, existingTags, taggerUid,
    taggerName, taggerRole, at) {
  const plan = [];
  for (const u of users || []) {
    if (!u || !u.uid || u.uid === taggerUid) continue;
    if (u.uplineUid !== taggerUid) continue;
    if (!isChainTag(u.role, taggerRole)) continue;
    const cur = existingTags && existingTags[u.uid];
    if (cur && cur.sellerUid === taggerUid && tagIsActive(cur, at))
      continue;
    const keep = cur && cur.sellerUid === taggerUid;
    plan.push({ buyerUid: u.uid, tag: {
      sellerUid: taggerUid, sellerName: taggerName || "",
      sellerRole: taggerRole, buyerRole: u.role, kind: "chain",
      buyerName: u.username || (cur && cur.buyerName) || "",
      taggedAt: keep && cur.taggedAt ? cur.taggedAt
        : Math.min(at, Number(u.roleSince) || at),
      expiresAt: at + TAG_MS,
      spending: keep ? (Number(cur.spending) || 0) : 0,
      spendingGift: keep ? (Number(cur.spendingGift) || 0) : 0,
      spendingGame: keep ? (Number(cur.spendingGame) || 0) : 0,
      ...(keep && cur.trailAccrued != null
        ? { trailAccrued: Number(cur.trailAccrued) || 0 } : {})
    } });
  }
  return plan;
}
// My tags that break the chain and must be deleted: tagged user
// is not one level below me, or is a seller whose upline is
// someone else (e.g. Kushma's panel showing Gaurav the HMT).
// Unknown profiles are kept (cannot prove them wrong).
function planWrongTagCleanup(myTags, usersByUid, myUid, myRole) {
  const remove = [];
  for (const t of myTags || []) {
    if (!t || t.sellerUid !== myUid) continue;
    const buyerUid = t.buyerUid;
    if (!buyerUid || buyerUid === myUid) { remove.push(buyerUid); continue; }
    const buyer = usersByUid && usersByUid[buyerUid];
    if (!buyer) continue;
    if (!isChainTag(buyer.role || "", myRole)) { remove.push(buyerUid); continue; }
    if (chainRank(buyer.role) >= 1 && buyer.uplineUid &&
        buyer.uplineUid !== myUid) remove.push(buyerUid);
  }
  return remove;
}
// Display filter: only my chain downline + my blue buyers.
function filterMyChainTags(myTags, usersByUid, myUid, myRole) {
  const wrong = new Set(planWrongTagCleanup(myTags, usersByUid,
    myUid, myRole));
  return (myTags || []).filter(t =>
    t && t.sellerUid === myUid && !wrong.has(t.buyerUid));
}
const cyclePointsOf = (cycle) =>
  cycle ? renewalTaskPoints(cycle.tasks).total : 0;
function cycleDaysLeft(start, at) {
  if (!start) return 30;
  return Math.max(0, Math.ceil((start + CYCLE_MS - at) / 86400000));
}
// What a renewal sweep should do for one seller right now.
// action: init | active | renew | remove. warn: 7 | 1 | 0
// (below minimum and that warning not yet sent this cycle).
function renewalDecision(profile, at) {
  const cycle = profile && profile.cycle;
  if (!cycle || !cycle.start) return { action: "init" };
  const points = cyclePointsOf(cycle);
  if (at >= cycle.start + CYCLE_MS)
    return { action: points >= RENEWAL_MIN_POINTS ? "renew" : "remove",
      points };
  const daysLeft = cycleDaysLeft(cycle.start, at);
  let warn = 0;
  if (points < RENEWAL_MIN_POINTS) {
    if (daysLeft <= 1 && !cycle.warn1) warn = 1;
    else if (daysLeft <= 7 && !cycle.warn7) warn = 7;
  }
  return { action: "active", points, daysLeft, warn };
}
const tagIsActive = (tag, at) =>
  !!(tag && tag.sellerUid && (tag.expiresAt || 0) > at);
const trailCommissionFor = (spend) =>
  Math.floor((Number(spend) || 0) * TRAIL_RATE);
/* Trail payout timing (owner direction 2026-12-19): 5% of a
   tagged user's gift + game spending accrues as PENDING for
   the Nepal calendar day (Asia/Kathmandu, UTC+5:45) and is
   paid once after 00:00 Nepal time — never instantly. */
const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
function nepalDateStr(ts) {
  const d = new Date((Number(ts) || 0) + NEPAL_OFFSET_MS);
  const p = (n) => String(n).padStart(2, "0");
  return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) +
    "-" + p(d.getUTCDate());
}
// Split a seller's trailPending buckets {YYYY-MM-DD: {...}}
// into due (before today Nepal), today's pending, and totals.
function trailPendingPlan(pending, today) {
  const due = [];
  let dueTotal = 0, pendingToday = 0, pendingTotal = 0;
  for (const date of Object.keys(pending || {}).sort()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const amount = Math.max(0,
      Math.floor(Number(pending[date] && pending[date].amount) || 0));
    pendingTotal += amount;
    if (date < today) { due.push({ date, amount }); dueTotal += amount; }
    else if (date === today) pendingToday += amount;
  }
  return { due, dueTotal, pendingToday, pendingTotal };
}
// Lifetime trail earned from one tag: new tags track the exact
// accrued amount (trailAccrued, 5% era + legacy base); tags from
// the instant-2% era fall back to 2% of their spending.
const trailEarnedOf = (t) => t && t.trailAccrued != null
  ? Math.max(0, Math.floor(Number(t.trailAccrued) || 0))
  : Math.floor((Number(t && t.spending) || 0) * 0.02);
// RENEWAL_PURE_END

/* ---------------- Owner Coin Control (v20g) + multi-account guard (v20h) ----------------
   Stored at appSettings/coinControl. Defaults exactly match the
   pre-v20g economy, so a missing/partial node changes nothing:
   unlimited daily Owner creation/reload + bet max, spin max
   100,000, streak 5k/10k/15k/30k, referral 20,000, bot house
   fee 5%, gift receiver 5%, store burn 100% (store coins left
   circulation), no circulation target, bonuses/spin on. */
// COIN_CONTROL_PURE_START
const COIN_CONTROL_DEFAULTS = {
  dailyCreationLimit: 0, spinMax: 100000,
  streak7: 5000, streak14: 10000, streak21: 15000, streak30: 30000,
  referralBonus: 20000, houseFeePercent: 5, giftReceiverPercent: 5,
  storeBurnPercent: 100, betMax: 0, circulationTarget: 0,
  pauseBonuses: false, pauseSpin: false,
  bigTransferThreshold: 100000, bonusFarmingThreshold: 150000,
  hmtPerTransferMax: 0, hmtDailyMax: 0, hmtMonthlyMax: 0, hmtMin: 0,
  mentorPerTransferMax: 0, mentorDailyMax: 0, mentorMonthlyMax: 0,
  mentorMin: 0, merchantPerTransferMax: 0, merchantDailyMax: 0,
  merchantMonthlyMax: 0, merchantMin: 0,
  multiAccountWarnDevice: true,
  multiAccountBlockDeviceSignup: false, maxAccountsPerDevice: 1,
  multiAccountIpCheck: false, multiAccountWarnIp: true,
  multiAccountBlockIpSignup: false, maxAccountsPerIp: 1,
  vipSilverPrice: 100000, vipGoldPrice: 300000,
  vipDiamondPrice: 800000, vipSilverDaily: 5000,
  vipGoldDaily: 15000, vipDiamondDaily: 40000,
  luckyDrawHouseFeePercent: 5, redEnvelopeHouseFeePercent: 2,
  luckyMaxActiveDraws: 10
};
function normalizeCoinControl(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const amount = (key, max) => {
    const v = Number(src[key]);
    return Number.isFinite(v)
      ? Math.min(max || 1000000000000, Math.max(0, Math.floor(v)))
      : COIN_CONTROL_DEFAULTS[key];
  };
  const percent = (key) => {
    const v = Number(src[key]);
    return Number.isFinite(v)
      ? Math.min(100, Math.max(0, Math.round(v * 100) / 100))
      : COIN_CONTROL_DEFAULTS[key];
  };
  return {
    dailyCreationLimit: amount("dailyCreationLimit"),
    spinMax: amount("spinMax"),
    streak7: amount("streak7"), streak14: amount("streak14"),
    streak21: amount("streak21"), streak30: amount("streak30"),
    referralBonus: amount("referralBonus"),
    houseFeePercent: percent("houseFeePercent"),
    giftReceiverPercent: percent("giftReceiverPercent"),
    storeBurnPercent: percent("storeBurnPercent"),
    betMax: amount("betMax"),
    circulationTarget: amount("circulationTarget"),
    pauseBonuses: src.pauseBonuses === true,
    pauseSpin: src.pauseSpin === true,
    bigTransferThreshold: amount("bigTransferThreshold"),
    bonusFarmingThreshold: amount("bonusFarmingThreshold"),
    hmtPerTransferMax: amount("hmtPerTransferMax"),
    hmtDailyMax: amount("hmtDailyMax"),
    hmtMonthlyMax: amount("hmtMonthlyMax"), hmtMin: amount("hmtMin"),
    mentorPerTransferMax: amount("mentorPerTransferMax"),
    mentorDailyMax: amount("mentorDailyMax"),
    mentorMonthlyMax: amount("mentorMonthlyMax"),
    mentorMin: amount("mentorMin"),
    merchantPerTransferMax: amount("merchantPerTransferMax"),
    merchantDailyMax: amount("merchantDailyMax"),
    merchantMonthlyMax: amount("merchantMonthlyMax"),
    merchantMin: amount("merchantMin"),
    multiAccountWarnDevice: src.multiAccountWarnDevice !== false,
    multiAccountBlockDeviceSignup:
      src.multiAccountBlockDeviceSignup === true,
    maxAccountsPerDevice: Math.max(1, amount("maxAccountsPerDevice", 100)),
    multiAccountIpCheck: src.multiAccountIpCheck === true,
    multiAccountWarnIp: src.multiAccountWarnIp !== false,
    multiAccountBlockIpSignup: src.multiAccountBlockIpSignup === true,
    maxAccountsPerIp: Math.max(1, amount("maxAccountsPerIp", 100)),
    vipSilverPrice: amount("vipSilverPrice"),
    vipGoldPrice: amount("vipGoldPrice"),
    vipDiamondPrice: amount("vipDiamondPrice"),
    vipSilverDaily: amount("vipSilverDaily"),
    vipGoldDaily: amount("vipGoldDaily"),
    vipDiamondDaily: amount("vipDiamondDaily"),
    luckyDrawHouseFeePercent: percent("luckyDrawHouseFeePercent"),
    redEnvelopeHouseFeePercent: percent("redEnvelopeHouseFeePercent"),
    // 0 = unlimited active Lucky Draws (Owner/Staff editable).
    luckyMaxActiveDraws: amount("luckyMaxActiveDraws")
  };
}
const coinControlStreakBonuses = (settings) => {
  const s = normalizeCoinControl(settings);
  return { 7: s.streak7, 14: s.streak14, 21: s.streak21, 30: s.streak30 };
};
function coinControlSpinPrize(amount, settings) {
  const s = normalizeCoinControl(settings);
  if (s.pauseSpin) return 0;
  return Math.min(Math.max(0, Math.floor(Number(amount) || 0)), s.spinMax);
}
function coinControlGiftCoins(price, settings) {
  const s = normalizeCoinControl(settings);
  const p = Math.max(0, Math.floor(Number(price) || 0));
  if (!p || !s.giftReceiverPercent) return 0;
  return Math.max(1, Math.round(p * s.giftReceiverPercent / 100));
}
function coinControlStoreSplit(price, settings) {
  const s = normalizeCoinControl(settings);
  const p = Math.max(0, Math.floor(Number(price) || 0));
  const burned = Math.round(p * s.storeBurnPercent / 100);
  return { burned, owner: Math.max(0, p - burned) };
}
function coinControlPrizePool(pot, settings) {
  const s = normalizeCoinControl(settings);
  const p = Math.max(0, Math.floor(Number(pot) || 0));
  return Math.floor(p * (100 - s.houseFeePercent) / 100);
}
function coinControlBetMax(settings, gameMax) {
  const s = normalizeCoinControl(settings);
  const caps = [s.betMax, gameMax].filter(v => Number(v) > 0);
  return caps.length ? Math.min(...caps) : 0;
}
function coinControlBetAllowed(amount, settings, gameMax) {
  const max = coinControlBetMax(settings, gameMax);
  return Number.isInteger(amount) && amount > 0 && (!max || amount <= max);
}
function coinControlCreationCheck(amount, usedToday, settings) {
  const s = normalizeCoinControl(settings);
  const amt = Math.max(0, Math.floor(Number(amount) || 0));
  const used = Math.max(0, Math.floor(Number(usedToday) || 0));
  if (!s.dailyCreationLimit)
    return { ok: true, limit: 0, used, remaining: Infinity };
  const remaining = Math.max(0, s.dailyCreationLimit - used);
  return { ok: amt <= remaining, limit: s.dailyCreationLimit,
    used, remaining };
}
function coinControlCirculationStatus(circulation, settings) {
  const s = normalizeCoinControl(settings);
  const total = Math.max(0, Number(circulation) || 0);
  if (!s.circulationTarget)
    return { target: 0, circulation: total, percent: 0,
      level: "none", exceeded: false };
  const percent = total / s.circulationTarget * 100;
  return { target: s.circulationTarget, circulation: total, percent,
    level: percent >= 100 ? "exceeded" : percent >= 90 ? "warning" : "ok",
    exceeded: percent >= 100 };
}
function coinControlDiff(beforeRaw, afterRaw) {
  const before = normalizeCoinControl(beforeRaw);
  const after = normalizeCoinControl(afterRaw);
  return Object.keys(COIN_CONTROL_DEFAULTS)
    .filter(k => before[k] !== after[k])
    .map(k => ({ key: k, before: before[k], after: after[k] }));
}


/* Multi-account guard pure logic (v20h). Device/IP index entries
   are keyed by uid; a short-lived pending_* entry reserves a
   signup slot so two simultaneous signups cannot both slip past
   a block limit. Founder entries never count toward a limit. */
function multiAccountLimit(value, fallback) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 ? Math.min(100, n)
    : Math.max(1, Math.min(100, Math.floor(Number(fallback) || 1)));
}
function multiAccountIndexStats(index, currentKey, at) {
  const src = index && typeof index === "object" ? index : {};
  const ts = Number(at) || 0;
  let linkedCount = 0, pendingCount = 0, alreadyLinked = false;
  const expiredKeys = [];
  Object.keys(src).forEach(key => {
    const entry = src[key];
    if (!entry || typeof entry !== "object") return;
    if (entry.pending || key.startsWith("pending_")) {
      if ((Number(entry.expiresAt) || 0) <= ts) expiredKeys.push(key);
      else if (key !== currentKey) pendingCount++;
      return;
    }
    if (key === currentKey) { alreadyLinked = true; return; }
    if (entry.role !== "founder") linkedCount++;
  });
  return { linkedCount, pendingCount, alreadyLinked, expiredKeys,
    countBefore: linkedCount + pendingCount };
}
function multiAccountDecision(input) {
  const o = input || {};
  const kind = o.kind === "ip" ? "ip" : "device";
  const action = o.action === "signup" ? "signup" : "login";
  const maxAccounts = multiAccountLimit(o.maxAccounts, 1);
  const existingCount = Math.max(0,
    Math.floor(Number(o.existingCount) || 0));
  const pendingCount = Math.max(0,
    Math.floor(Number(o.pendingCount) || 0));
  const alreadyLinked = !!o.alreadyLinked;
  const isOwner = !!o.isOwner;
  const countBefore = existingCount + pendingCount;
  const countAfter = alreadyLinked ? existingCount + 1 : countBefore + 1;
  const overLimit = countAfter > maxAccounts;
  const block = !isOwner && action === "signup" && !alreadyLinked &&
    !!o.blockEnabled && countBefore >= maxAccounts;
  const warn = !isOwner && !block && !!o.warnEnabled && overLimit;
  return { kind, action, maxAccounts, existingCount, pendingCount,
    countBefore, countAfter, alreadyLinked, isOwner,
    grandfathered: action === "login" || alreadyLinked,
    overLimit, block, warn,
    alert: !isOwner && overLimit && (!!o.warnEnabled || block) };
}
function multiAccountSettingsFor(kind, settingsRaw) {
  const s = normalizeCoinControl(settingsRaw);
  return kind === "ip"
    ? { kind: "ip", warnEnabled: s.multiAccountWarnIp,
        blockEnabled: s.multiAccountBlockIpSignup,
        maxAccounts: s.maxAccountsPerIp, enabled: s.multiAccountIpCheck }
    : { kind: "device", warnEnabled: s.multiAccountWarnDevice,
        blockEnabled: s.multiAccountBlockDeviceSignup,
        maxAccounts: s.maxAccountsPerDevice, enabled: true };
}
function multiAccountGroups(index, usersByUid, maxAccounts, at) {
  const src = index && typeof index === "object" ? index : {};
  const users = usersByUid && typeof usersByUid === "object"
    ? usersByUid : {};
  const limit = multiAccountLimit(maxAccounts, 1);
  const ts = Number(at) || 0;
  return Object.keys(src).map(hash => {
    const entries = src[hash] && typeof src[hash] === "object"
      ? src[hash] : {};
    const accounts = Object.keys(entries).filter(uid => {
      const entry = entries[uid];
      if (!entry || typeof entry !== "object" || entry.pending ||
          uid.startsWith("pending_")) return false;
      const role = (users[uid] && users[uid].role) || entry.role || "";
      return role !== "founder";
    }).map(uid => {
      const entry = entries[uid];
      const user = users[uid] || {};
      return { uid, username: user.username || entry.username || uid,
        role: user.role || entry.role || "",
        firstSeen: Number(entry.firstSeen) || 0,
        lastSeen: Number(entry.lastSeen) || 0,
        grandfathered: !!entry.grandfathered };
    }).sort((a, b) => (b.lastSeen - a.lastSeen) ||
      a.username.localeCompare(b.username));
    return { hash, shortHash: String(hash).slice(0, 10),
      count: accounts.length, limit,
      overBy: Math.max(0, accounts.length - limit), accounts,
      lastSeen: accounts.reduce((m, a) => Math.max(m, a.lastSeen), 0) };
  }).filter(g => g.count > limit)
    .sort((a, b) => (b.count - a.count) || (b.lastSeen - a.lastSeen));
}
function deviceSignalString(signals) {
  const o = signals || {};
  return [o.platform, o.language, o.screen, o.colorDepth,
    o.timezone, o.hardwareConcurrency, o.touchPoints, o.userAgent]
    .map(v => String(v == null ? "" : v).trim().slice(0, 180))
    .join("|");
}
function isPublicIpString(value) {
  const ip = String(value || "").trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))
    return ip.split(".").every(part => Number(part) <= 255);
  return ip.length >= 3 && ip.length <= 45 && ip.includes(":") &&
    /^[0-9a-fA-F:]+$/.test(ip);
}

const SELLER_LIMIT_ROLES = { head_mentor: "hmt", mentor: "mentor",
  merchant: "merchant" };
function normalizeSellerLimits(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const n = k => Math.max(0, Math.floor(Number(src[k]) || 0));
  return { perTransferMax: n("perTransferMax"), dailyMax: n("dailyMax"),
    monthlyMax: n("monthlyMax"), min: n("min") };
}
function effectiveSellerLimits(role, override, settingsRaw) {
  const prefix = SELLER_LIMIT_ROLES[role];
  if (!prefix) return normalizeSellerLimits(null);
  const s = normalizeCoinControl(settingsRaw);
  const o = normalizeSellerLimits(override);
  const roleLimits = { perTransferMax: s[prefix + "PerTransferMax"],
    dailyMax: s[prefix + "DailyMax"],
    monthlyMax: s[prefix + "MonthlyMax"], min: s[prefix + "Min"] };
  return { perTransferMax: o.perTransferMax || roleLimits.perTransferMax,
    dailyMax: o.dailyMax || roleLimits.dailyMax,
    monthlyMax: o.monthlyMax || roleLimits.monthlyMax,
    min: o.min || roleLimits.min,
    hasOverride: Object.values(o).some(v => v > 0) };
}
function sellerLimitCheck(amount, usedDaily, usedMonthly, limitsRaw) {
  const limits = normalizeSellerLimits(limitsRaw);
  const amt = Math.floor(Number(amount) || 0);
  const dailyUsed = Math.max(0, Number(usedDaily) || 0);
  const monthlyUsed = Math.max(0, Number(usedMonthly) || 0);
  const dailyRemaining = limits.dailyMax
    ? Math.max(0, limits.dailyMax - dailyUsed) : Infinity;
  const monthlyRemaining = limits.monthlyMax
    ? Math.max(0, limits.monthlyMax - monthlyUsed) : Infinity;
  let reason = "";
  if (limits.min && amt < limits.min) reason = "below_min";
  else if (limits.perTransferMax && amt > limits.perTransferMax)
    reason = "per_transfer";
  else if (amt > dailyRemaining) reason = "daily";
  else if (amt > monthlyRemaining) reason = "monthly";
  return { ok: !reason, reason, limits, amount: amt,
    usedDaily: dailyUsed, usedMonthly: monthlyUsed,
    dailyRemaining, monthlyRemaining,
    remaining: Math.min(
      limits.perTransferMax || Infinity, dailyRemaining,
      monthlyRemaining) };
}
function sellerLimitMessage(check) {
  const fmt = v => v === Infinity ? "unlimited" :
    Math.floor(v).toLocaleString("en-US");
  if (!check || check.ok) return "";
  if (check.reason === "below_min")
    return "Seller transfer minimum is 🪙 " + fmt(check.limits.min) + ".";
  if (check.reason === "per_transfer")
    return "Per-transfer seller limit is 🪙 " +
      fmt(check.limits.perTransferMax) + ". Remaining limit 🪙 " +
      fmt(check.remaining) + ".";
  if (check.reason === "daily")
    return "Daily seller transfer limit reached. Used 🪙 " +
      fmt(check.usedDaily) + " / " + fmt(check.limits.dailyMax) +
      " today (Nepal). Remaining limit 🪙 " +
      fmt(check.dailyRemaining) + ".";
  return "Monthly seller transfer limit reached. Used 🪙 " +
    fmt(check.usedMonthly) + " / " + fmt(check.limits.monthlyMax) +
    " this month (Nepal). Remaining limit 🪙 " +
    fmt(check.monthlyRemaining) + ".";
}

/* HeyChum Star VIP pure logic (v20i). Own prayer-flag/gold
   membership. Profile: users/{uid}/vip {tier, expiresAt,...};
   message/presence/post snapshots carry vipTier + vipExpiresAt
   + vipRainbow + vipQuiet. Buying while active simply extends
   from the current expiry and keeps the higher tier, so an
   upgrade/renew never loses paid days (no prorate refund). */
const VIP_TIERS = {
  silver: { key: "silver", rank: 1, icon: "🥈", label: "Silver",
    days: 7, priceKey: "vipSilverPrice", dailyKey: "vipSilverDaily",
    frameId: "frame-vip-silver", bubbleId: "bubble-vip-silver" },
  gold: { key: "gold", rank: 2, icon: "🥇", label: "Gold",
    days: 30, priceKey: "vipGoldPrice", dailyKey: "vipGoldDaily",
    frameId: "frame-vip-gold", bubbleId: "bubble-vip-gold" },
  diamond: { key: "diamond", rank: 3, icon: "💎", label: "Diamond",
    days: 30, priceKey: "vipDiamondPrice",
    dailyKey: "vipDiamondDaily", frameId: "frame-vip-diamond",
    bubbleId: "bubble-vip-diamond" }
};
function vipOf(user, atTs) {
  if (!user) return null;
  const raw = user.vip && typeof user.vip === "object" ? user.vip : null;
  const tierKey = raw ? raw.tier : user.vipTier;
  const tier = VIP_TIERS[tierKey];
  if (!tier) return null;
  const expiresAt = Number(raw ? raw.expiresAt : user.vipExpiresAt) || 0;
  const at = Number(atTs) || Date.now();
  if (!expiresAt || expiresAt <= at) return null;
  const prefs = user.vipPrefs && typeof user.vipPrefs === "object"
    ? user.vipPrefs : {};
  return { ...tier, tier: tier.key, expiresAt,
    startedAt: Number(raw && raw.startedAt) || 0,
    source: (raw && raw.source) || "",
    rainbow: raw ? prefs.rainbowName !== false
      : user.vipRainbow !== false,
    quietEntry: raw ? prefs.quietEntry === true
      : user.vipQuiet === true,
    grandEntrance: raw ? prefs.grandEntrance !== false
      : user.vipGrand !== false,
    daysLeft: Math.max(1, Math.ceil((expiresAt - at) / 86400000)) };
}
const vipPriceOf = (tierKey, settings) => {
  const tier = VIP_TIERS[tierKey];
  return tier ? normalizeCoinControl(settings)[tier.priceKey] : 0;
};
const vipDailyOf = (tierKey, settings) => {
  const tier = VIP_TIERS[tierKey];
  return tier ? normalizeCoinControl(settings)[tier.dailyKey] : 0;
};
function vipPurchasePlan(user, tierKey, settings, atTs) {
  const tier = VIP_TIERS[tierKey];
  if (!tier) return null;
  const at = Number(atTs) || Date.now();
  const current = vipOf(user, at);
  const base = current ? Math.max(at, current.expiresAt) : at;
  const nextTier = current && current.rank > tier.rank
    ? VIP_TIERS[current.tier] : tier;
  return { tier: tier.key, label: tier.label, icon: tier.icon,
    days: tier.days, price: vipPriceOf(tierKey, settings),
    daily: vipDailyOf(tierKey, settings),
    currentTier: current ? current.tier : "",
    nextTier: nextTier.key, nextLabel: nextTier.label,
    expiresAt: base + tier.days * 86400000,
    action: !current ? "buy"
      : tier.rank > current.rank ? "upgrade" : "renew" };
}
function vipDailyClaimPlan(user, settings, atTs) {
  const at = Number(atTs) || Date.now();
  const vip = vipOf(user, at);
  const today = nepalDateStr(at);
  if (!vip) return { ok: false, reason: "not_vip", today, amount: 0 };
  if (user && user.vipDailyClaimDate === today)
    return { ok: false, reason: "claimed", today, vip,
      amount: vipDailyOf(vip.tier, settings) };
  return { ok: true, reason: "", today, vip,
    amount: vipDailyOf(vip.tier, settings) };
}
/* Room owner/moderator cannot kick/mute an active VIP;
   Owner/Staff/Admin still can (subject to role hierarchy). */
function vipKickProtection(actorRole, targetUser, atTs) {
  const vip = vipOf(targetUser, atTs);
  if (!vip) return { protected: false, vip: null };
  const team = ["founder", "staff", "admin"].includes(actorRole);
  return { protected: !team, vip };
}
const vipTransferMultiplier = (user, atTs) =>
  vipOf(user, atTs) ? 2 : 1;
function vipSnapshot(user, atTs) {
  const vip = vipOf(user, atTs);
  if (!vip) return { vipTier: "", vipExpiresAt: 0,
    vipRainbow: false, vipQuiet: false, vipGrand: false };
  return { vipTier: vip.tier, vipExpiresAt: vip.expiresAt,
    vipRainbow: vip.rainbow, vipQuiet: vip.quietEntry,
    vipGrand: vip.grandEntrance };
}
// VIP_PURE_END

/* Lucky Draw pure logic (v20i). Winner index is derived from
   the sealed seed hash + final sorted ticket IDs, so any client
   can auto-draw after end time and everyone can verify the same
   winner. Creator keeps the seed on their device and may reveal
   it; SHA-256(seed) must match the published fingerprint. */
function luckyDrawTickets(draw) {
  const src = draw && draw.tickets && typeof draw.tickets === "object"
    ? draw.tickets : {};
  return Object.keys(src).sort().map(id => ({ id, ...(src[id] || {}) }))
    .filter(t => t.uid);
}
function luckyDrawPot(draw) {
  const price = Math.max(0, Math.floor(Number(draw && draw.ticketPrice) || 0));
  return price * luckyDrawTickets(draw).length;
}
const LUCKY_DEFAULT_PRIZE_COINS = 100000;
// Ticket price is automatic: 0.1% of the prize pool, so the
// house breaks even at 1,000 tickets (100,000 prize -> 🪙100
// ticket; 200,000 prize -> 🪙200; 1,000,000 -> 🪙1,000).
const LUCKY_TICKET_RATE = 0.001;
function luckyTicketPriceForPrize(prizeCoins) {
  const prize = Math.max(0, Math.floor(Number(prizeCoins) || 0));
  return Math.max(1, Math.round(prize * LUCKY_TICKET_RATE));
}
const LUCKY_DEFAULT_TICKET_PRICE =
  luckyTicketPriceForPrize(LUCKY_DEFAULT_PRIZE_COINS);
function luckyBreakEvenTickets(prizeCoins) {
  const prize = Math.max(0, Math.floor(Number(prizeCoins) || 0));
  if (!prize) return 0;
  return Math.ceil(prize / luckyTicketPriceForPrize(prize));
}
// New draws (v20r): ticket coins are Owner house income paid
// immediately on each buy; they never join the prize pool, so
// the winner gets the guaranteed prize only and there is no
// house-fee % at draw time. Draws created before v20r have no
// economics flag and keep the old pot-minus-fee rules, so a
// live legacy draw never changes under its ticket buyers.
function luckyIsHouseIncome(draw) {
  return !!(draw && (draw.economics === "house_income" ||
    draw.ticketIncomeToHouse === true));
}
function luckyDrawPayout(draw, settings) {
  const pot = luckyDrawPot(draw);
  const prize = Math.max(0, Math.floor(Number(draw && draw.prizeCoins) || 0));
  if (luckyIsHouseIncome(draw))
    return { pot, prize, feePercent: 0, houseFee: 0,
      ticketIncome: pot, houseIncome: true, winnerCoins: prize };
  const feePercent = normalizeCoinControl(settings).luckyDrawHouseFeePercent;
  const houseFee = Math.floor(pot * feePercent / 100);
  return { pot, prize, feePercent, houseFee, ticketIncome: 0,
    houseIncome: false,
    winnerCoins: prize + Math.max(0, pot - houseFee) };
}
function luckyHashIndex(text, count) {
  if (!count) return -1;
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (Math.imul(h2 ^ s.charCodeAt(i), 0x85ebca6b) >>> 0);
  }
  return ((h1 ^ h2) >>> 0) % count;
}
function luckyDrawWinner(draw) {
  const tickets = luckyDrawTickets(draw);
  if (!tickets.length) return null;
  const index = luckyHashIndex(
    String((draw && draw.seedHash) || "") + "|" +
    tickets.map(t => t.id).join(","), tickets.length);
  return { ...tickets[index], index, ticketCount: tickets.length };
}
const LUCKY_MAX_ACTIVE_DRAWS = 10; // default; Owner/Staff can
// edit anytime in Lucky page / Coin Control (0 = unlimited).
function luckyMaxActiveDraws(settings) {
  const v = settings && settings.luckyMaxActiveDraws;
  if (v === null || v === undefined || v === "" ||
      !Number.isFinite(Number(v))) return LUCKY_MAX_ACTIVE_DRAWS;
  return Math.max(0, Math.floor(Number(v)));
}
// Creating a draw is Owner + Staff only. Every users can buy
// tickets, but Owner and Staff cannot buy because they create
// the Lucky Draw.
function luckyCanCreateRole(role) {
  return role === "founder" || role === "staff";
}
function luckyCanBuyRole(role) {
  return role !== "founder" && role !== "staff";
}
function luckyActiveDraws(draws, atTs) {
  const at = Number(atTs) || Date.now();
  return (Array.isArray(draws) ? draws : []).filter(d =>
    d && d.status === "open" && (!d.endsAt || d.endsAt > at));
}
function luckyCreateCheck(draws, atTs, maxActive) {
  const max = maxActive === undefined
    ? LUCKY_MAX_ACTIVE_DRAWS
    : Math.max(0, Math.floor(Number(maxActive) || 0));
  const active = luckyActiveDraws(draws, atTs).length;
  if (!max) return { ok: true, active, max: 0,
    remaining: Infinity, unlimited: true };
  return { ok: active < max, active, max,
    remaining: Math.max(0, max - active), unlimited: false };
}
// Live list = open + not ended only. Cancelled / drawn /
// deleted draws can never appear as LIVE; ended-but-open draws
// are "drawing" until the settle transition lands.
function luckySplitDraws(draws, atTs) {
  const at = Number(atTs) || Date.now();
  const all = (Array.isArray(draws) ? draws : []).filter(Boolean);
  return {
    live: all.filter(d => d.status === "open" &&
      (!d.endsAt || d.endsAt > at)),
    drawing: all.filter(d => d.status === "open" &&
      d.endsAt && d.endsAt <= at),
    winners: all.filter(d => d.status === "drawn"),
    cancelled: all.filter(d => d.status === "cancelled")
  };
}
// Delete removes the node. An open draw with sold tickets must
// be cancelled + refunded first so nobody loses coins.
function luckyDeleteCheck(draw) {
  if (!draw || typeof draw !== "object")
    return { ok: false, reason: "notfound", tickets: 0 };
  const tickets = luckyDrawTickets(draw).length;
  if (draw.status === "open" && tickets > 0)
    return { ok: false, reason: "tickets", tickets };
  return { ok: true, reason: "", tickets };
}
function luckyBuyCheck(draw, uid, qty, atTs, role) {
  const q = Math.floor(Number(qty) || 0);
  const at = Number(atTs) || Date.now();
  if (!luckyCanBuyRole(role))
    return { ok: false, reason: "creator", qty: q };
  if (!draw || draw.status !== "open")
    return { ok: false, reason: "closed", qty: q };
  if (draw.endsAt && draw.endsAt <= at)
    return { ok: false, reason: "ended", qty: q };
  if (q < 1 || q > 1000) return { ok: false, reason: "qty", qty: q };
  const mine = luckyDrawTickets(draw).filter(t => t.uid === uid).length;
  const max = Math.max(0, Math.floor(Number(draw.maxTicketsPerUser) || 0));
  if (max && mine + q > max)
    return { ok: false, reason: "max", qty: q, mine, max,
      remaining: Math.max(0, max - mine) };
  return { ok: true, reason: "", qty: q, mine, max,
    remaining: max ? Math.max(0, max - mine) : Infinity,
    cost: q * Math.max(0, Math.floor(Number(draw.ticketPrice) || 0)) };
}
// LUCKY_PURE_END

/* Red Envelope pure logic (v20i): total coins split random or
   equal among N grabbers, house fee % from total, unclaimed
   net refunded after expiry. Shares are fixed at send time. */
function redEnvelopePlan(totalRaw, countRaw, mode, settings) {
  const total = Math.floor(Number(totalRaw) || 0);
  const count = Math.floor(Number(countRaw) || 0);
  const feePercent = normalizeCoinControl(settings)
    .redEnvelopeHouseFeePercent;
  if (total < 10) return { ok: false, reason: "total", total, count };
  if (count < 1 || count > 100)
    return { ok: false, reason: "count", total, count };
  const fee = Math.floor(total * feePercent / 100);
  const net = total - fee;
  if (net < count) return { ok: false, reason: "too_small",
    total, count, fee, feePercent, net };
  return { ok: true, total, count, fee, feePercent, net,
    mode: mode === "equal" ? "equal" : "random" };
}
function redEnvelopeShares(net, count, mode, rand) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  const total = Math.max(n, Math.floor(Number(net) || 0));
  const random = typeof rand === "function" ? rand : Math.random;
  if (mode === "equal") {
    const base = Math.floor(total / n), rem = total - base * n;
    return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
  }
  // Random luck: everyone at least 1, remaining by random weights.
  const weights = Array.from({ length: n }, () => 0.15 + random());
  const weightSum = weights.reduce((s, w) => s + w, 0);
  const extra = total - n;
  const shares = weights.map(w => 1 + Math.floor(extra * w / weightSum));
  let left = total - shares.reduce((s, v) => s + v, 0);
  let i = Math.floor(random() * n);
  while (left > 0) { shares[i % n]++; left--; i++; }
  return shares;
}
// Red Envelope is for ALL users in chatroom/PM — normal,
// Merchant, Mentor, HMT, Admin, Staff and Owner. No role gate
// on sending or grabbing (only: sender cannot grab own, one
// grab per user, expiry).
function redEnvelopeRoleAllowed(role) { return true; }
function redEnvelopeGrabCheck(env, uid, atTs) {
  const at = Number(atTs) || Date.now();
  if (!env || env.status !== "open")
    return { ok: false, reason: "closed" };
  if (env.expiresAt && env.expiresAt <= at)
    return { ok: false, reason: "expired" };
  if (uid && env.senderUid === uid)
    return { ok: false, reason: "sender" };
  if (uid && env.grabs && env.grabs[uid])
    return { ok: false, reason: "grabbed",
      amount: Number(env.grabs[uid].amount) || 0 };
  const claimed = Object.keys(env.grabs || {}).length;
  if (claimed >= (Number(env.count) || 0))
    return { ok: false, reason: "empty", claimed };
  return { ok: true, reason: "", claimed,
    amount: Number((env.shares || [])[claimed]) || 0 };
}
function redEnvelopeUnclaimed(env) {
  const claimedTotal = Object.values(env && env.grabs || {})
    .reduce((s, g) => s + (Number(g && g.amount) || 0), 0);
  return Math.max(0, (Number(env && env.netTotal) || 0) - claimedTotal);
}

/* Pinned active-envelope helpers (v20q): late joiners see a
   small 🧧 pin at the top of the room/PM while any envelope
   is still grabbable. Remaining coins = unclaimed shares. */
function redEnvelopeRemaining(env) {
  const claimed = Object.keys(env && env.grabs || {}).length;
  const count = Math.max(0, Math.floor(Number(env && env.count) || 0));
  return { claimed, count,
    slotsLeft: Math.max(0, count - claimed),
    coinsLeft: redEnvelopeUnclaimed(env) };
}
function redEnvelopeMatchesContext(env, context, myUidValue) {
  if (!env || !context || !env.context) return false;
  if (context.kind === "room")
    return env.context.kind === "room" &&
      env.context.roomId === context.roomId;
  if (context.kind === "pm") {
    if (env.context.kind !== "pm") return false;
    const pair = [env.senderUid, env.context.uid].sort().join("__");
    const mine = [myUidValue, context.uid].sort().join("__");
    return pair === mine;
  }
  return false;
}
function activeRedEnvelopes(envelopes, context, myUidValue, atTs) {
  const at = Number(atTs) || Date.now();
  return Object.entries(envelopes || {})
    .map(([id, env]) => ({ id, ...(env || {}) }))
    .filter(env => env.status === "open" &&
      (!env.expiresAt || env.expiresAt > at) &&
      redEnvelopeRemaining(env).slotsLeft > 0 &&
      redEnvelopeMatchesContext(env, context, myUidValue))
    .sort((a, b) => (a.expiresAt || Infinity) -
      (b.expiresAt || Infinity) ||
      (a.createdAt || 0) - (b.createdAt || 0));
}
function redEnvelopePinSummary(active) {
  const list = active || [];
  return { count: list.length,
    coinsLeft: list.reduce((s, e) =>
      s + redEnvelopeRemaining(e).coinsLeft, 0),
    slotsLeft: list.reduce((s, e) =>
      s + redEnvelopeRemaining(e).slotsLeft, 0) };
}
// RED_ENVELOPE_PURE_END


/* Room Contest pure logic (v20p). Any user creates a contest
   for a chatroom; prize pool is deducted/reserved at submit.
   Normal-user contests stay PENDING until Admin/Staff/Owner
   approve (reject = full refund); team-created contests are
   auto-approved. Only approved contests show to everyone and
   in the menu banner. Ranking is live from contestActivity
   recorded in that room during the schedule; at end winners
   are paid from the reserved pool and unawarded places are
   refunded to the creator. */
const CONTEST_METRICS = {
  gift: ["coins", "gifts"],
  game: ["coins", "played", "won"]
};
function contestStatus(c) {
  const st = c && c.status;
  if (st === "active" || !st) return "approved"; // legacy v19x
  return st;
}
function contestCanApproveRole(role) {
  return role === "founder" || role === "staff" || role === "admin";
}
function contestPrizes(c) {
  const raw = c && c.prizes;
  const list = Array.isArray(raw) ? raw
    : raw && typeof raw === "object" ? Object.values(raw) : [];
  const prizes = list.map(v => Math.max(0, Math.floor(Number(v) || 0)))
    .filter(v => v > 0).slice(0, 10);
  if (prizes.length) return prizes;
  const legacy = Math.max(0, Math.floor(Number(c && c.prize) || 0));
  return legacy ? [legacy] : [];
}
function contestPrizePool(c) {
  const pool = Math.floor(Number(c && c.prizePool) || 0);
  return pool > 0 ? pool
    : contestPrizes(c).reduce((sum, v) => sum + v, 0);
}
function contestPhase(c, atTs) {
  const at = Number(atTs) || Date.now();
  const st = contestStatus(c);
  if (st !== "approved") return st; // pending/rejected/paid/...
  if (c.startsAt && c.startsAt > at) return "upcoming";
  if (c.endsAt && c.endsAt <= at) return "ended";
  return "live";
}
function contestVisibleTo(c, uid, role) {
  const st = contestStatus(c);
  if (st === "approved" || st === "paid") return true;
  return !!(uid && c && c.createdBy === uid) ||
    contestCanApproveRole(role);
}
function contestMetricLabel(c) {
  return { coins: c && c.type === "game"
      ? "🪙 Coins spent on games" : "🪙 Coins spent on gifts",
    gifts: "🎁 Gifts sent", played: "🎮 Games played",
    won: "🏆 Games won" }[c && c.metric] || "🪙 Coins spent";
}
function contestRanking(contest, activity) {
  if (!contest) return [];
  const countries = Array.isArray(contest.countries)
    ? contest.countries.filter(Boolean) : [];
  const byUid = {};
  (Array.isArray(activity) ? activity : []).forEach(a => {
    if (!a || !a.uid) return;
    const ts = Number(a.ts) || 0;
    if (contest.startsAt && ts < contest.startsAt) return;
    if (contest.endsAt && ts > contest.endsAt) return;
    if (a.kind !== contest.type) return;
    if (contest.type === "gift" && contest.giftFilter &&
        contest.giftFilter !== "all" &&
        a.giftId !== contest.giftFilter) return;
    if (countries.length && !countries.includes(a.country || ""))
      return;
    const row = byUid[a.uid] || (byUid[a.uid] = {
      uid: a.uid, username: a.username || "user",
      country: a.country || "", coins: 0, gifts: 0,
      played: 0, won: 0, score: 0, lastTs: 0 });
    row.username = a.username || row.username;
    if (a.country) row.country = a.country;
    row.coins += Math.max(0, Number(a.coins) || 0);
    row.gifts += Math.max(0, Number(a.gifts) || 0);
    row.played += Math.max(0, Number(a.played) || 0);
    row.won += Math.max(0, Number(a.won) || 0);
    row.lastTs = Math.max(row.lastTs, ts);
  });
  const metric = contest.metric || "coins";
  return Object.values(byUid)
    .map(r => ({ ...r, score: Number(r[metric]) || 0 }))
    .filter(r => r.score > 0)
    .sort((x, y) => y.score - x.score || y.coins - x.coins ||
      x.lastTs - y.lastTs ||
      String(x.username).localeCompare(String(y.username)));
}
function contestPayoutPlan(contest, ranking) {
  const prizes = contestPrizes(contest);
  const pool = contestPrizePool(contest);
  const winners = (Array.isArray(ranking) ? ranking : [])
    .slice(0, prizes.length)
    .map((r, i) => ({ uid: r.uid, username: r.username,
      country: r.country || "", place: i + 1,
      prize: prizes[i], score: r.score }));
  const paid = winners.reduce((sum, w) => sum + w.prize, 0);
  return { winners, paid, refund: Math.max(0, pool - paid), pool };
}
function contestCreateCheck(input, balance, atTs) {
  const at = Number(atTs) || Date.now();
  const inp = input || {};
  const title = String(inp.title || "").trim().slice(0, 80);
  const desc = String(inp.desc || "").trim().slice(0, 500);
  const roomId = String(inp.roomId || "").trim();
  const type = inp.type === "game" ? "game" : "gift";
  const metric = CONTEST_METRICS[type].includes(inp.metric)
    ? inp.metric : "coins";
  const prizes = (Array.isArray(inp.prizes) ? inp.prizes : [])
    .map(v => Math.floor(Number(v) || 0)).slice(0, 10);
  const pool = prizes.reduce((sum, v) => sum + Math.max(0, v), 0);
  const startsAt = Number(inp.startsAt) || 0;
  const endsAt = Number(inp.endsAt) || 0;
  const fail = reason => ({ ok: false, reason, title, desc,
    roomId, type, metric, prizes, pool, startsAt, endsAt });
  if (!title) return fail("title");
  if (!roomId) return fail("room");
  if (!prizes.length || prizes.some(v => v < 1)) return fail("prizes");
  if (!startsAt || !endsAt || endsAt <= startsAt) return fail("schedule");
  if (endsAt <= at) return fail("ended");
  if (pool > Math.max(0, Number(balance) || 0)) return fail("balance");
  return { ok: true, reason: "", title, desc, roomId, type,
    metric, prizes, pool, startsAt, endsAt,
    giftFilter: type === "gift" && inp.giftFilter
      ? String(inp.giftFilter) : "all",
    countries: (Array.isArray(inp.countries) ? inp.countries : [])
      .map(c => String(c || "").trim()).filter(Boolean).slice(0, 30) };
}
// CONTEST_PURE_END

/* Merchant Network + Coin Sale pure logic (v20j). Orders at
   coinOrders/{id}; escrow coins are reserved from the seller
   balance on accept (users/{seller}/escrowCoins + escrowOrders
   guard) and only move to the buyer on confirm / dispute
   release, or back to the seller on cancel / dispute refund.
   Coin amounts only in public UI — never cash prices. */
const COIN_ORDER_STATUSES = ["requested", "accepted", "paid",
  "completed", "rejected", "cancelled", "expired", "disputed",
  "resolved_release", "resolved_refund"];
const COIN_ORDER_TIMEOUT_MS = 24 * 3600000;
const PAYMENT_METHODS = ["eSewa", "Khalti", "Bank transfer",
  "Cash", "IME Pay", "FonePay", "Other"];
function normalizeSellerProfile(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const methods = (Array.isArray(src.paymentMethods)
    ? src.paymentMethods : Object.values(src.paymentMethods || {}))
    .map(m => String(m || "").trim().slice(0, 30))
    .filter((m, i, a) => m && a.indexOf(m) === i).slice(0, 8);
  return { paymentMethods: methods,
    promoText: String(src.promoText || "").trim().slice(0, 120),
    promoBonusPercent: Math.min(100, Math.max(0,
      Math.floor(Number(src.promoBonusPercent) || 0))),
    openForOrders: src.openForOrders !== false,
    updatedAt: Number(src.updatedAt) || 0 };
}
function coinOrderPlan(amountRaw, sellerProfileRaw) {
  const amount = Math.floor(Number(amountRaw) || 0);
  const profile = normalizeSellerProfile(sellerProfileRaw);
  if (amount < 100) return { ok: false, reason: "min", amount,
    bonusCoins: 0, totalCoins: 0, profile };
  if (amount > 1000000) return { ok: false, reason: "max", amount,
    bonusCoins: 0, totalCoins: 0, profile };
  const bonusCoins = Math.floor(amount * profile.promoBonusPercent / 100);
  return { ok: true, reason: "", amount, bonusCoins,
    totalCoins: amount + bonusCoins, profile };
}
function coinOrderTransition(order, action, actorUid, actorRole, atTs) {
  const at = Number(atTs) || Date.now();
  if (!order || !COIN_ORDER_STATUSES.includes(order.status))
    return { ok: false, reason: "status" };
  const isBuyer = actorUid && actorUid === order.buyerUid;
  const isSeller = actorUid && actorUid === order.sellerUid;
  const isResolver = ["founder", "staff"].includes(actorRole);
  const timedOut = ["requested", "accepted"].includes(order.status) &&
    order.expiresAt && order.expiresAt <= at;
  const done = (status, extra) =>
    ({ ok: true, status, ...(extra || {}) });
  switch (action) {
    case "accept":
      return isSeller && order.status === "requested" && !timedOut
        ? done("accepted", { escrow: "reserve" })
        : { ok: false, reason: timedOut ? "expired" : "not_allowed" };
    case "reject":
      return isSeller && order.status === "requested"
        ? done("rejected") : { ok: false, reason: "not_allowed" };
    case "cancel":
      if (order.status === "requested" && isBuyer) return done("cancelled");
      if (order.status === "accepted" && (isBuyer || isSeller))
        return done("cancelled", { escrow: "refund" });
      return { ok: false, reason: "not_allowed" };
    case "paid":
      return isBuyer && order.status === "accepted"
        ? done("paid") : { ok: false, reason: "not_allowed" };
    case "confirm":
      return isSeller && order.status === "paid"
        ? done("completed", { escrow: "release" })
        : { ok: false, reason: "not_allowed" };
    case "dispute":
      return (isBuyer || isSeller) &&
          ["accepted", "paid"].includes(order.status)
        ? done("disputed") : { ok: false, reason: "not_allowed" };
    case "resolve_release":
      return isResolver && order.status === "disputed"
        ? done("resolved_release", { escrow: "release" })
        : { ok: false, reason: "not_allowed" };
    case "resolve_refund":
      return isResolver && order.status === "disputed"
        ? done("resolved_refund", { escrow: "refund" })
        : { ok: false, reason: "not_allowed" };
    case "expire":
      return timedOut
        ? done("expired",
            order.status === "accepted" ? { escrow: "refund" } : {})
        : { ok: false, reason: "not_expired" };
    case "rate":
      return isBuyer && ["completed", "resolved_release"]
          .includes(order.status) && !order.rating
        ? done(order.status, { rate: true })
        : { ok: false, reason: order.rating ? "rated" : "not_allowed" };
    default:
      return { ok: false, reason: "action" };
  }
}
function sellerRatingOf(user) {
  const s = user && user.sellerStats && typeof user.sellerStats === "object"
    ? user.sellerStats : {};
  const count = Math.max(0, Math.floor(Number(s.ratingCount) || 0));
  const sum = Math.max(0, Number(s.ratingSum) || 0);
  return { count, sum, avg: count ? sum / count : 0,
    salesCount: Math.max(0, Math.floor(Number(s.salesCount) || 0)),
    coinsSold: Math.max(0, Math.floor(Number(s.coinsSold) || 0)) };
}
function sellerTrusted(user) {
  const r = sellerRatingOf(user);
  return (r.count >= 5 && r.avg >= 4.5) || r.salesCount >= 20;
}
function sellerDirectorySort(sellers, favUids) {
  const favs = favUids || {};
  return [...(sellers || [])].sort((a, b) => {
    const fa = favs[a.uid] ? 1 : 0, fb = favs[b.uid] ? 1 : 0;
    if (fa !== fb) return fb - fa;
    const oa = presenceOf(a) !== "offline" ? 1 : 0;
    const ob = presenceOf(b) !== "offline" ? 1 : 0;
    if (oa !== ob) return ob - oa;
    const ra = sellerRatingOf(a), rb = sellerRatingOf(b);
    if (rb.avg !== ra.avg) return rb.avg - ra.avg;
    if (rb.salesCount !== ra.salesCount)
      return rb.salesCount - ra.salesCount;
    return String(a.username || "").localeCompare(String(b.username || ""));
  });
}
function coinOrderSalesSummary(orders, sellerUid, atTs) {
  const at = Number(atTs) || Date.now();
  const today = nepalDateStr(at), month = today.slice(0, 7);
  let todayCoins = 0, monthCoins = 0, todayCount = 0, monthCount = 0,
    pending = 0;
  (orders || []).forEach(o => {
    if (!o || o.sellerUid !== sellerUid) return;
    if (["requested", "accepted", "paid", "disputed"].includes(o.status))
      pending++;
    if (!["completed", "resolved_release"].includes(o.status)) return;
    const ts = Number(o.completedAt || o.resolvedAt || o.createdAt) || 0;
    if (!ts) return;
    const date = nepalDateStr(ts);
    const coins = Number(o.totalCoins || o.amount) || 0;
    if (date === today) { todayCoins += coins; todayCount++; }
    if (date.slice(0, 7) === month) { monthCoins += coins; monthCount++; }
  });
  return { todayCoins, monthCoins, todayCount, monthCount, pending };
}
// COIN_ORDER_PURE_END
// COIN_CONTROL_PURE_END
let coinControl = normalizeCoinControl(null);
let coinControlLoaded = false;
let coinControlRef = null;
let coinControlAudit = [];
function applyCoinControl(raw) {
  coinControl = normalizeCoinControl(raw);
  coinControlLoaded = true;
  if (typeof renderCoinControl === "function") renderCoinControl();
  if (typeof renderVip === "function" &&
      document.getElementById("view-vip") &&
      !document.getElementById("view-vip").classList.contains("hidden"))
    renderVip();
  if (typeof renderLuckyDraw === "function" &&
      document.getElementById("view-lucky-draw") &&
      !document.getElementById("view-lucky-draw").classList.contains("hidden"))
    renderLuckyDraw();
  if (typeof renderMultiAccountWarnings === "function")
    renderMultiAccountWarnings();
  if (typeof renderCoinBusiness === "function" &&
      typeof isFounder === "function" && isFounder() &&
      document.getElementById("coin-biz-body"))
    renderCoinBusiness();
  return coinControl;
}
async function loadCoinControl() {
  try {
    const snap = await db.ref("appSettings/coinControl").once("value");
    applyCoinControl(snap.exists() ? snap.val() : null);
  } catch (e) { applyCoinControl(null); }
  if (!coinControlRef) {
    coinControlRef = db.ref("appSettings/coinControl");
    coinControlRef.on("value", snap =>
      applyCoinControl(snap.exists() ? snap.val() : null));
  }
  return coinControl;
}


/* ---------------- Multi-account device/IP guard (v20h) ----------------
   Default is WARN only: device warnings on, signup block off,
   IP check off. The browser keeps a stable random device id in
   localStorage; only hashes of that id and of coarse browser
   signals are stored. IP lookup runs only when Owner enables
   it, and only a salted hash of the public IP is stored/displayed
   (never the raw IP). Existing accounts are grandfathered:
   login is never blocked. Owner/founder is exempt and does not
   count toward limits. Client-side guard only until RTDB rules
   are hardened; clearing browser data/private mode can reset
   the device id, and shared WiFi/carrier NAT/VPN can share an IP. */
const MULTI_DEVICE_ID_KEY = "heychum_device_id_v1";
const MULTI_WARN_KEY = "heychum_multi_warn_v1";
const MULTI_PENDING_MS = 10 * 60 * 1000;
let multiSessionDeviceId = "";
let multiDeviceIdentityPromise = null;
let multiIpHashCache = { hash: "", at: 0 };
let multiRecordedKey = "";
let multiDeviceAccounts = {};
let multiIpAccounts = {};
let multiDeviceAccountsRef = null;
let multiIpAccountsRef = null;
let multiWarningsLoaded = false;

function multiRandomToken() {
  try {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    if (window.crypto && crypto.getRandomValues) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, b => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch (e) { /* fall through */ }
  return Date.now().toString(36) + Math.random().toString(36).slice(2) +
    Math.random().toString(36).slice(2);
}
async function multiHashHex(text) {
  const value = String(text || "");
  try {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      const digest = await crypto.subtle.digest("SHA-256",
        new TextEncoder().encode(value));
      return Array.from(new Uint8Array(digest),
        b => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (e) { /* fallback below */ }
  // Non-cryptographic fallback for very old/insecure contexts;
  // still avoids storing the raw device id, signals or IP.
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < value.length; i++) {
    const ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") +
    (h1 >>> 0).toString(16).padStart(8, "0") +
    multiHashFallbackTail(value);
}
function multiHashFallbackTail(value) {
  let out = "";
  for (let seed = 0; seed < 6; seed++) {
    let h = 2166136261 ^ Math.imul(seed + 1, 16777619);
    for (let i = 0; i < value.length; i++) {
      h ^= value.charCodeAt(i) + seed;
      h = Math.imul(h, 16777619);
      h ^= h >>> 13;
    }
    out += (h >>> 0).toString(16).padStart(8, "0");
  }
  return out;
}
function getLocalDeviceId() {
  if (multiSessionDeviceId) return multiSessionDeviceId;
  try {
    let id = localStorage.getItem(MULTI_DEVICE_ID_KEY);
    if (!id || id.length < 16) {
      id = multiRandomToken();
      localStorage.setItem(MULTI_DEVICE_ID_KEY, id);
    }
    multiSessionDeviceId = id;
  } catch (e) {
    // Private mode / storage blocked: stable for this session only.
    multiSessionDeviceId = multiRandomToken();
  }
  return multiSessionDeviceId;
}
function browserSignalSnapshot() {
  let timezone = "";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch (e) { /* optional signal */ }
  return {
    platform: navigator.platform || "",
    language: navigator.language || "",
    screen: (window.screen ? screen.width + "x" + screen.height : ""),
    colorDepth: window.screen ? screen.colorDepth : "",
    timezone,
    hardwareConcurrency: navigator.hardwareConcurrency || "",
    touchPoints: navigator.maxTouchPoints || 0,
    userAgent: navigator.userAgent || ""
  };
}
function getDeviceIdentity() {
  if (!multiDeviceIdentityPromise) {
    multiDeviceIdentityPromise = (async () => {
      const [deviceHash, signalHash] = await Promise.all([
        multiHashHex("heychum-device-v1:" + getLocalDeviceId()),
        multiHashHex("heychum-signals-v1:" +
          deviceSignalString(browserSignalSnapshot()))
      ]);
      return { deviceHash, signalHash };
    })();
  }
  return multiDeviceIdentityPromise;
}
async function getPublicIpHash(settings) {
  const s = normalizeCoinControl(settings || coinControl);
  if (!s.multiAccountIpCheck) return "";
  if (multiIpHashCache.hash && Date.now() - multiIpHashCache.at < 300000)
    return multiIpHashCache.hash;
  let controller = null, timer = null;
  try {
    if (window.AbortController) {
      controller = new AbortController();
      timer = setTimeout(() => controller.abort(), 3500);
    }
    const response = await fetch("https://api64.ipify.org?format=json",
      controller ? { signal: controller.signal } : undefined);
    if (!response.ok) return "";
    const data = await response.json();
    const ip = data && data.ip;
    if (!isPublicIpString(ip)) return "";
    const hash = await multiHashHex("heychum-ip-v1:" + String(ip).trim());
    multiIpHashCache = { hash, at: Date.now() };
    return hash;
  } catch (e) {
    return "";
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function prepareMultiAccountContext(settings) {
  const s = normalizeCoinControl(settings || coinControl);
  const [device, ipHash] = await Promise.all([
    getDeviceIdentity(),
    s.multiAccountIpCheck ? getPublicIpHash(s) : Promise.resolve("")
  ]);
  return { ...device, ipHash, settings: s };
}
const multiIndexPath = (kind, hash) =>
  (kind === "ip" ? "ipAccounts/" : "deviceAccounts/") + hash;
function multiAccountMessage(decision, blocked) {
  const where = decision.kind === "ip"
    ? "this internet connection (IP)" : "this device";
  const shared = decision.kind === "ip"
    ? " Shared home/shop WiFi can affect other people." : "";
  if (blocked)
    return "👥 This " + (decision.kind === "ip" ? "internet connection" :
      "device") + " already has " + decision.countBefore +
      " HeyChum account(s). Owner limit is " + decision.maxAccounts +
      ". Please sign in with the existing account or contact Owner." +
      shared;
  return "👥 Multi-account warning: " + decision.countAfter +
    " HeyChum accounts are linked to " + where + " (Owner limit " +
    decision.maxAccounts + "). Owner can see this warning." + shared;
}
async function claimMultiAccountSlot(kind, hash, context) {
  const cfg = multiAccountSettingsFor(kind, context.settings);
  const token = "pending_" + multiRandomToken().replace(/[^a-zA-Z0-9_-]/g, "");
  let decision = null;
  const result = await db.ref(multiIndexPath(kind, hash))
    .transaction(current => {
      const index = current && typeof current === "object"
        ? { ...current } : {};
      const stats = multiAccountIndexStats(index, token, Date.now());
      stats.expiredKeys.forEach(key => { delete index[key]; });
      decision = multiAccountDecision({ kind, action: "signup",
        existingCount: stats.linkedCount,
        pendingCount: stats.pendingCount,
        alreadyLinked: false, isOwner: false,
        warnEnabled: cfg.warnEnabled, blockEnabled: cfg.blockEnabled,
        maxAccounts: cfg.maxAccounts });
      if (decision.block) return; // abort: no slot reserved
      index[token] = { pending: true, createdAt: Date.now(),
        expiresAt: Date.now() + MULTI_PENDING_MS,
        signalHash: context.signalHash || "" };
      return index;
    });
  return { kind, hash, token, decision,
    ok: !!(result && result.committed && decision && !decision.block) };
}
async function releaseMultiAccountClaim(claim) {
  if (!claim || !claim.hash || !claim.token) return;
  await db.ref(multiIndexPath(claim.kind, claim.hash) + "/" + claim.token)
    .remove().catch(() => {});
}
async function alertOwnerMultiAccount(decision, uid, username) {
  if (!decision || !decision.alert || !uid ||
      (me && me.role === "founder")) return;
  const key = nepalDateStr(Date.now()) + "_" + decision.kind + "_" +
    uid + "_" + decision.countAfter;
  let created = false;
  try {
    const result = await db.ref("ownerOnly/multiAccountAlerts/" + key)
      .transaction(current => {
        if (current) return current;
        created = true;
        return { kind: decision.kind, uid, username: username || "",
          countAfter: decision.countAfter,
          maxAccounts: decision.maxAccounts,
          blocked: !!decision.block, ts: Date.now() };
      });
    if (result.committed && created)
      await notifyOwner("👥", "Multi-account warning",
        "@" + (username || uid) + " · " + decision.countAfter +
        " accounts on same " +
        (decision.kind === "ip" ? "IP (hashed)" : "device") +
        " · limit " + decision.maxAccounts,
        "multi_account_warning");
  } catch (e) { /* warning record is best-effort */ }
}
function warnMultiAccountUser(decision, uid) {
  if (!decision || !decision.warn) return;
  const key = nepalDateStr(Date.now()) + "|" + decision.kind + "|" +
    uid + "|" + decision.countAfter;
  try {
    if (localStorage.getItem(MULTI_WARN_KEY) === key) return;
    localStorage.setItem(MULTI_WARN_KEY, key);
  } catch (e) { /* still show once this session */ }
  toast(multiAccountMessage(decision, false), 6500);
}
async function finalizeMultiAccountClaims(claims, context, uid, profile) {
  const updates = {};
  const at = Date.now();
  claims.filter(Boolean).forEach(claim => {
    const entry = { username: profile.username || "",
      role: profile.role || "", firstSeen: at, lastSeen: at,
      grandfathered: false, signalHash: context.signalHash || "" };
    updates[multiIndexPath(claim.kind, claim.hash) + "/" + uid] = entry;
    updates[multiIndexPath(claim.kind, claim.hash) + "/" + claim.token] =
      null;
  });
  updates["users/" + uid + "/devices/" + context.deviceHash] = {
    firstSeen: at, lastSeen: at, signalHash: context.signalHash || "",
    grandfathered: false
  };
  if (context.ipHash)
    updates["users/" + uid + "/ipHashes/" + context.ipHash] = {
      firstSeen: at, lastSeen: at, grandfathered: false
    };
  await db.ref().update(updates);
  multiRecordedKey = uid + "|" + context.deviceHash + "|" +
    (context.ipHash || "");
  for (const claim of claims.filter(Boolean)) {
    warnMultiAccountUser(claim.decision, uid);
    await alertOwnerMultiAccount(claim.decision, uid, profile.username);
  }
}
async function prepareSignupMultiAccount() {
  const settings = await loadCoinControl().catch(() => coinControl);
  const context = await prepareMultiAccountContext(settings);
  const claims = [];
  try {
    const deviceClaim = await claimMultiAccountSlot("device",
      context.deviceHash, context);
    claims.push(deviceClaim);
    if (!deviceClaim.ok)
      return { ok: false, context, claims,
        message: multiAccountMessage(deviceClaim.decision, true) };
    if (settings.multiAccountIpCheck) {
      if (!context.ipHash) {
        if (settings.multiAccountBlockIpSignup) {
          await releaseMultiAccountClaim(deviceClaim);
          return { ok: false, context, claims: [],
            message: "👥 IP check could not verify this connection. " +
              "Please check your internet and try again, or contact Owner." };
        }
      } else {
        const ipClaim = await claimMultiAccountSlot("ip",
          context.ipHash, context);
        claims.push(ipClaim);
        if (!ipClaim.ok) {
          await releaseMultiAccountClaim(deviceClaim);
          return { ok: false, context, claims: [ipClaim],
            message: multiAccountMessage(ipClaim.decision, true) };
        }
      }
    }
    return { ok: true, context, claims };
  } catch (e) {
    await Promise.all(claims.map(releaseMultiAccountClaim));
    const strict = settings.multiAccountBlockDeviceSignup ||
      (settings.multiAccountIpCheck &&
        settings.multiAccountBlockIpSignup);
    return { ok: !strict, context, claims: [],
      message: strict
        ? "👥 Multi-account check could not verify this device/IP. " +
          "Please try again or contact Owner."
        : "" };
  }
}
async function recordMultiAccountKind(kind, hash, context, uid, profile) {
  const cfg = multiAccountSettingsFor(kind, context.settings);
  let decision = null;
  await db.ref(multiIndexPath(kind, hash)).transaction(current => {
    const index = current && typeof current === "object"
      ? { ...current } : {};
    const stats = multiAccountIndexStats(index, uid, Date.now());
    stats.expiredKeys.forEach(key => { delete index[key]; });
    decision = multiAccountDecision({ kind, action: "login",
      existingCount: stats.linkedCount,
      pendingCount: stats.pendingCount,
      alreadyLinked: stats.alreadyLinked,
      isOwner: profile.role === "founder",
      warnEnabled: cfg.warnEnabled, blockEnabled: cfg.blockEnabled,
      maxAccounts: cfg.maxAccounts });
    const old = index[uid] && typeof index[uid] === "object"
      ? index[uid] : {};
    index[uid] = { username: profile.username || old.username || "",
      role: profile.role || "",
      firstSeen: Number(old.firstSeen) || Date.now(),
      lastSeen: Date.now(),
      grandfathered: old.grandfathered != null
        ? !!old.grandfathered : true,
      signalHash: context.signalHash || old.signalHash || "" };
    return index;
  });
  const userPath = kind === "ip"
    ? "users/" + uid + "/ipHashes/" + hash
    : "users/" + uid + "/devices/" + hash;
  await db.ref(userPath).transaction(current => {
    const old = current && typeof current === "object" ? current : {};
    return { ...old, firstSeen: Number(old.firstSeen) || Date.now(),
      lastSeen: Date.now(), signalHash: context.signalHash || "",
      grandfathered: old.grandfathered != null
        ? !!old.grandfathered : true };
  }).catch(() => {});
  return decision;
}
async function recordMultiAccountAccess(profile) {
  if (!myUid || !profile) return [];
  const settings = await loadCoinControl().catch(() => coinControl);
  const context = await prepareMultiAccountContext(settings);
  const key = myUid + "|" + context.deviceHash + "|" +
    (context.ipHash || "") + "|" + settings.maxAccountsPerDevice +
    "|" + settings.maxAccountsPerIp + "|" +
    settings.multiAccountIpCheck;
  if (multiRecordedKey === key) return [];
  multiRecordedKey = key;
  const decisions = [];
  try {
    decisions.push(await recordMultiAccountKind("device",
      context.deviceHash, context, myUid, profile));
    if (settings.multiAccountIpCheck && context.ipHash)
      decisions.push(await recordMultiAccountKind("ip",
        context.ipHash, context, myUid, profile));
  } catch (e) {
    multiRecordedKey = "";
    return decisions;
  }
  for (const decision of decisions.filter(Boolean)) {
    warnMultiAccountUser(decision, myUid);
    await alertOwnerMultiAccount(decision, myUid, profile.username);
  }
  return decisions;
}
function renderMultiAccountWarnings() {
  const section = $("multi-account");
  if (!section) return;
  if (!isFounder()) { section.classList.add("hidden"); return; }
  section.classList.remove("hidden");
  const deviceGroups = multiAccountGroups(multiDeviceAccounts,
    adminUsers, coinControl.maxAccountsPerDevice, Date.now());
  const ipGroups = multiAccountGroups(multiIpAccounts, adminUsers,
    coinControl.maxAccountsPerIp, Date.now());
  const monitoredDevices = Object.keys(multiDeviceAccounts || {}).length;
  const monitoredIps = Object.keys(multiIpAccounts || {}).length;
  const summary = $("multi-account-summary");
  if (summary) summary.innerHTML =
    `<div class="coin-biz-grid">` +
    `<div class="coin-biz-card coin-biz-card-static"><span>📱 Device warnings</span><b>${deviceGroups.length}</b><small>${monitoredDevices} device hash(es) seen · limit ${coinControl.maxAccountsPerDevice} · ${coinControl.multiAccountBlockDeviceSignup ? "signup block ON" : "warn only"}</small></div>` +
    `<div class="coin-biz-card coin-biz-card-static"><span>🌐 IP warnings</span><b>${ipGroups.length}</b><small>${monitoredIps} IP hash(es) seen · limit ${coinControl.maxAccountsPerIp} · ${coinControl.multiAccountIpCheck ? (coinControl.multiAccountBlockIpSignup ? "signup block ON" : "warn only") : "IP check off (default)"}</small></div>` +
    `</div>`;
  const groupHTML = (group, kind) =>
    `<div class="multi-account-group">` +
    `<div class="multi-account-head"><b>${kind === "ip" ? "🌐 IP" : "📱 Device"} · ${esc(group.shortHash)}…</b>` +
    `<span>${group.count} accounts · limit ${group.limit}` +
    `${group.lastSeen ? " · " + esc(coinBizNepalTime(group.lastSeen)) : ""}</span></div>` +
    `<div class="multi-account-accounts">` +
    group.accounts.map(account =>
      `<button type="button" class="multi-account-user" ` +
      `data-multi-user="${esc(account.uid)}">👤 @${esc(account.username)}` +
      `${account.role ? " · " + esc(account.role) : ""}` +
      `${account.grandfathered ? " · existing" : ""}</button>`).join("") +
    `</div></div>`;
  const list = $("multi-account-list");
  if (!list) return;
  const groups = [
    ...deviceGroups.map(g => groupHTML(g, "device")),
    ...ipGroups.map(g => groupHTML(g, "ip"))
  ];
  list.innerHTML = groups.length ? groups.join("")
    : `<p class="empty-note">${multiWarningsLoaded
        ? "No multi-account warnings over the Owner limit. 🎉"
        : "Loading multi-account warnings…"}</p>`;
  list.querySelectorAll("[data-multi-user]").forEach(btn =>
    btn.addEventListener("click", () => {
      const uid = btn.dataset.multiUser;
      if (!adminUsers[uid]) return toast("User profile not loaded yet.");
      adminSelectedUid = uid;
      renderAdminUsers();
      renderAdminSelected();
      const selected = $("admin-selected");
      if (selected) selected.scrollIntoView({ behavior: "smooth",
        block: "start" });
    }));
}
function ensureMultiAccountWarningsLive() {
  if (!isFounder()) return;
  if (!multiDeviceAccountsRef) {
    multiDeviceAccountsRef = db.ref("deviceAccounts");
    multiDeviceAccountsRef.on("value", snap => {
      if (!isFounder()) return;
      multiDeviceAccounts = snap.exists() &&
        typeof snap.val() === "object" ? snap.val() : {};
      multiWarningsLoaded = true;
      renderMultiAccountWarnings();
    });
  }
  if (!multiIpAccountsRef) {
    multiIpAccountsRef = db.ref("ipAccounts");
    multiIpAccountsRef.on("value", snap => {
      if (!isFounder()) return;
      multiIpAccounts = snap.exists() &&
        typeof snap.val() === "object" ? snap.val() : {};
      multiWarningsLoaded = true;
      renderMultiAccountWarnings();
    });
  }
  renderMultiAccountWarnings();
}


/* ---------------- State ---------------- */
let me = null;            // my profile object (users/{uid})
let myUid = null;
let currentRoom = null;
let currentPM = null;     // {uid, username, avatar, color, level}
/* Multi-tab chat (v20s): several rooms + PMs stay open at once.
   Each tab owns its listeners, presence, cached messages and
   unread count; only the active tab renders into the single
   room/PM view. Navigating away keeps every tab alive. */
const MAX_CHAT_TABS = 10;
let chatTabs = [];        // tab objects, in open order
let activeChatTabKey = null;
const chatTabKeyOf = (kind, id) => kind + ":" + id;
const findChatTab = (key) => chatTabs.find(t => t.key === key) || null;
const activeChatTab = () => findChatTab(activeChatTabKey);
const chatTabCanOpen = (existing, count) =>
  !!existing || count < MAX_CHAT_TABS;
let modalUser = null;     // user shown on user-profile page {uid, ...profile}
let profileReturn = { view: "feed", roomId: null, pmUid: null };
let profileLoadToken = 0;
let giftTarget = null;    // {uid, username} or null = room gift picker chooses
let giftPreselect = null;  // gift chosen in Store, awaiting receiver pick
let giftBusy = false;
let premiumSeen = {};      // premium message keys already animated
let premiumOverlayTimer = null;
let pmOpenedAt = 0;
let commentsPostId = null;
let allUsers = {};        // uid -> profile (for peoples/leaderboard)
let listeners = [];       // {ref, event} to detach on view change
let roomCounts = {};      // roomId -> online count
let botGame = null;       // rooms/{roomId}/botgame snapshot for current room
let botGameRoomId = null;
let botTickTimer = null;
let botBusy = false;
let botProcessBusy = false;
let botTransitionBusy = false;
let botFinishedToastId = "";
let adminUsers = {};      // uid -> profile, Owner/Staff edit panels
let adminSelectedUid = null;
let adminEditMode = "owner"; // "owner" full panel | "staff" edit only
let adminBusy = false;
let bannedHandling = false;
let myProfileRef = null;
let customRooms = {};       // roomId -> customRooms/{roomId} meta
let customRoomsLoaded = false;
let favRooms = {};          // roomId -> true (users/{uid}/favRooms)
let favRoomsRef = null;     // live favorites listener
let watchedRoomCounts = {}; // roomId -> true (presence count listener attached)
let lastRoomUsers = {};     // uid -> presence entry in current room
let currentRoomTopic = "";
let currentRoomWelcome = "";
let currentRoomAnnouncement = "";
let currentRoomLocked = false;
let currentRoomSilenced = false;
let currentMutedUntil = 0;
let roomEnteredAt = 0;
let openingRoom = false;
let pickedRoomEmoji = "💬";
let createRoomBusy = false;
let coinHistoryEntries = [];
let coinHistoryFilter = "all";
let coinHistoryReturnView = "feed";
let coinHistoryLoadError = "";
let coinHistoryCategory = "all";
let walletReturnView = "menu"; // buy-coins / store Back target
let leaderboardReturnView = "menu"; // leaderboard Back target
let pmFriendRequestSentUid = null;
let staffUsers = {};       // uid -> profile, loaded in staff panel
let staffBusy = false;
let merchantBusy = false;
let adminPanelUsers = {};  // uid -> profile, loaded in admin panel
let adminPanelBusy = false;
let ownerReports = [];     // open user problems (owner panel)
let staffReports = [];     // open user problems (staff panel)
let helpBusy = false;
let becomeMerchantBusy = false;
let adminMerchantApplications = []; // pending role applications (owner panel)
let merchantRoleApplications = []; // pending role applications (mentor/HMT panel)
let myNotifications = [];  // latest notifications, newest first
let notificationsRef = null; // live badge/list listener (survives view changes)
let pmNotifyAt = {};       // recipient uid -> last PM-notification ts (throttle)
let currentViewName = "feed"; // last view shown (for refresh restore)
let restoringView = false;    // true while enterApp restores saved view
let loggingOut = false;       // true from logout tap: never re-save view state
let userNavSeq = 0;           // bumped on manual menu/home tap; restore must not override it
let authResolved = false;     // first onAuthStateChanged callback seen
let verifyUser = null;        // auth user waiting on email verification
let verifyResendTimer = null; // resend cooldown interval
let verifyResendUntil = 0;    // resend cooldown end timestamp
let sentFriendRequests = {};  // uid -> true, requests I sent this session
let incomingFriendRequests = {}; // uid -> request, live from renderFriends
let friendSearchToken = 0;    // guards async friend-search renders
let expirySweepTimer = null;  // hourly 24h application expiry sweep
let expirySweepRunning = false;

/* ---------------- Helpers ---------------- */
const $ = (id) => document.getElementById(id);
const now = () => Date.now();
const todayStr = () => new Date().toISOString().slice(0, 10);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const levelFromXP = (xp) => Math.floor(Math.sqrt((xp || 0) / 100)) + 1;
const xpForLevel = (lvl) => 100 * (lvl - 1) * (lvl - 1);
const xpProgress = (xp) => {
  const lvl = levelFromXP(xp), cur = xpForLevel(lvl), next = xpForLevel(lvl + 1);
  return Math.min(100, Math.round(((xp - cur) / (next - cur)) * 100));
};
const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const fmtDate = (ts) => new Date(ts).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
const pmKey = (a, b) => [a, b].sort().join("__");

let toastTimer = null;
function toast(msg, ms) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), ms || 2600);
}
const loading = (on) => $("loading").classList.toggle("hidden", !on);
/* v19x preferences (this device) + presence status.
   presenceStatus lives on the profile: online/busy/away/offline
   (offline = appear offline; real presence still tracked). */
const PREFS_KEY = "heychum_prefs_v1";
function loadPrefs() {
  const d = { notifications: true, sound: true, theme: "dark",
    footprints: true, chatStyle: "comfortable", chatFont: "medium",
    chatBg: "navy", gameDisplay: "full" };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return { ...d, ...(raw && typeof raw === "object" ? raw : {}) };
  } catch (e) { return d; }
}
let hcPrefs = loadPrefs();
function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(hcPrefs)); }
  catch (e) { /* private mode: pref lasts this session only */ }
}
function applyTheme() {
  document.documentElement.dataset.theme =
    hcPrefs.theme === "light" ? "light" : "dark";
}
const CHAT_STYLES = ["comfortable", "compact"];
const CHAT_FONTS = ["small", "medium", "large"];
const CHAT_BGS = ["navy", "himalaya", "rose", "forest", "midnight"];
function applyChatAppearance() {
  if (!CHAT_STYLES.includes(hcPrefs.chatStyle))
    hcPrefs.chatStyle = "comfortable";
  if (!CHAT_FONTS.includes(hcPrefs.chatFont)) hcPrefs.chatFont = "medium";
  if (!CHAT_BGS.includes(hcPrefs.chatBg)) hcPrefs.chatBg = "navy";
  if (!["full", "mini"].includes(hcPrefs.gameDisplay))
    hcPrefs.gameDisplay = "full";
  document.body.dataset.chatStyle = hcPrefs.chatStyle;
  document.body.dataset.chatFont = hcPrefs.chatFont;
  document.body.dataset.chatBg = hcPrefs.chatBg;
  const gm = document.getElementById("games-modal");
  if (gm) gm.classList.toggle("game-mini", hcPrefs.gameDisplay === "mini");
}
const PRESENCE_STATUSES = ["online", "busy", "away", "offline"];
function presenceOf(u) {
  if (!u || !u.online) return "offline";
  return PRESENCE_STATUSES.includes(u.presenceStatus)
    ? u.presenceStatus : "online";
}
function presenceLabel(u) {
  return { online: "🟢 online", busy: "🔴 busy",
    away: "🟡 away", offline: "⚪ offline" }[presenceOf(u)];
}
async function setPresenceStatus(status) {
  if (!PRESENCE_STATUSES.includes(status) || !me || !myUid) return;
  me.presenceStatus = status;
  renderMenuUser();
  renderSettings();
  try {
    await db.ref("users/" + myUid).update({ presenceStatus: status });
    toast("Status: " + presenceLabel({ online: true, presenceStatus: status }));
  } catch (e) { toast("Could not save status. Try again."); }
}
function renderStatusPills() {
  const cur = me && PRESENCE_STATUSES.includes(me.presenceStatus)
    ? me.presenceStatus : "online";
  document.querySelectorAll("[data-status-set]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.statusSet === cur));
}
// Two-tap inline confirm: window.confirm is unreliable in some
// iOS in-app browsers (tap appears to do nothing). First tap arms
// the button, second tap within 4s runs the action.
function twoTapConfirm(btn, label) {
  if (!btn) return true;
  if (btn.dataset.confirmArmed === "1") {
    clearTimeout(btn._confirmTimer);
    btn.dataset.confirmArmed = "";
    btn.classList.remove("confirm-armed");
    if (btn.dataset.originalLabel) btn.innerHTML = btn.dataset.originalLabel;
    return true;
  }
  btn.dataset.originalLabel = btn.innerHTML;
  btn.dataset.confirmArmed = "1";
  btn.classList.add("confirm-armed");
  btn.textContent = label || "⚠️ Tap again to confirm";
  toast("Tap the button again to confirm");
  btn._confirmTimer = setTimeout(() => {
    btn.dataset.confirmArmed = "";
    btn.classList.remove("confirm-armed");
    if (btn.dataset.originalLabel) btn.innerHTML = btn.dataset.originalLabel;
  }, 8000);
  return false;
}

function listen(ref, event, cb) {
  ref.on(event, cb);
  listeners.push({ ref, event });
}
function detachAll() {
  listeners.forEach(l => l.ref.off(l.event));
  listeners = [];
}
/* Profile photos: compressed JPEG data URLs stored in
   users/{uid}/avatarPhoto + coverPhoto (no Firebase Storage).
   Only strict data:image base64 is ever rendered. */
const validPhoto = (p) => typeof p === "string" && p.length < 400000 &&
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : "";
function avatarPhotoOf(user) {
  if (!user) return "";
  const own = validPhoto(user.avatarPhoto);
  if (own) return own;
  // Posts/messages store only the emoji; look the photo up live.
  if (user.uid && user.uid === myUid && me)
    return validPhoto(me.avatarPhoto);
  const live = user.uid && allUsers[user.uid];
  return live ? validPhoto(live.avatarPhoto) : "";
}
/* Equipped avatar frame (Store): users/{uid}/equippedFrame.
   Message/presence snapshots may not carry it, so fall back to
   the live profile (me / allUsers) like avatar photos do. */
function equippedFrameOf(user) {
  if (!user) return null;
  let id = user.equippedFrame;
  let owner = user;
  if (user.uid && user.uid === myUid && me) {
    if (!id) id = me.equippedFrame;
    owner = me;
  } else if (user.uid && allUsers[user.uid]) {
    if (!id) id = allUsers[user.uid].equippedFrame;
    owner = allUsers[user.uid];
  }
  if (!id) return null;
  const frame = frameById(id);
  if (!frame) return null;
  // An expired seasonal frame no longer shows anywhere.
  const own = frameOwnership(frame, owner);
  if (frame.vipTier && (!own || own.expired)) return null;
  if (own && own.expired) return null;
  return frame;
}
/* Unique HeyChum frame art (v19z8; ONLY King Crown + Royal Wings
   flaming in v19z9, other frames keep their v19z8 design): every default
   frame gets its OWN animated SVG decoration around the avatar
   (rays, moon, Himalaya peaks, flames, wings…) instead of a plain
   gradient ring, so frames read as HeyChum designs, not copies of
   another app. Keyed by frame id — ids, names, prices, seasonal
   and ownership logic are untouched. Custom Owner/Staff frames
   have no art key and keep the gradient ring + effect rendering.
   The SVG box is 132% of the avatar (see .frame-deco), so the
   avatar circle sits at centre 50,50 with radius ~38 in a
   100x100 viewBox and decorations live in the 38–50 band. */
const FRAME_ART = {
  "frame-heychum-official": "official",
  "frame-gold": "rays",
  "frame-silver-halo": "moon",
  "frame-sapphire": "himalaya",
  "frame-ruby": "ruby",
  "frame-neon-cyan": "neonsky",
  "frame-pink": "rose",
  "frame-starlight": "stardust",
  "frame-sparkle-gold": "flames",
  "frame-diamond": "galaxy",
  "frame-frost": "frost",
  "frame-kingmaker": "crown",
  "frame-royal": "wings",
  "frame-christmas-wreath": "wreath",
  "frame-vip-silver": "vipsilver",
  "frame-vip-gold": "vipgold",
  "frame-vip-diamond": "vipdiamond"
};
const frameArtOf = (frame) => (frame && FRAME_ART[frame.id]) || "";
const fdP = (r, a) => {
  const t = a * Math.PI / 180;
  return [+(50 + r * Math.cos(t)).toFixed(1),
    +(50 + r * Math.sin(t)).toFixed(1)];
};
const fdPts = (arr) => arr.map(p => p.join(",")).join(" ");
function fdAround(n, fn, off) {
  let s = "";
  for (let i = 0; i < n; i++) s += fn((off == null ? -90 : off) + i * 360 / n, i);
  return s;
}
const fdStar = (cx, cy, s, fill, delay) =>
  `<path class="fd-twinkle" style="animation-delay:${delay || 0}s" fill="${fill}" d="M${cx} ${cy - s} Q${cx + s * .18} ${cy - s * .18} ${cx + s} ${cy} Q${cx + s * .18} ${cy + s * .18} ${cx} ${cy + s} Q${cx - s * .18} ${cy + s * .18} ${cx - s} ${cy} Q${cx - s * .18} ${cy - s * .18} ${cx} ${cy - s}Z"/>`;
const fdGem = (cx, cy, s, fill) =>
  `<polygon points="${cx},${cy - s} ${cx + s * .72},${cy} ${cx},${cy + s} ${cx - s * .72},${cy}" fill="${fill}" stroke="rgba(255,255,255,.55)" stroke-width="1"/>`;
const fdHeart = (cx, cy, s, fill, cls) =>
  `<g class="${cls || ""}"><path transform="translate(${cx - s} ${cy - s}) scale(${2 * s / 24})" fill="${fill}" stroke="rgba(0,0,0,.25)" stroke-width="1.4" d="M12 21s-8.2-5.6-10.1-10.2C.4 7.2 2.9 3.6 6.4 3.6c2 0 4 1.2 5.6 3.1 1.6-1.9 3.6-3.1 5.6-3.1 3.5 0 6 3.6 4.5 7.2C20.2 15.4 12 21 12 21Z"/></g>`;
const fdCrown = (cx, cy, k) =>
  `<g transform="translate(${cx} ${cy}) scale(${k})">
    <polygon points="-18,9 -14,-8 -6,2 0,-11 6,2 14,-8 18,9" fill="#fbbf24" stroke="#92400e" stroke-width="1.6" stroke-linejoin="round"/>
    <rect x="-18" y="9" width="36" height="6" rx="2.5" fill="#f59e0b" stroke="#92400e" stroke-width="1.4"/>
    <circle cx="-14" cy="-10" r="3" fill="#ffd54d"/><circle cx="0" cy="-13" r="3.4" fill="#ffd54d"/><circle cx="14" cy="-10" r="3" fill="#ffd54d"/>
    <circle cx="-9" cy="12" r="2.4" fill="#dc2626"/><circle cx="0" cy="12" r="2.7" fill="#2563eb"/><circle cx="9" cy="12" r="2.4" fill="#059669"/>
  </g>`;

/* Flaming royal art helpers (v19z9): purple/red flame ring, dark
   feather wings, gold chain + trident — original HeyChum SVG. */
const fdFlameRing = (n, r, cols) => {
  const flame = "M0 -11 C4.6 -5 6.4 -1 5 3.6 C3.8 8 -3.8 8 -5 3.6 C-6.4 -1 -4.6 -5 0 -11Z";
  return fdAround(n, (a, i) => { const pt = fdP(r, a);
    return `<g transform="translate(${pt[0]} ${pt[1]}) rotate(${a + 90})"><g class="fd-flicker" style="animation-delay:${-i * .14}s">` +
      `<path d="${flame}" fill="${cols[i % cols.length]}" opacity=".95"/>` +
      `<path d="${flame}" transform="scale(.52)" fill="#fde68a"/></g></g>`; });
};
const fdDarkWing = (side) => {
  // Layered dark feathers fanning out, purple/red tips, gold edge.
  const rows = [
    { y: 30, len: 34, ang: -38, fill: "#1e1033" },
    { y: 40, len: 38, ang: -18, fill: "#2a1450" },
    { y: 50, len: 39, ang: 2,   fill: "#1a0b2e" },
    { y: 60, len: 35, ang: 22,  fill: "#33135c" },
    { y: 69, len: 28, ang: 42,  fill: "#20093d" }
  ];
  const bx = side < 0 ? 30 : 70;
  const feathers = rows.map((r, i) => {
    const a = side < 0 ? 180 - r.ang : r.ang;
    const L = r.len;
    const d = `M0 0 C${L * .35} ${-7 - i} ${L * .8} ${-6} ${L} 0 C${L * .78} ${5.5} ${L * .35} ${6.5} 0 0Z`;
    const tip = `M${L * .72} ${-3.4} C${L * .88} ${-2.4} ${L * .96} ${-1} ${L} 0 C${L * .94} ${2.2} ${L * .84} ${3.6} ${L * .72} ${3.8} C${L * .8} ${1.4} ${L * .8} ${-1.2} ${L * .72} ${-3.4}Z`;
    return `<g transform="translate(${bx} ${r.y}) rotate(${a})">` +
      `<path d="${d}" fill="${r.fill}" stroke="#7c3aed" stroke-width="1.1" stroke-linejoin="round"/>` +
      `<path d="${tip}" fill="${i % 2 ? "#dc2626" : "#a855f7"}" opacity=".9"/>` +
      `<path d="M3 0 L${L * .92} 0" stroke="rgba(250,204,21,.55)" stroke-width="1"/></g>`;
  }).join("");
  return `<g class="${side < 0 ? "fd-flap-l" : "fd-flap-r"}">${feathers}` +
    `<ellipse cx="${bx}" cy="50" rx="4.2" ry="13" fill="#241040" stroke="#f59e0b" stroke-width="1.1"/></g>`;
};
const fdChain = () => {
  let s = "";
  for (let i = 0; i <= 10; i++) {
    const a = 28 + i * 12.4, pt = fdP(45.5, a);
    s += `<ellipse cx="${pt[0]}" cy="${pt[1]}" rx="3.6" ry="2.3" fill="none" stroke="#fbbf24" stroke-width="1.7" transform="rotate(${a + 90} ${pt[0]} ${pt[1]})"/>`;
  }
  return s;
};
const fdTrident = (x, y, rot) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round" fill="none">` +
  `<line x1="0" y1="-2" x2="0" y2="22"/><path d="M-7 -12 L-7 -3 Q-7 2 0 2 Q7 2 7 -3 L7 -12"/>` +
  `<path d="M0 -16 L0 2"/><polygon points="-7,-17 -4.6,-11 -9.4,-11" fill="#fbbf24" stroke="none"/>` +
  `<polygon points="0,-21 2.6,-14 -2.6,-14" fill="#fde68a" stroke="none"/>` +
  `<polygon points="7,-17 9.4,-11 4.6,-11" fill="#fbbf24" stroke="none"/></g>`;
const fdBigCrown = (cx, cy, k) =>
  `<g transform="translate(${cx} ${cy}) scale(${k})">` +
  `<path d="M-20 10 L-23 -12 L-11 -2 L-6 -18 L0 -4 L6 -18 L11 -2 L23 -12 L20 10Z" fill="#fbbf24" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round"/>` +
  `<path d="M-20 10 L-23 -12 L-11 -2 L-6 -18 L0 -4 L6 -18 L11 -2 L23 -12 L20 10Z" fill="url(#fdGoldSheen)" opacity=".35"/>` +
  `<rect x="-20" y="10" width="40" height="7" rx="3" fill="#d97706" stroke="#92400e" stroke-width="1.5"/>` +
  `<circle cx="-23" cy="-14" r="3.2" fill="#fde68a"/><circle cx="-6" cy="-20" r="3.4" fill="#fde68a"/>` +
  `<circle cx="6" cy="-20" r="3.4" fill="#fde68a"/><circle cx="23" cy="-14" r="3.2" fill="#fde68a"/>` +
  `<polygon points="0,-9 4.4,-3 0,3.4 -4.4,-3" fill="#dc2626" stroke="#fecaca"/>` +
  `<circle cx="-12" cy="13.5" r="2.7" fill="#dc2626"/><circle cx="0" cy="13.5" r="3" fill="#a855f7"/><circle cx="12" cy="13.5" r="2.7" fill="#dc2626"/></g>`;

function frameDecoSVG(art) {
  if (!art) return "";
  let body = "";
  if (art === "rays") {
    // Chum Gold: rotating sun rays + coin dots
    body = `<g class="fd-spin">${fdAround(12, (a, i) =>
      `<polygon points="${fdPts([fdP(38.5, a - 6.5), fdP(50, a), fdP(38.5, a + 6.5)])}" fill="${i % 2 ? "#f59e0b" : "#ffd54d"}" stroke="#b45309" stroke-width=".8"/>`)}</g>` +
      fdAround(12, (a) => { const p = fdP(44.5, a);
        return `<circle cx="${p[0]}" cy="${p[1]}" r="2" fill="#fff3b0"/>`; }, -75);
  } else if (art === "moon") {
    // Moon Silver: crescent moon, stars, dotted orbit
    body = `<circle class="fd-spin-rev" cx="50" cy="50" r="44" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round" stroke-dasharray="0.1 9.5"/>` +
      `<g class="fd-float"><path fill-rule="evenodd" d="M53.5 23 a14.5 14.5 0 1 0 29 0 a14.5 14.5 0 1 0 -29 0 M64 19.5 a11.5 11.5 0 1 0 23 0 a11.5 11.5 0 1 0 -23 0" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.4"/></g>` +
      fdStar(16, 19, 7, "#f8fafc") + fdStar(8, 47, 5, "#cbd5e1", -.7) +
      fdStar(24, 83, 6, "#f8fafc", -1.2) + fdGem(77, 79, 6, "#94a3b8") +
      fdGem(50, 93.5, 5, "#e2e8f0");
  } else if (art === "himalaya") {
    // Himalaya Blue: snow peaks in front, prayer flags on top
    const flagCols = ["#2563eb", "#f8fafc", "#dc2626", "#16a34a", "#facc15"];
    body = `<path d="M${fdP(45, -155).join(" ")} A45 45 0 0 1 ${fdP(45, -25).join(" ")}" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="1.4"/>` +
      `<g class="fd-float">${[-140, -115, -90, -65, -40].map((a, i) => {
        const p = fdP(45, a);
        return `<rect x="-4.8" y="-3.6" width="9.6" height="7.2" rx="1.2" fill="${flagCols[i]}" stroke="rgba(0,0,0,.3)" transform="translate(${p[0]} ${p[1]}) rotate(${a + 90})"/>`;
      }).join("")}</g>` +
      `<polygon points="10,82 27,57 43,84" fill="#1e40af" stroke="rgba(255,255,255,.4)"/>` +
      `<polygon points="57,84 73,57 90,82" fill="#1d4ed8" stroke="rgba(255,255,255,.4)"/>` +
      `<polygon points="30,88 50,59 70,88" fill="#2563eb" stroke="rgba(255,255,255,.5)"/>` +
      `<polygon points="43.5,68.5 50,59 56.5,68.5 52.5,66 50,69 47.5,66" fill="#ffffff"/>` +
      `<polygon points="22.5,64 27,57 31.5,64 28.8,62 27,64.5 25.2,62" fill="#e0f2fe"/>` +
      `<polygon points="68.5,64 73,57 77.5,64 74.8,62 73,64.5 70.2,62" fill="#e0f2fe"/>`;
  } else if (art === "ruby") {
    // Ruby Heart: pulsing heart on top, faceted ruby gems around
    body = fdAround(8, (a, i) => {
        if (i === 0) return "";
        const p = fdP(43.5, a);
        return fdGem(p[0], p[1], i % 2 ? 5 : 6.2, i % 2 ? "#fb7185" : "#e11d48");
      }) + fdHeart(50, 11, 10.5, "#f43f5e", "fd-pulse");
  } else if (art === "neonsky") {
    // Neon Sky: segmented neon arcs spinning opposite + lightning bolt
    body = `<circle class="fd-spin-fast" cx="50" cy="50" r="43.5" fill="none" stroke="#22d3ee" stroke-width="4" stroke-linecap="round" stroke-dasharray="36 16"/>` +
      `<circle class="fd-spin-rev" cx="50" cy="50" r="48" fill="none" stroke="#67e8f9" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="3 22"/>` +
      `<path class="fd-pulse" d="M54 1 L42 15 L49.5 15 L45 27 L60 11 L52 11Z" fill="#facc15" stroke="#a16207" stroke-width="1.2" stroke-linejoin="round"/>`;
  } else if (art === "rose") {
    // Neon Rose: a rose flower with leaves + pink neon arc segments
    const petals = fdAround(6, (a, i) => {
      const p = [20 + 5.4 * Math.cos(a * Math.PI / 180),
        19 + 5.4 * Math.sin(a * Math.PI / 180)];
      return `<ellipse cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" rx="6.4" ry="4.4" fill="${i % 2 ? "#f43f5e" : "#fb7185"}" stroke="#881337" stroke-width=".9" transform="rotate(${a} ${p[0].toFixed(1)} ${p[1].toFixed(1)})"/>`;
    });
    body = `<circle class="fd-spin-rev" cx="50" cy="50" r="44" fill="none" stroke="#f472b6" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="24 18"/>` +
      `<ellipse cx="7" cy="31" rx="6.5" ry="3.2" fill="#22c55e" transform="rotate(-38 7 31)"/>` +
      `<ellipse cx="33" cy="8" rx="6.5" ry="3.2" fill="#16a34a" transform="rotate(-18 33 8)"/>` +
      `<g class="fd-pulse">${petals}<circle cx="20" cy="19" r="4.6" fill="#be123c"/><circle cx="20" cy="19" r="2.2" fill="#fda4af"/></g>` +
      fdHeart(84, 66, 5.5, "#f472b6") + fdHeart(66, 88, 4.5, "#fb7185");
  } else if (art === "stardust") {
    // Star Dust: twinkling stars on a dotted orbit
    body = `<circle class="fd-spin" cx="50" cy="50" r="43" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="1 8"/>` +
      fdAround(8, (a, i) => { const p = fdP(44, a);
        return fdStar(p[0], p[1], i % 2 ? 5 : 7.5,
          ["#facc15", "#ffffff", "#a5b4fc"][i % 3], -i * .35); });
  } else if (art === "flames") {
    // Golden Spark: flickering flame tongues all around
    const flame = "M0 -10 C3.8 -4.5 5.4 -1 4.3 3.2 C3.2 7 -3.2 7 -4.3 3.2 C-5.4 -1 -3.8 -4.5 0 -10Z";
    body = fdAround(12, (a, i) => { const p = fdP(42.5, a);
      return `<g transform="translate(${p[0]} ${p[1]}) rotate(${a + 90})"><g class="fd-flicker" style="animation-delay:${-i * .18}s">` +
        `<path d="${flame}" fill="${["#dc2626", "#f97316", "#f59e0b"][i % 3]}"/>` +
        `<path d="${flame}" transform="scale(.55)" fill="#fde68a"/></g></g>`; });
  } else if (art === "galaxy") {
    // Galaxy Dream: tilted orbit ring with a ringed planet + stars
    body = `<circle cx="50" cy="50" r="42" fill="none" stroke="#7c3aed" stroke-width="2.4" stroke-dasharray="14 10" class="fd-spin-rev"/>` +
      `<g class="fd-spin-slow"><ellipse cx="50" cy="50" rx="42" ry="15.5" fill="none" stroke="#a78bfa" stroke-width="3" transform="rotate(-18 50 50)"/>` +
      `<g transform="translate(89.9 37)"><circle r="6.2" fill="#38bdf8" stroke="#1d4ed8" stroke-width="1.4"/><ellipse rx="9.5" ry="3" fill="none" stroke="#f0abfc" stroke-width="2.4" transform="rotate(-18)"/></g></g>` +
      fdStar(14, 24, 5.5, "#e9d5ff") + fdStar(84, 78, 5, "#f0abfc", -.8) +
      fdStar(20, 80, 4.5, "#93c5fd", -1.4);
  } else if (art === "frost") {
    // Frost Snow: ice crystal spikes + a snowflake on top
    body = fdAround(12, (a, i) =>
      `<polygon points="${fdPts([fdP(38, a - 5), fdP(i % 2 ? 46 : 50.5, a), fdP(38, a + 5)])}" fill="${i % 2 ? "#ffffff" : "#bae6fd"}" stroke="#38bdf8" stroke-width="1"/>`) +
      `<g class="fd-spin-slow" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round">` +
      [0, 60, 120].map(r =>
        `<line x1="50" y1="2" x2="50" y2="18" transform="rotate(${r} 50 10)"/>`).join("") +
      `</g><circle cx="50" cy="10" r="2.6" fill="#e0f2fe"/>`;
  } else if (art === "crown") {
    // King Crown v19z9: flaming gold crown, red/purple flame ring,
    // dark-gold laurel, chain + ruby drop. Original HeyChum art.
    body = fdFlameRing(16, 43, ["#7c3aed", "#dc2626", "#f97316", "#a855f7"]) +
      [18, 48, 78, 102, 132, 162].map((a) => { const pt = fdP(41, a);
        return `<ellipse cx="${pt[0]}" cy="${pt[1]}" rx="9" ry="4.2" fill="#3b1d05" stroke="#f59e0b" stroke-width="1.1" transform="rotate(${a + 58} ${pt[0]} ${pt[1]})"/>`;
      }).join("") +
      fdChain() +
      `<g class="fd-float">${fdBigCrown(50, 15, 1.12)}</g>` +
      fdGem(50, 94, 6.5, "#dc2626") +
      fdStar(9, 30, 4.5, "#fde68a") + fdStar(91, 30, 4.5, "#f0abfc", -.9);
  } else if (art === "wings") {
    // Royal Wings v19z9: big dark wings, animated purple/red flame
    // ring, gold crown, trident, gold chain, ruby. Own design.
    body = fdFlameRing(18, 42.5, ["#7c3aed", "#dc2626", "#a855f7", "#f97316"]) +
      fdDarkWing(-1) + fdDarkWing(1) +
      fdTrident(88, 26, 24) +
      fdChain() +
      `<g class="fd-float">${fdBigCrown(50, 13, 1.02)}</g>` +
      fdGem(50, 94.5, 7, "#dc2626") +
      fdStar(16, 84, 4.2, "#fde68a") + fdStar(84, 84, 4.2, "#f0abfc", -.8) +
      fdStar(50, 2.5, 3.6, "#ffffff", -.4);
  } else if (art === "official") {
    // HeyChum Official: premium gold/pink crown + star badge,
    // gold laurel, pink gems — official look, no flames.
    body = fdAround(12, (a, i) => { const p = fdP(44, a);
        return i % 2 ? fdGem(p[0], p[1], 4.6, "#ec4899")
                     : fdStar(p[0], p[1], 5, "#facc15", -i * .3); }) +
      [25, 55, 85, 95, 125, 155].map((a) => { const pt = fdP(40.5, a);
        return `<ellipse cx="${pt[0]}" cy="${pt[1]}" rx="8.6" ry="3.8" fill="#92400e" stroke="#facc15" stroke-width="1.1" transform="rotate(${a + 58} ${pt[0]} ${pt[1]})"/>`;
      }).join("") +
      `<g class="fd-float">${fdBigCrown(50, 14, 1.08)}</g>` +
      `<g class="fd-pulse"><circle cx="50" cy="92" r="9.5" fill="#ff2e7e" stroke="#facc15" stroke-width="2.6"/>` +
      fdStar(50, 92, 6, "#ffffff") + `</g>` +
      fdStar(10, 28, 4.6, "#f9a8d4") + fdStar(90, 28, 4.6, "#fde68a", -.8);
  } else if (art.startsWith("vip")) {
    // Star VIP: prayer-flag arc + gold star, tier gems. Own design.
    const flagCols = ["#2563eb", "#f8fafc", "#dc2626", "#16a34a", "#facc15"];
    const gem = art === "vipdiamond" ? "#38bdf8"
      : art === "vipgold" ? "#f59e0b" : "#cbd5e1";
    body = `<path d="M${fdP(45, -155).join(" ")} A45 45 0 0 1 ${fdP(45, -25).join(" ")}" fill="none" stroke="rgba(250,204,21,.8)" stroke-width="1.6"/>` +
      `<g class="fd-float">${[-140, -115, -90, -65, -40].map((ang, i) => {
        const p = fdP(45, ang);
        return `<rect x="-5" y="-3.8" width="10" height="7.6" rx="1.2" fill="${flagCols[i]}" stroke="rgba(0,0,0,.35)" transform="translate(${p[0]} ${p[1]}) rotate(${ang + 90})"/>`;
      }).join("")}</g>` +
      fdAround(8, (ang, i) => { const p = fdP(43.5, ang);
        return i % 2 ? fdGem(p[0], p[1], 5, gem)
          : fdStar(p[0], p[1], 5.5, "#facc15", -i * .3); }, -67.5) +
      `<g class="fd-pulse"><circle cx="50" cy="92" r="9.5" fill="#1e1b4b" stroke="#facc15" stroke-width="2.6"/>` +
      fdStar(50, 92, 6, "#fde68a") + `</g>`;
  } else if (art === "wreath") {
    // Winter Wreath: green leaves, red berries, bow at the bottom
    body = fdAround(16, (a, i) => { const p = fdP(43.5, a);
        return `<ellipse cx="${p[0]}" cy="${p[1]}" rx="7" ry="3.4" fill="${["#16a34a", "#15803d", "#22c55e"][i % 3]}" stroke="#14532d" stroke-width=".8" transform="rotate(${a + 62} ${p[0]} ${p[1]})"/>`; }) +
      fdAround(8, (a) => { const p = fdP(45, a);
        return `<circle class="fd-pulse" cx="${p[0]}" cy="${p[1]}" r="3" fill="#dc2626" stroke="#7f1d1d"/>`; }, -67.5) +
      `<g class="fd-float"><polygon points="50,90 37,82 39,96" fill="#dc2626" stroke="#7f1d1d" stroke-linejoin="round"/>` +
      `<polygon points="50,90 63,82 61,96" fill="#ef4444" stroke="#7f1d1d" stroke-linejoin="round"/>` +
      `<circle cx="50" cy="90" r="4" fill="#b91c1c" stroke="#7f1d1d"/></g>`;
  }
  return body
    ? `<svg class="frame-deco" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><defs><linearGradient id="fdGoldSheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#fde68a"/><stop offset="1" stop-color="#b45309"/></linearGradient></defs>${body}</svg>`
    : "";
}
function avatarHTML(user, cls) {
  const color = (user && user.color) || "#2a3460";
  const emoji = (user && user.avatar) || "😀";
  const photo = avatarPhotoOf(user);
  const dot = user && "online" in user
    ? `<span class="online-dot ${presenceOf(user)}"></span>` : "";
  const inner = photo
    ? `<img class="avatar-photo" src="${photo}" alt="">` : esc(emoji);
  const frame = equippedFrameOf(user);
  const art = frameArtOf(frame);
  const frameCls = frame ? " has-frame" +
    (frame.effect ? " frame-effect-" + frame.effect : "") +
    (art ? " frame-art-" + art : "") : "";
  const frameStyle = frame
    ? `;--frame-gradient:${frameGradientCSS(frame)}` : "";
  return `<div class="avatar ${cls || ""}${frameCls}" style="background:${esc(color)}44${frameStyle}">${inner}${frameDecoSVG(art)}${dot}</div>`;
}
function setAvatarEl(el, user) {
  if (!el || !user) return;
  const photo = avatarPhotoOf(user);
  const frame = equippedFrameOf(user);
  const art = frameArtOf(frame);
  el.innerHTML = (photo
    ? `<img class="avatar-photo" src="${photo}" alt="">`
    : esc(user.avatar || "😀")) + frameDecoSVG(art);
  el.style.background = (user.color || "#2a3460") + "55";
  el.classList.toggle("has-frame", !!frame);
  ["glow", "sparkle", "royal"].forEach(e =>
    el.classList.toggle("frame-effect-" + e,
      !!frame && frame.effect === e));
  [...el.classList].filter(c => c.startsWith("frame-art-"))
    .forEach(c => el.classList.remove(c));
  if (art) el.classList.add("frame-art-" + art);
  if (frame) el.style.setProperty("--frame-gradient", frameGradientCSS(frame));
  else el.style.removeProperty("--frame-gradient");
}
/* HeyChum roles (v19z2). A user holds ONE role at a time
   (users/{uid}/role): founder (Owner, gold O, all powers),
   staff (S, orange ID — Staff+Admin panels, user profile edits,
   no coin minting), admin (A, white ID — Admin Panel rooms/
   announcements only). Head Mentor, Mentor and Merchant are
   seller users only, never staff/admin. */
const ROLE_INFO = {
  founder:     { icon: "👑", label: "Owner",       short: "O",     rank: 6 },
  staff:       { icon: "🛡️", label: "Staff",       short: "S",     rank: 5 },
  admin:       { icon: "⭐", label: "Admin",       short: "A",     rank: 4 },
  head_mentor: { icon: "🎓", label: "Head Mentor", short: "HMT",   rank: 3 },
  mentor:      { icon: "🧭", label: "Mentor",      short: "MT",    rank: 2 },
  merchant:    { icon: "🏪", label: "Merchant",    short: "M",     rank: 0 }
};
const roleRank = (role) => (ROLE_INFO[role] ? ROLE_INFO[role].rank : 0);
const roleName = (role) => ROLE_INFO[role]
  ? ROLE_INFO[role].icon + " " + ROLE_INFO[role].label : "no role";
/* Wholesale price chain (credits per 1 NPR). Private business
   rates — NOT shown in panels/public text; only used for each
   seller's own calculator hints in their Merchant Panel forms.
   Owner → HMT 500 · HMT → Mentor 350 · Mentor → Merchant 200 ·
   Merchant → User (retail) 150. Profit = difference per level.
   BUY rate = rate a role buys coins from its upline;
   SELL rate = rate a role sells downline / to users. */
const WHOLESALE_BUY_RATES = { head_mentor: 500, mentor: 350, merchant: 200 };
const WHOLESALE_SELL_RATES = { head_mentor: 350, mentor: 200, merchant: 150 };
const buyRateForRole = (role) => WHOLESALE_BUY_RATES[role] || 0;
const sellRateForRole = (role) => WHOLESALE_SELL_RATES[role] || 0;
/* Role payment model: the applicant pays CASH to their upline
   OUTSIDE the app (bank/payment), and on approval credits
   is deducted FROM THE APPROVER and given to the applicant's
   credits (single coin balance). The
   applicant needs NO credit balance. Entry: normal user →
   🏪 Merchant directly, or normal user → 🧭 Mentor directly
   through a Head Mentor; then Merchant → Mentor and
   Mentor → 🎓 Head Mentor/HMT is contact-only (no in-app apply).
   Applicant-facing UI shows
   the CREDIT amount only — never the NPR cash amount.
   Approver source: Owner deducts personal credits; Mentor/HMT
   approvers deduct their own credits. Owner direct-assign
   stays free (no coins given). */
const ROLE_CASH_NPR = {
  merchant: 2500, mentor: 20000, head_mentor: 100000
};
// Coins granted per role = cash × that role's buy rate.
const roleEntryCoins = (role) =>
  (ROLE_CASH_NPR[role] || 0) * buyRateForRole(role);
const fmtCredits = (n) => (Number(n) || 0).toLocaleString("en-US");
// Credit amount IS shown to applicants (Become page,
// promotion blocks, pending status, apply buttons, congrats).
// The NPR cash amount is never shown in applicant-facing UI.
const roleCoinsLabel = (role) => ROLE_CASH_NPR[role]
  ? "🪙 " + fmtCredits(roleEntryCoins(role)) + " credits"
  : "";
// Who may approve each role application (whoever approves pays
// the coins). Founder (Owner) may approve any level.
const ROLE_APPROVER_ROLES = {
  merchant: ["mentor", "head_mentor"],
  mentor: ["head_mentor"],
  head_mentor: []
};
const canApproveRoleFor = (type, approverRole) =>
  approverRole === "founder" ||
  (ROLE_APPROVER_ROLES[type] || []).includes(approverRole);
/* Choose-upline targeting: an application may name the exact
   upline it was applied to (targetUid/targetName/targetRole).
   Only that upline — or the Owner — may decide it. Legacy
   untargeted applications stay decidable by any eligible upline
   (and the Owner sees/decides all). */
// Choose-upline lists are strict by level: Merchant applicants
// choose ONLY a Mentor (MT) — never an HMT (gaurav is HMT, not a
// Mentor, so he must not appear in the Merchant list) and never
// the Owner. Mentor applicants choose ONLY a Head Mentor (HMT).
// The Owner/chum is NEVER shown in any choose list and there is
// no apply-to-Owner button: becoming HMT is info only — contact
// Admin, Staff or Owner. The Owner still sees/decides every
// application from the Owner Panel and can assign any role there.
const UPLINE_CHOICE_ROLES = {
  merchant: ["mentor"],
  mentor: ["head_mentor"],
  head_mentor: []
};
const applicationTargetedToMe = (app) =>
  !app || !app.targetUid || app.targetUid === myUid || isFounder();
const canDecideRoleApplication = (app) =>
  !!app && canApproveRoleFor(applicationTypeRole(app), me && me.role) &&
  applicationTargetedToMe(app);
// Upline the applicant pays cash to / who reviews, for UI text.
const roleUplineName = (type) => type === "merchant" ? "Mentor"
  : "Head Mentor (HMT)";
const roleApproversLabel = (type) => type === "merchant"
  ? "a Mentor or the Owner"
  : "a Head Mentor or the Owner";
// Which current roles may apply for each role. Normal (blue/U)
// users may apply Merchant directly OR Mentor directly through
// a Head Mentor; Merchants may apply Mentor. Mentor -> HMT is
// NOT an in-app application (contact Admin/Staff/Owner).
// Legacy applications without a type field are
// merchant applications.
const PROMOTION_FROM_ROLES = {
  merchant: [null],
  mentor: [null, "merchant"],
  head_mentor: []
};
const canApplyForRole = (type, role) =>
  (PROMOTION_FROM_ROLES[type] || []).includes(role || null);

/* ---- Decision marking + safe status claim ----
   Marking text shown to approver (toast + Recent decisions) and
   applicant (PM + notification) after approve/decline, e.g.
   "✅ APPROVED — kushma is now 🧭 MT (Mentor), approved by
   🎓 HMT gaurav · 🪙 7,000,000 coins given". */
const approverLabel = (role, name) => {
  const info = ROLE_INFO[role];
  return (info ? info.icon + " " + info.short + " " : "") +
    (name || "approver");
};
function roleDecisionMarking(name, type, approve, amount, byRole, byName) {
  const info = ROLE_INFO[type] || { icon: "🎖️", short: "", label: type };
  const rolePart = info.icon + " " + info.short + " (" + info.label + ")";
  return approve
    ? "✅ APPROVED — " + name + " is now " + rolePart +
      ", approved by " + approverLabel(byRole, byName) +
      " · 🪙 " + fmtCredits(amount) + " coins given"
    : "❌ DECLINED — " + name + " " + rolePart +
      " application declined by " + approverLabel(byRole, byName);
}
function stockDecisionMarking(name, sellerRole, approve, amount, byRole, byName) {
  const info = ROLE_INFO[sellerRole];
  const who = name + (info ? " " + info.icon + " " + info.short : "");
  return approve
    ? "✅ APPROVED — 🪙 " + fmtCredits(amount) + " coins given to " +
      who + ", approved by " + approverLabel(byRole, byName)
    : "❌ DECLINED — " + who + " coin request 🪙 " +
      fmtCredits(amount) + " declined by " +
      approverLabel(byRole, byName);
}
// Recent-decisions card from a decided application/stock record.
function decisionRecordMarking(kind, rec) {
  const approve = rec.status === "approved";
  const byRole = rec.decidedByRole || "";
  const byName = rec.decidedByName ||
    (byRole ? "" : "Owner/Staff/Admin");
  if (kind === "role") {
    const type = applicationTypeRole(rec);
    const amount = Number(rec.stockGivenCredits) ||
      roleEntryCoins(type);
    return roleDecisionMarking(rec.username || "user", type,
      approve, amount, byRole, byName);
  }
  return stockDecisionMarking(
    rec.sellerName || rec.merchantName || "seller", rec.sellerRole,
    approve, Number(rec.amount) || 0, byRole, byName);
}
function renderRecentDecisions(elId, apps, stockReqs) {
  const el = $(elId);
  if (!el) return;
  const decided = [];
  (apps || []).forEach(a => {
    if (a && (a.status === "approved" || a.status === "rejected"))
      decided.push({ kind: "role", rec: a, ts: a.decidedAt || a.ts || 0 });
  });
  (stockReqs || []).forEach(r => {
    if (r && (r.status === "approved" || r.status === "rejected"))
      decided.push({ kind: "stock", rec: r, ts: r.decidedAt || r.ts || 0 });
  });
  decided.sort((a, b) => b.ts - a.ts);
  el.innerHTML = decided.length
    ? decided.slice(0, 10).map(d => `
      <div class="decision-card ${d.rec.status === "approved" ? "approved" : "declined"}">
        <div class="decision-marking">${esc(decisionRecordMarking(d.kind, d.rec))}</div>
        <div class="card-sub">${d.ts ? fmtDate(d.ts) + " · " + fmtTime(d.ts) : ""}</div>
      </div>`).join("")
    : `<p class="empty-note">No decisions yet. Approved / declined applications and coin requests will be marked here.</p>`;
}
/* Safe status claim (pending -> approved/rejected/...).
   BUG FIXED: a bare transaction whose update fn returns undefined
   for any non-"pending" value ABORTS on the stale local cache
   (null before first sync, or the optimistic "approved" left by a
   previous claim that was rolled back to pending after an
   insufficient-balance failure) without ever checking the server —
   falsely reporting "already decided" while the record is still
   pending. Fix: prime the cache with a server read first, only
   claim when the server really says "pending", treat a null
   update-fn value as the stale cache it is, and retry once after
   re-reading if an abort still leaves the record pending. */
const decisionInFlight = new Set();
async function claimStatus(path, fromStatus, toStatus) {
  const ref = db.ref(path);
  for (let attempt = 0; attempt < 2; attempt++) {
    const snap = await ref.once("value").catch(() => null);
    const current = snap && snap.exists() ? snap.val() : null;
    if (current !== fromStatus)
      return { committed: false, current };
    const result = await ref.transaction(cur =>
      (cur === fromStatus || cur === null) ? toStatus : undefined)
      .catch(() => ({ committed: false }));
    if (result.committed) return { committed: true, current: toStatus };
    // Aborted: loop re-reads the server value; retry only if it is
    // genuinely still claimable, else report the real status.
  }
  const snap = await ref.once("value").catch(() => null);
  return { committed: false,
    current: snap && snap.exists() ? snap.val() : null };
}
const claimPendingStatus = (path, toStatus) =>
  claimStatus(path, "pending", toStatus);
const applicationTypeRole = (app) =>
  app && ROLE_CASH_NPR[app.type] != null ? app.type : "merchant";
const nextPromotionRole = () => !me ? null
  : !me.role ? "merchant"
  : me.role === "merchant" ? "mentor"
  : me.role === "mentor" ? "head_mentor"
  : null;
function roleBadge(role, large) {
  const info = ROLE_INFO[role];
  if (!info)
    return `<span class="role-badge user${large ? " large" : ""}" title="User">U</span>`;
  return `<span class="role-badge ${role}${large ? " large" : ""}" title="${info.label}">` +
    `${info.icon} ${info.short}</span>`;
}
/* Verified V badge: Owner keeps V; from v19z the Owner can
   also grant/remove V per user (users/{uid}/verified, Owner
   Panel Edit user only — Admin cannot). Email verification
   alone never shows V for non-owners. */
const verifiedBadge = (user, large) =>
  user && (user.verified === true ||
    (user.role === "founder" && user.emailVerified))
  ? `<span class="verified-badge${large ? " large" : ""}" title="Verified">V</span>` : "";
/* Letter badges: 👑 O Owner (gold) · 🛡️ S Staff (orange) ·
   ⭐ A Admin (white) · 🎓 HMT black · 🧭 MT red · 🏪 M purple ·
   U user blue · V verified. A normal room owner moderating
   their own room keeps a teal room-mod S so it is not confused
   with the official Staff role. */
const isRoomStaff = (role, uid) => !!(currentRoom && currentRoom.custom &&
  uid && currentRoom.ownerUid === uid && !role);
const staffBadge = (role, uid) => isRoomStaff(role, uid)
  ? `<span class="role-badge room-mod" title="Room moderator">🛡️ S</span>` : "";
// Chatroom badge set: S replaces U for a normal room moderator
// (the only case isRoomStaff is true). V only for the Owner.
function vipBadge(user, large) {
  const vip = vipOf(user);
  return vip ? `<span class="vip-badge vip-${vip.tier}${large ? " large" : ""}" title="HeyChum Star VIP ${vip.label}">${vip.icon} VIP ${vip.label}</span>` : "";
}
function vipNameHTML(username, user) {
  const vip = vipOf(user);
  return vip && vip.rainbow
    ? `<span class="vip-rainbow-name vip-name-${vip.tier}">${esc(username || "user")}</span>`
    : esc(username || "user");
}
const vipMultNote = (user) => vipOf(user) ? "VIP 2×" : "";
function roomBadgesHTML(user, uid) {
  const role = user && user.role;
  const staff = staffBadge(role, uid);
  const rolePart = staff && !ROLE_INFO[role] ? "" : roleBadge(role);
  return staff + rolePart + verifiedBadge(user) + vipBadge(user);
}
function roomIdClass(role, uid, verified, cyclePoints) {
  // Seller role colour by renewal tier (300 🟣 / 600 🩷 /
  // 1,000 🔴) wins over the plain role colour; badge unchanged.
  const tierCls = tierColourClass(role, cyclePoints);
  if (tierCls) return "room-id-name " + tierCls;
  // Role colour otherwise (O gold, S orange, A white,
  // HMT black, MT red, M purple).
  if (ROLE_INFO[role]) return "room-id-name id-" + role;
  // Teal only for a normal (U) room owner in their own room.
  if (isRoomStaff(role, uid)) return "room-id-name id-room-mod";
  return "room-id-name id-user";
}
function roomIdNameHTML(username, role, uid, verified, cyclePoints, user) {
  const vip = user ? vipOf(user) : null;
  if (vip && vip.rainbow)
    return `<span class="room-id-name vip-rainbow-name vip-name-${vip.tier}">${esc(username)}</span>`;
  return `<span class="${roomIdClass(role, uid, verified, cyclePoints)}">${esc(username)}</span>`;
}
function scrollBottom(el) { el.scrollTop = el.scrollHeight; }
const isFounder = () => !!(me && me.role === "founder");
const isStaffRole = () => !!(me && me.role === "staff");
const isAdmin = () => !!(me && me.role === "admin");
const isHeadMentor = () => !!(me && me.role === "head_mentor");
const isMentor = () => !!(me && me.role === "mentor");
const isMerchant = () => !!(me && me.role === "merchant");
// Head Mentor, Mentor and Merchant are ALL coin sellers. Seller data
// sales path kept; legacy merchantStock merged into coins.
const SELLER_ROLES = ["head_mentor", "mentor", "merchant"];
const isSellerRole = (role) => SELLER_ROLES.includes(role);
const isSeller = () => !!(me && isSellerRole(me.role));
const canUseSellerPanel = () => isSeller() || isFounder();
// Official team hierarchy: Owner > Staff > Admin > room owner.
// isStaff() = privileged team member (contests/announcements/
// room moderation). Panels differ: Owner gets Owner+Staff+Admin
// panels, Staff gets Staff+Admin, Admin gets Admin only.
// Sellers are users, never team members.
const isStaff = () => isFounder() || isStaffRole() || isAdmin();
const canUseStaffPanel = () => isFounder() || isStaffRole();
const canUseAdminPanel = () => isStaff();
// Store management is Owner + Staff ONLY (never Admin/sellers).
const canManageStore = () => isFounder() || isStaffRole();
const canResolveReports = () => isFounder() || isStaffRole();
const canEditUsers = () => isFounder() || isStaffRole();
// Staff may edit Admin/seller/normal users, never Owner/Staff/self.
// Owner may edit anyone (founder target protections stay in UI).
const canEditTarget = (target) => !!target && canEditUsers() &&
  (isFounder() || (target.uid !== myUid &&
    target.role !== "founder" && target.role !== "staff"));
const modRank = (role) =>
  role === "founder" ? 3 : role === "staff" ? 2 :
  role === "admin" ? 1 : 0;
const canRenameDeleteRooms = () => canUseAdminPanel();
// Normal users (no role) see "Become a Merchant" instead of the
// Merchant Panel.
const isNormalUser = () => !!(me && !me.role);
// Founder coins behave like everyone else's: bets, gifts and
// transfers deduct normally. When the balance runs low the founder
// reloads via the Owner Panel ("Reload my coins" / add-coins).
const creditsLabel = (balance) => "🪙 " + fmtCredits(balance);
const myCreditsLabel = () => creditsLabel(me && me.credits);

/* ---------------- Coin history ----------------
   Every coin change is recorded at users/{uid}/coinHistory/{id}
   {amount, balanceAfter?, type, label, ts}. (Old entries may carry
   an "unlimited" flag from the former founder-unlimited era; they
   still display, but new entries never set it.) Writes are
   best-effort: a history failure must never break the coin action.
   Bot-game credits/debits write their entry inside the same profile
   transaction as the balance change (deterministic key), so retries
   can never double-record. */
function recordCoinHistory(uid, amount, type, label, opts) {
  opts = opts || {};
  if (!uid || (!amount && !opts.allowZero)) return Promise.resolve();
  const entry = { amount: amount || 0, type: type || "other",
    label: label || "Coin change", ts: now() };
  if (opts.balanceAfter != null) entry.balanceAfter = opts.balanceAfter;
  if (opts.remarks) entry.remarks = String(opts.remarks).slice(0, 120);
  return db.ref("users/" + uid + "/coinHistory").push(entry)
    .then(() => {}).catch(() => {});
}
/* ---- Coins only: one-time stock -> coins migration ----
   Stock was removed: there is ONE balance (credits) for games,
   gifts, selling and approving. Any legacy merchantStock is
   merged into credits exactly once per user: the whole user
   node is transacted, stockMerged flag + zeroing merchantStock
   happen in the same write as the credits increase, so two
   tabs/logins can never double-merge. Runs on login and when
   the Merchant Panel loads; also before a seller sells/approves
   so their full balance is available. */
const stockMergeInFlight = new Set();
function planStockMerge(profile) {
  const p = profile || {};
  if (p.stockMerged) return { merge: false, amount: 0 };
  const amount = Math.max(0, Math.floor(Number(p.merchantStock) || 0));
  return { merge: true, amount,
    creditsAfter: (Number(p.credits) || 0) + amount };
}
async function mergeStockIntoCoins(uid, knownProfile) {
  if (!uid || stockMergeInFlight.has(uid)) return 0;
  if (knownProfile && knownProfile.stockMerged &&
      !(Number(knownProfile.merchantStock) > 0)) return 0;
  stockMergeInFlight.add(uid);
  try {
    await db.ref("users/" + uid).once("value").catch(() => null);
    let mergedAmount = 0, creditsAfter = null;
    const result = await db.ref("users/" + uid).transaction(cur => {
      if (!cur || typeof cur !== "object") return cur;
      if (cur.stockMerged) { mergedAmount = 0; return cur; }
      const plan = planStockMerge(cur);
      mergedAmount = plan.amount;
      creditsAfter = plan.creditsAfter;
      return { ...cur, credits: plan.creditsAfter,
        merchantStock: 0, stockMerged: true, stockMergedAt: now() };
    });
    if (!result.committed || !mergedAmount) return 0;
    const after = creditsAfter != null ? creditsAfter
      : Number(result.snapshot.val() &&
          result.snapshot.val().credits) || 0;
    recordCoinHistory(uid, mergedAmount, "stock_merge",
      "🏪 Stock merged into coins", { balanceAfter: after });
    if (uid === myUid && me) {
      me.credits = after; me.merchantStock = 0; me.stockMerged = true;
      renderMe();
      toast("🏪 Your selling stock (🪙 " + fmtCredits(mergedAmount) +
        ") was merged into your coins. One balance now: 🪙 " +
        fmtCredits(after), 5500);
    }
    return mergedAmount;
  } catch (e) { return 0; /* next login/panel retries */ }
  finally { stockMergeInFlight.delete(uid); }
}
/* ---------------- Notifications ----------------
   Stored at users/{uid}/notifications/{pushId}
   {icon, title, body, ts, read, type, fromUid, fromName}.
   notifyUser is best-effort: a notification failure must never
   break the main action (gift, transfer, decision, ...). */
function notifyUser(uid, icon, title, body, type) {
  if (!uid || uid === myUid) return Promise.resolve();
  const entry = {
    icon: icon || "🔔", title: String(title || "Notification").slice(0, 80),
    body: String(body || "").slice(0, 200), ts: now(), read: false,
    type: type || "info", fromUid: myUid || "",
    fromName: me ? me.username : ""
  };
  try {
    return Promise.resolve(db.ref("users/" + uid + "/notifications").push(entry))
      .then(() => {}).catch(() => {});
  } catch (e) { return Promise.resolve(); }
}
/* notifyUser skips self (no point alerting yourself about your
   own gift/PM). But both-sides events — application sent,
   decision confirmation, cancel, expiry — must also leave a
   record for ME, so notifySelf pushes directly, and
   notifyEither picks the right one per recipient. */
function notifySelf(icon, title, body, type, fromUid, fromName) {
  if (!myUid) return Promise.resolve();
  const entry = {
    icon: icon || "🔔", title: String(title || "Notification").slice(0, 80),
    body: String(body || "").slice(0, 200), ts: now(), read: false,
    type: type || "info", fromUid: fromUid || "",
    fromName: fromName || ""
  };
  return db.ref("users/" + myUid + "/notifications").push(entry)
    .then(() => {}).catch(() => {});
}
function notifyEither(uid, icon, title, body, type) {
  if (!uid) return Promise.resolve();
  return uid === myUid
    ? notifySelf(icon, title, body, type)
    : notifyUser(uid, icon, title, body, type);
}
async function notifyOwner(icon, title, body, type) {
  try {
    const uid = await resolveFounderUid();
    if (uid) await notifyUser(uid, icon, title, body, type);
  } catch (e) { /* best effort */ }
}

/* Lifetime profile counters (v19q): games played + gift value
   sent, for ALL users (cycle tasks only count sellers and reset
   monthly). Best-effort transactions; never break the action. */
function recordGamePlayed() {
  if (!myUid) return;
  if (me) me.gamesPlayedTotal = (Number(me.gamesPlayedTotal) || 0) + 1;
  db.ref("users/" + myUid + "/gamesPlayedTotal")
    .transaction(v => (Number(v) || 0) + 1).catch(() => {});
}
/* Contest activity (v20p): room-scoped gift/game activity used
   for live contest ranking. Best-effort; never breaks the
   gift/game itself. */
function recordContestActivity(roomId, entry) {
  if (!roomId || !entry || !entry.uid) return;
  const rec = { uid: entry.uid, username: entry.username || "user",
    country: entry.country || "", kind: entry.kind || "",
    giftId: entry.giftId || "", giftName: entry.giftName || "",
    game: entry.game || "",
    coins: Math.max(0, Number(entry.coins) || 0),
    gifts: Math.max(0, Number(entry.gifts) || 0),
    played: Math.max(0, Number(entry.played) || 0),
    won: Math.max(0, Number(entry.won) || 0),
    ts: Number(entry.ts) || now() };
  const ref = entry.key
    ? db.ref("contestActivity/" + roomId + "/" + entry.key)
    : db.ref("contestActivity/" + roomId).push();
  ref.set(rec).catch(() => {});
}
function recordMyContestActivity(entry) {
  if (!myUid || !me || !currentRoom) return;
  recordContestActivity(currentRoom.id, { ...entry, uid: myUid,
    username: me.username, country: me.country || "" });
}
function recordGameLog(entry) {
  if (!myUid || !entry) return;
  recordMyContestActivity({ kind: "game", game: entry.game || "",
    coins: entry.contestCoins != null ? entry.contestCoins
      : Number(entry.bet) || 0,
    played: entry.contestPlayed != null ? entry.contestPlayed : 1,
    won: entry.won ? 1 : 0 });
  const rec = {
    game: entry.game || "", name: entry.name || "Game",
    icon: entry.icon || "🎮", bet: Number(entry.bet) || 0,
    result: entry.result || "Played", ts: now()
  };
  if (me) {
    me.gameLog = me.gameLog || {};
    me.gameLog["local_" + rec.ts + "_" +
      Math.random().toString(36).slice(2, 7)] = rec;
  }
  db.ref("users/" + myUid + "/gameLog").push(rec).catch(() => {});
}
function recordGiftSentLog(gift, toUid, toName) {
  if (!myUid || !gift) return;
  db.ref("users/" + myUid + "/giftSentLog").push({
    toUid: toUid || "", toName: toName || "the room",
    emoji: gift.emoji, name: gift.name, price: gift.price,
    premium: !!gift.premium, ts: now()
  }).catch(() => {});
}
function recordGiftSentValue(price) {
  if (!myUid || !price) return;
  if (me) me.giftsSentValue = (Number(me.giftsSentValue) || 0) + price;
  db.ref("users/" + myUid + "/giftsSentValue")
    .transaction(v => (Number(v) || 0) + price).catch(() => {});
}
/* ---------------- Seller renewal, points, tags & trail ------
   Cycle record: users/{uid}/cycle {start, points, tasks:{...},
   trailCycle, warn7, warn1, lastTrailNotifyAt}. Points are always
   recomputed from task counters, so the stored points can never
   drift from the tasks. All hooks are best-effort: a points/trail
   failure must never break a sale, gift or game. */
const freshCycle = (start) => ({
  start: start || now(), points: 0,
  tasks: { giftsSentValue: 0, giftReceivedValue: 0,
    gamesCount: 0, premiumSentCount: 0, invitesVerified: 0,
    trailCommission: 0 },
  trailCycle: 0
});
const tierBadgeHTML = (profile) => {
  if (!profile || !isSellerRole(profile.role)) return "";
  const tier = tierForPoints(cyclePointsOf(profile.cycle));
  return `<span class="tier-badge tier-${tier.key}" title="Renewal tier">` +
    `${tier.icon} ${tier.label}</span>`;
};
// Add to one task counter for a seller (self or another user:
// gift receiver, referrer, trail tagger). No-op for non-sellers.
// An expired cycle is settled first, so points land in the new
// cycle after a renewal — or nowhere if the role was removed.
async function awardCycleTask(uid, taskKey, delta) {
  try {
    if (!uid || !delta) return;
    const snap = await db.ref("users/" + uid).once("value");
    if (!snap.exists()) return;
    let profile = snap.val();
    if (!isSellerRole(profile.role)) return;
    if (!profile.cycle || !profile.cycle.start) {
      await checkSellerRenewal(uid, profile);
      const again = await db.ref("users/" + uid).once("value");
      if (!again.exists()) return;
      profile = again.val();
      if (!isSellerRole(profile.role)) return;
    } else if (now() >= profile.cycle.start + CYCLE_MS) {
      await checkSellerRenewal(uid, profile);
      const again = await db.ref("users/" + uid).once("value");
      if (!again.exists()) return;
      profile = again.val();
      if (!isSellerRole(profile.role)) return;
    }
    await db.ref("users/" + uid + "/cycle").once("value")
      .catch(() => null); // prime cache before transaction
    await db.ref("users/" + uid + "/cycle").transaction(cur => {
      if (!cur || !cur.start) return cur;
      const cycle = { ...cur, tasks: { ...(cur.tasks || {}) } };
      // Migrate legacy counters once, keeping earned points.
      if (cycle.tasks.giftsSentValue == null)
        cycle.tasks.giftsSentValue = giftsSentValueOf(cycle.tasks);
      if (cycle.tasks.gamesCount == null)
        cycle.tasks.gamesCount = gamesCountOf(cycle.tasks);
      cycle.tasks[taskKey] = (Number(cycle.tasks[taskKey]) || 0) + delta;
      if (taskKey === "trailCommission")
        cycle.trailCycle = (Number(cycle.trailCycle) || 0) + delta;
      cycle.points = renewalTaskPoints(cycle.tasks).total;
      return cycle;
    });
    if (uid === myUid && me) {
      const s2 = await db.ref("users/" + uid + "/cycle").once("value")
        .catch(() => null);
      if (s2 && s2.exists()) me.cycle = s2.val();
    }
  } catch (e) { /* best effort */ }
}
// Write one tag record (tags/{taggedUid}); spending carries
// over only while the same tagger's tag is active.
async function writeTagRecord(taggedUid, fields) {
  const ref = db.ref("tags/" + taggedUid);
  const snap = await ref.once("value").catch(() => null);
  const cur = snap && snap.exists() ? snap.val() : null;
  const keep = cur && cur.sellerUid === fields.sellerUid &&
    tagIsActive(cur, now());
  await ref.set({
    ...fields,
    taggedAt: keep && cur.taggedAt ? cur.taggedAt
      : (fields.taggedAt || now()),
    expiresAt: fields.expiresAt || now() + TAG_MS,
    spending: keep ? (Number(cur.spending) || 0)
      : (Number(fields.spending) || 0),
    spendingGift: keep ? (Number(cur.spendingGift) || 0) : 0,
    spendingGame: keep ? (Number(cur.spendingGame) || 0) : 0,
    ...(keep && cur.trailAccrued != null
      ? { trailAccrued: Number(cur.trailAccrued) || 0 } : {})
  });
  return true;
}
// Sale tag: ONLY a blue (normal) buyer buying from a Merchant
// is tagged, for 30 days (re-sale renews). Seller-to-seller
// sales never tag — their tag is the chain tag from approval.
// Returns true when tagged OR correctly skipped; false only on
// a real write failure (so the sale path can warn).
async function tagBuyerUnderSeller(buyerUid, buyerName,
    sellerUid, sellerName, buyerRole, sellerRole) {
  try {
    const sUid = sellerUid || myUid;
    if (!buyerUid || buyerUid === sUid || !sUid) return true;
    const sRole = sellerRole ||
      (sUid === myUid && me ? me.role : "");
    if (!saleCreatesTag(sRole, buyerRole || "")) return true;
    return await writeTagRecord(buyerUid, {
      sellerUid: sUid, sellerName: sellerName || "",
      sellerRole: "merchant", buyerRole: "", kind: "sale",
      buyerName: buyerName || ""
    });
  } catch (e) { return false; }
}
// Chain tag from role approval/grant: Mentor under HMT,
// Merchant under Mentor, HMT under Owner. No-op off-chain.
async function tagSellerUnderUpline(taggedUid, taggedName,
    taggedRole, uplineUid, uplineName, uplineRole) {
  try {
    if (!taggedUid || !uplineUid || taggedUid === uplineUid)
      return false;
    if (!isChainTag(taggedRole, uplineRole)) return false;
    return await writeTagRecord(taggedUid, {
      sellerUid: uplineUid, sellerName: uplineName || "",
      sellerRole: uplineRole, buyerRole: taggedRole,
      kind: "chain", buyerName: taggedName || ""
    });
  } catch (e) { return false; }
}
// Make sure a seller's own chain tag under their upline exists
// (backfill for existing sellers like Kushma under Gaurav;
// HMT with no upline tags under the Owner/app system). An
// active correct tag is left alone unless force (renewal).
async function ensureChainTagForSeller(uid, profile, force) {
  try {
    if (!uid || !profile || !isSellerRole(profile.role)) return;
    let uplineUid = profile.uplineUid || "";
    let uplineName = profile.uplineName || "";
    let uplineRole = profile.uplineRole || "";
    if (!uplineUid && profile.role === "head_mentor") {
      uplineUid = await resolveFounderUid().catch(() => null) || "";
      uplineRole = "founder";
    }
    if (!uplineUid || uplineUid === uid) return;
    if (!uplineRole || !uplineName) {
      const snap = await db.ref("users/" + uplineUid)
        .once("value").catch(() => null);
      if (snap && snap.exists()) {
        uplineRole = uplineRole || snap.val().role || "";
        uplineName = uplineName || snap.val().username || "";
      }
    }
    if (!isChainTag(profile.role, uplineRole)) return;
    const snap = await db.ref("tags/" + uid).once("value")
      .catch(() => null);
    const cur = snap && snap.exists() ? snap.val() : null;
    if (!force && cur && cur.sellerUid === uplineUid &&
        tagIsActive(cur, now())) return;
    await writeTagRecord(uid, {
      sellerUid: uplineUid, sellerName: uplineName,
      sellerRole: uplineRole, buyerRole: profile.role,
      kind: "chain", buyerName: profile.username || ""
    });
  } catch (e) { /* best effort; panel open retries */ }
}
// Panel-open tag reconcile, chain-correct and idempotent:
// 1) delete my wrong tags (buyer not one level below me, or a
//    seller whose upline is someone else — e.g. Kushma showing
//    Gaurav), 2) backfill my chain downline from uplineUid
//    (Gaurav's panel gains Kushma), 3) backfill blue-buyer sale
//    tags only. Returns my displayable tags.
async function backfillMyTags(sales, myTags) {
  const existing = {};
  for (const t of myTags || []) existing[t.buyerUid] = t;
  // Profiles needed to judge chain correctness: my tagged
  // users, my sale buyers, and my direct downline sellers.
  const usersByUid = {};
  const wanted = new Set(Object.keys(existing));
  for (const sale of sales || [])
    if (sale && sale.buyerUid) wanted.add(sale.buyerUid);
  const downSnap = await db.ref("users")
    .orderByChild("uplineUid").equalTo(myUid).once("value")
    .catch(() => null);
  const downline = [];
  if (downSnap) downSnap.forEach(child => {
    const u = { uid: child.key, ...child.val() };
    downline.push(u);
    usersByUid[u.uid] = u;
    wanted.delete(u.uid);
  });
  await Promise.all([...wanted].slice(0, 100).map(async uid => {
    const snap = await db.ref("users/" + uid).once("value")
      .catch(() => null);
    if (snap && snap.exists())
      usersByUid[uid] = { uid, ...snap.val() };
  }));
  // 1) Clean wrong tags.
  const wrong = planWrongTagCleanup(myTags, usersByUid, myUid,
    me ? me.role : "");
  for (const uid of wrong) {
    await db.ref("tags/" + uid).remove().catch(() => {});
    delete existing[uid];
  }
  // Also drop a wrong tag on ME (someone below me tagged me,
  // e.g. Kushma -> Gaurav): if my tagger is not my chain
  // upline, remove it; ensureChainTagForSeller rebuilds right.
  const myTagSnap = await db.ref("tags/" + myUid).once("value")
    .catch(() => null);
  if (myTagSnap && myTagSnap.exists() && me) {
    const t = myTagSnap.val();
    const tagger = usersByUid[t.sellerUid] ||
      (await db.ref("users/" + t.sellerUid).once("value")
        .catch(() => null));
    const taggerRole = t.sellerRole ||
      (tagger && tagger.val ? (tagger.val() || {}).role
        : tagger && tagger.role) || "";
    if (!isChainTag(me.role, taggerRole) ||
        (me.uplineUid && t.sellerUid !== me.uplineUid &&
         !(me.role === "head_mentor" && taggerRole === "founder")))
      await db.ref("tags/" + myUid).remove().catch(() => {});
  }
  if (me) await ensureChainTagForSeller(myUid, me);
  // 2) Chain downline backfill from uplineUid.
  const chainPlan = planChainTagBackfill(downline, existing,
    myUid, me ? me.username : "", me ? me.role : "", now());
  for (const { buyerUid, tag } of chainPlan) {
    await db.ref("tags/" + buyerUid).set(tag).catch(() => {});
    existing[buyerUid] = tag;
  }
  // 3) Blue-buyer sale backfill (Merchant sellers only).
  const buyerRoles = {};
  for (const uid of Object.keys(usersByUid))
    buyerRoles[uid] = usersByUid[uid].role || "";
  const salePlan = planTagBackfill(sales, existing, myUid,
    me ? me.username : "", now(), buyerRoles,
    me ? me.role : "");
  for (const { buyerUid, tag } of salePlan) {
    await db.ref("tags/" + buyerUid).set(tag).catch(() => {});
    existing[buyerUid] = tag;
  }
  const merged = Object.keys(existing)
    .filter(uid => existing[uid].sellerUid === myUid)
    .map(uid => ({ buyerUid: uid, ...existing[uid] }));
  return filterMyChainTags(merged, usersByUid, myUid,
    me ? me.role : "");
}
// A tagged user's gift spending / game bet accrues 5% trail
// commission UP one chain level: blue -> Merchant, Merchant ->
// Mentor, Mentor -> HMT, HMT -> Owner/app system. It is NOT
// paid instantly: it lands in the tagger's trailPending bucket
// for today's Nepal date and settleTrailPending pays it once
// after 00:00 Nepal time. Off-chain legacy tags pay nothing
// and are removed. Accrual notification throttled to once a
// day; the payout itself notifies at settlement.
async function payTrailCommission(spendAmount, kindLabel) {
  try {
    const spend = Math.floor(Number(spendAmount) || 0);
    if (!myUid || spend <= 0 || !me) return;
    if (["founder", "staff", "admin"].includes(me.role)) return;
    const snap = await db.ref("tags/" + myUid).once("value");
    if (!snap.exists()) return;
    const tag = snap.val();
    if (!tagIsActive(tag, now()) || tag.sellerUid === myUid) return;
    const sellerSnap = await db.ref("users/" + tag.sellerUid)
      .once("value").catch(() => null);
    const seller = sellerSnap && sellerSnap.exists()
      ? sellerSnap.val() : null;
    if (!seller) return;
    const taggerIsOwner = seller.role === "founder";
    // Chain check: tagger must be exactly one level above me,
    // and (for sellers) my recorded upline when one is set.
    if (!isChainTag(me.role || "", seller.role) ||
        (chainRank(me.role) >= 1 && me.uplineUid &&
         tag.sellerUid !== me.uplineUid &&
         !(me.role === "head_mentor" && taggerIsOwner))) {
      await db.ref("tags/" + myUid).remove().catch(() => {});
      return;
    }
    const commission = trailCommissionFor(spend);
    const isGift = /gift/i.test(kindLabel || "");
    // Tag totals: spending + gift/game breakdown + exact trail
    // accrued. A legacy tag's trailAccrued starts from its
    // instant-2% earnings so lifetime earned never jumps.
    await db.ref("tags/" + myUid).transaction(cur => {
      if (!cur || cur.sellerUid !== tag.sellerUid) return cur;
      const prevSpend = Number(cur.spending) || 0;
      return { ...cur,
        spending: prevSpend + spend,
        spendingGift: (Number(cur.spendingGift) || 0) +
          (isGift ? spend : 0),
        spendingGame: (Number(cur.spendingGame) || 0) +
          (isGift ? 0 : spend),
        trailAccrued: (cur.trailAccrued != null
          ? Number(cur.trailAccrued) || 0
          : Math.floor(prevSpend * 0.02)) + commission };
    }).catch(() => {});
    // Any logged-in user's spend also settles the tagger's due
    // (pre-today Nepal) pending, so payouts do not wait for the
    // seller to open the app. Idempotent transaction.
    await settleTrailPending(tag.sellerUid).catch(() => {});
    if (commission <= 0) return;
    const today = nepalDateStr(now());
    const bucketRef = db.ref("users/" + tag.sellerUid +
      "/trailPending/" + today);
    await bucketRef.once("value").catch(() => null);
    await bucketRef.transaction(cur => {
      const b = cur && typeof cur === "object" ? cur : {};
      const byUser = { ...(b.byUser || {}) };
      const mine = { ...(byUser[myUid] || {}) };
      mine.name = me.username || mine.name || "";
      mine.amount = (Number(mine.amount) || 0) + commission;
      mine.spending = (Number(mine.spending) || 0) + spend;
      mine.gift = (Number(mine.gift) || 0) + (isGift ? spend : 0);
      mine.game = (Number(mine.game) || 0) + (isGift ? 0 : spend);
      byUser[myUid] = mine;
      return { amount: (Number(b.amount) || 0) + commission,
        spending: (Number(b.spending) || 0) + spend,
        giftSpending: (Number(b.giftSpending) || 0) +
          (isGift ? spend : 0),
        gameSpending: (Number(b.gameSpending) || 0) +
          (isGift ? 0 : spend),
        byUser, updatedAt: now() };
    }).catch(() => {});
    const lastNotify = Number(seller.lastTrailNotifyAt) ||
      (seller.cycle && Number(seller.cycle.lastTrailNotifyAt)) || 0;
    if (now() - lastNotify > 24 * 60 * 60 * 1000) {
      await db.ref("users/" + tag.sellerUid +
        (taggerIsOwner ? "/lastTrailNotifyAt"
          : "/cycle/lastTrailNotifyAt")).set(now()).catch(() => {});
      notifyUser(tag.sellerUid, "🏷️", "Trail commission pending",
        "Your tagged users are spending — 5% trail is pending " +
        "and paid after 00:00 Nepal time. " +
        "See Merchant Panel → Tags & Trail.",
        "renewal");
    }
  } catch (e) { /* best effort */ }
}
// Pay a seller/Owner every trailPending bucket dated before
// today (Nepal). The whole profile node is transacted, so
// credits, trailAllTime, renewal trail points (20 pts per
// 100,000 PAID trail), deterministic coinHistory +
// notification keys (trail_payout_YYYYMMDD) and bucket removal
// land in ONE write: refresh / multi-device / another user's
// trigger re-runs see the buckets gone and pay nothing twice.
const trailSettleInFlight = new Set();
async function settleTrailPending(uid) {
  if (!uid || trailSettleInFlight.has(uid)) return 0;
  trailSettleInFlight.add(uid);
  try {
    const today = nepalDateStr(now());
    await db.ref("users/" + uid).once("value").catch(() => null);
    let paid = 0;
    const result = await db.ref("users/" + uid).transaction(cur => {
      paid = 0;
      if (!cur || typeof cur !== "object" || !cur.trailPending)
        return cur;
      const plan = trailPendingPlan(cur.trailPending, today);
      if (!plan.due.length) return cur;
      const next = { ...cur };
      const pending = { ...cur.trailPending };
      let balance = Number(cur.credits) || 0;
      const history = { ...(cur.coinHistory || {}) };
      const notifications = { ...(cur.notifications || {}) };
      const ts = now();
      for (const { date, amount } of plan.due) {
        delete pending[date];
        if (amount <= 0) continue;
        const key = "trail_payout_" + date.replace(/-/g, "");
        if (history[key]) continue; // already paid, just clear
        balance += amount;
        paid += amount;
        history[key] = { amount, type: "trail",
          label: "🏷️ Trail daily payout (5%) — " + date +
            " Nepal",
          balanceAfter: balance, ts };
        notifications[key] = { icon: "🏷️",
          title: "Trail payout received",
          body: "You received 🪙 " + fmtCredits(amount) +
            " trail commission (5%) for " + date +
            ". See Merchant Panel → Tags & Trail.",
          ts, read: false, type: "renewal",
          fromUid: "", fromName: "HeyChum" };
      }
      next.trailPending = pending;
      if (paid > 0) {
        next.credits = balance;
        next.coinHistory = history;
        next.notifications = notifications;
        next.trailAllTime =
          (Number(cur.trailAllTime) || 0) + paid;
        // Renewal points count PAID trail only.
        if (isSellerRole(cur.role) && cur.cycle && cur.cycle.start) {
          const cycle = { ...cur.cycle,
            tasks: { ...(cur.cycle.tasks || {}) } };
          cycle.tasks.trailCommission =
            (Number(cycle.tasks.trailCommission) || 0) + paid;
          cycle.trailCycle =
            (Number(cycle.trailCycle) || 0) + paid;
          cycle.points = renewalTaskPoints(cycle.tasks).total;
          next.cycle = cycle;
        }
      }
      return next;
    });
    if (result.committed && paid > 0 && uid === myUid && me) {
      const fresh = result.snapshot.val() || {};
      me.credits = Number(fresh.credits) || 0;
      me.trailAllTime = Number(fresh.trailAllTime) || 0;
      me.trailPending = fresh.trailPending || {};
      if (fresh.cycle) me.cycle = fresh.cycle;
      renderMe();
      toast("🏷️ Trail payout received: 🪙 " + fmtCredits(paid) +
        " (5% daily, Nepal time)", 5500);
    }
    return paid;
  } catch (e) { return 0; /* next open / spend retries */ }
  finally { trailSettleInFlight.delete(uid); }
}
// Settle one seller's cycle: init if missing, warn below minimum
// at 7/1 days left, renew (>=300) or remove role (<300) at cycle
// end. The cycle-start claim makes seller+Owner sweeps idempotent:
// only the client that flips the cycle notifies/decides.
const renewalSweepInFlight = new Set();
async function checkSellerRenewal(uid, knownProfile) {
  if (!uid || renewalSweepInFlight.has(uid)) return;
  renewalSweepInFlight.add(uid);
  try {
    let profile = knownProfile || null;
    if (!profile) {
      const snap = await db.ref("users/" + uid).once("value");
      if (!snap.exists()) return;
      profile = snap.val();
    }
    if (!isSellerRole(profile.role)) return;
    const decision = renewalDecision(profile, now());
    if (decision.action === "init") {
      // Existing sellers (no roleSince yet) start their first
      // cycle now; a recent roleSince anchors the cycle start.
      const start = profile.roleSince &&
        now() - profile.roleSince < CYCLE_MS
        ? profile.roleSince : now();
      const updates = { cycle: freshCycle(start) };
      if (!profile.roleSince) updates.roleSince = start;
      await db.ref("users/" + uid).update(updates).catch(() => {});
      if (uid === myUid && me) {
        me.cycle = updates.cycle;
        if (!me.roleSince) me.roleSince = start;
      }
      await ensureChainTagForSeller(uid, profile);
      return;
    }
    if (decision.action === "active") {
      await ensureChainTagForSeller(uid, profile);
      if (decision.warn) {
        const flag = decision.warn === 1 ? "warn1" : "warn7";
        await db.ref("users/" + uid + "/cycle/" + flag).set(true)
          .catch(() => {});
        const body = "⚠️ Renewal warning: you have " +
          decision.points + " / " + RENEWAL_MIN_POINTS +
          " points and " + decision.daysLeft + " day(s) left. " +
          "Reach " + RENEWAL_MIN_POINTS + " points to keep your " +
          roleName(profile.role) + " role — sell coins, play games, " +
          "send gifts, invite friends.";
        if (uid === myUid) {
          notifySelf("⚠️", "Seller renewal warning", body, "renewal");
          toast(body, 6000);
        } else {
          notifyUser(uid, "⚠️", "Seller renewal warning", body,
            "renewal");
        }
      }
      return;
    }
    // Cycle ended: claim by flipping the cycle record only if its
    // start is still the one we read (another sweep may have won).
    const oldStart = profile.cycle.start;
    const renewed = decision.action === "renew";
    await db.ref("users/" + uid + "/cycle").once("value")
      .catch(() => null); // prime cache
    const claim = await db.ref("users/" + uid + "/cycle")
      .transaction(cur => {
        if (!cur || cur.start !== oldStart || cur.endedAt) return;
        return renewed ? freshCycle(now())
          : { ...cur, endedAt: now(), endReason: "renewal_failed",
              points: decision.points };
      }).catch(() => ({ committed: false }));
    if (!claim.committed) return;
    const name = profile.username || "seller";
    if (renewed) {
      await db.ref("users/" + uid + "/roleSince").set(now())
        .catch(() => {});
      // Renewal renews the 30-day chain tag under the upline.
      await ensureChainTagForSeller(uid, profile, true);
      const tier = tierForPoints(decision.points);
      const body = "✅ Role renewed! You earned " + decision.points +
        " points (" + tier.icon + " " + tier.label + ") — your " +
        roleName(profile.role) + " role continues for a new " +
        "30-day cycle. Minimum " + RENEWAL_MIN_POINTS +
        " points to renew again.";
      if (uid === myUid) {
        if (me) { me.cycle = freshCycle(now()); me.roleSince = now(); }
        notifySelf("✅", "Seller role renewed", body, "renewal");
        toast(body, 6000);
      } else {
        notifyUser(uid, "✅", "Seller role renewed", body, "renewal");
      }
      return;
    }
    // Below minimum: role removed, coins kept (frozen — no panel
    // until a role is granted again, which starts a fresh cycle).
    await db.ref("users/" + uid + "/role").transaction(cur =>
      isSellerRole(cur) ? null : cur).catch(() => {});
    await db.ref("tags/" + uid).remove().catch(() => {});
    const body = "❌ Your " + roleName(profile.role) +
      " role was removed: " + decision.points + " / " +
      RENEWAL_MIN_POINTS + " points in the 30-day cycle. Your " +
      "coins are kept. You can apply again from Become a Seller.";
    if (uid === myUid) {
      if (me) me.role = null;
      notifySelf("❌", "Seller role removed", body, "renewal");
      toast(body, 7000);
      $("merchant-modal").classList.add("hidden");
      renderMe();
    } else {
      notifyUser(uid, "❌", "Seller role removed", body, "renewal");
    }
    if (!isFounder())
      notifyOwner("❌", "Seller role removed (renewal)",
        name + " (" + roleName(profile.role) + ") earned only " +
        decision.points + " / " + RENEWAL_MIN_POINTS +
        " points — role removed, coins kept.", "renewal");
    else
      notifySelf("❌", "Seller role removed (renewal)",
        name + " (" + roleName(profile.role) + ") earned only " +
        decision.points + " / " + RENEWAL_MIN_POINTS +
        " points — role removed, coins kept.", "renewal",
        uid, name);
  } catch (e) { /* best effort; next sweep retries */ }
  finally { renewalSweepInFlight.delete(uid); }
}
const checkMyRenewal = () =>
  (me && isSeller()) ? checkSellerRenewal(myUid, me) : Promise.resolve();
function updateNotificationBadges() {
  const unread = myNotifications.filter(n => !n.read).length;
  [["notifications-badge"]].forEach(([id]) => {
    const badge = $(id);
    if (!badge) return;
    badge.textContent = unread > 99 ? "99+" : unread;
    badge.classList.toggle("hidden", unread === 0 || !hcPrefs.notifications);
  });
}
function setupNotifications() {
  if (notificationsRef) notificationsRef.off();
  notificationsRef = db.ref("users/" + myUid + "/notifications")
    .orderByChild("ts").limitToLast(50);
  notificationsRef.on("value", (snap) => {
    const list = [];
    snap.forEach(child => list.push({ id: child.key, ...child.val() }));
    myNotifications = list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    updateNotificationBadges();
    if (!$("view-notifications").classList.contains("hidden"))
      renderNotifications();
  });
}
function renderNotifications() {
  const list = $("notifications-list");
  if (!list) return;
  list.innerHTML = myNotifications.length ? myNotifications.map(n => `
    <button class="card-row notif-row${n.read ? "" : " unread"}" data-notif="${esc(n.id)}">
      <span class="notif-icon">${esc(n.icon || "🔔")}</span>
      <span class="card-info">
        <span class="card-name">${esc(n.title || "Notification")}</span>
        <span class="card-sub">${esc(n.body || "")}</span>
        <span class="card-sub">${n.ts ? fmtDate(n.ts) + " · " + fmtTime(n.ts) : ""}</span>
      </span>
      ${n.read ? "" : '<span class="notif-dot"></span>'}
    </button>`).join("")
    : `<p class="empty-note">No notifications yet 🔔</p>`;
  list.querySelectorAll("[data-notif]").forEach(el =>
    el.addEventListener("click", () => openNotification(el.dataset.notif)));
}
async function openNotification(id) {
  const n = myNotifications.find(x => x.id === id);
  if (!n) return;
  if (!n.read) {
    n.read = true; // optimistic; live listener confirms
    updateNotificationBadges();
    renderNotifications();
    db.ref("users/" + myUid + "/notifications/" + id)
      .update({ read: true }).catch(() => {});
  }
  const type = n.type || "";
  if (type === "streak") {
    showView("profile");
    openStreakSheet(me, true);
  } else if (type === "follow") {
    if (n.fromUid) openUserModal(n.fromUid); else showView("profile");
  } else if (type === "friend_request" || type === "friend_accepted") {
    showView("friends");
  } else if (type === "pm") {
    if (n.fromUid) openPM(n.fromUid); else showView("friends");
  } else if (type === "coin_order") {
    if (isSeller()) { openMerchantPanel(); showMerchantTab("orders"); }
    else if (canUseStaffPanel()) openStaffPanel();
    else { sellersReturnView = "notifications"; showView("sellers"); }
  } else if (["gift", "credits", "merchant_buy", "referral"].includes(type)) {
    openCoinHistory();
  } else if (type === "role_application") {
    // Target upline → their panel queue; applicant's own
    // "Application sent" confirmation → their status page.
    if (isFounder()) openAdminPanel();
    else if (isSeller()) openMerchantPanel();
    else if (isNormalUser()) openBecomeMerchant();
    else showView("feed");
  } else if (type === "stock_request" ||
             type === "problem_report") {
    if (isFounder()) openAdminPanel();
    else if (isSeller()) openMerchantPanel();
    else showView("feed");
  } else if (type === "renewal") {
    if (canUseSellerPanel()) openMerchantPanel();
    else if (isNormalUser()) openBecomeMerchant();
    else showView("profile");
  } else if (["role_decision", "stock_decision",
              "role_cancelled", "role_expired",
              "stock_expired"].includes(type)) {
    if (canUseSellerPanel()) openMerchantPanel();
    else if (isNormalUser()) openBecomeMerchant();
    else showView("profile");
  } else if (type === "problem_solved") {
    openHelp();
  } else if (type === "broadcast") {
    showView("chatrooms");
  } else {
    showView("feed");
  }
}
async function markAllNotificationsRead() {
  const unread = myNotifications.filter(n => !n.read);
  if (!unread.length) return toast("No unread notifications 🔔");
  const updates = {};
  unread.forEach(n => { updates[n.id + "/read"] = true; n.read = true; });
  updateNotificationBadges();
  renderNotifications();
  try {
    await db.ref("users/" + myUid + "/notifications").update(updates);
    toast("🔔 All notifications marked read");
  } catch (e) { /* live listener will re-sync the true state */ }
}
/* Coins wallet categories (owner sample idea, HeyChum design):
   category selector maps to our coinHistory types. Contest /
   level-bonus have no entries yet — they show an honest empty
   list until those features exist. */
const COIN_HISTORY_CATEGORIES = {
  all: null,
  transfer: ["transfer_in", "transfer_out"],
  gift: ["gift_sent", "gift_received"],
  game: ["game_solo", "game_bot", "refund"],
  reward: ["signup", "daily", "spin", "referral", "admin_add", "streak"],
  contest_funding: ["contest_funding"],
  contest_refund: ["contest_refund", "contest_prize"],
  daily_reward: ["spin", "daily", "streak", "vip_daily"],
  level_bonus: [],
  purchase: ["frame_buy", "bubble_buy", "emoji_pack_buy", "vip_buy", "lucky_ticket", "red_envelope_sent", "merchant_buy", "merchant_sale", "merchant_stock", "escrow_reserve",
    "role_fee", "stock_move", "stock_merge", "admin_remove"],
  trail: ["trail"],
  room: ["room_create", "house_fee"]
};
const COIN_HISTORY_ICONS = {
  signup: "🎉", daily: "🎁", spin: "🎡", streak: "🔥", referral: "🎁", game_solo: "🎮", game_bot: "🃏",
  house_fee: "🏦", gift_sent: "🎁", gift_received: "🎁",
  transfer_in: "💸", transfer_out: "💸", admin_add: "👑",
  admin_remove: "👑", room_create: "🏠", refund: "↩️",
  contest_funding: "🎉", contest_prize: "🏆", contest_refund: "↩️",
  merchant_sale: "🏪", merchant_buy: "🏪", merchant_stock: "🏪", escrow_reserve: "🛡️", frame_buy: "🖼️",
  bubble_buy: "💬", emoji_pack_buy: "😀", vip_buy: "⭐", vip_daily: "⭐", lucky_ticket: "🎟️", lucky_win: "🏆", lucky_refund: "↩️", red_envelope_sent: "🧧", red_envelope_grab: "🧧", red_envelope_refund: "↩️",
  role_fee: "🎖️", stock_move: "🔄", stock_merge: "🏪", trail: "🏷️"
};
// ROOM_PURE_START
function slugifyRoomName(name) {
  const slug = String(name || "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24)
    .replace(/-+$/g, "");
  return slug || "room";
}
function minutesLeft(untilTs, atTs) {
  return Math.max(0, Math.ceil(((untilTs || 0) - (atTs || 0)) / 60000));
}
function coinHistoryMatches(entry, filter, category, atTs) {
  if (!entry) return false;
  const types = COIN_HISTORY_CATEGORIES[category || "all"];
  if (types && !types.includes(entry.type)) return false;
  const amount = Number(entry.amount) || 0;
  const ts = Number(entry.ts) || 0;
  const at = atTs || Date.now();
  if (filter === "in") return amount > 0;
  if (filter === "out") return amount < 0;
  if (filter === "week") return ts >= at - 7 * 86400000;
  if (filter === "30d") return ts >= at - 30 * 86400000;
  return true;
}
function fmtShortCoins(n) {
  const v = Math.abs(Number(n) || 0);
  const trim = (x) => (Math.round(x * 10) / 10).toString().replace(/\.0$/, "");
  if (v >= 1e9) return trim(v / 1e9) + "B";
  if (v >= 1e6) return trim(v / 1e6) + "M";
  if (v >= 1e3) return trim(v / 1e3) + "K";
  return fmtCredits(v);
}

/* Daily streak (v19u): open app daily (LOCAL date) counts,
   miss a day resets to 1. Milestone bonuses ONLY, per
   30-day cycle: day 7=5,000, 14=10,000, 21=15,000,
   30=30,000. After day 30 a new cycle starts while the
   total streak keeps counting (31, 32, ...). Daily Spin
   is separate and unchanged. */
const STREAK_BONUSES = { 7: 5000, 14: 10000, 21: 15000, 30: 30000 };
const streakBonuses = () => coinControlStreakBonuses(coinControl);
function localDateStr(d) {
  d = d || new Date();
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function dateStrToMs(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(ms);
  return (d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 &&
    d.getUTCDate() === +m[3]) ? ms : null;
}
function dateDiffDays(fromStr, toStr) {
  const a = dateStrToMs(fromStr), b = dateStrToMs(toStr);
  return (a == null || b == null) ? null : Math.round((b - a) / 86400000);
}
const streakCycleDay = (count) =>
  count > 0 ? ((count - 1) % 30) + 1 : 0;
function nextStreakBonus(count, bonuses) {
  bonuses = bonuses || streakBonuses();
  const cycle = streakCycleDay(count);
  for (const day of [7, 14, 21, 30])
    if (cycle < day) return { cycleDay: day,
      amount: bonuses[day], daysUntil: day - cycle };
  // cycle day 30 (or a milestone just claimed handled by
  // cycle<day above for 7/14/21): next is day 7 of new cycle.
  return { cycleDay: 7, amount: bonuses[7],
    daysUntil: 30 - cycle + 7 };
}
function planStreak(streak, today, bonuses) {
  bonuses = bonuses || STREAK_BONUSES;
  const s = streak || {};
  const prev = Math.max(0, Math.floor(Number(s.count) || 0));
  const diff = dateDiffDays(s.lastDate, today);
  if (diff === 0 || (diff != null && diff < 0))
    return { changed: false, count: prev,
      cycleDay: streakCycleDay(prev), bonus: 0, claimKey: "" };
  const count = diff === 1 ? Math.max(1, prev) + 1 : 1;
  const cycleDay = streakCycleDay(count);
  const bonus = bonuses[cycleDay] || 0;
  return { changed: true, count, cycleDay, bonus,
    reset: diff !== 1 && prev > 0,
    claimKey: bonus ? "streak_" + today.replace(/-/g, "") +
      "_" + cycleDay : "" };
}
/* Displayed streak: a streak whose last login was before
   yesterday is already broken (next login resets to 1). */
function streakCountOf(u, today) {
  const s = (u && u.streak) || {};
  const count = Math.max(0, Math.floor(Number(s.count) || 0));
  if (!count) return 0;
  const diff = dateDiffDays(s.lastDate, today || localDateStr());
  return (diff == null || diff > 1) ? 0 : count;
}
// ROOM_PURE_END
function requireFounder() {
  if (isFounder()) return true;
  toast("Owner access only 👑");
  const modal = $("admin-modal");
  if (modal) modal.classList.add("hidden");
  return false;
}
// Owner or Staff user-profile editing. Staff cannot edit
// Owner/Staff/self and gets no coin/role/Verified controls.
function requireUserEditor(target) {
  if (!canEditUsers()) {
    toast("Owner/Staff access only 🛡️");
    const modal = $("admin-modal");
    if (modal) modal.classList.add("hidden");
    return false;
  }
  if (target && !canEditTarget(target)) {
    adminError("Staff cannot edit the Owner or another Staff member.");
    return false;
  }
  return true;
}
const editorActorLabel = () => isFounder() ? "Owner" : "Staff";
async function handleBannedAccount() {
  if (bannedHandling) return;
  bannedHandling = true;
  const uid = myUid;
  try {
    if (uid) {
      await Promise.all(allRoomIds().map(roomId =>
        db.ref("rooms/" + roomId + "/presence/" + uid).remove().catch(() => {})));
      await db.ref("users/" + uid).update({ online: false, lastSeen: now() });
    }
  } catch (e) { /* still sign out below */ }
  closeAllChatTabs();
  detachAll();
  clearSavedViewState();
  $("admin-modal").classList.add("hidden");
  $("app-screen").classList.add("hidden");
  hideSplash();
  $("banned-screen").classList.remove("hidden");
  try { await auth.signOut(); } catch (e) { /* banned screen remains visible */ }
}
function ensureNotBanned() {
  if (me && me.banned) {
    handleBannedAccount();
    return false;
  }
  return true;
}

/* ---------------- Auth screens ---------------- */
function fillCountries() {
  const options = COUNTRIES.map(([name, flag]) =>
    `<option value="${esc(name)}"${name === "Nepal" ? " selected" : ""}>${flag} ${esc(name)}</option>`).join("");
  $("su-country").innerHTML = options;
  const adminCountry = $("admin-country-select");
  if (adminCountry) adminCountry.innerHTML = options;
}
function showAuth(which) {
  $("login-card").classList.toggle("hidden", which !== "login");
  $("signup-card").classList.toggle("hidden", which !== "signup");
  $("verify-card").classList.toggle("hidden", which !== "verify");
}

/* ---------------- Email verification ----------------
   New accounts must verify their email before entering the app.
   NOTE: Firebase's free tier sends a verification LINK, not a
   numeric code (a code needs a paid backend/mail service); the
   link verifies the same thing. Accounts created before this
   deploy (no emailVerified flag, older createdAt) are
   grandfathered so existing users are never locked out. */
const EMAIL_VERIFICATION_SINCE = 1797593537000; // 2026-12-18 20:32 JST deploy
function needsEmailVerification(user, profile) {
  if (!user || user.emailVerified) return false;
  if (profile && profile.emailVerified === true) return false;
  // Grandfathered: pre-existing account without the flag.
  if (profile && profile.emailVerified === undefined &&
      (profile.createdAt || 0) < EMAIL_VERIFICATION_SINCE) return false;
  return true;
}
function showVerifyScreen(user, email) {
  verifyUser = user || auth.currentUser;
  hideSplash();
  $("banned-screen").classList.add("hidden");
  $("app-screen").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  showAuth("verify");
  $("verify-email-text").textContent =
    "📧 Verify your email — we sent a verification link to " +
    (email || (verifyUser && verifyUser.email) || "your email") +
    ". Open it, then tap below.";
  authError("verify-error", "");
  updateVerifyResendBtn();
}
function updateVerifyResendBtn() {
  const btn = $("verify-resend-btn");
  if (!btn) return;
  const left = Math.ceil((verifyResendUntil - now()) / 1000);
  if (left > 0) {
    btn.disabled = true;
    btn.textContent = "🔁 Resend email (" + left + "s)";
  } else {
    btn.disabled = false;
    btn.textContent = "🔁 Resend email";
    if (verifyResendTimer) { clearInterval(verifyResendTimer); verifyResendTimer = null; }
  }
}
function startVerifyResendCooldown() {
  verifyResendUntil = now() + 60000;
  updateVerifyResendBtn();
  if (verifyResendTimer) clearInterval(verifyResendTimer);
  verifyResendTimer = setInterval(updateVerifyResendBtn, 1000);
}
async function resendVerificationEmail() {
  const user = auth.currentUser || verifyUser;
  if (!user) return authError("verify-error", "Please sign in again.");
  if (now() < verifyResendUntil) return updateVerifyResendBtn();
  loading(true);
  try {
    await user.sendEmailVerification();
    startVerifyResendCooldown();
    authError("verify-error", "");
    toast("📧 Verification email sent again.");
  } catch (e) {
    authError("verify-error", friendlyAuthError(e));
  } finally { loading(false); }
}
async function checkEmailVerified() {
  const user = auth.currentUser || verifyUser;
  if (!user) return authError("verify-error", "Please sign in again.");
  loading(true);
  try {
    await user.reload();
    if (!user.emailVerified) {
      authError("verify-error",
        "Not verified yet. Open the link in your email, then tap again.");
      return;
    }
    await db.ref("users/" + user.uid + "/emailVerified").set(true)
      .catch(() => {});
    if (me && myUid === user.uid) me.emailVerified = true;
    verifyUser = null;
    toast("✅ Email verified. Welcome to HeyChum!");
    await enterApp(user);
  } catch (e) {
    authError("verify-error", friendlyAuthError(e));
  } finally { loading(false); }
}
function authError(elId, msg) {
  const el = $(elId);
  el.textContent = msg;
  el.classList.toggle("hidden", !msg);
  if (msg) el.scrollIntoView({ behavior: "smooth", block: "center" });
}
function friendlyAuthError(e) {
  const code = (e && e.code) || "";
  if (code.includes("email-already-in-use")) return "That email is already registered. Try signing in.";
  if (code.includes("invalid-email")) return "Please enter a valid email address.";
  if (code.includes("weak-password")) return "Password is too weak — use at least 6 characters.";
  if (code.includes("wrong-password") || code.includes("invalid-credential") || code.includes("invalid-login-credentials"))
    return "Wrong username or password.";
  if (code.includes("user-not-found")) return "Wrong username or password.";
  if (code.includes("too-many-requests")) return "Too many tries. Please wait a bit and try again.";
  if (code.includes("network")) return "Network problem. Check your connection and try again.";
  if (code.includes("operation-not-allowed")) return "Sign-up is not enabled yet. Please try again later.";
  return "Something went wrong (" + (code || "unknown") + "). Please screenshot this and send it to us.";
}

/* Date of birth: Year / Month / Day dropdowns (no calendar sliding) */
const DOB_MONTH_NAMES = ["January","February","March","April","May","June",
  "July","August","September","October","November","December"];
function dobDaysInMonth(year, month) { // month 1-12
  return new Date(year, month, 0).getDate();
}
/* Pure validation: parts -> {ok, iso} or {ok:false, error}.
   Real date only, not in the future, exact 13th birthday reached. */
function dobFromParts(year, month, day, today) {
  year = Number(year); month = Number(month); day = Number(day);
  if (!year || !month || !day)
    return { ok: false, error: "Please choose your date of birth (year, month and day)." };
  if (month < 1 || month > 12 || day < 1 || day > dobDaysInMonth(year, month))
    return { ok: false, error: "That date of birth is not a real date. Please check it." };
  const t = today ? new Date(today) : new Date();
  const dob = new Date(year, month - 1, day);
  if (dob > t)
    return { ok: false, error: "Date of birth cannot be in the future." };
  const thirteenth = new Date(year + 13, month - 1, day);
  if (t < thirteenth)
    return { ok: false, error: "You must be at least 13 years old to join HeyChum." };
  const iso = year + "-" + String(month).padStart(2, "0") + "-" +
    String(day).padStart(2, "0");
  return { ok: true, iso };
}
function fillDobSelects() {
  const ySel = $("su-dob-year"), mSel = $("su-dob-month"), dSel = $("su-dob-day");
  if (!ySel || !mSel || !dSel) return;
  const thisYear = new Date().getFullYear();
  for (let y = thisYear; y >= 1950; y--) {
    const o = document.createElement("option");
    o.value = String(y); o.textContent = String(y);
    ySel.appendChild(o);
  }
  DOB_MONTH_NAMES.forEach((name, i) => {
    const o = document.createElement("option");
    o.value = String(i + 1); o.textContent = name;
    mSel.appendChild(o);
  });
  updateDobDays();
  ySel.addEventListener("change", updateDobDays);
  mSel.addEventListener("change", updateDobDays);
}
function updateDobDays() {
  const ySel = $("su-dob-year"), mSel = $("su-dob-month"), dSel = $("su-dob-day");
  if (!ySel || !mSel || !dSel) return;
  const year = Number(ySel.value) || 2000; // leap-safe default length
  const month = Number(mSel.value) || 1;
  const maxDay = dobDaysInMonth(year, month);
  const prev = Number(dSel.value) || 0;
  dSel.innerHTML = '<option value="">Day</option>';
  for (let d = 1; d <= maxDay; d++) {
    const o = document.createElement("option");
    o.value = String(d); o.textContent = String(d);
    dSel.appendChild(o);
  }
  if (prev >= 1 && prev <= maxDay) dSel.value = String(prev);
}

async function doSignup() {
  authError("signup-error", "");
  const username = $("su-username").value.trim().toLowerCase();
  const password = $("su-password").value;
  const email = $("su-email").value.trim();
  const gender = $("su-gender").value;
  const country = $("su-country").value;
  const dobResult = dobFromParts($("su-dob-year").value,
    $("su-dob-month").value, $("su-dob-day").value);
  const dob = dobResult.ok ? dobResult.iso : "";
  const referral = normalizeReferralCode($("su-referral").value);

  if (!/^[a-z0-9_]{7,20}$/.test(username))
    return authError("signup-error", "Username must be more than 6 characters (7–20): letters, numbers or _ only.");
  if (password.length < 6)
    return authError("signup-error", "Password must be at least 6 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return authError("signup-error", "Please enter a valid email address.");
  if (!dobResult.ok)
    return authError("signup-error", dobResult.error);
  if (!$("su-agree").checked)
    return authError("signup-error", "Please agree to the Terms of Service.");

  loading(true);
  let multiSignup = null;
  let multiAccountCreated = false;
  try {
    const taken = await db.ref("usernames/" + username).once("value");
    if (taken.exists()) {
      loading(false);
      return authError("signup-error", "That username is already taken. Try another one.");
    }
    // Resolve the referral code (= referrer's username) BEFORE
    // creating the account. Invalid/self code: signup still works
    // with the plain 30,000 welcome bonus, just no referral reward.
    let referrerUid = "", referrerName = "";
    if (referral && referral !== username) {
      try {
        const refSnap = await db.ref("usernames/" + referral).once("value");
        if (refSnap.exists() && refSnap.val().uid) {
          referrerUid = refSnap.val().uid;
          referrerName = referral;
        }
      } catch (e) { /* claim re-resolves from profile.referral */ }
    }
    multiSignup = await prepareSignupMultiAccount();
    if (!multiSignup.ok) {
      loading(false);
      return authError("signup-error", multiSignup.message);
    }
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    const uid = cred.user.uid;
    const profile = {
      username, email, gender, country, dob, referral: referral || "",
      avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      bio: "", xp: 0, level: 1, credits: WELCOME_CREDITS,
      giftsReceived: 0, giftsSentValue: 0, gamesPlayedTotal: 0,
      friends: {}, following: {}, followers: {}, footprints: {}, emailVerified: false,
      streak: { count: 0, lastDate: "" },
      createdAt: now(), lastSeen: now(), online: true,
      lastSpin: ""
    };
    await db.ref("users/" + uid).set(profile);
    await db.ref("usernames/" + username).set({ uid, email });
    multiAccountCreated = true;
    recordCoinHistory(uid, WELCOME_CREDITS, "signup", "🎁 Welcome bonus",
      { balanceAfter: WELCOME_CREDITS });
    if (referrerUid && referrerUid !== uid) {
      // Pending referral record; rewarded flips true (and both
      // +20,000s pay out) once this user verifies their email.
      db.ref("referrals/" + uid).set({
        referrerUid, referrerName, username, ts: now(), rewarded: false
      }).catch(() => {});
    }
    // Email verification gate: Firebase free tier sends a LINK
    // (not a numeric code). enterApp also gates on this, so an
    // unverified new account cannot reach the app.
    try {
      await cred.user.sendEmailVerification();
      startVerifyResendCooldown();
    } catch (e) { /* verify screen offers Resend */ }
    showVerifyScreen(cred.user, email);
    let multiWarned = false;
    if (multiSignup && multiSignup.claims.length) {
      multiWarned = multiSignup.claims.some(c => c.decision && c.decision.warn);
      await finalizeMultiAccountClaims(multiSignup.claims,
        multiSignup.context, uid, profile).catch(async () => {
          // Pending slot expires by itself; retry once so the new
          // account is linked to device/IP hashes immediately.
          await finalizeMultiAccountClaims(multiSignup.claims,
            multiSignup.context, uid, profile).catch(() => {});
        });
    }
    if (!multiWarned) toast("📧 Verify your email to enter HeyChum.");
  } catch (e) {
    if (multiSignup && !multiAccountCreated)
      await Promise.all(multiSignup.claims.map(releaseMultiAccountClaim));
    authError("signup-error", friendlyAuthError(e));
  } finally {
    loading(false);
  }
}

async function doLogin() {
  authError("login-error", "");
  const username = $("login-username").value.trim().toLowerCase();
  const password = $("login-password").value;
  if (!username || !password)
    return authError("login-error", "Enter your username and password.");
  loading(true);
  try {
    const snap = await db.ref("usernames/" + username).once("value");
    if (!snap.exists()) {
      loading(false);
      return authError("login-error", "Wrong username or password.");
    }
    const mapping = snap.val() || {};
    const email = mapping.email;
    const pendingEmail = String(mapping.pendingEmail || "").trim();
    const persistence = $("login-remember").checked
      ? firebase.auth.Auth.Persistence.LOCAL
      : firebase.auth.Auth.Persistence.SESSION;
    await auth.setPersistence(persistence);
    try {
      await auth.signInWithEmailAndPassword(email, password);
    } catch (firstError) {
      // Owner-approved email change: if Firebase Auth already
      // moved to the pending email but the DB mapping has not
      // caught up, the pending email must still let them in.
      if (!pendingEmail ||
          pendingEmail.toLowerCase() === String(email || "").toLowerCase())
        throw firstError;
      await auth.signInWithEmailAndPassword(pendingEmail, password);
    }
  } catch (e) {
    authError("login-error", friendlyAuthError(e));
  } finally {
    loading(false);
  }
}

async function doLogout() {
  // Logout always lands on the login page, and a refresh after
  // logout stays on login: clear the saved view first and block
  // every later save (panel observer, beforeunload, visibility)
  // from resurrecting it while sign-out is in flight.
  loggingOut = true;
  multiRecordedKey = "";
  clearSavedViewState();
  try {
    if (myUid) await Promise.race([
      db.ref("users/" + myUid).update({ online: false, lastSeen: now() }),
      new Promise(r => setTimeout(r, 1500))
    ]);
  } catch (e) { /* ignore */ }
  detachAll();
  leaveApp(); // show login now, even if signOut is slow/offline
  try { await auth.signOut(); } catch (e) { /* login screen stays */ }
}

/* ---------------- Presence & session ---------------- */
function setupPresence() {
  const myRef = db.ref("users/" + myUid);
  db.ref(".info/connected").on("value", (snap) => {
    if (snap.val() === true) {
      myRef.onDisconnect().update({ online: false, lastSeen: firebase.database.ServerValue.TIMESTAMP });
      myRef.update({ online: true, lastSeen: now() });
      chatTabs.filter(t => t.kind === "room")
        .forEach(t => joinRoomPresence(t.room));
    }
  });
}

async function enterApp(user) {
  loggingOut = false;
  myUid = user.uid;
  const snap = await db.ref("users/" + myUid).once("value");
  if (!snap.exists()) {
    // Auth account exists but profile missing (interrupted signup) — create a basic one.
    const base = (user.email || "user").split("@")[0].replace(/[^a-z0-9_]/gi, "").toLowerCase() || "user";
    me = {
      username: base, email: user.email || "", gender: "Other", country: "Nepal", dob: "",
      referral: "", avatar: "😀", color: COLORS[0], bio: "", xp: 0, level: 1,
      credits: WELCOME_CREDITS,
      giftsReceived: 0, giftsSentValue: 0, gamesPlayedTotal: 0,
      friends: {}, following: {}, followers: {}, footprints: {}, emailVerified: !!user.emailVerified,
      streak: { count: 0, lastDate: "" },
      createdAt: now(), lastSeen: now(), online: true,
      lastSpin: ""
    };
    await db.ref("users/" + myUid).set(me);
    await db.ref("usernames/" + base).set({ uid: myUid, email: user.email || "" });
    recordCoinHistory(myUid, WELCOME_CREDITS, "signup", "🎁 Welcome bonus",
      { balanceAfter: WELCOME_CREDITS });
  } else {
    me = snap.val();
  }
  // Reconcile an Owner-approved email change: Firebase Auth is
  // the source of truth for the login email. If Auth already
  // moved (user confirmed, or clicked the verification link)
  // sync profile + username mapping so login never breaks.
  if (user.email && me.email &&
      user.email.toLowerCase() !== String(me.email).toLowerCase()) {
    const syncUpdates = {};
    syncUpdates["users/" + myUid + "/email"] = user.email;
    syncUpdates["users/" + myUid + "/emailVerified"] =
      !!user.emailVerified;
    syncUpdates["users/" + myUid + "/pendingEmail"] = null;
    syncUpdates["users/" + myUid + "/pendingEmailSetAt"] = null;
    syncUpdates["users/" + myUid + "/pendingEmailSetBy"] = null;
    if (me.username)
      syncUpdates["usernames/" + me.username] =
        { uid: myUid, email: user.email };
    try {
      await db.ref().update(syncUpdates);
      me.email = user.email;
      me.emailVerified = !!user.emailVerified;
      delete me.pendingEmail;
      delete me.pendingEmailSetAt;
      delete me.pendingEmailSetBy;
    } catch (e) { /* login fallback via pendingEmail still works */ }
  }
  me.friends = me.friends || {};
  me.following = me.following || {}; me.followers = me.followers || {};
  // Record hashed device/IP on login. Existing accounts are
  // grandfathered and login is never blocked by this guard.
  loadCoinControl()
    .then(() => recordMultiAccountAccess(me))
    .catch(() => {});
  if (me.banned) {
    await handleBannedAccount();
    return;
  }
  // Email verification gate for NEW accounts. Existing accounts
  // (no flag, created before the deploy) are grandfathered and
  // get the flag set silently; verified auth users get it too.
  if (needsEmailVerification(user, me)) {
    showVerifyScreen(user, me.email || user.email);
    return;
  }
  if (me.emailVerified !== true) {
    me.emailVerified = true;
    db.ref("users/" + myUid + "/emailVerified").set(true).catch(() => {});
  }
  verifyUser = null;
  bannedHandling = false;
  await loadCoinControl().catch(() => {});
  // Coins only: merge any legacy selling stock into credits once.
  await mergeStockIntoCoins(myUid, me).catch(() => {});
  // Referral reward pays out once the new user is email-verified
  // (this point is past the verification gate). Fire-and-forget:
  // idempotent via users/{uid}/referralRewardClaimed.
  maybeClaimReferralReward(user).catch(() => {});
  // Seller renewal: init/settle my 30-day cycle on login.
  checkMyRenewal().catch(() => {});
  $("banned-screen").classList.add("hidden");
  $("auth-screen").classList.add("hidden");
  $("app-screen").classList.remove("hidden");
  // Splash stays up until the saved view is restored below, so a
  // refresh never flashes the Feed/home page first.
  setupPresence();
  // Keep my profile fresh (credits/xp/friends change from many places)
  myProfileRef = db.ref("users/" + myUid);
  myProfileRef.on("value", (s) => {
    if (!s.exists()) return;
    me = s.val();
    me.friends = me.friends || {};
  me.following = me.following || {}; me.followers = me.followers || {};
    if (me.banned) { handleBannedAccount(); return; }
    renderMe();
    if (!canEditUsers()) $("admin-modal").classList.add("hidden");
  });
  setupNotifications();
  // Friend request badge
  db.ref("friendRequests/" + myUid).on("value", (s) => {
    const n = s.exists() ? Object.keys(s.val()).length : 0;
    const badge = $("friends-badge");
    badge.textContent = n;
    badge.classList.toggle("hidden", n === 0);
  });
  // Room online counts (real presence) + custom/official rooms list.
  ROOMS.forEach(room => watchRoomCount(room.id));
  db.ref("customRooms").on("value", (s) => {
    customRooms = s.exists() ? s.val() : {};
    customRoomsLoaded = true;
    Object.keys(customRooms).forEach(watchRoomCount);
    // v20s: keep every open custom-room tab fresh; a deleted
    // room closes its tab (next tab opens if it was active).
    let deletedOpenRoom = false;
    [...chatTabs].forEach(tab => {
      if (tab.kind !== "room" || !tab.room.custom) return;
      if (!customRooms[tab.room.id]) {
        deletedOpenRoom = true;
        closeChatTab(tab.key);
      } else {
        tab.room = normalizeCustomRoom(tab.room.id,
          customRooms[tab.room.id]);
      }
    });
    if (deletedOpenRoom)
      toast("This room was deleted by Admin/Owner staff.");
    if (currentRoom && currentRoom.custom) {
      const tab = activeChatTab();
      if (tab && tab.kind === "room") currentRoom = tab.room;
      $("room-title").innerHTML = esc(currentRoom.icon + " " + currentRoom.name) +
        (currentRoom.official ? '<span class="official-badge">👑 OFFICIAL</span>' : "");
      refreshRoomEntryBar();
      renderRoomEntryCard();
    }
    renderChatTabs();
    if (!$("view-chatrooms").classList.contains("hidden")) renderRoomList();
    if (isFounder() && !$("admin-modal").classList.contains("hidden"))
      renderAdminRooms();
    if (canUseAdminPanel() && !$("admin-panel-modal").classList.contains("hidden"))
      renderAdminPanelRooms();
  });
  // My favorite rooms (quick entry from the Chatrooms tab).
  if (favRoomsRef) favRoomsRef.off();
  favRoomsRef = db.ref("users/" + myUid + "/favRooms");
  favRoomsRef.on("value", (s) => {
    favRooms = (s.exists() && typeof s.val() === "object") ? s.val() : {};
    if (!$("view-chatrooms").classList.contains("hidden")) renderRoomList();
    refreshRoomMoreSheet();
    refreshRoomEntryBar();
  });
  // Country-room game switches (Owner/Staff/Admin controlled), live so
  // enabling/disabling a game applies to everyone in the room.
  db.ref("roomSettings").on("value", (s) => {
    roomSettings = (s.exists() && typeof s.val() === "object") ? s.val() : {};
    refreshRoomMoreSheet();
    if (currentRoom && currentRoom.kind === "country" &&
        !$("games-modal").classList.contains("hidden") && !gameBusy)
      openGames();
  });
  // Store catalogue (custom gifts/frames + removed defaults),
  // live for everyone; only Owner+Staff can write it (UI guard).
  [storeGiftsRef, storeFramesRef, storeBubblesRef,
    storeEmojiPacksRef, giftStatsRef].forEach(r => { if (r) r.off(); });
  storeGiftsRef = db.ref("storeGifts");
  storeGiftsRef.on("value", (snap) => {
    storeGiftOverrides = snap.exists() && typeof snap.val() === "object"
      ? snap.val() : {};
    if (!$("view-store").classList.contains("hidden")) renderStore();
    if (!$("gift-modal").classList.contains("hidden") && !giftPreselect)
      renderGiftGrid();
  });
  storeFramesRef = db.ref("storeFrames");
  storeFramesRef.on("value", (snap) => {
    storeFrameOverrides = snap.exists() && typeof snap.val() === "object"
      ? snap.val() : {};
    if (!$("view-store").classList.contains("hidden")) renderStore();
    renderMe();
  });
  storeBubblesRef = db.ref("storeBubbles");
  storeBubblesRef.on("value", (snap) => {
    storeBubbleOverrides = snap.exists() && typeof snap.val() === "object"
      ? snap.val() : {};
    if (!$("view-store").classList.contains("hidden")) renderStore();
  });
  storeEmojiPacksRef = db.ref("storeEmojiPacks");
  storeEmojiPacksRef.on("value", (snap) => {
    storeEmojiPackOverrides = snap.exists() &&
      typeof snap.val() === "object" ? snap.val() : {};
    if (!$("view-store").classList.contains("hidden")) renderStore();
    rebuildEmojiBars();
  });
  giftStatsRef = db.ref("giftStats");
  giftStatsRef.on("value", (snap) => {
    storeGiftStats = snap.exists() && typeof snap.val() === "object"
      ? snap.val() : {};
    if (!$("view-store").classList.contains("hidden") &&
        storeGiftFilter === "popular") renderStore();
  });
  renderMe();
  // Refresh restore: reopen saved tab/room/PM/panel (feed if none).
  // restoringView stops the intermediate navigation overwriting it.
  restoringView = true;
  let restoreOk = false;
  try { await restoreViewState(); restoreOk = true; }
  catch (e) {
    // A restore error must NOT dump the user on Feed/home or
    // overwrite the saved page: keep whatever view restore had
    // already shown and leave the saved state for next refresh.
  }
  finally {
    restoringView = false;
    hideSplash();
    if (restoreOk) saveViewState();
  }
  // Daily streak: counts today's open (local date); milestone
  // bonus auto-claims with popup. After restore so showView's
  // closeAllModals cannot hide the popup.
  checkDailyStreak().catch(() => {});
  settleTrailPending(myUid).catch(() => {}); // Nepal-midnight trail
  // 24h expiry sweep for role applications + coin requests
  // (fire-and-forget; UI also hides expired pendings immediately).
  expireOldApplications();
  if (expirySweepTimer) clearInterval(expirySweepTimer);
  expirySweepTimer = setInterval(() => {
    expireOldApplications();
    checkMyRenewal().catch(() => {});
    checkDailyStreak().catch(() => {}); // app left open past midnight
    settleTrailPending(myUid).catch(() => {});
  }, 60 * 60 * 1000);
}

function leaveApp() {
  closeAllChatTabs();
  clearRedEnvelopePins();
  clearSavedViewState(); // logged out: refresh stays on login
  if (expirySweepTimer) { clearInterval(expirySweepTimer); expirySweepTimer = null; }
  if (botTickTimer) { clearInterval(botTickTimer); botTickTimer = null; }
  botGame = null;
  botGameRoomId = null;
  if (myProfileRef) { myProfileRef.off(); myProfileRef = null; }
  if (favRoomsRef) { favRoomsRef.off(); favRoomsRef = null; }
  [storeGiftsRef, storeFramesRef, storeBubblesRef,
    storeEmojiPacksRef, giftStatsRef].forEach(r => { if (r) r.off(); });
  storeGiftsRef = storeFramesRef = storeBubblesRef = null;
  storeEmojiPacksRef = giftStatsRef = null;
  storeGiftOverrides = {}; storeFrameOverrides = {};
  storeBubbleOverrides = {}; storeEmojiPackOverrides = {};
  storeGiftStats = {};
  hidePremiumGift();
  favRooms = {};
  if (notificationsRef) { notificationsRef.off(); notificationsRef = null; }
  myNotifications = [];
  pmNotifyAt = {};
  updateNotificationBadges();
  adminUsers = {};
  adminSelectedUid = null;
  lastRoomUsers = {};
  currentRoomTopic = "";
  currentRoomLocked = false;
  currentRoomSilenced = false;
  currentMutedUntil = 0;
  $("admin-modal").classList.add("hidden");
  $("admin-panel-modal").classList.add("hidden");
  $("staff-modal").classList.add("hidden");
  $("merchant-modal").classList.add("hidden");
  $("become-merchant-modal").classList.add("hidden");
  $("help-modal").classList.add("hidden");
  $("referral-modal").classList.add("hidden");
  $("view-menu").classList.add("hidden");
  menuReturnView = "feed";
  $("view-coin-history").classList.add("hidden");
  $("view-buy-coins").classList.add("hidden");
  $("view-store").classList.add("hidden");
  coinHistoryReturnView = "feed";
  coinHistoryEntries = [];
  coinHistoryLoadError = "";
  closeChatPanels();
  detachAll();
  me = null; myUid = null; currentRoom = null; currentPM = null;
  verifyUser = null; verifyResendUntil = 0;
  if (verifyResendTimer) { clearInterval(verifyResendTimer); verifyResendTimer = null; }
  sentFriendRequests = {}; incomingFriendRequests = {};
  currentViewName = "feed";
  hideSplash();
  $("app-screen").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  showAuth("login");
}


/* ---------------- Multi-tab chat (v20s) ---------------- */
function tabListen(tab, ref, event, cb) {
  ref.on(event, cb);
  tab.listeners.push({ ref, event, cb });
}
function detachChatTab(tab) {
  (tab.listeners || []).forEach(l => {
    try { l.ref.off(l.event, l.cb); } catch (e) { /* already off */ }
  });
  tab.listeners = [];
}
const isChatTabVisible = (tab) => !!tab &&
  tab.key === activeChatTabKey &&
  currentViewName === (tab.kind === "room" ? "room" : "pm");
function renderChatTabs(scrollActive) {
  const bar = $("chat-tab-bar");
  const list = $("chat-tab-list");
  if (!bar || !list) return;
  bar.classList.toggle("hidden", !me);
  document.querySelectorAll("#chat-tab-bar .main-tab[data-tab]")
    .forEach(t => t.classList.toggle("active",
      t.dataset.tab === currentViewName));
  list.innerHTML = chatTabs.map(tab => {
    const active = tab.key === activeChatTabKey &&
      (currentViewName === "room" || currentViewName === "pm");
    const icon = tab.kind === "room"
      ? '<span class="chat-tab-icon" aria-hidden="true">' +
        esc(tab.room.icon || "💬") + "</span>"
      : avatarHTML(tab.pm);
    const name = tab.kind === "room" ? tab.room.name : tab.pm.username;
    return '<span class="chat-tab' + (active ? " active" : "") + '">' +
      '<button type="button" class="chat-tab-main" data-chat-tab="' +
        esc(tab.key) + '" title="' + esc(name) + '">' + icon +
        '<span class="chat-tab-name">' + esc(name) + "</span>" +
        (tab.unread > 0
          ? '<span class="chat-tab-unread">' +
            (tab.unread > 99 ? "99+" : tab.unread) + "</span>" : "") +
      "</button>" +
      '<button type="button" class="chat-tab-close" data-chat-tab-close="' +
        esc(tab.key) + '" title="Close ' + esc(name) +
        '" aria-label="Close ' + esc(name) + '">✕</button></span>';
  }).join("");
  list.querySelectorAll("[data-chat-tab]").forEach(btn =>
    btn.addEventListener("click", () => activateChatTab(btn.dataset.chatTab)));
  list.querySelectorAll("[data-chat-tab-close]").forEach(btn =>
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeChatTab(btn.dataset.chatTabClose);
    }));
  const activeEl = bar.querySelector(".chat-tab.active");
  if (scrollActive && activeEl && activeEl.scrollIntoView)
    activeEl.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function noteChatTabMessage(tab, m) {
  if (!isChatTabVisible(tab) && m && m.uid !== myUid) {
    tab.unread = (tab.unread || 0) + 1;
    renderChatTabs();
  }
}
function startChatBotTimer() {
  if (botTickTimer) return;
  botTickTimer = setInterval(() => {
    chatTabs.filter(t => t.kind === "room")
      .forEach(t => botGameTick(t.room.id));
  }, 1000);
}
function syncActiveRoomGlobals(tab) {
  currentRoom = tab.room;
  currentPM = null;
  roomEnteredAt = tab.enteredAt;
  currentRoomTopic = tab.topic || "";
  currentRoomWelcome = tab.welcome || "";
  currentRoomAnnouncement = tab.announcement || "";
  currentRoomLocked = !!tab.locked;
  currentRoomSilenced = !!tab.silenced;
  currentMutedUntil = tab.mutedUntil || 0;
  lastRoomUsers = tab.users || {};
  botGame = tab.botGame || null;
  botGameRoomId = tab.room.id;
}
function rebuildRoomMessages(tab) {
  const box = $("room-messages");
  box.innerHTML =
    '<div id="room-entry-card" class="room-entry-card"></div>' +
    '<div class="system-msg">💬 Messages before you joined are not shown.</div>';
  renderRoomEntryCard();
  tab.items.forEach(item => {
    if (item.type === "msg") renderRoomMessage(item.m, item.key, false);
    else if (item.type === "entry") renderRoomEntryBubble(item.u);
    else if (item.type === "exit") renderRoomExitBubble(item.u);
  });
  scrollBottom(box);
}
function rebuildPMMessages(tab) {
  const box = $("pm-messages");
  box.innerHTML = "";
  tab.items.forEach(item => renderPMMessage(item.m, item.key, false));
  scrollBottom(box);
}
function activateChatTab(key, opts) {
  const tab = findChatTab(key);
  if (!tab || !me) return false;
  closeAllModals();
  detachAll(); // view listeners only; tab listeners stay alive
  activeChatTabKey = tab.key;
  tab.unread = 0;
  closeChatPanels();
  if (tab.kind === "room") {
    syncActiveRoomGlobals(tab);
    currentViewName = "room";
    VIEWS.forEach(v => $("view-" + v).classList.toggle("hidden", v !== "room"));
    $("app-header").classList.add("hidden");
    $("room-title").innerHTML = esc(tab.room.icon + " " + tab.room.name) +
      (tab.room.official ? '<span class="official-badge">👑 OFFICIAL</span>' : "");
    $("room-topic").classList.add("hidden");
    $("room-topic").textContent = tab.topic || "";
    refreshRoomEntryBar();
    updateMuteUI();
    $("room-online").textContent =
      Object.keys(tab.users || {}).length + " online";
    $("room-users-panel").classList.add("hidden");
    rebuildRoomMessages(tab);
    renderRoomUsers();
    popChatBar("room-chat-bar");
    watchRedEnvelopePins({ kind: "room", roomId: tab.room.id });
    renderBotGames();
    if (!restoringView && !(opts && opts.noFocus)) $("room-input").focus();
  } else {
    currentPM = tab.pm;
    currentRoom = null;
    pmOpenedAt = tab.openedAt;
    if (pmFriendRequestSentUid !== tab.pm.uid) pmFriendRequestSentUid = null;
    currentViewName = "pm";
    VIEWS.forEach(v => $("view-" + v).classList.toggle("hidden", v !== "pm"));
    $("app-header").classList.add("hidden");
    $("pm-title").innerHTML = vipNameHTML(tab.pm.username, tab.pm) +
      roleBadge(tab.pm.role) + verifiedBadge(tab.pm) + vipBadge(tab.pm);
    $("pm-sub").textContent = presenceLabel(tab.pm);
    rebuildPMMessages(tab);
    popChatBar("pm-chat-bar");
    watchRedEnvelopePins({ kind: "pm", uid: tab.pm.uid });
    if (!restoringView && !(opts && opts.noFocus)) $("pm-input").focus();
  }
  renderChatTabs(true);
  saveViewState();
  return true;
}
function closeChatTab(key) {
  const idx = chatTabs.findIndex(t => t.key === key);
  if (idx < 0) return false;
  const tab = chatTabs[idx];
  const wasActive = tab.key === activeChatTabKey;
  const wasViewing = wasActive && isChatTabVisible(tab);
  detachChatTab(tab);
  if (tab.kind === "room" && myUid) {
    const ref = db.ref("rooms/" + tab.room.id + "/presence/" + myUid);
    try { ref.onDisconnect().cancel(); } catch (e) { /* ignore */ }
    ref.remove().catch(() => {});
  }
  chatTabs.splice(idx, 1);
  if (!chatTabs.some(t => t.kind === "room") && botTickTimer) {
    clearInterval(botTickTimer); botTickTimer = null;
  }
  if (wasActive) {
    const next = chatTabs[Math.min(idx, chatTabs.length - 1)] || null;
    activeChatTabKey = next ? next.key : null;
    if (wasViewing) {
      if (next) return activateChatTab(next.key);
      currentRoom = null; currentPM = null;
      botGame = null; botGameRoomId = null;
      clearRedEnvelopePins();
      showView(tab.kind === "room" ? "chatrooms" : "friends");
      renderChatTabs();
      return true;
    }
    currentRoom = null; currentPM = null;
  }
  renderChatTabs();
  saveViewState();
  return true;
}
function closeAllChatTabs() {
  chatTabs.forEach(tab => {
    detachChatTab(tab);
    if (tab.kind === "room" && myUid)
      db.ref("rooms/" + tab.room.id + "/presence/" + myUid)
        .remove().catch(() => {});
  });
  chatTabs = [];
  activeChatTabKey = null;
  if (botTickTimer) { clearInterval(botTickTimer); botTickTimer = null; }
  botGame = null; botGameRoomId = null;
  renderChatTabs();
}
function chatTabLimitToast() {
  toast("💬 Max " + MAX_CHAT_TABS +
    " open chats. Close a tab first ✕");
}
function createRoomTab(room) {
  const tab = {
    key: chatTabKeyOf("room", room.id), kind: "room", room,
    unread: 0, enteredAt: now(), items: [], seen: {}, listeners: [],
    users: {}, topic: "", welcome: "", announcement: "",
    locked: false, silenced: false,
    mutedUntil: 0, botGame: null
  };
  tab.items.push({ type: "entry", u: {
    username: me.username, avatar: me.avatar, color: me.color,
    level: levelFromXP(me.xp), role: me.role || "",
    equippedFrame: me.equippedFrame || "",
    equippedBubble: me.equippedBubble || "",
    emailVerified: !!me.emailVerified, ...vipSnapshot(me)
  }});
  chatTabs.push(tab);
  joinRoomPresence(room);
  startChatBotTimer();
  const msgsRef = db.ref("rooms/" + room.id + "/messages")
    .orderByChild("ts").startAt(tab.enteredAt).limitToLast(200);
  tabListen(tab, msgsRef, "child_added", (snap) => {
    const m = snap.val();
    if (!m || tab.seen[snap.key] || !(Number(m.ts) >= tab.enteredAt)) return;
    tab.seen[snap.key] = true;
    tab.items.push({ type: "msg", m, key: snap.key });
    if (tab.items.length > 300) tab.items.splice(0, tab.items.length - 300);
    if (isChatTabVisible(tab)) {
      renderRoomMessage(m, snap.key, true);
      scrollBottom($("room-messages"));
    } else noteChatTabMessage(tab, m);
  });
  tabListen(tab, db.ref("rooms/" + room.id + "/botgame"), "value", (snap) => {
    tab.botGame = snap.exists() ? snap.val() : null;
    if (isChatTabVisible(tab)) {
      botGame = tab.botGame; botGameRoomId = room.id;
      renderBotGames();
    }
    botGameTick(room.id);
  });
  const presRef = db.ref("rooms/" + room.id + "/presence");
  tabListen(tab, presRef, "value", (snap) => {
    tab.users = snap.exists() ? snap.val() : {};
    if (isChatTabVisible(tab)) {
      lastRoomUsers = tab.users;
      $("room-online").textContent = Object.keys(tab.users).length + " online";
      renderRoomUsers();
      renderRoomEntryCard();
      refreshRoomMoreSheet();
    }
  });
  tabListen(tab, presRef, "child_added", (snap) => {
    if (!snap.key || snap.key === myUid) return;
    const u = snap.val() || {};
    if (!((Number(u.ts) || 0) > tab.enteredAt + 400)) return;
    tab.items.push({ type: "entry", u });
    if (isChatTabVisible(tab)) {
      renderRoomEntryBubble(u);
      scrollBottom($("room-messages"));
    }
  });
  tabListen(tab, presRef, "child_removed", (snap) => {
    if (!snap.key || snap.key === myUid) return;
    const u = snap.val() || {};
    tab.items.push({ type: "exit", u });
    if (isChatTabVisible(tab)) {
      renderRoomExitBubble(u);
      scrollBottom($("room-messages"));
    }
  });
  [["topic", "topic"], ["welcome", "welcome"],
   ["announcement", "announcement"]].forEach(([node, field]) => {
    tabListen(tab, db.ref("rooms/" + room.id + "/" + node), "value", (snap) => {
      tab[field] = snap.exists() ? String(snap.val() || "") : "";
      if (isChatTabVisible(tab)) {
        syncActiveRoomGlobals(tab);
        $("room-topic").textContent = tab.topic;
        renderRoomEntryCard();
        refreshRoomMoreSheet();
      }
    });
  });
  tabListen(tab, db.ref("rooms/" + room.id + "/muted/" + myUid),
    "value", (snap) => {
      tab.mutedUntil = snap.exists() ? Number(snap.val()) || 0 : 0;
      if (isChatTabVisible(tab)) {
        currentMutedUntil = tab.mutedUntil;
        updateMuteUI();
      }
    });
  [["locked", "locked"], ["silenced", "silenced"]]
    .forEach(([node, field]) => {
      tabListen(tab, db.ref("rooms/" + room.id + "/" + node),
        "value", (snap) => {
          tab[field] = snap.exists() && snap.val() === true;
          if (isChatTabVisible(tab)) {
            syncActiveRoomGlobals(tab);
            updateMuteUI();
            refreshRoomMoreSheet();
            renderRoomEntryCard();
          }
        });
    });
  tabListen(tab, db.ref("rooms/" + room.id + "/banned/" + myUid),
    "value", (snap) => {
      if (isStaff() || (room.custom && room.ownerUid === myUid)) return;
      if (snap.exists() && snap.val()) {
        toast("🚫 You are banned from " + room.name + ".");
        closeChatTab(tab.key);
      }
    });
  tabListen(tab, db.ref("rooms/" + room.id + "/kicked/" + myUid),
    "value", (snap) => {
      if (isStaff()) return;
      const kickedAt = snap.exists() ? Number(snap.val()) || 0 : 0;
      if (kickedAt > tab.enteredAt && now() - kickedAt < KICK_BAN_MS) {
        toast("👢 You were kicked from " + room.name +
          ". You can re-enter in 10 minutes.");
        closeChatTab(tab.key);
      }
    });
  renderChatTabs();
  return tab;
}
function createPMTab(pm) {
  const tab = {
    key: chatTabKeyOf("pm", pm.uid), kind: "pm", pm,
    unread: 0, openedAt: now(), items: [], seen: {}, listeners: []
  };
  chatTabs.push(tab);
  const ref = db.ref("pm/" + pmKey(myUid, pm.uid) + "/messages")
    .limitToLast(80);
  tabListen(tab, ref, "child_added", (snap) => {
    const m = snap.val();
    if (!m || tab.seen[snap.key]) return;
    tab.seen[snap.key] = true;
    tab.items.push({ type: "msg", m, key: snap.key });
    if (tab.items.length > 200) tab.items.splice(0, tab.items.length - 200);
    if (isChatTabVisible(tab)) {
      renderPMMessage(m, snap.key, true);
      scrollBottom($("pm-messages"));
    } else if ((Number(m.ts) || 0) > tab.openedAt) {
      noteChatTabMessage(tab, m);
    }
  });
  renderChatTabs();
  return tab;
}

/* ---------------- Refresh restore ----------------
   Persist current view (tab / room / PM / panel) so a page refresh
   returns to the same place instead of the login/feed screen.
   Transient UI (games, emoji picker, confirm-armed) is never
   saved. Cleared on logout and on ban. */
const VIEW_STATE_KEY = "heychum_view_state_v1";
const RESTORABLE_PANELS = [
  ["spin-modal", "spin"],
  ["help-modal", "help"], ["become-merchant-modal", "become"],
  ["merchant-modal", "merchant"], ["staff-modal", "staff"],
  ["admin-panel-modal", "admin"], ["admin-modal", "owner"],
  ["referral-modal", "invite"],
  ["about-modal", "about"]
];
function openRestorablePanel() {
  for (const [id, key] of RESTORABLE_PANELS) {
    const el = $(id);
    if (el && !el.classList.contains("hidden")) return key;
  }
  return null;
}
function saveViewState(panelOverride) {
  if (!me || !myUid || restoringView || loggingOut) return;
  let view = currentViewName || "feed";
  if (view === "room" && !currentRoom) view = "chatrooms";
  if (view === "pm" && !currentPM) view = "friends";
  const state = {
    uid: myUid, view,
    roomId: view === "room" && currentRoom ? currentRoom.id : null,
    pmUid: view === "pm" && currentPM ? currentPM.uid : null,
    chatTabs: chatTabs.map(t => t.kind === "room"
      ? { kind: "room", roomId: t.room.id }
      : { kind: "pm", pmUid: t.pm.uid }),
    activeChatTab: activeChatTabKey,
    panel: panelOverride !== undefined ? panelOverride : openRestorablePanel(),
    profileUid: view === "user-profile" && modalUser ? modalUser.uid : null,
    profileReturn: view === "user-profile" ? profileReturn : null,
    returnView: view === "menu" ? menuReturnView
      : view === "coin-history" ? coinHistoryReturnView
      : (view === "buy-coins" || view === "store") ? walletReturnView
      : view === "leaderboard" ? leaderboardReturnView
      : view === "vip" ? vipReturnView
      : view === "lucky-draw" ? luckyReturnView
      : view === "sellers" ? sellersReturnView
      : ["contests", "announcements", "settings"].includes(view) ? "menu"
      : null,
    ts: now()
  };
  try { localStorage.setItem(VIEW_STATE_KEY, JSON.stringify(state)); }
  catch (e) { /* private mode etc. — restore just won't happen */ }
}
function clearSavedViewState() {
  try { localStorage.removeItem(VIEW_STATE_KEY); } catch (e) { /* ignore */ }
}
function readSavedViewState() {
  try {
    const raw = localStorage.getItem(VIEW_STATE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.uid !== myUid) { clearSavedViewState(); return null; }
    return s;
  } catch (e) { return null; }
}
function hideSplash() {
  const el = $("splash-screen");
  if (el) el.classList.add("hidden");
}
async function restoreViewState() {
  const navAtStart = userNavSeq;
  const s = readSavedViewState();
  const tabs = ["feed", "chatrooms", "peoples", "friends", "notifications", "profile", "user-profile", "menu", "coin-history", "buy-coins", "store", "vip", "lucky-draw", "sellers", "leaderboard", "contests", "announcements", "settings"];
  if (!s) { showView("feed"); return; }
  // v20s: reopen every saved chat tab in the background first
  // (presence + listeners), then show the saved view/active tab.
  if (Array.isArray(s.chatTabs)) {
    for (const saved of s.chatTabs.slice(0, MAX_CHAT_TABS)) {
      try {
        if (saved.kind === "room" && saved.roomId &&
            !findChatTab(chatTabKeyOf("room", saved.roomId))) {
          let room = ROOMS.find(r => r.id === saved.roomId) || null;
          if (!room) {
            const snap = await db.ref("customRooms/" + saved.roomId)
              .once("value");
            if (snap.exists())
              room = normalizeCustomRoom(saved.roomId, snap.val());
          }
          if (room) createRoomTab(room);
        } else if (saved.kind === "pm" && saved.pmUid &&
            saved.pmUid !== myUid &&
            !findChatTab(chatTabKeyOf("pm", saved.pmUid))) {
          const snap = await db.ref("users/" + saved.pmUid).once("value");
          if (snap.exists()) {
            const u = snap.val();
            createPMTab({ uid: saved.pmUid, username: u.username,
              avatar: u.avatar, color: u.color,
              level: levelFromXP(u.xp), role: u.role || "",
              online: u.online, presenceStatus: u.presenceStatus,
              lastSeen: u.lastSeen, emailVerified: u.emailVerified,
              equippedFrame: u.equippedFrame || "", vip: u.vip });
          }
        }
      } catch (e) { /* skip a tab that no longer resolves */ }
    }
    if (s.activeChatTab && findChatTab(s.activeChatTab))
      activeChatTabKey = s.activeChatTab;
    else if (chatTabs.length) activeChatTabKey = chatTabs[0].key;
    renderChatTabs();
  }
  if (s.view === "room" && s.roomId) {
    let room = ROOMS.find(r => r.id === s.roomId) || null;
    if (!room) {
      // Custom room: customRooms listener may not have loaded yet.
      try {
        const snap = await db.ref("customRooms/" + s.roomId).once("value");
        if (snap.exists()) room = normalizeCustomRoom(s.roomId, snap.val());
      } catch (e) { /* fall through to feed */ }
    }
    if (room) await openRoom(room);
    if (userNavSeq !== navAtStart) return; // user tapped menu/home meanwhile
    if (!currentRoom) showView("chatrooms"); // deleted room / kicked: room list, not home
  } else if (s.view === "pm" && s.pmUid && s.pmUid !== myUid) {
    await openPM(s.pmUid);
    if (userNavSeq !== navAtStart) return;
    if (!currentPM) showView("friends"); // PM user gone: friends list, not home
  } else if (s.view === "user-profile" && s.profileUid && s.profileUid !== myUid) {
    await openUserModal(s.profileUid,
      s.profileReturn && typeof s.profileReturn === "object"
        ? s.profileReturn : { view: "feed", roomId: null, pmUid: null });
    if (userNavSeq !== navAtStart) return;
    if (currentViewName !== "user-profile") showView("feed");
  } else if (s.view === "coin-history") {
    await openCoinHistory(s.returnView);
  } else if (s.view === "leaderboard") {
    if (tabs.includes(s.returnView) && s.returnView !== "leaderboard")
      leaderboardReturnView = s.returnView;
    showView("leaderboard");
  } else if (s.view === "buy-coins" || s.view === "store") {
    if (tabs.includes(s.returnView) && s.returnView !== s.view)
      walletReturnView = s.returnView;
    if (s.view === "buy-coins") openBuyCoins(true);
    else openStore(true);
  } else {
    if (s.view === "menu" && tabs.includes(s.returnView) &&
        s.returnView !== "menu")
      menuReturnView = s.returnView; // Back returns where they came from
    if (s.view === "vip" && tabs.includes(s.returnView))
      vipReturnView = s.returnView;
    if (s.view === "lucky-draw" && tabs.includes(s.returnView))
      luckyReturnView = s.returnView;
    if (s.view === "sellers" && tabs.includes(s.returnView))
      sellersReturnView = s.returnView;
    showView(tabs.includes(s.view) ? s.view : "feed");
  }
  if (userNavSeq !== navAtStart) return; // manual nav wins over restore
  // Reopen panel/modal on top, permission-checked (no toast on loss).
  switch (s.panel) {
    case "owner": if (isFounder()) openAdminPanel(); break;
    case "admin": if (canUseAdminPanel()) openAdminRoomPanel(); break;
    case "staff": if (canUseStaffPanel()) openStaffPanel(); break;
    case "merchant": if (canUseSellerPanel()) openMerchantPanel(); break;
    case "become": if (isNormalUser()) openBecomeMerchant(); break;
    case "help": openHelp(); break;
    case "coin-history": if (currentViewName !== "coin-history") openCoinHistory(); break;
    case "spin": openSpin(); break;
    case "invite": openReferral(); break;
    case "about": $("about-modal").classList.remove("hidden"); break;
    case "leaderboard": // legacy saved state (pre-v19w panel)
      if (currentViewName !== "leaderboard") showView("leaderboard");
      break;
  }
}

/* ---------------- Navigation ---------------- */
const VIEWS = ["feed", "chatrooms", "room", "peoples", "friends", "notifications", "pm", "profile", "user-profile", "menu", "coin-history", "buy-coins", "store", "vip", "lucky-draw", "sellers", "leaderboard", "contests", "announcements", "settings"];
let vipReturnView = "menu";
let luckyReturnView = "menu";
let sellersReturnView = "menu";
/* Panels/modals sit BELOW the header (z160) and bottom tab bar
   (z170), so ☰ / HeyChum logo / 🔔 / coin pill / bottom tabs stay
   visible and tappable while a panel is open. Every navigation
   closes any open panel first — tapping home/menu/a tab
   while Owner or Merchant panel is open now actually leaves it
   instead of navigating underneath the panel. */
function closeAllModals() {
  document.querySelectorAll(".modal").forEach(m =>
    m.classList.add("hidden"));
  // Cancel an in-flight MPIN prompt so its awaiting flow resolves
  // instead of hanging after the modal is hidden by navigation.
  if (typeof mpinFlow !== "undefined" && mpinFlow &&
      typeof closeMpin === "function") closeMpin(false);
}
function showView(name) {
  closeAllModals();
  currentViewName = name;
  VIEWS.forEach(v => $("view-" + v).classList.toggle("hidden", v !== name));
  document.querySelectorAll("#chat-tab-bar .main-tab[data-tab]")
    .forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  closeChatPanels();
  $("app-header").classList.toggle("hidden", name === "room" || name === "pm");
  // v20s: navigating away keeps open chat tabs (presence +
  // messages continue); only the active context is released.
  if (name !== "room") currentRoom = null;
  if (name !== "pm") currentPM = null;
  if (name !== "room" && name !== "pm") clearRedEnvelopePins();
  detachAll();
  renderChatTabs();
  // Save BEFORE rendering: a render error must never leave the
  // previous page saved, or refresh would return there (home).
  saveViewState();
  try {
    if (name === "chatrooms") renderChatrooms();
    if (name === "peoples") renderPeoples();
    if (name === "feed") renderFeed();
    if (name === "friends") renderFriends();
    if (name === "notifications") renderNotifications();
    if (name === "profile") renderProfile();
    if (name === "user-profile") renderUserProfile();
    if (name === "menu") renderMenuUser();
    if (name === "store") renderStore();
    if (name === "vip") renderVip();
    if (name === "lucky-draw") renderLuckyDraw();
    if (name === "sellers") renderSellers();
    if (name === "leaderboard") renderLeaderboard();
    if (name === "contests") renderContests();
    if (name === "announcements") renderAnnouncements();
    if (name === "settings") renderSettings();
  } catch (e) { /* page stays open; navigation already saved */ }
}

function renderMe() {
  if (!me) return;
  const lvl = levelFromXP(me.xp);
  setAvatarEl($("me-avatar"), me);
  $("me-username").innerHTML = vipNameHTML(me.username, me) + roleBadge(me.role) + verifiedBadge(me) + vipBadge(me);
  $("me-level").textContent = "Lv " + lvl;
  if (typeof updateBalanceDisplays === "function") updateBalanceDisplays();
  $("me-xp-fill").style.width = xpProgress(me.xp) + "%";
  const spinBtn = $("spin-open-btn");
  spinBtn.textContent = me.lastSpin === todayStr() ? "🎡 Spin used ✓" : "🎡 Daily Spin Rewards";
  // Panels live in the ☰ menu only (no doubles on profile);
  // still force-close a panel if the role behind it was lost.
  if (!canEditUsers()) $("admin-modal").classList.add("hidden");
  if (!canUseAdminPanel()) $("admin-panel-modal").classList.add("hidden");
  if (!canUseStaffPanel()) $("staff-modal").classList.add("hidden");
  if (!canUseSellerPanel()) $("merchant-modal").classList.add("hidden");
  if (!isNormalUser()) $("become-merchant-modal").classList.add("hidden");
  // Role/balance/frame changes reflect in an open Store at once
  // (manage section hides the moment Owner/Staff role is lost).
  if (!$("view-store").classList.contains("hidden")) renderStore();
  renderMenuUser();
}

/* ---------------- Main menu page ---------------- */
function renderMenuUser() {
  if (!me) return;
  const lvl = levelFromXP(me.xp);
  setAvatarEl($("menu-avatar"), me);
  $("menu-username").innerHTML = vipNameHTML(me.username, me) + roleBadge(me.role) + verifiedBadge(me) + vipBadge(me);
  // v20l: Star VIP + Lucky Draw live in Store only (no menu cards).
  $("menu-user-level").textContent = "Lv " + lvl;
  $("menu-coin-balance").textContent = fmtShortCoins(me.credits);
  const roleHide = (id, hide) => {
    const el = $(id); if (!el) return;
    el.classList.toggle("hidden", hide);
    el.dataset.roleHidden = hide ? "1" : "";
  };
  roleHide("menu-owner-item", !isFounder());
  roleHide("menu-staff-item", !canUseStaffPanel());
  roleHide("menu-admin-panel-item", !canUseAdminPanel());
  // Earn & Play seller card: seller/founder -> Merchant Panel,
  // normal user -> Become Seller, Staff/Admin -> hidden.
  const sellerCard = $("menu-seller-card");
  if (sellerCard) {
    const hideSeller = isStaffRole() || isAdmin();
    sellerCard.classList.toggle("hidden", hideSeller);
    sellerCard.dataset.roleHidden = hideSeller ? "1" : "";
    if (canUseSellerPanel()) {
      sellerCard.dataset.menu = "seller-panel";
      $("menu-seller-label").textContent = "Merchant Panel";
      $("menu-seller-sub").textContent = isFounder()
        ? "Seller overview" : "Sell coins & renew";
    } else {
      sellerCard.dataset.menu = "become-merchant";
      $("menu-seller-label").textContent = "Become Seller";
      $("menu-seller-sub").textContent = "Merchant / Mentor";
    }
  }
  $("menu-spin-label").textContent =
    me.lastSpin === todayStr() ? "Daily Spin ✓" : "Daily Spin";
  const streakLabel = $("menu-streak-label");
  if (streakLabel) {
    const n = typeof streakCountOf === "function" ? streakCountOf(me) : 0;
    streakLabel.textContent = n > 0 ? "Day " + n + " 🔥" : "Daily login bonus";
  }
  renderStatusPills();
  loadContestBanner();
  filterMenuSearch();
}
/* The menu is a full page view (view-menu), opened by the header
   ☰ button. A tiny inline script in index.html also toggles the
   view sections directly as a fallback if app.js/CDN fails; open
   is idempotent so inline + onclick + this handler firing for one
   tap can never toggle it shut. Back/✕ returns to the view the
   user came from. */
let menuReturnView = "feed";
function goHome() {
  userNavSeq++;
  showView("feed");
  window.scrollTo(0, 0);
}
function openMenu() {
  userNavSeq++;
  if (currentViewName !== "menu") {
    menuReturnView = ["room", "pm"].includes(currentViewName)
      ? "feed" : currentViewName;
  }
  try { renderMenuUser(); } catch (e) { /* page still opens */ }
  showView("menu");
  window.scrollTo(0, 0);
}
function closeMenu() {
  if (currentViewName !== "menu") return;
  const back = VIEWS.includes(menuReturnView) && menuReturnView !== "menu"
    ? menuReturnView : "feed";
  showView(back);
}
function openOwnProfile() {
  userNavSeq++;
  showView("profile");
  window.scrollTo(0, 0);
}
function openNotifications() {
  userNavSeq++;
  showView("notifications");
  window.scrollTo(0, 0);
}
function menuAction(action) {
  closeMenu();
  if (["feed", "chatrooms", "friends", "notifications", "peoples", "profile"].includes(action)) {
    showView(action);
  } else if (action === "create-room") {
    // v19x: no menu entry; rooms are created from the Chatrooms tab.
    if (isStaff()) openCreateRoom();
    else { showView("chatrooms"); toast("➕ Create your room from the Chatrooms tab"); }
  } else if (action === "coin-history") {
    openCoinHistory();
  } else if (action === "buy-coins") {
    walletReturnView = "menu"; openBuyCoins(true);
  } else if (action === "store") {
    walletReturnView = "menu"; openStore(true);
  } else if (action === "leaderboard") {
    leaderboardReturnView = "menu";
    openLeaderboard(true);
  } else if (action === "contests" || action === "announcements" ||
      action === "settings") {
    showView(action);
    window.scrollTo(0, 0);
  } else if (action === "streak") {
    openStreakSheet(me, true);
  } else if (action === "spin") {
    openSpin();
  } else if (action === "invite-friends") {
    openReferral();
  } else if (action === "mpin") {
    openMpinSecurity();
  } else if (action === "owner-panel") {
    if (isFounder()) openAdminPanel();
  } else if (action === "admin-panel") {
    if (canUseAdminPanel()) openAdminRoomPanel();
  } else if (action === "staff-panel") {
    if (canUseStaffPanel()) openStaffPanel();
  } else if (action === "seller-panel") {
    if (canUseSellerPanel()) openMerchantPanel();
  } else if (action === "become-merchant") {
    if (isNormalUser()) openBecomeMerchant();
  } else if (action === "help") {
    openHelp();
  } else if (action === "about") {
    $("about-modal").classList.remove("hidden");
  } else if (action === "logout") {
    if (window.confirm("Log out of HeyChum?")) doLogout();
    return;
  }
  saveViewState(); // panel/page just opened: refresh returns here
}


/* ---------------- Menu search / contests / announcements /
   settings (v19x) ---------------- */
function filterMenuSearch() {
  const input = $("menu-search");
  if (!input) return;
  const q = input.value.trim().toLowerCase();
  let anyVisible = false;
  document.querySelectorAll("[data-menu-section]").forEach(section => {
    let sectionVisible = false;
    section.querySelectorAll("[data-menu]").forEach(item => {
      const roleHidden = item.dataset.roleHidden === "1";
      const hay = ((item.dataset.search || "") + " " +
        item.textContent).toLowerCase();
      const show = !roleHidden && (!q || hay.includes(q));
      item.classList.toggle("hidden", !show);
      if (show) sectionVisible = true;
    });
    section.classList.toggle("hidden", !sectionVisible);
    if (sectionVisible) anyVisible = true;
  });
  const empty = $("menu-search-empty");
  if (empty) empty.classList.toggle("hidden", anyVisible || !q);
}
let contestBannerAt = 0;
/* v19y: optional contest banner photo, compressed like profile
   photos and stored as a data URL on the contest record. */
let contestBannerPhoto = "";
function setContestBannerPhoto(data) {
  contestBannerPhoto = validPhoto(data);
  const img = $("contest-banner-preview");
  const remove = $("contest-banner-remove-btn");
  const add = $("contest-banner-btn");
  if (img) {
    img.src = contestBannerPhoto;
    img.classList.toggle("hidden", !contestBannerPhoto);
  }
  if (remove) remove.classList.toggle("hidden", !contestBannerPhoto);
  if (add) add.textContent = contestBannerPhoto
    ? "📷 Change banner photo" : "📷 Add banner photo";
}
async function handleContestBannerPhoto(file) {
  if (!file) return;
  if (!/^image\//.test(file.type || "")) {
    toast("Please choose an image 📷");
    return;
  }
  toast("Adding banner photo… 📷");
  try {
    setContestBannerPhoto(await compressProfilePhoto(file, "cover"));
    toast("Banner photo added ✓");
  } catch (e) {
    toast("Could not add photo. Try another image.");
  }
}
async function loadContestBanner() {
  const title = $("menu-contest-title"), sub = $("menu-contest-sub");
  if (!title || !sub || now() - contestBannerAt < 60000) return;
  contestBannerAt = now();
  try {
    const snap = await db.ref("contests").limitToLast(50).once("value");
    const list = [];
    if (snap.exists()) snap.forEach(c =>
      list.push({ id: c.key, ...(c.val() || {}) }));
    // Only APPROVED contests appear in the menu banner.
    const active = list
      .filter(c => c.title && contestStatus(c) === "approved" &&
        (!c.endsAt || c.endsAt > now()))
      .sort((x, y) => (x.endsAt || Infinity) - (y.endsAt || Infinity))[0];
    const banner = $("menu-contest-banner");
    const photo = active ? validPhoto(active.bannerPhoto) : "";
    if (banner) {
      banner.classList.toggle("has-photo", !!photo);
      banner.style.backgroundImage = photo
        ? "linear-gradient(180deg, rgba(13,19,48,.05), rgba(13,19,48,.82)), " +
          'url("' + photo + '")'
        : "";
    }
    if (active) {
      title.textContent = "🎉 " + active.title;
      const pool = contestPrizePool(active);
      sub.textContent = (pool
        ? "Prize pool 🪙 " + fmtCredits(pool) + " · " : "") +
        (active.roomName ? active.roomName + " · " : "") + "Tap to join";
    } else {
      if (banner) { banner.classList.remove("has-photo");
        banner.style.backgroundImage = ""; }
      title.textContent = "Contests coming soon";
      sub.textContent = "Tap to see HeyChum contests";
    }
  } catch (e) { contestBannerAt = 0; /* banner keeps default text */ }
}

/* Room contests (v20p): any user creates; pool reserved at
   submit; pending -> Admin/Staff/Owner approve/reject (reject
   refunds); team auto-approved; live ranking from room
   activity; payout at end + unawarded refund. */
let contestBusy = false;
const contestSettling = new Set();
let contestFormReady = false;
let contestRankings = {}; // contestId -> ranking rows
const contestApprover = () => !!(me && contestCanApproveRole(me.role));
function contestRoomsForSelect() {
  const rooms = allRooms().filter(r => !r.custom || r.official ||
    r.ownerUid === myUid ||
    (me && me.favRooms && me.favRooms[r.id]));
  return rooms.length ? rooms : ROOMS;
}
function contestMetricOptions(type) {
  return type === "game"
    ? [["coins", "🪙 Coins spent on games"],
       ["played", "🎮 Games played"], ["won", "🏆 Games won"]]
    : [["coins", "🪙 Coins spent on gifts"],
       ["gifts", "🎁 Gifts sent"]];
}
function updateContestPoolTotal() {
  let pool = 0;
  document.querySelectorAll("[data-contest-prize]").forEach(el =>
    pool += Math.max(0, Math.floor(Number(el.value) || 0)));
  const el = $("contest-pool-total");
  if (el) el.textContent = "🪙 " + fmtCredits(pool) +
    " reserved from your balance";
  return pool;
}
function renderContestPrizeInputs() {
  const places = Math.min(10, Math.max(1,
    Math.floor(Number($("contest-places").value) || 3)));
  const old = {};
  document.querySelectorAll("[data-contest-prize]").forEach(el =>
    old[el.dataset.contestPrize] = el.value);
  const defaults = [50000, 30000, 20000, 10000, 5000,
    3000, 2000, 1000, 1000, 1000];
  $("contest-prizes").innerHTML = Array.from({ length: places },
    (_, i) => `<label>${["🥇","🥈","🥉"][i] || "🏅"} Place ${i + 1} prize (coins)
      <input class="field" type="number" min="1" step="1" inputmode="numeric"
        data-contest-prize="${i + 1}"
        value="${esc(old[i + 1] || defaults[i])}"></label>`).join("");
  document.querySelectorAll("[data-contest-prize]").forEach(el =>
    el.addEventListener("input", updateContestPoolTotal));
  updateContestPoolTotal();
}
function setupContestForm() {
  const roomSel = $("contest-room");
  if (!roomSel) return;
  const roomVal = roomSel.value;
  roomSel.innerHTML = contestRoomsForSelect().map(r =>
    `<option value="${esc(r.id)}">${esc(r.icon || "💬")} ${esc(r.name)}</option>`).join("");
  if (roomVal) roomSel.value = roomVal;
  if (contestFormReady) return;
  contestFormReady = true;
  const typeSel = $("contest-type"), metricSel = $("contest-metric");
  const syncMetric = () => {
    const cur = metricSel.value;
    metricSel.innerHTML = contestMetricOptions(typeSel.value)
      .map(([v, label]) => `<option value="${v}">${label}</option>`).join("");
    if ([...metricSel.options].some(o => o.value === cur))
      metricSel.value = cur;
    $("contest-gift-filter-wrap").classList
      .toggle("hidden", typeSel.value !== "gift");
  };
  typeSel.addEventListener("change", syncMetric);
  syncMetric();
  $("contest-gift-filter").innerHTML =
    `<option value="all">🎁 All gifts</option>` + storeGifts().map(g =>
      `<option value="${esc(g.id)}">${esc(g.emoji)} ${esc(g.name)} · 🪙 ${fmtCredits(g.price)}</option>`).join("");
  $("contest-countries").innerHTML = COUNTRIES.map(([name, flag]) =>
    `<label class="contest-country"><input type="checkbox"
      data-contest-country="${esc(name)}"> ${flag} ${esc(name)}</label>`).join("");
  $("contest-places").innerHTML = Array.from({ length: 10 }, (_, i) =>
    `<option value="${i + 1}"${i === 2 ? " selected" : ""}>${i + 1} place${i ? "s" : ""}</option>`).join("");
  $("contest-places").addEventListener("change", renderContestPrizeInputs);
  renderContestPrizeInputs();
  const pad = n => String(n).padStart(2, "0");
  const localVal = ts => { const d = new Date(ts);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" +
      pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  $("contest-start").value = localVal(now() + 3600000);
  $("contest-end").value = localVal(now() + 86400000);
  $("contest-start-mode").addEventListener("change", e =>
    $("contest-start").classList
      .toggle("hidden", e.target.value !== "schedule"));
  const note = $("contest-create-note");
  if (note && contestApprover())
    note.textContent = "👑 Team contest: approved at once. Prize pool is deducted & reserved from your balance when you submit; unawarded places refund at the end.";
}
function contestPhaseBadge(c) {
  const phase = contestPhase(c, now());
  return { pending: "⏳ Pending approval", approved: "✅ Approved",
    upcoming: "🗓️ Upcoming", live: "🔴 LIVE", ended: "🏁 Ended",
    rejected: "❌ Rejected", paid: "🏆 Paid",
    cancelled: "↩️ Cancelled" }[phase] || phase;
}
function contestRankingHTML(c) {
  const rows = contestRankings[c.id] || [];
  if (contestStatus(c) === "paid" && Array.isArray(c.winners) &&
      c.winners.length)
    return `<div class="contest-ranking"><h4>🏆 Winners</h4>` +
      c.winners.map(w => `<div class="contest-rank-row">
        <span>${["🥇","🥈","🥉"][w.place - 1] || "🏅"} <b>${esc(w.username)}</b>
        ${w.country ? flagOf(w.country) : ""} · score ${fmtCredits(w.score)}</span>
        <b>🪙 ${fmtCredits(w.prize)}</b></div>`).join("") + `</div>`;
  if (!c.roomId || contestStatus(c) !== "approved") return "";
  if (!rows.length)
    return `<div class="contest-ranking"><h4>📊 Live ranking</h4>
      <p class="empty-note">No ranking activity yet in this room.</p></div>`;
  return `<div class="contest-ranking"><h4>📊 Live ranking · ${esc(contestMetricLabel(c))}</h4>` +
    rows.slice(0, 10).map((r, i) => `<div class="contest-rank-row">
      <span>${["🥇","🥈","🥉"][i] || "#" + (i + 1)} <b>${esc(r.username)}</b>
      ${r.country ? flagOf(r.country) : ""}</span>
      <b>${fmtCredits(r.score)}</b></div>`).join("") + `</div>`;
}
function contestCardHTML(c) {
  const phase = contestPhase(c, now());
  const banner = validPhoto(c.bannerPhoto);
  const prizes = contestPrizes(c);
  const pool = contestPrizePool(c);
  const mine = c.createdBy === myUid;
  const countries = Array.isArray(c.countries) && c.countries.length
    ? c.countries.map(x => flagOf(x) + " " + x).join(", ")
    : "🌍 Everyone";
  return `<div class="hc-post-card contest-card${phase === "ended" || phase === "paid" ? " ended" : ""}">
    ${banner ? `<img class="hc-contest-banner-img" src="${banner}" alt="">` : ""}
    <div class="hc-post-head"><b>🎉 ${esc(c.title || "Contest")}</b>
      <span class="hc-post-badge">${contestPhaseBadge(c)}</span></div>
    ${pool ? `<div class="hc-post-prize">🏆 Prize pool: 🪙 ${fmtCredits(pool)} coins</div>` : ""}
    ${c.desc ? `<p class="hc-post-body">${esc(c.desc)}</p>` : ""}
    ${c.roomId ? `<div class="contest-meta">
      <span>💬 ${esc(c.roomName || c.roomId)}</span>
      <span>${c.type === "game" ? "🎮 Game" : "🎁 Gift"} · ${esc(contestMetricLabel(c))}</span>
      ${c.type === "gift" ? `<span>🎁 ${c.giftFilter && c.giftFilter !== "all"
        ? esc(c.giftName || c.giftFilter) : "All gifts"}</span>` : ""}
      <span>${esc(countries)}</span>
      <span>🗓️ ${c.startsAt ? fmtDate(c.startsAt) + " " + fmtTime(c.startsAt) : "Now"}
        → ${c.endsAt ? fmtDate(c.endsAt) + " " + fmtTime(c.endsAt) : ""}</span>
      <span>🏅 ${prizes.map((v, i) => "#" + (i + 1) + " 🪙 " + fmtCredits(v)).join(" · ")}</span>
    </div>` : ""}
    <div class="hc-post-meta">by ${esc(c.createdByName || "HeyChum")}${mine ? " (you)" : ""}
      ${c.status === "pending" ? " · waiting for Admin/Staff/Owner approval" : ""}
      ${c.status === "rejected" && c.rejectReason
        ? " · " + esc(c.rejectReason) : ""}</div>
    ${contestRankingHTML(c)}
    <div class="contest-actions">
      ${c.roomId && contestStatus(c) === "approved"
        ? `<button type="button" class="btn-soft" data-contest-room="${esc(c.roomId)}">💬 Open room</button>` : ""}
      ${contestApprover() && c.status === "pending" ? `
        <button type="button" class="btn-primary" data-approve-contest="${esc(c.id)}">✅ Approve</button>
        <button type="button" class="btn-soft danger-soft" data-reject-contest="${esc(c.id)}">❌ Reject + refund</button>` : ""}
      ${mine && c.status === "pending"
        ? `<button type="button" class="btn-soft danger-soft" data-cancel-contest="${esc(c.id)}">↩️ Cancel + refund</button>` : ""}
      ${contestApprover() && contestStatus(c) !== "paid"
        ? `<button type="button" class="btn-soft danger-soft" data-delete-contest="${esc(c.id)}">🗑️ Delete${pool && c.escrowCoins ? " + refund" : ""}</button>` : ""}
    </div>
  </div>`;
}
async function fetchContestRankings(items) {
  contestRankings = {};
  const rooms = [...new Set(items
    .filter(c => c.roomId && contestStatus(c) === "approved")
    .map(c => c.roomId))];
  const activityByRoom = {};
  for (const roomId of rooms) {
    try {
      const snap = await db.ref("contestActivity/" + roomId)
        .limitToLast(2000).once("value");
      const rows = [];
      if (snap.exists()) snap.forEach(ch =>
        rows.push({ id: ch.key, ...(ch.val() || {}) }));
      activityByRoom[roomId] = rows;
    } catch (e) { activityByRoom[roomId] = []; }
  }
  items.forEach(c => {
    if (c.roomId && contestStatus(c) === "approved")
      contestRankings[c.id] =
        contestRanking(c, activityByRoom[c.roomId] || []);
  });
}
async function renderContests() {
  const box = $("contest-create-box"), list = $("contests-list");
  if (!list || !me) return;
  if (box) box.classList.remove("hidden"); // any user can create
  setupContestForm();
  list.innerHTML = `<p class="empty-note">Loading contests… 🎉</p>`;
  try {
    let items = await fetchContests();
    // Pay out ended approved contests (any client; claim is
    // transactional and payouts are ledger-idempotent).
    for (const c of items) {
      if (contestPhase(c, now()) === "ended" && c.roomId)
        await settleContest(c.id).catch(() => {});
      else if (c.status === "paid" && !c.payoutDone)
        await settleContest(c.id).catch(() => {});
    }
    items = await fetchContests();
    await fetchContestRankings(items);
    const visible = items.filter(c =>
      contestVisibleTo(c, myUid, me.role));
    const pending = visible.filter(c => c.status === "pending")
      .sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
    const approved = visible.filter(c =>
      contestStatus(c) === "approved")
      .sort((x, y) => (x.endsAt || Infinity) - (y.endsAt || Infinity));
    const winners = visible.filter(c => c.status === "paid")
      .sort((x, y) => (y.settledAt || 0) - (x.settledAt || 0)).slice(0, 10);
    const mineOther = visible.filter(c =>
      ["rejected", "cancelled"].includes(c.status))
      .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)).slice(0, 5);
    const section = (title, rows, empty) => rows.length
      ? `<h3 class="section-title">${title}</h3>` + rows.map(contestCardHTML).join("")
      : empty ? `<h3 class="section-title">${title}</h3><p class="empty-note">${empty}</p>` : "";
    list.innerHTML =
      section("⏳ Pending approval", pending, "") +
      section("🎉 Live & upcoming contests", approved,
        "No approved contests yet 🎉 Create one above!") +
      section("🏆 Recent winners", winners, "") +
      section("↩️ Rejected / cancelled", mineOther, "");
    bindContestActions(list);
  } catch (e) {
    list.innerHTML = `<p class="empty-note">Could not load contests. Try again.</p>`;
  }
}
async function fetchContests() {
  const snap = await db.ref("contests").limitToLast(100).once("value");
  const items = [];
  if (snap.exists()) snap.forEach(c =>
    items.push({ id: c.key, ...(c.val() || {}) }));
  return items;
}
function bindContestActions(list) {
  list.querySelectorAll("[data-approve-contest]").forEach(btn =>
    btn.addEventListener("click", () =>
      decideContest(btn.dataset.approveContest, true, btn)));
  list.querySelectorAll("[data-reject-contest]").forEach(btn =>
    btn.addEventListener("click", () =>
      decideContest(btn.dataset.rejectContest, false, btn)));
  list.querySelectorAll("[data-cancel-contest]").forEach(btn =>
    btn.addEventListener("click", () =>
      cancelContest(btn.dataset.cancelContest, btn)));
  list.querySelectorAll("[data-delete-contest]").forEach(btn =>
    btn.addEventListener("click", () =>
      deleteContest(btn.dataset.deleteContest, btn)));
  list.querySelectorAll("[data-contest-room]").forEach(btn =>
    btn.addEventListener("click", () => {
      const room = allRooms().find(r => r.id === btn.dataset.contestRoom);
      if (room) openRoom(room);
      else toast("Room not found 💬");
    }));
}
async function createContest() {
  if (!me || contestBusy || !ensureNotBanned()) return;
  const err = $("contest-error");
  const fail = msg => { err.textContent = msg;
    err.classList.remove("hidden"); };
  const roomSel = $("contest-room");
  const room = contestRoomsForSelect()
    .find(r => r.id === roomSel.value) || null;
  const startMode = $("contest-start-mode").value;
  const startsAt = startMode === "schedule"
    ? new Date($("contest-start").value).getTime() : now();
  const giftFilter = $("contest-gift-filter").value || "all";
  const gift = giftFilter !== "all" ? giftById(giftFilter) : null;
  const check = contestCreateCheck({
    title: $("contest-title").value, desc: $("contest-desc").value,
    roomId: roomSel.value, type: $("contest-type").value,
    metric: $("contest-metric").value, giftFilter,
    countries: [...document.querySelectorAll(
      "[data-contest-country]:checked")]
      .map(el => el.dataset.contestCountry),
    startsAt, endsAt: new Date($("contest-end").value).getTime(),
    prizes: [...document.querySelectorAll("[data-contest-prize]")]
      .map(el => Number(el.value))
  }, me.credits || 0, now());
  if (!check.ok) return fail({
    title: "Write a contest name.", room: "Choose a chatroom.",
    prizes: "Every prize place needs at least 🪙 1 coin.",
    schedule: "End time must be after start time.",
    ended: "End time must be in the future.",
    balance: "Not enough coins — prize pool needs 🪙 " +
      fmtCredits(check.pool) + ", you have 🪙 " +
      fmtCredits(me.credits || 0) + "."
  }[check.reason] || "Check the contest form.");
  err.classList.add("hidden");
  contestBusy = true;
  const btn = $("contest-create-btn");
  btn.disabled = true;
  let deducted = null, contestId = "";
  try {
    // Reserve the whole prize pool from the creator at submit.
    deducted = await adjustUserCredits(myUid, -check.pool, true);
    if (!deducted.committed)
      return fail("Not enough coins — you have 🪙 " +
        fmtCredits(deducted.after) + ".");
    me.credits = deducted.after;
    const auto = contestApprover();
    const ref = db.ref("contests").push();
    contestId = ref.key;
    await ref.set({
      title: check.title, desc: check.desc,
      bannerPhoto: contestBannerPhoto || null,
      roomId: check.roomId, roomName: room ? room.name : check.roomId,
      type: check.type, metric: check.metric,
      giftFilter: check.giftFilter,
      giftName: gift ? gift.name : "",
      countries: check.countries,
      startsAt: check.startsAt, endsAt: check.endsAt, startMode,
      prizes: check.prizes, prizePool: check.pool,
      prize: check.pool, escrowCoins: check.pool,
      status: auto ? "approved" : "pending",
      createdAt: now(), createdBy: myUid,
      createdByName: me.username, createdByRole: me.role || "",
      approvedBy: auto ? myUid : "", approvedAt: auto ? now() : 0
    });
    recordCoinHistory(myUid, -check.pool, "contest_funding",
      "🎉 Contest prize pool reserved: " + check.title,
      { balanceAfter: deducted.after });
    $("contest-title").value = ""; $("contest-desc").value = "";
    setContestBannerPhoto(""); $("contest-banner-input").value = "";
    contestBannerAt = 0;
    if (!auto) notifyOwner("🎉", "Contest pending approval",
      me.username + " created “" + check.title + "” (🪙 " +
      fmtCredits(check.pool) + ") — verify in Contests.",
      "contest_pending").catch(() => {});
    toast(auto ? "🎉 Contest published!"
      : "⏳ Contest submitted — pending Admin/Staff/Owner approval. " +
        "Prize pool 🪙 " + fmtCredits(check.pool) + " reserved.",
      5000);
    renderMe();
    renderContests();
  } catch (e) {
    if (deducted && deducted.committed && !contestId) {
      const back = await adjustUserCredits(myUid, check.pool, false)
        .catch(() => null);
      if (back && back.committed) me.credits = back.after;
    }
    fail("Could not submit contest. Coins refunded if taken. Try again.");
  } finally {
    contestBusy = false; btn.disabled = false;
  }
}
async function refundContestPool(c, reason) {
  const amount = Math.max(0, Math.floor(Number(c.escrowCoins) || 0));
  if (!amount || !c.createdBy) return true;
  return creditUserOnce(c.createdBy, amount, 0,
    "contest_refund_" + c.id,
    { type: "contest_refund",
      label: "↩️ Contest refund: " + (c.title || "Contest") +
        (reason ? " (" + reason + ")" : "") });
}
async function decideContest(id, approve, btn) {
  if (!contestApprover() || contestBusy) return;
  if (!approve && !twoTapConfirm(btn,
      "⚠️ Tap again: reject + refund pool")) return;
  contestBusy = true;
  try {
    const tx = await luckyTransaction(db.ref("contests/" + id), cur => {
      if (!cur || cur.status !== "pending") return undefined;
      const next = { ...cur,
        status: approve ? "approved" : "rejected",
        approvedBy: approve ? myUid : (cur.approvedBy || ""),
        approvedAt: approve ? now() : (cur.approvedAt || 0),
        rejectedBy: approve ? "" : myUid,
        rejectedAt: approve ? 0 : now() };
      // "Start now" contests start counting at approval.
      if (approve && cur.startMode === "now") next.startsAt = now();
      return next;
    });
    if (!tx.committed || !tx.snapshot.exists())
      return toast("🎉 Contest already decided or removed.");
    const c = { id, ...tx.snapshot.val() };
    if (!approve) await refundContestPool(c, "rejected");
    notifyEither(c.createdBy, approve ? "✅" : "❌",
      approve ? "Contest approved!" : "Contest rejected",
      "🎉 “" + c.title + "” " + (approve
        ? "is now live for everyone."
        : "was rejected — prize pool refunded."),
      "contest_decision").catch(() => {});
    writeAdminLog(approve ? "contest_approve" : "contest_reject",
      { uid: c.createdBy, username: c.createdByName || "" },
      contestPrizePool(c), c.title || "").catch(() => {});
    contestBannerAt = 0;
    toast(approve ? "✅ Contest approved and live!"
      : "❌ Contest rejected — pool refunded to creator.");
    renderContests();
  } catch (e) {
    toast("Could not decide contest. Try again.");
  } finally { contestBusy = false; }
}
async function cancelContest(id, btn) {
  if (contestBusy) return;
  if (!twoTapConfirm(btn, "⚠️ Tap again: cancel + refund pool")) return;
  contestBusy = true;
  try {
    const tx = await luckyTransaction(db.ref("contests/" + id), cur => {
      if (!cur || cur.status !== "pending" ||
          cur.createdBy !== myUid) return undefined;
      return { ...cur, status: "cancelled", cancelledAt: now() };
    });
    if (!tx.committed || !tx.snapshot.exists())
      return toast("🎉 Contest already decided — cannot cancel now.");
    await refundContestPool({ id, ...tx.snapshot.val() }, "cancelled");
    toast("↩️ Contest cancelled — prize pool refunded.");
    renderContests();
  } catch (e) {
    toast("Could not cancel contest. Try again.");
  } finally { contestBusy = false; }
}
async function deleteContest(id, btn) {
  if (!contestApprover() || contestBusy) return;
  if (!twoTapConfirm(btn, "⚠️ Tap again: delete contest")) return;
  contestBusy = true;
  try {
    const snap = await db.ref("contests/" + id).once("value");
    if (!snap.exists()) { renderContests(); return; }
    const c = { id, ...snap.val() };
    // Unpaid reserved pool goes back to the creator first.
    if (contestStatus(c) !== "paid" && c.escrowCoins)
      await refundContestPool(c, "deleted");
    await db.ref("contests/" + id).remove();
    contestBannerAt = 0;
    toast("🗑️ Contest deleted.");
    renderContests();
  } catch (e) {
    toast("Could not delete contest. Try again.");
  } finally { contestBusy = false; }
}
async function settleContest(id) {
  if (contestSettling.has(id)) return false;
  contestSettling.add(id);
  try { return await settleContestInner(id); }
  finally { contestSettling.delete(id); }
}
async function settleContestInner(id) {
  const snap = await db.ref("contests/" + id).once("value");
  if (!snap.exists()) return false;
  let c = { id, ...snap.val() };
  if (c.status === "paid" && c.payoutDone) return true;
  if (contestStatus(c) !== "approved" && c.status !== "paid")
    return false;
  if (c.status !== "paid" && c.endsAt && c.endsAt > now())
    return false;
  let plan;
  if (c.status === "paid" && Array.isArray(c.winners)) {
    plan = { winners: c.winners,
      paid: c.winners.reduce((s, w) => s + (Number(w.prize) || 0), 0),
      refund: Math.max(0, contestPrizePool(c) -
        c.winners.reduce((s, w) => s + (Number(w.prize) || 0), 0)) };
  } else {
    const actSnap = await db.ref("contestActivity/" + c.roomId)
      .limitToLast(2000).once("value").catch(() => null);
    const activity = [];
    if (actSnap && actSnap.exists()) actSnap.forEach(ch =>
      activity.push({ id: ch.key, ...(ch.val() || {}) }));
    plan = contestPayoutPlan(c, contestRanking(c, activity));
    const tx = await luckyTransaction(db.ref("contests/" + id), cur => {
      if (!cur || contestStatus(cur) !== "approved" ||
          (cur.endsAt && cur.endsAt > now())) return undefined;
      return { ...cur, status: "paid", settledAt: now(),
        winners: plan.winners, paidCoins: plan.paid,
        refundCoins: plan.refund, payoutDone: false };
    });
    if (!tx.committed || !tx.snapshot.exists()) return false;
    c = { id, ...tx.snapshot.val() };
    plan = { winners: c.winners || [],
      paid: Number(c.paidCoins) || 0,
      refund: Number(c.refundCoins) || 0 };
  }
  // Ledger-idempotent payouts + unawarded refund; safe to retry.
  for (const w of plan.winners) {
    await creditUserOnce(w.uid, w.prize, 0,
      "contest_prize_" + id + "_" + w.uid,
      { type: "contest_prize",
        label: "🏆 Contest prize #" + w.place + ": " + c.title });
    notifyEither(w.uid, "🏆", "You won a contest!",
      "🎉 “" + c.title + "” place #" + w.place + " — 🪙 " +
      fmtCredits(w.prize) + " coins!", "contest_prize").catch(() => {});
    if (w.uid === myUid && me) {
      const fresh = await db.ref("users/" + myUid + "/credits")
        .once("value").catch(() => null);
      if (fresh && fresh.exists()) me.credits = Number(fresh.val()) || 0;
      renderMe();
    }
  }
  if (plan.refund > 0 && c.createdBy)
    await creditUserOnce(c.createdBy, plan.refund, 0,
      "contest_refund_" + id + "_unawarded",
      { type: "contest_refund",
        label: "↩️ Contest unawarded prize refund: " + c.title });
  await db.ref("contests/" + id).update({ payoutDone: true })
    .catch(() => {});
  contestBannerAt = 0;
  return true;
}

function announcementCardHTML(n) {
  return `<div class="hc-post-card">
    <div class="hc-post-head"><b>📣 ${esc(n.title || "Announcement")}</b></div>
    ${n.body ? `<p class="hc-post-body">${esc(n.body)}</p>` : ""}
    <div class="hc-post-meta">by ${esc(n.createdByName || "HeyChum")}` +
    `${n.createdAt ? " · " + fmtDate(n.createdAt) + " " + fmtTime(n.createdAt) : ""}</div>
    ${isStaff() ? `<button type="button" class="btn-soft hc-post-delete" data-delete-announcement="${esc(n.id)}">🗑️ Delete announcement</button>` : ""}
  </div>`;
}

/* ---------------- ⭐ HeyChum Star VIP (v20i) ----------------
   Own prayer-flag/gold membership, bought with coins. Silver
   7d, Gold/Diamond 30d; Owner edits prices + daily coins in
   Coin Control. Renew/upgrade simply extends from the current
   expiry and keeps the higher tier. Exclusive frame/bubble
   show only while VIP is active. */
let vipBusy = false;
function openVip(returnView) {
  if (returnView) vipReturnView = returnView;
  showView("vip");
  window.scrollTo(0, 0);
}
function closeVip() {
  const back = VIEWS.includes(vipReturnView) && vipReturnView !== "vip"
    ? vipReturnView : "menu";
  if (back === "store") openStore(true);
  else showView(back);
}
function vipBenefitsHTML() {
  const rows = [
    ["⭐", "Star VIP badge + prayer-flag name", "Gradient name you can turn on/off"],
    ["🖼️", "Exclusive VIP frame + entry bubble", "Only while your VIP is active"],
    ["🚩", "Grand prayer-flag entrance", "Or enter rooms quietly — your choice"],
    ["🪙", "Daily VIP coins", "Claim once every Nepal day"],
    ["🚀", "Feed Star Boost", "VIP posts are shown to every user, with a boost badge"],
    ["💸", "2× seller transfer limits", "Daily/monthly/per-transfer seller limits double"],
    ["🛡️", "Room-owner protection", "Room owners/mods cannot kick or mute you (Owner/Staff/Admin still can)"],
    ["🚪", "Full-room priority", "Rooms have no capacity limit yet — priority is ready when capacity is added"]
  ];
  return `<div class="vip-benefits">${rows.map(r =>
    `<div class="vip-benefit"><span>${r[0]}</span><span><b>${r[1]}</b><small>${r[2]}</small></span></div>`).join("")}</div>`;
}
function renderVip() {
  const body = $("vip-body");
  if (!body || !me) return;
  const vip = vipOf(me);
  const claim = vipDailyClaimPlan(me, coinControl, now());
  const prefs = me.vipPrefs || {};
  const tierCard = (key) => {
    const plan = vipPurchasePlan(me, key, coinControl, now());
    const tier = VIP_TIERS[key];
    const current = vip && vip.tier === key;
    const btnLabel = plan.action === "buy"
      ? `⭐ Get ${tier.label} · 🪙 ${fmtCredits(plan.price)}`
      : plan.action === "upgrade"
        ? `⬆️ Upgrade +${tier.days} days · 🪙 ${fmtCredits(plan.price)}`
        : `🔄 Renew +${tier.days} days · 🪙 ${fmtCredits(plan.price)}`;
    return `<article class="vip-tier vip-tier-${key}${current ? " current" : ""}">
      <div class="vip-tier-head"><span class="vip-tier-icon">${tier.icon}</span>
        <span><b>Star ${tier.label}</b><small>${tier.days} days · 🪙 ${fmtCredits(plan.daily)} daily coins</small></span>
        ${current ? `<span class="vip-current-pill">ACTIVE</span>` : ""}</div>
      <div class="vip-tier-preview">${avatarHTML({ ...me, uid: myUid, online: undefined,
        equippedFrame: tier.frameId }, "big")}
        <span>${vipNameHTML(me.username, { vip: { tier: key,
          expiresAt: now() + 86400000 } })}${vipBadge({ vip: { tier: key,
          expiresAt: now() + 86400000 } })}</span></div>
      <p class="vip-tier-note">${vip
        ? "Extends to " + fmtDate(plan.expiresAt) + " · keeps " + plan.nextLabel
        : "Exclusive frame + bubble included while active"}</p>
      <button type="button" class="btn-primary vip-buy-btn" data-vip-buy="${key}" ${vipBusy ? "disabled" : ""}>${btnLabel}</button>
    </article>`;
  };
  body.innerHTML = `
    <div class="vip-hero">
      <div class="vip-flags" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="vip-hero-star">⭐</div>
      <h2>HeyChum Star VIP</h2>
      <p>Prayer-flag shine, gold star power — HeyChum's own membership.</p>
      <div class="vip-balance">🪙 ${fmtCredits(me.credits || 0)} coins</div>
    </div>
    ${vip ? `<div class="vip-status-card">
      <b>${vip.icon} Star ${vip.label} active</b>
      <span>${vip.daysLeft} day(s) left · until ${fmtDate(vip.expiresAt)}</span>
      <button type="button" class="btn-primary vip-claim-btn" id="vip-claim-btn"
        ${claim.ok && !vipBusy ? "" : "disabled"}>${claim.ok
          ? `🪙 Claim today's ${fmtCredits(claim.amount)} VIP coins`
          : `✓ Daily coins claimed · come back tomorrow`}</button>
      <div class="vip-toggles">
        <label><input type="checkbox" data-vip-pref="rainbowName" ${prefs.rainbowName !== false ? "checked" : ""}> 🌈 Gradient name</label>
        <label><input type="checkbox" data-vip-pref="grandEntrance" ${prefs.grandEntrance !== false ? "checked" : ""}> 🚩 Grand entrance</label>
        <label><input type="checkbox" data-vip-pref="quietEntry" ${prefs.quietEntry ? "checked" : ""}> 🤫 Quiet room entry</label>
      </div>
      <p class="auth-sub">Quiet entry hides your entry announcement. Grand entrance shows when quiet is off.</p>
    </div>` : `<div class="vip-status-card"><b>Not VIP yet</b>
      <span>Choose Silver, Gold or Diamond below. Pay with HeyChum coins.</span></div>`}
    <div class="vip-tier-list">${["silver", "gold", "diamond"].map(tierCard).join("")}</div>
    <h3 class="section-title">What Star VIP gets</h3>
    ${vipBenefitsHTML()}
    <p class="auth-sub vip-fine">Renew/upgrade adds days from your current expiry and keeps the higher tier — paid days are never lost. Daily coins reset at 00:00 Nepal time. VIP frame/bubble stop showing after expiry.</p>`;
  body.querySelectorAll("[data-vip-buy]").forEach(btn =>
    btn.addEventListener("click", () => buyVip(btn.dataset.vipBuy, btn)));
  const claimBtn = $("vip-claim-btn");
  if (claimBtn) claimBtn.addEventListener("click", claimVipDaily);
  body.querySelectorAll("[data-vip-pref]").forEach(box =>
    box.addEventListener("change", () =>
      setVipPref(box.dataset.vipPref, box.checked)));
}
async function setVipPref(key, value) {
  if (!me || !vipOf(me)) return;
  me.vipPrefs = { ...(me.vipPrefs || {}), [key]: !!value };
  await db.ref("users/" + myUid + "/vipPrefs/" + key).set(!!value)
    .catch(() => {});
  renderMe(); renderVip();
  toast("⭐ VIP setting saved");
}
async function buyVip(tierKey, btn) {
  if (!me || vipBusy || !ensureNotBanned()) return;
  const plan = vipPurchasePlan(me, tierKey, coinControl, now());
  if (!plan) return;
  if ((me.credits || 0) < plan.price)
    return toast("Not enough coins for Star " + plan.label +
      " — need 🪙 " + fmtCredits(plan.price));
  if (!window.confirm((plan.action === "buy" ? "Get" :
      plan.action === "upgrade" ? "Upgrade" : "Renew") +
      " Star " + plan.label + " for 🪙 " + fmtCredits(plan.price) +
      " coins? VIP until " + fmtDate(plan.expiresAt) + ".")) return;
  vipBusy = true; renderVip();
  let result = null;
  try {
    const ts = now();
    const tx = await db.ref("users/" + myUid).transaction(cur => {
      if (!cur || typeof cur !== "object") return cur;
      const p = vipPurchasePlan(cur, tierKey, coinControl, ts);
      if (!p || (Number(cur.credits) || 0) < p.price) return undefined;
      const next = { ...cur };
      next.credits = (Number(cur.credits) || 0) - p.price;
      const oldVip = cur.vip && typeof cur.vip === "object" ? cur.vip : {};
      next.vip = { tier: p.nextTier, expiresAt: p.expiresAt,
        startedAt: oldVip.startedAt || ts, updatedAt: ts,
        source: "coins", lastTierBought: tierKey };
      next.vipPrefs = { rainbowName: true, grandEntrance: true,
        quietEntry: false, ...(cur.vipPrefs || {}) };
      // Auto-wear the exclusive set unless a bought frame/bubble
      // is already worn (VIP items can be re-equipped in Store).
      const frame = frameById(cur.equippedFrame);
      if (!cur.equippedFrame || (frame && frame.vipTier))
        next.equippedFrame = VIP_TIERS[p.nextTier].frameId;
      const bubble = bubbleById(cur.equippedBubble);
      if (!cur.equippedBubble || (bubble && bubble.vipTier))
        next.equippedBubble = VIP_TIERS[p.nextTier].bubbleId;
      result = { plan: p, after: next.credits, vip: next.vip,
        equippedFrame: next.equippedFrame,
        equippedBubble: next.equippedBubble, vipPrefs: next.vipPrefs };
      return next;
    });
    if (!tx.committed || !result)
      return toast("⭐ VIP buy failed — check your coin balance.");
    me.credits = result.after;
    me.vip = result.vip;
    me.vipPrefs = result.vipPrefs;
    me.equippedFrame = result.equippedFrame;
    me.equippedBubble = result.equippedBubble;
    recordCoinHistory(myUid, -result.plan.price, "vip_buy",
      "⭐ Star VIP: " + result.plan.label + " " + result.plan.days +
      " days (until " + fmtDate(result.plan.expiresAt) + ")",
      { balanceAfter: result.after });
    await applyStoreBurn(result.plan.price,
      "Star VIP " + result.plan.label);
    toast("⭐ Star " + VIP_TIERS[result.plan.nextTier].label +
      " VIP active until " + fmtDate(result.plan.expiresAt) + " 🎉", 5000);
    renderMe(); refreshFrameViews();
  } catch (e) {
    toast("⭐ VIP buy failed. Check connection and try again.");
  } finally {
    vipBusy = false; renderVip();
  }
}
async function claimVipDaily() {
  if (!me || vipBusy) return;
  const plan = vipDailyClaimPlan(me, coinControl, now());
  if (!plan.ok) {
    toast(plan.reason === "claimed"
      ? "✓ VIP daily coins already claimed today"
      : "⭐ Star VIP needed for daily coins");
    renderVip(); return;
  }
  vipBusy = true; renderVip();
  let claimed = null;
  try {
    const ts = now();
    const tx = await db.ref("users/" + myUid).transaction(cur => {
      if (!cur || typeof cur !== "object") return cur;
      const p = vipDailyClaimPlan(cur, coinControl, ts);
      if (!p.ok) return undefined;
      const next = { ...cur };
      next.credits = (Number(cur.credits) || 0) + p.amount;
      next.vipDailyClaimDate = p.today;
      next.vipDailyClaimTier = p.vip.tier;
      claimed = { amount: p.amount, after: next.credits,
        today: p.today, tier: p.vip.tier };
      return next;
    });
    if (!tx.committed || !claimed)
      return toast("✓ VIP daily coins already claimed today");
    me.credits = claimed.after;
    me.vipDailyClaimDate = claimed.today;
    me.vipDailyClaimTier = claimed.tier;
    recordCoinHistory(myUid, claimed.amount, "vip_daily",
      "⭐ Star VIP daily coins (" + VIP_TIERS[claimed.tier].label + ")",
      { balanceAfter: claimed.after });
    toast("🪙 +" + fmtCredits(claimed.amount) + " VIP daily coins 🎉");
    renderMe();
  } catch (e) {
    toast("Could not claim VIP coins. Try again.");
  } finally {
    vipBusy = false; renderVip();
  }
}
function openLuckyDraw(returnView) {
  if (returnView) luckyReturnView = returnView;
  showView("lucky-draw");
  window.scrollTo(0, 0);
}
function closeLuckyDraw() {
  stopLuckyDrawSync();
  const back = VIEWS.includes(luckyReturnView) &&
      luckyReturnView !== "lucky-draw" ? luckyReturnView : "menu";
  if (back === "store") openStore(true);
  else showView(back);
}

/* ---------------- 🎟️ Lucky Draw tickets (v20i) ----------------
   Owner/Staff create; every users can buy tickets with coins,
   but Owner and Staff cannot buy.
   Prize = guaranteed prize pool only (default 🪙100,000);
   ticket coins (default 🪙100) go to Owner house income on
   each buy (v20r; pre-v20r draws keep the old pot rules).
   Sealed seed fingerprint
   is published at creation; winner is derived from that
   fingerprint + final ticket IDs, so auto-draw after end time
   is verifiable by anyone. */
let luckyBusy = false;
let luckyTimer = null;
let luckyDrawsCache = [];
let luckyRenderSeq = 0;
let luckySyncRef = null;
let luckySyncHandler = null;
let luckySyncTimer = null;
const canCreateLuckyDraw = () =>
  !!(me && luckyCanCreateRole(me.role));
const canBuyLuckyTickets = () =>
  !!(me && luckyCanBuyRole(me.role));
/* Live status sync (v20p): while the Lucky page is open a
   value listener repaints from the server snapshot at once,
   so a cancelled / drawn / deleted draw leaves the LIVE list
   immediately instead of lingering until the 30s poll (the
   screenshot bug: deleted draw still LIVE, buy said closed).
   Overlapping renders are sequence-guarded so a slow stale
   fetch can never repaint an older LIVE card over a newer
   cancelled/deleted state. */
function stopLuckyDrawSync() {
  if (luckyTimer) { clearInterval(luckyTimer); luckyTimer = null; }
  if (luckySyncTimer) { clearTimeout(luckySyncTimer);
    luckySyncTimer = null; }
  if (luckySyncRef && luckySyncHandler)
    luckySyncRef.off("value", luckySyncHandler);
  luckySyncRef = null; luckySyncHandler = null;
}
function ensureLuckyDrawSync() {
  if (luckySyncRef || currentViewName !== "lucky-draw") return;
  luckySyncRef = db.ref("luckyDraws").limitToLast(100);
  luckySyncHandler = snap => {
    if (currentViewName !== "lucky-draw") { stopLuckyDrawSync(); return; }
    const items = [];
    if (snap.exists()) snap.forEach(c =>
      items.push({ id: c.key, ...(c.val() || {}) }));
    if (luckySyncTimer) clearTimeout(luckySyncTimer);
    luckySyncTimer = setTimeout(() => {
      luckySyncTimer = null;
      if (currentViewName !== "lucky-draw") return;
      // Ended draws need the settle transition; anything else
      // paints straight from this fresh snapshot.
      if (items.some(d => d.status === "open" && d.endsAt &&
          d.endsAt <= now())) renderLuckyDraw();
      else renderLuckyDraw(items);
    }, 120);
  };
  luckySyncRef.on("value", luckySyncHandler);
}
function luckySnapshotItems(snap) {
  const items = [];
  if (snap && snap.exists()) snap.forEach(c =>
    items.push({ id: c.key, ...(c.val() || {}) }));
  return items;
}
function luckyTimeLeft(endsAt) {
  const ms = (Number(endsAt) || 0) - now();
  if (ms <= 0) return "Ended";
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60), min = m % 60;
  return d ? d + "d " + h + "h left"
    : h ? h + "h " + min + "m left" : Math.max(1, min) + "m left";
}
function luckyDrawCardHTML(d) {
  const tickets = luckyDrawTickets(d);
  const mine = tickets.filter(t => t.uid === myUid).length;
  const pay = luckyDrawPayout(d, coinControl);
  const open = d.status === "open" && (!d.endsAt || d.endsAt > now());
  const ended = d.status === "open" && d.endsAt && d.endsAt <= now();
  const drawn = d.status === "drawn";
  const cancelled = d.status === "cancelled";
  return `<article class="lucky-card${drawn ? " drawn" : ""}${cancelled ? " cancelled" : ""}">
    <div class="lucky-card-head"><span class="lucky-ticket-icon">🎟️</span>
      <span><b>${esc(d.title || "Lucky Draw")}</b>
      <small>by ${esc(d.createdByName || "HeyChum")} · ${drawn ? "Winner drawn" :
        cancelled ? "Cancelled · refunded" : ended ? "Drawing…" :
        luckyTimeLeft(d.endsAt) + " · ends " + fmtDate(d.endsAt) + " " + fmtTime(d.endsAt)}</small></span>
      <span class="lucky-status">${drawn ? "🏆" : cancelled ? "↩️" : open ? "LIVE" : "…"}</span></div>
    <div class="lucky-stats">
      <span><small>Prize pool</small><b>🪙 ${fmtCredits(pay.winnerCoins)}</b></span>
      <span><small>${pay.houseIncome ? "Ticket income to Owner" : "Ticket pot"}</small><b>🪙 ${fmtCredits(pay.pot)}</b></span>
      <span><small>Tickets</small><b>${fmtCredits(tickets.length)}</b></span>
      <span><small>My tickets</small><b>${fmtCredits(mine)}</b></span>
    </div>
    <p class="lucky-meta">🎟️ Ticket 🪙 ${fmtCredits(d.ticketPrice)} · 🏆 Prize pool 🪙 ${fmtCredits(pay.prize)} · ${pay.houseIncome ? "ticket coins go to Owner house income" : "house fee " + pay.feePercent + "% of pot"}${d.maxTicketsPerUser ? " · max " + fmtCredits(d.maxTicketsPerUser) + "/user" : ""} · every users can buy</p>
    <p class="lucky-hash">🔒 Sealed fingerprint <code>${esc(String(d.seedHash || "").slice(0, 18))}…</code>${d.seed ? " · seed revealed ✓" : ""}</p>
    ${drawn && d.winnerName ? `<div class="lucky-winner">🏆 Winner <b>${esc(d.winnerName)}</b> won 🪙 ${fmtCredits(d.winnerCoins || pay.winnerCoins)}${d.winningTicketId ? `<small>Winning ticket ${esc(String(d.winningTicketId).slice(-8))}</small>` : ""}</div>` : ""}
    ${open && !canBuyLuckyTickets() ? `<p class="lucky-no-buy">🚫 Owner and Staff cannot buy tickets.</p>` : ""}
    ${open && canBuyLuckyTickets() ? `<div class="lucky-buy-row">
        <label>Tickets <input type="number" min="1" max="1000" step="1" value="1"
          inputmode="numeric" data-lucky-qty="${esc(d.id)}" aria-label="Ticket quantity"></label>
        <button type="button" class="btn-primary lucky-buy-btn" data-lucky-buy="${esc(d.id)}" ${luckyBusy ? "disabled" : ""}>🎟️ Buy tickets</button>
      </div>
      <div class="lucky-quick">${[1, 5, 10, 50].map(q =>
        `<button type="button" data-lucky-quick="${esc(d.id)}:${q}">×${q}</button>`).join("")}</div>` : ""}
    ${canCreateLuckyDraw() ? `<div class="lucky-admin-row">
        ${d.status === "open" ? `<button type="button" class="btn-soft" data-lucky-draw-now="${esc(d.id)}" ${luckyBusy || !tickets.length ? "disabled" : ""}>🏆 Draw winner now</button>
        <button type="button" class="btn-soft danger-soft" data-lucky-cancel="${esc(d.id)}" ${luckyBusy ? "disabled" : ""}>Cancel + refund</button>` : ""}
        <button type="button" class="btn-soft danger-soft" data-lucky-delete="${esc(d.id)}" ${luckyBusy ? "disabled" : ""}>🗑️ Delete</button>
      </div>` : ""}
  </article>`;
}
async function renderLuckyDraw(providedItems) {
  const body = $("lucky-body");
  if (!body || !me) return;
  const seq = ++luckyRenderSeq;
  if (!body.dataset.loaded)
    body.innerHTML = `<p class="empty-note">Loading Lucky Draw… 🎟️</p>`;
  try {
    let fresh;
    if (Array.isArray(providedItems)) {
      // Paint straight from a fresh server snapshot / optimistic
      // cache update — deleted draws are simply absent here.
      fresh = providedItems;
    } else {
      const snap = await db.ref("luckyDraws").limitToLast(100).once("value");
      if (seq !== luckyRenderSeq) return; // newer render won
      const items = luckySnapshotItems(snap);
      luckyDrawsCache = items;
      // Auto-draw ended draws (any client; transition is transactional).
      for (const d of items) {
        if (d.status === "open" && d.endsAt && d.endsAt <= now())
          await settleLuckyDraw(d.id, true).catch(() => {});
      }
      if (seq !== luckyRenderSeq) return;
      const freshSnap = await db.ref("luckyDraws").limitToLast(100).once("value");
      if (seq !== luckyRenderSeq) return;
      fresh = luckySnapshotItems(freshSnap);
    }
    luckyDrawsCache = fresh;
    const split = luckySplitDraws(fresh, now());
    const open = [...split.live, ...split.drawing]
      .sort((x, y) => (x.endsAt || Infinity) - (y.endsAt || Infinity));
    const winners = split.winners
      .sort((x, y) => (y.drawnAt || 0) - (x.drawnAt || 0)).slice(0, 10);
    const cancelled = split.cancelled
      .sort((x, y) => (y.cancelledAt || 0) - (x.cancelledAt || 0)).slice(0, 3);
    const createCheck = luckyCreateCheck(fresh, now(),
      luckyMaxActiveDraws(coinControl));
    // Preserve create-form + ticket qty inputs across live repaints.
    const savedForm = {};
    ["lucky-title", "lucky-ticket-price", "lucky-prize",
      "lucky-max", "lucky-end", "lucky-max-active"].forEach(id => {
      const el = $(id); if (el) savedForm[id] = el.value;
    });
    const savedQty = {};
    body.querySelectorAll("[data-lucky-qty]").forEach(el => {
      savedQty[el.dataset.luckyQty] = el.value;
    });
    const howEl = body.querySelector(".lucky-how");
    const howOpen = howEl ? howEl.open : true;
    const errEl = $("lucky-error");
    const savedError = errEl && !errEl.classList.contains("hidden")
      ? errEl.textContent : "";
    const defaultEnd = new Date(now() + 86400000);
    const pad = n => String(n).padStart(2, "0");
    const endVal = defaultEnd.getFullYear() + "-" +
      pad(defaultEnd.getMonth() + 1) + "-" + pad(defaultEnd.getDate()) +
      "T" + pad(defaultEnd.getHours()) + ":" + pad(defaultEnd.getMinutes());
    body.dataset.loaded = "1";
    body.innerHTML = `
      <div class="lucky-hero">
        <div class="vip-flags" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="lucky-hero-icon">🎟️🏆</div>
        <h2>HeyChum Lucky Draw</h2>
        <p>Buy tickets with coins. One lucky ticket wins the prize pool.</p>
        <div class="vip-balance">🪙 ${fmtCredits(me.credits || 0)} coins</div>
      </div>
      <details class="lucky-how"${howOpen ? " open" : ""}>
        <summary>ⓘ How to play</summary>
        <ol>
          <li>Choose a live draw and buy 1 or more tickets. Every users can buy. Owner and Staff cannot buy because they create the Lucky Draw.</li>
          <li>More tickets = more chances. Max per user is shown on each draw.</li>
          <li>At end time the winner is drawn automatically (Owner/Staff can draw early).</li>
          <li>Winner gets the full prize pool shown on the draw (default 🪙 100,000). Ticket price is auto 0.1% of the prize (🪙 100); ticket coins go to Owner house income and do not increase the prize.</li>
          <li>Draws created before this rule keep their old ticket-pot prize, shown on their card.</li>
          <li>🔒 A sealed fingerprint is published before tickets sell; the winner is derived from it + final ticket IDs, so anyone can verify.</li>
        </ol>
      </details>
      ${canCreateLuckyDraw() ? `<div class="hc-create-box lucky-create">
        <h3>➕ Create Lucky Draw <small>(Owner / Staff only · ${createCheck.active}/${createCheck.max || "∞"} active)</small></h3>
        <div class="lucky-limit-row">
          <label>🎟️ Max active draws <small>(0 = unlimited · Owner/Staff edit anytime)</small>
            <input id="lucky-max-active" class="field" type="number" min="0" step="1" inputmode="numeric" value="${createCheck.max}"></label>
          <button type="button" id="lucky-limit-save" class="btn-soft">💾 Save limit</button>
        </div>
        ${createCheck.ok ? "" : `<p class="form-error">🎟️ Lucky Draw limit reached — max ${createCheck.max} active draws. Cancel, draw or delete one first, or raise the limit above.</p>`}
        <label class="field-label" for="lucky-title">Title</label>
        <input id="lucky-title" class="field" maxlength="80" placeholder="e.g. 🎉 Friday Mega Draw">
        <div class="coin-control-grid">
          <label>🏆 Prize pool (guaranteed)<input id="lucky-prize" class="field" type="number" min="0" step="1" value="${LUCKY_DEFAULT_PRIZE_COINS}" inputmode="numeric"></label>
          <label>🎟️ Ticket price (auto)<input id="lucky-ticket-price" class="field" type="number" value="${LUCKY_DEFAULT_TICKET_PRICE}" readonly aria-readonly="true"></label>
          <label>👤 Max tickets / user (0 = no max)<input id="lucky-max" class="field" type="number" min="0" step="1" value="100" inputmode="numeric"></label>
          <label>⏰ End time<input id="lucky-end" class="field" type="datetime-local" value="${endVal}"></label>
        </div>
        <p id="lucky-price-calc" class="lucky-price-calc">🧮 Ticket = prize × 0.1% · 🪙 ${fmtCredits(LUCKY_DEFAULT_PRIZE_COINS)} × 0.1% = 🪙 ${fmtCredits(LUCKY_DEFAULT_TICKET_PRICE)} · break-even ${luckyBreakEvenTickets(LUCKY_DEFAULT_PRIZE_COINS)} tickets</p>
        <p id="lucky-error" class="form-error hidden"></p>
        <button type="button" id="lucky-create-btn" class="btn-primary" ${luckyBusy || !createCheck.ok ? "disabled" : ""}>🎟️ Create draw</button>
      </div>` : ""}
      <h3 class="section-title">🔴 Live draws</h3>
      <div class="lucky-list">${open.length ? open.map(luckyDrawCardHTML).join("")
        : `<p class="empty-note">No live Lucky Draw right now 🎟️</p>`}</div>
      <h3 class="section-title">🏆 Recent winners</h3>
      <div class="lucky-list">${winners.length ? winners.map(luckyDrawCardHTML).join("")
        : `<p class="empty-note">No winners yet — be the first! 🏆</p>`}</div>
      ${cancelled.length ? `<h3 class="section-title">↩️ Cancelled</h3>
        <div class="lucky-list">${cancelled.map(luckyDrawCardHTML).join("")}</div>` : ""}`;
    Object.keys(savedForm).forEach(id => {
      const el = $(id); if (el && savedForm[id] !== "") el.value = savedForm[id];
    });
    body.querySelectorAll("[data-lucky-qty]").forEach(el => {
      if (savedQty[el.dataset.luckyQty])
        el.value = savedQty[el.dataset.luckyQty];
    });
    if (savedError && $("lucky-error")) {
      $("lucky-error").textContent = savedError;
      $("lucky-error").classList.remove("hidden");
    }
    const createBtn = $("lucky-create-btn");
    if (createBtn) createBtn.addEventListener("click", createLuckyDraw);
    const prizeInput = $("lucky-prize");
    if (prizeInput) {
      const syncTicketPrice = () => {
        const prize = Math.max(0,
          Math.floor(Number(prizeInput.value) || 0));
        const ticket = luckyTicketPriceForPrize(prize);
        const ticketInput = $("lucky-ticket-price");
        if (ticketInput) ticketInput.value = ticket;
        const calc = $("lucky-price-calc");
        if (calc) calc.textContent = "🧮 Ticket = prize × 0.1% · 🪙 " +
          fmtCredits(prize) + " × 0.1% = 🪙 " + fmtCredits(ticket) +
          " · break-even " + luckyBreakEvenTickets(prize) + " tickets";
      };
      prizeInput.addEventListener("input", syncTicketPrice);
      syncTicketPrice();
    }
    const limitBtn = $("lucky-limit-save");
    if (limitBtn) limitBtn.addEventListener("click", saveLuckyMaxActive);
    body.querySelectorAll("[data-lucky-buy]").forEach(btn =>
      btn.addEventListener("click", () => {
        const input = body.querySelector(
          `[data-lucky-qty="${btn.dataset.luckyBuy}"]`);
        buyLuckyTickets(btn.dataset.luckyBuy,
          input ? Number(input.value) : 1);
      }));
    body.querySelectorAll("[data-lucky-quick]").forEach(btn =>
      btn.addEventListener("click", () => {
        const [id, qty] = btn.dataset.luckyQuick.split(":");
        const input = body.querySelector(`[data-lucky-qty="${id}"]`);
        if (input) input.value = qty;
      }));
    body.querySelectorAll("[data-lucky-draw-now]").forEach(btn =>
      btn.addEventListener("click", () => {
        if (window.confirm("Draw the winner now? Ticket sales will close."))
          settleLuckyDraw(btn.dataset.luckyDrawNow, false)
            .then(() => renderLuckyDraw());
      }));
    body.querySelectorAll("[data-lucky-cancel]").forEach(btn =>
      btn.addEventListener("click", () => cancelLuckyDraw(btn, btn.dataset.luckyCancel)));
    body.querySelectorAll("[data-lucky-delete]").forEach(btn =>
      btn.addEventListener("click", () => deleteLuckyDraw(btn, btn.dataset.luckyDelete)));
    ensureLuckyDrawSync();
    if (luckyTimer) clearInterval(luckyTimer);
    luckyTimer = setInterval(() => {
      if (currentViewName !== "lucky-draw") { stopLuckyDrawSync(); return; }
      renderLuckyDraw();
    }, 30000);
  } catch (e) {
    if (seq === luckyRenderSeq && !body.dataset.loaded)
      body.innerHTML = `<p class="empty-note">Could not load Lucky Draw. Try again.</p>`;
  }
}
/* Owner + Staff edit the active-draw limit anytime (Lucky page
   here, Owner also in Coin Control). 0 = unlimited. Applies
   immediately via the live coinControl listener + local apply,
   and every change is audit-logged. Admin cannot edit. */
async function saveLuckyMaxActive() {
  if (!canCreateLuckyDraw()) {
    toast("🚫 Only Owner/Staff can edit the Lucky Draw limit.");
    return;
  }
  const input = $("lucky-max-active");
  const value = Math.floor(Number(input && input.value));
  if (!Number.isFinite(value) || value < 0) {
    toast("Enter 0 (unlimited) or any number of active draws.");
    return;
  }
  const before = luckyMaxActiveDraws(coinControl);
  if (value === before) {
    toast("🎟️ Lucky Draw limit already " +
      (value ? value + " active" : "unlimited") + ".");
    return;
  }
  const detail = "Lucky max active draws: " +
    (before || "unlimited") + " → " + (value || "unlimited");
  const auditKey = db.ref("adminLogs").push().key;
  const audit = { action: "lucky_limit_update", adminUid: myUid,
    adminName: me ? me.username : "", targetUid: "",
    targetName: "Lucky Draw", amount: value, detail, ts: now(),
    before: { luckyMaxActiveDraws: before },
    after: { luckyMaxActiveDraws: value } };
  try {
    await db.ref().update({
      "appSettings/coinControl/luckyMaxActiveDraws": value,
      "appSettings/coinControl/updatedAt": now(),
      "appSettings/coinControl/updatedBy": myUid,
      "appSettings/coinControl/updatedByName": me ? me.username : "",
      ["adminLogs/" + auditKey]: audit,
      ["appSettings/coinControlAudit/" + auditKey]: audit
    });
    coinControlAudit = [{ id: auditKey, ...audit }, ...coinControlAudit];
    applyCoinControl({ ...coinControl, luckyMaxActiveDraws: value });
    toast("🎟️ Lucky Draw limit saved: " +
      (value ? "max " + value + " active" : "unlimited") + " ✓");
  } catch (e) {
    toast("Could not save Lucky Draw limit. Check connection.");
  }
}
async function createLuckyDraw() {
  if (!canCreateLuckyDraw() || luckyBusy) return;
  const err = $("lucky-error");
  const fail = msg => { if (err) {
    err.textContent = msg; err.classList.remove("hidden"); } };
  const title = $("lucky-title").value.trim();
  const prizeCoins = Math.floor(Number($("lucky-prize").value) || 0);
  // Ticket price is always auto: 0.1% of the prize pool.
  const ticketPrice = luckyTicketPriceForPrize(prizeCoins);
  const maxTicketsPerUser =
    Math.max(0, Math.floor(Number($("lucky-max").value) || 0));
  const endsAt = new Date($("lucky-end").value).getTime();
  if (!title) return fail("Write a draw title.");
  if (!Number.isFinite(prizeCoins) || prizeCoins < 1)
    return fail("Prize pool must be at least 🪙 1.");
  if (!endsAt || endsAt <= now()) return fail("End time must be in the future.");
  const preCheck = luckyCreateCheck(luckyDrawsCache, now(),
    luckyMaxActiveDraws(coinControl));
  if (!preCheck.ok) return fail("🎟️ Lucky Draw limit reached — max " +
    preCheck.max + " active draws (" + preCheck.active + "/" +
    preCheck.max + "). Cancel, draw or delete one first, or raise the limit.");
  luckyBusy = true;
  try {
    const ref = db.ref("luckyDraws").push();
    const seed = "heychum-lucky-" + ref.key + "-" + now() + "-" +
      Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const seedHash = await sha256Hex(seed);
    try { localStorage.setItem("heychum_lucky_seed_" + ref.key, seed); }
    catch (e) { /* seed reveal is optional; fingerprint verifies draw */ }
    const newDraw = { title, ticketPrice, prizeCoins, endsAt,
      maxTicketsPerUser, status: "open", seedHash, tickets: {},
      economics: "house_income", ticketIncomeToHouse: true,
      houseFeePercent: 0,
      createdAt: now(), createdBy: myUid, createdByName: me.username };
    // Max 10 active draws, enforced inside one transaction on
    // the luckyDraws node so two creators cannot both slip past
    // the limit. applyLocally=false (luckyTransaction): cur is
    // the real server value — null only when no draws exist at
    // all (e.g. every draw was deleted), which means 0 active.
    let abortReason = "";
    const tx = await luckyTransaction(db.ref("luckyDraws"), cur => {
      abortReason = "";
      const all = cur && typeof cur === "object" ? cur : {};
      const list = Object.keys(all).map(id => ({ id, ...all[id] }));
      if (!luckyCreateCheck(list, now(),
          luckyMaxActiveDraws(coinControl)).ok) {
        abortReason = "limit"; return undefined;
      }
      return { ...all, [ref.key]: newDraw };
    });
    const saved = tx.committed && tx.snapshot && tx.snapshot.exists()
      ? tx.snapshot.val() : null;
    if (!saved || !saved[ref.key]) {
      try { localStorage.removeItem("heychum_lucky_seed_" + ref.key); }
      catch (e) { /* ignore */ }
      return fail(abortReason === "limit"
        ? "🎟️ Lucky Draw limit reached — max " +
          luckyMaxActiveDraws(coinControl) +
          " active draws. Cancel, draw or delete one first, or raise the limit."
        : "Could not create draw. Check connection.");
    }
    luckyDrawsCache = [...luckyDrawsCache.filter(d => d.id !== ref.key),
      { id: ref.key, ...newDraw }];
    toast("🎟️ Lucky Draw created: " + title);
    writeAdminLog("lucky_draw_create",
      { uid: myUid, username: title }, prizeCoins,
      "Ticket " + ticketPrice + " · max " + maxTicketsPerUser).catch(() => {});
  } catch (e) {
    fail("Could not create draw. Check connection.");
  } finally {
    luckyBusy = false; renderLuckyDraw(luckyDrawsCache);
  }
}
/* RTDB transaction helper (v20o): applyLocally=false so the
   update fn receives the real server value. With the default
   local apply, an uncached draw node first reads as null, the
   update fn aborted on that null, and every ticket buy failed
   with a refund — for Owner and every other role alike. */
function luckyTransaction(ref, updateFn) {
  return ref.transaction(updateFn, null, false);
}
function luckyBuyFailToast(check, abortReason) {
  const reason = abortReason || (check && check.reason) || "";
  if (reason === "creator")
    return "🚫 Owner and Staff cannot buy tickets — you create the Lucky Draw.";
  if (reason === "max" && check)
    return "🎟️ Max " + check.max + " tickets per user — you can buy " +
      check.remaining + " more.";
  if (reason === "ended") return "⏰ This draw has ended.";
  if (reason === "qty") return "Enter 1–1,000 tickets.";
  if (reason === "notfound") return "🎟️ Draw not found — it may have been removed.";
  if (reason === "closed")
    return "🎟️ This draw is closed — winner already drawn or cancelled.";
  return "🎟️ Ticket buy could not finish — coins refunded. Try again.";
}
/* Ticket income (v20r): on house-income draws the full buy
   amount is credited to the Owner house-fee ledger immediately
   (source lucky_ticket). Deterministic ledger key per
   purchase, so a retry can never double-credit. */
async function creditLuckyTicketIncome(draw, drawId, check, ticketIds) {
  if (!luckyIsHouseIncome(draw) || !check || !check.cost ||
      !ticketIds.length) return false;
  try {
    const paid = await creditHouseFee(check.cost,
      "lucky_ticket_" + drawId + "_" + ticketIds[0], {
        type: "lucky_ticket", source: "lucky_ticket",
        gameId: drawId, pot: check.cost, qty: check.qty,
        ticketPrice: Math.max(0,
          Math.floor(Number(draw.ticketPrice) || 0)),
        ts: now(), uid: myUid, username: me ? me.username : ""
      });
    return paid;
  } catch (e) { return false; }
}
async function buyLuckyTickets(drawId, qtyRaw) {
  // Every users can buy. Owner and Staff cannot buy because
  // they create the Lucky Draw — blocked before any coin move.
  if (!me || luckyBusy) return;
  if (!canBuyLuckyTickets())
    return toast(luckyBuyFailToast(null, "creator"));
  if (!ensureNotBanned()) return;
  luckyBusy = true;
  let deducted = null;
  let check = null;
  let ticketIds = [];
  let refunded = false;
  const refundOnce = async () => {
    if (refunded || !deducted || !deducted.committed || !check) return;
    refunded = true;
    const back = await adjustUserCredits(myUid, check.cost, false)
      .catch(() => null);
    if (back && back.committed) me.credits = back.after;
  };
  try {
    const snap = await db.ref("luckyDraws/" + drawId).once("value");
    if (!snap.exists()) return toast(luckyBuyFailToast(null, "notfound"));
    const draw = { id: drawId, ...snap.val() };
    check = luckyBuyCheck(draw, myUid, qtyRaw, now(), me.role);
    if (!check.ok) return toast(luckyBuyFailToast(check, check.reason));
    if ((me.credits || 0) < check.cost)
      return toast("Not enough coins — need 🪙 " + fmtCredits(check.cost) +
        ", you have 🪙 " + fmtCredits(me.credits || 0));
    deducted = await adjustUserCredits(myUid, -check.cost, true);
    if (!deducted.committed)
      return toast("Not enough coins — you have 🪙 " +
        fmtCredits(deducted.after));
    const ts = now();
    ticketIds = Array.from({ length: check.qty }, (_, i) =>
      "t" + ts.toString(36) + "_" + myUid.slice(0, 6) + "_" + i + "_" +
      Math.random().toString(36).slice(2, 9));
    let abortReason = "";
    let abortCheck = null;
    const tx = await luckyTransaction(db.ref("luckyDraws/" + drawId), cur => {
      abortReason = ""; abortCheck = null;
      if (!cur || typeof cur !== "object") {
        abortReason = "notfound"; return undefined;
      }
      const c = luckyBuyCheck(cur, myUid, check.qty, ts, me.role);
      if (!c.ok) { abortReason = c.reason; abortCheck = c; return undefined; }
      const next = { ...cur, tickets: { ...(cur.tickets || {}) } };
      ticketIds.forEach(id => {
        next.tickets[id] = { uid: myUid, username: me.username, ts };
      });
      return next;
    });
    const saved = tx.committed && tx.snapshot && tx.snapshot.exists()
      ? (tx.snapshot.val().tickets || {}) : {};
    if (!tx.committed || !ticketIds.every(id => saved[id])) {
      await refundOnce();
      return toast(luckyBuyFailToast(abortCheck || check, abortReason) +
        (abortReason ? " Coins refunded." : ""));
    }
    me.credits = deducted.after;
    await creditLuckyTicketIncome(
      tx.snapshot.exists() ? tx.snapshot.val() : draw,
      drawId, check, ticketIds);
    recordCoinHistory(myUid, -check.cost, "lucky_ticket",
      "🎟️ Lucky Draw tickets ×" + check.qty + ": " + draw.title,
      { balanceAfter: deducted.after });
    toast("🎟️ Bought " + check.qty + " ticket(s) for 🪙 " +
      fmtCredits(check.cost) + " — good luck! 🍀", 4500);
    renderMe();
  } catch (e) {
    if (deducted && deducted.committed) {
      // Outcome unknown if it threw after commit; refund only
      // when these exact ticket IDs are not on the draw, so a
      // committed buy is never refunded into free tickets and
      // a failed buy is refunded exactly once.
      const snap = await db.ref("luckyDraws/" + drawId).once("value")
        .catch(() => null);
      const saved = snap && snap.exists()
        ? (snap.val().tickets || {}) : {};
      if (!ticketIds.length || !ticketIds.every(id => saved[id])) {
        await refundOnce();
        toast("🎟️ Ticket buy failed: connection problem — coins refunded.");
      } else {
        me.credits = deducted.after;
        await creditLuckyTicketIncome(
          snap && snap.exists() ? snap.val() : null,
          drawId, check, ticketIds);
        toast("🎟️ Bought " + check.qty + " ticket(s) — good luck! 🍀", 4500);
        renderMe();
      }
    } else {
      toast("🎟️ Ticket buy failed: connection problem. No coins taken.");
    }
  } finally {
    luckyBusy = false; renderLuckyDraw();
  }
}
async function settleLuckyDraw(drawId, auto) {
  const snap = await db.ref("luckyDraws/" + drawId).once("value");
  if (!snap.exists()) return false;
  const before = snap.val();
  if (!before || before.status !== "open") return false;
  if (auto && before.endsAt && before.endsAt > now()) return false;
  if (!auto && !canCreateLuckyDraw()) {
    toast("🚫 Only Owner/Staff can draw early."); return false;
  }
  const tickets = luckyDrawTickets(before);
  const ts = now();
  if (!tickets.length) {
    const tx0 = await luckyTransaction(db.ref("luckyDraws/" + drawId), cur => {
      if (!cur || cur.status !== "open") return undefined;
      return { ...cur, status: "cancelled", cancelledAt: ts,
        cancelReason: "no_tickets" };
    });
    if (tx0.committed && tx0.snapshot.exists())
      luckyDrawsCache = luckyDrawsCache.map(d => d.id === drawId
        ? { id: drawId, ...tx0.snapshot.val() } : d);
    return true;
  }
  const winner = luckyDrawWinner(before);
  const pay = luckyDrawPayout(before, coinControl);
  let seed = "";
  try { seed = localStorage.getItem("heychum_lucky_seed_" + drawId) || ""; }
  catch (e) { seed = ""; }
  const tx = await luckyTransaction(db.ref("luckyDraws/" + drawId), cur => {
    if (!cur || cur.status !== "open") return undefined;
    const w = luckyDrawWinner(cur);
    const p = luckyDrawPayout(cur, coinControl);
    if (!w) return undefined;
    return { ...cur, status: "drawn", drawnAt: ts,
      winnerUid: w.uid, winnerName: w.username || "user",
      winningTicketId: w.id, winnerCoins: p.winnerCoins,
      pot: p.pot, ticketIncome: p.ticketIncome || 0,
      houseFee: p.houseFee, feePercent: p.feePercent,
      seed: seed || null };
  });
  if (!tx.committed || !tx.snapshot.exists() ||
      tx.snapshot.val().status !== "drawn") return false;
  const finalDraw = tx.snapshot.val();
  luckyDrawsCache = luckyDrawsCache.map(d => d.id === drawId
    ? { id: drawId, ...finalDraw } : d);
  const winnerUid = finalDraw.winnerUid;
  const winnerCoins = Number(finalDraw.winnerCoins) || pay.winnerCoins;
  if (winnerCoins > 0) {
    await creditUserOnce(winnerUid, winnerCoins, 0,
      "lucky_win_" + drawId,
      { type: "lucky_win",
        label: "🏆 Lucky Draw prize: " + before.title });
    if (winnerUid === myUid && me) {
      const fresh = await db.ref("users/" + myUid + "/credits")
        .once("value").catch(() => null);
      if (fresh && fresh.exists()) me.credits = Number(fresh.val()) || 0;
      renderMe();
    }
  }
  if (finalDraw.houseFee > 0) {
    await creditHouseFee(finalDraw.houseFee, "lucky_fee_" + drawId, {
      gameId: drawId, type: "lucky-draw", pot: finalDraw.pot || pay.pot,
      ts, uid: winnerUid, username: finalDraw.winnerName || ""
    }).catch(() => {});
  }
  notifyUser(winnerUid, "🏆", "You won Lucky Draw!",
    "🎟️ " + before.title + " — you won 🪙 " +
    fmtCredits(winnerCoins) + " coins!", "lucky_win").catch(() => {});
  toast("🏆 Lucky Draw winner: " + (finalDraw.winnerName || "user") +
    " won 🪙 " + fmtCredits(winnerCoins), 5000);
  return true;
}
async function cancelLuckyDraw(btn, drawId) {
  if (!canCreateLuckyDraw() || luckyBusy) return;
  if (!twoTapConfirm(btn, "⚠️ Tap again: cancel + refund all tickets"))
    return;
  luckyBusy = true;
  try {
    const tx = await luckyTransaction(db.ref("luckyDraws/" + drawId), cur => {
      if (!cur || cur.status !== "open") return undefined;
      return { ...cur, status: "cancelled", cancelledAt: now(),
        cancelReason: "staff_cancel" };
    });
    if (!tx.committed || !tx.snapshot.exists()) {
      // Already cancelled/drawn/deleted elsewhere: drop it from
      // the LIVE list at once and resync from the server.
      luckyDrawsCache = luckyDrawsCache.map(d => d.id === drawId
        ? { ...d, status: "cancelled", cancelledAt: now() } : d);
      renderLuckyDraw(luckyDrawsCache);
      return toast("🎟️ Draw already closed — winner drawn or cancelled.");
    }
    const draw = { id: drawId, ...tx.snapshot.val() };
    luckyDrawsCache = luckyDrawsCache.map(d =>
      d.id === drawId ? draw : d);
    const byUser = {};
    luckyDrawTickets(draw).forEach(t => {
      byUser[t.uid] = (byUser[t.uid] || 0) + 1;
    });
    for (const uid of Object.keys(byUser)) {
      const refund = byUser[uid] * (Number(draw.ticketPrice) || 0);
      if (refund > 0) await creditUserOnce(uid, refund, 0,
        "lucky_refund_" + drawId + "_" + uid,
        { type: "lucky_refund",
          label: "↩️ Lucky Draw refund: " + draw.title });
      notifyUser(uid, "↩️", "Lucky Draw cancelled",
        "🎟️ " + draw.title + " cancelled — 🪙 " + fmtCredits(refund) +
        " refunded.", "lucky_refund").catch(() => {});
    }
    // House-income draws already paid ticket coins to the
    // Owner on each buy; refunding buyers must claw that income
    // back (negative house-fee entry, idempotent) so a cancel
    // never mints coins.
    if (luckyIsHouseIncome(draw)) {
      const income = luckyDrawPot(draw);
      const founderUid = income > 0
        ? await resolveFounderUid().catch(() => null) : null;
      if (founderUid && income > 0) {
        const clawKey = "lucky_ticket_clawback_" + drawId;
        await creditUserOnce(founderUid, -income, 0, clawKey,
          { type: "house_fee",
            label: "↩️ Lucky ticket income returned: " + draw.title })
          .catch(() => {});
        await recordHouseFee(clawKey, {
          type: "lucky_ticket", source: "lucky_ticket",
          gameId: drawId, pot: income, fee: -income, ts: now(),
          uid: myUid, username: me ? me.username : ""
        }).catch(() => {});
        if (founderUid === myUid && me) {
          me.credits = (me.credits || 0) - income;
          renderMe();
        }
      }
    }
    toast("↩️ Lucky Draw cancelled and tickets refunded.");
  } catch (e) {
    toast("Could not cancel draw. Try again.");
  } finally {
    luckyBusy = false; renderLuckyDraw(luckyDrawsCache);
  }
}
/* Delete a draw (Owner/Staff only): removes the node entirely
   so it disappears from every list at once. Open draws with
   sold tickets must be cancelled + refunded first. */
async function deleteLuckyDraw(btn, drawId) {
  if (!canCreateLuckyDraw() || luckyBusy) return;
  const cached = luckyDrawsCache.find(d => d.id === drawId);
  const pre = luckyDeleteCheck(cached);
  if (cached && !pre.ok && pre.reason === "tickets")
    return toast("🎟️ " + pre.tickets + " ticket(s) sold — tap " +
      "Cancel + refund first, then Delete.");
  if (!twoTapConfirm(btn, "⚠️ Tap again: delete this draw"))
    return;
  luckyBusy = true;
  try {
    let abortReason = "";
    const tx = await luckyTransaction(
      db.ref("luckyDraws/" + drawId), cur => {
        abortReason = "";
        if (!cur || typeof cur !== "object") {
          abortReason = "notfound"; return undefined;
        }
        const check = luckyDeleteCheck(cur);
        if (!check.ok) { abortReason = check.reason; return undefined; }
        return null; // delete the node
      });
    if (abortReason === "tickets") {
      toast("🎟️ Tickets were sold — Cancel + refund first, then Delete.");
      return;
    }
    // Committed delete, or it was already gone: either way it
    // must vanish from the list immediately.
    luckyDrawsCache = luckyDrawsCache.filter(d => d.id !== drawId);
    try { localStorage.removeItem("heychum_lucky_seed_" + drawId); }
    catch (e) { /* ignore */ }
    toast(abortReason === "notfound"
      ? "🗑️ Draw already removed."
      : "🗑️ Lucky Draw deleted. You can create a new draw now.");
    writeAdminLog("lucky_draw_delete",
      { uid: myUid, username: cached ? cached.title : drawId }, 0,
      "Deleted lucky draw " + drawId).catch(() => {});
  } catch (e) {
    toast("Could not delete draw. Try again.");
  } finally {
    luckyBusy = false; renderLuckyDraw(luckyDrawsCache);
  }
}



/* ---------------- 🧧 Red Envelope room event (v20i) ----------------
   Send in a chatroom or PM: total coins split random/equal
   among N grabbers, one grab per user, sender cannot grab.
   House fee % (Owner Coin Control) comes from the total;
   unclaimed net coins refund to sender after expiry. */
let redEnvelopeBusy = false;
let redEnvelopeContext = null; // {kind:"room",roomId} | {kind:"pm",uid}
let redPinContext = null; // room/PM currently watched for the 🧧 pin
let redPinEnvelopes = {}; // id -> envelope (unexpired query window)
let redPinTimer = null;

/* 🧧 Pinned active-envelope icon (v20q): shown at the top of
   the room online bar / PM header while envelopes are still
   grabbable, so late joiners (who never saw the original
   message — room history is not shown) know to grab. */
function redPinContextKey(context) {
  return !context ? "" : context.kind === "room"
    ? "room:" + context.roomId : "pm:" + context.uid;
}
function activeRedPins() {
  return activeRedEnvelopes(redPinEnvelopes, redPinContext,
    myUid, now());
}
function redEnvelopeTimeLeft(expiresAt) {
  const left = Math.max(0, (Number(expiresAt) || 0) - now());
  if (!left) return "expired";
  const mins = Math.ceil(left / 60000);
  if (mins < 60) return mins + " min left";
  const hours = Math.floor(mins / 60), rem = mins % 60;
  if (hours < 24) return hours + "h" + (rem ? " " + rem + "m" : "") + " left";
  return Math.floor(hours / 24) + "d " + (hours % 24) + "h left";
}
function renderRedEnvelopePins() {
  const active = activeRedPins();
  const sum = redEnvelopePinSummary(active);
  [["room", "room-red-pin-btn", "room-red-pin-count",
    "room-red-pin-coins"],
   ["pm", "pm-red-pin-btn", "pm-red-pin-count",
    "pm-red-pin-coins"]].forEach(([kind, btnId, countId, coinsId]) => {
    const btn = $(btnId);
    if (!btn) return;
    const show = !!redPinContext && redPinContext.kind === kind &&
      sum.count > 0;
    btn.classList.toggle("hidden", !show);
    if (!show) return;
    $(countId).textContent = sum.count;
    $(coinsId).textContent = "🪙" + fmtShortCoins(sum.coinsLeft);
    btn.title = sum.count + " active Red Envelope(s) · 🪙 " +
      fmtCredits(sum.coinsLeft) + " left · tap to grab";
    btn.setAttribute("aria-label", btn.title);
  });
  renderRedEnvelopeActiveList(active);
  // Re-render at the next expiry so the pin hides itself even
  // if nobody grabs / no database change happens.
  if (redPinTimer) { clearTimeout(redPinTimer); redPinTimer = null; }
  const nextExpiry = active.reduce((min, e) =>
    e.expiresAt && e.expiresAt < min ? e.expiresAt : min, Infinity);
  if (redPinContext && isFinite(nextExpiry)) {
    redPinTimer = setTimeout(() => {
      renderRedEnvelopePins();
      activeRedPins(); // expired ones now filtered out
    }, Math.max(250, Math.min(nextExpiry - now() + 250, 3600000)));
  }
}
function renderRedEnvelopeActiveList(activeArg) {
  const list = $("red-envelope-active-list");
  if (!list) return;
  const active = activeArg || activeRedPins();
  const sub = $("red-envelope-active-sub");
  if (sub) sub.textContent = active.length
    ? active.length + " envelope(s) still grabbable · tap Grab once each"
    : "No active envelopes right now 🧧";
  list.innerHTML = active.length ? active.map(env => {
    const rem = redEnvelopeRemaining(env);
    const mine = env.grabs && env.grabs[myUid];
    const own = env.senderUid === myUid;
    const action = own
      ? `<span class="red-active-state">Your envelope</span>`
      : mine
        ? `<span class="red-active-state">✓ 🪙 ${fmtCredits(mine.amount)}</span>`
        : `<button type="button" class="red-active-grab" data-red-pin-grab="${esc(env.id)}">GRAB</button>`;
    return `<div class="red-active-row">
      <span class="red-active-icon" aria-hidden="true">🧧</span>
      <span class="red-active-info">
        <b>${esc(env.senderName || "user")}</b>
        <small>${esc(env.note || "Good luck everyone! 🍀")}</small>
        <small>🪙 ${fmtCredits(rem.coinsLeft)} left of ${fmtCredits(env.netTotal)} · ${rem.slotsLeft}/${rem.count} grab(s) left · ⏰ ${redEnvelopeTimeLeft(env.expiresAt)}</small>
      </span>${action}</div>`;
  }).join("")
    : `<p class="empty-note">No active envelopes 🧧</p>`;
  list.querySelectorAll("[data-red-pin-grab]").forEach(btn =>
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      await grabRedEnvelope(btn.dataset.redPinGrab);
      renderRedEnvelopePins();
    }));
}
function openRedEnvelopeActiveList() {
  renderRedEnvelopePins();
  $("red-envelope-active-modal").classList.remove("hidden");
}
/* Watch unexpired envelopes for the open room/PM. The query
   window starts at entry time; envelopes sent before the user
   joined are included (that is the point for late joiners),
   and new ones arrive live. Listener detaches with the view. */
function watchRedEnvelopePins(context) {
  redPinContext = context;
  redPinEnvelopes = {};
  renderRedEnvelopePins();
  const key = redPinContextKey(context);
  const ref = db.ref("redEnvelopes").orderByChild("expiresAt")
    .startAt(now());
  listen(ref, "value", (snap) => {
    if (redPinContextKey(redPinContext) !== key) return;
    redPinEnvelopes = snap.exists() &&
      typeof snap.val() === "object" ? snap.val() : {};
    renderRedEnvelopePins();
  });
}
function clearRedEnvelopePins() {
  redPinContext = null;
  redPinEnvelopes = {};
  if (redPinTimer) { clearTimeout(redPinTimer); redPinTimer = null; }
  renderRedEnvelopePins();
  const modal = $("red-envelope-active-modal");
  if (modal) modal.classList.add("hidden");
}
function openRedEnvelope(context) {
  // All users can send (sellers are users too) — no role gate.
  if (!me || !redEnvelopeRoleAllowed(me.role) ||
      !ensureNotBanned()) return;
  redEnvelopeContext = context;
  $("red-envelope-context").textContent = context.kind === "room"
    ? "🏠 " + (currentRoom ? currentRoom.name : "Chatroom") +
      " event · everyone taps to grab once"
    : "💬 Private envelope for " + (currentPM ? currentPM.username : "friend");
  $("red-envelope-fee-note").textContent =
    "House fee " + coinControl.redEnvelopeHouseFeePercent +
    "% from total · unclaimed coins refund after expiry · balance 🪙 " +
    fmtCredits(me.credits || 0);
  $("red-envelope-error").classList.add("hidden");
  renderRedEnvelopeHistory();
  $("red-envelope-modal").classList.remove("hidden");
}
function renderRedEnvelopeHistory() {
  const box = $("red-envelope-history");
  if (!box || !me) return;
  const rows = Object.values(me.coinHistory || {})
    .filter(e => e && String(e.type || "").startsWith("red_envelope"))
    .sort((x, y) => (y.ts || 0) - (x.ts || 0)).slice(0, 12);
  box.innerHTML = rows.length ? rows.map(e =>
    `<div class="admin-record"><b>🧧 ${esc(e.label || "Red Envelope")}</b>
      <div class="card-sub">${(Number(e.amount) || 0) >= 0 ? "+" : ""}🪙 ${fmtCredits(e.amount)} · ${e.ts ? fmtDate(e.ts) + " " + fmtTime(e.ts) : ""}</div></div>`).join("")
    : `<p class="empty-note">No envelopes yet 🧧</p>`;
}
function showRedEnvelopeAnimation(caption) {
  const overlay = $("red-envelope-overlay");
  if (!overlay) return;
  $("red-envelope-caption").textContent = caption || "";
  $("red-envelope-coins").innerHTML = Array.from({ length: 28 }, () =>
    `<span style="left:${Math.random() * 94}%;animation-delay:${Math.random() * .5}s">🪙</span>`).join("");
  overlay.classList.remove("hidden");
  overlay.classList.remove("pop"); void overlay.offsetWidth;
  overlay.classList.add("pop");
  setTimeout(() => overlay.classList.add("hidden"), 2600);
}
async function sendRedEnvelope() {
  if (!me || !redEnvelopeRoleAllowed(me.role) ||
      redEnvelopeBusy || !redEnvelopeContext) return;
  const err = $("red-envelope-error");
  const fail = msg => { err.textContent = msg;
    err.classList.remove("hidden"); };
  const plan = redEnvelopePlan($("red-total").value,
    $("red-count").value, $("red-mode").value, coinControl);
  if (!plan.ok) return fail(plan.reason === "total"
    ? "Total must be at least 🪙 10 coins."
    : plan.reason === "count" ? "Grabbers must be 1–100."
    : "Total is too small for that many grabbers after house fee.");
  if ((me.credits || 0) < plan.total)
    return fail("Not enough coins — need 🪙 " + fmtCredits(plan.total));
  const note = $("red-note").value.trim().slice(0, 80) ||
    "Good luck everyone! 🍀";
  const expiryHours = Math.max(1,
    Math.floor(Number($("red-expiry").value) || 24));
  redEnvelopeBusy = true;
  $("red-envelope-send-btn").disabled = true;
  let deducted = null, envId = "";
  try {
    deducted = await adjustUserCredits(myUid, -plan.total, true);
    if (!deducted.committed)
      return fail("Not enough coins — you have 🪙 " +
        fmtCredits(deducted.after));
    const ts = now();
    const ref = db.ref("redEnvelopes").push();
    envId = ref.key;
    const env = { senderUid: myUid, senderName: me.username,
      totalCoins: plan.total, fee: plan.fee,
      feePercent: plan.feePercent, netTotal: plan.net,
      count: plan.count, mode: plan.mode,
      shares: redEnvelopeShares(plan.net, plan.count, plan.mode),
      grabs: {}, status: "open", note,
      context: redEnvelopeContext, createdAt: ts,
      expiresAt: ts + expiryHours * 3600000 };
    await ref.set(env);
    me.credits = deducted.after;
    recordCoinHistory(myUid, -plan.total, "red_envelope_sent",
      "🧧 Red Envelope sent: 🪙 " + fmtCredits(plan.total) + " for " +
      plan.count + " grabber(s) (" + plan.mode + ")",
      { balanceAfter: deducted.after });
    if (plan.fee > 0) {
      await creditHouseFee(plan.fee, "red_fee_" + envId, {
        gameId: envId, type: "red-envelope", pot: plan.total, ts,
        uid: myUid, username: me.username }).catch(() => {});
    }
    const msg = { uid: myUid, username: me.username, avatar: me.avatar,
      color: me.color, role: me.role || "",
      level: levelFromXP(me.xp),
      cyclePoints: isSeller() ? cyclePointsOf(me.cycle) : 0,
      equippedFrame: me.equippedFrame || "",
      emailVerified: !!me.emailVerified, ...vipSnapshot(me),
      type: "redEnvelope", envelopeId: envId,
      envelopeTotal: plan.net, envelopeCount: plan.count,
      envelopeMode: plan.mode, envelopeExpiresAt: env.expiresAt,
      text: "🧧 " + note, ts };
    if (redEnvelopeContext.kind === "room" && currentRoom) {
      await db.ref("rooms/" + currentRoom.id + "/messages").push(msg);
    } else if (redEnvelopeContext.kind === "pm" && currentPM) {
      await db.ref("pm/" + pmKey(myUid, currentPM.uid) + "/messages").push(msg);
      notifyUser(currentPM.uid, "🧧", "Red Envelope for you!",
        me.username + " sent a Red Envelope — tap to grab!",
        "red_envelope").catch(() => {});
    }
    $("red-envelope-modal").classList.add("hidden");
    showRedEnvelopeAnimation("🧧 Envelope sent! 🪙 " +
      fmtCredits(plan.net) + " for " + plan.count + " grabber(s)");
    toast("🧧 Red Envelope sent!");
    renderMe();
  } catch (e) {
    if (deducted && deducted.committed && !envId)
      await adjustUserCredits(myUid, plan.total, false).catch(() => {});
    fail("Could not send envelope. Check connection.");
  } finally {
    redEnvelopeBusy = false;
    $("red-envelope-send-btn").disabled = false;
  }
}
function redEnvelopeCardHTML(m) {
  const expired = m.envelopeExpiresAt && m.envelopeExpiresAt <= now();
  return `<button type="button" class="red-envelope-card" data-red-grab="${esc(m.envelopeId || "")}">
    <span class="red-envelope-card-icon">🧧</span>
    <span class="red-envelope-card-info">
      <b>${esc(m.text || "🧧 Red Envelope")}</b>
      <small>🪙 ${fmtCredits(m.envelopeTotal)} · ${fmtCredits(m.envelopeCount)} grabber(s) · ${m.envelopeMode === "equal" ? "⚖️ equal" : "🎲 random luck"}</small>
      <small data-red-status="${esc(m.envelopeId || "")}">${expired ? "⏰ Expired — tap to check refund" : "👆 Tap to grab once"}</small>
    </span><span class="red-envelope-grab-label">GRAB</span></button>`;
}
async function refreshRedEnvelopeCard(envId) {
  if (!envId) return;
  const snap = await db.ref("redEnvelopes/" + envId).once("value")
    .catch(() => null);
  if (!snap || !snap.exists()) return;
  const env = snap.val();
  if (env.status === "open" && env.expiresAt <= now())
    await settleExpiredRedEnvelope(envId).catch(() => {});
  const claimed = Object.keys(env.grabs || {}).length;
  const mine = env.grabs && env.grabs[myUid];
  const label = env.status === "empty" || claimed >= env.count
    ? "🧧 All grabbed (" + claimed + "/" + env.count + ")"
    : env.status === "expired" ? "⏰ Expired · unclaimed refunded"
    : mine ? "✓ You grabbed 🪙 " + fmtCredits(mine.amount)
    : env.senderUid === myUid
      ? "🧧 Your envelope · " + claimed + "/" + env.count + " grabbed"
      : "👆 Tap to grab · " + claimed + "/" + env.count + " grabbed";
  document.querySelectorAll(`[data-red-status="${envId}"]`)
    .forEach(el => { el.textContent = label; });
}
async function grabRedEnvelope(envId) {
  // All users can grab — no role gate.
  if (!me || !redEnvelopeRoleAllowed(me.role) ||
      !envId || redEnvelopeBusy) return;
  redEnvelopeBusy = true;
  try {
    const snap = await db.ref("redEnvelopes/" + envId).once("value");
    if (!snap.exists()) return toast("🧧 Envelope not found.");
    const before = snap.val();
    const check = redEnvelopeGrabCheck(before, myUid, now());
    if (!check.ok) {
      if (check.reason === "expired")
        await settleExpiredRedEnvelope(envId).catch(() => {});
      toast(check.reason === "grabbed"
        ? "✓ You already grabbed 🪙 " + fmtCredits(check.amount)
        : check.reason === "sender" ? "🧧 Your own envelope — others grab it!"
        : check.reason === "empty" ? "🧧 All envelopes grabbed!"
        : check.reason === "expired" ? "⏰ Envelope expired."
        : "🧧 Envelope closed.");
      refreshRedEnvelopeCard(envId);
      return;
    }
    // luckyTransaction = applyLocally=false: with the default
    // local apply an uncached envelope first reads as null and
    // the grab aborted (same bug class as Lucky ticket buy).
    const tx = await luckyTransaction(
      db.ref("redEnvelopes/" + envId), cur => {
      if (!cur || typeof cur !== "object") return undefined;
      const c = redEnvelopeGrabCheck(cur, myUid, now());
      if (!c.ok) return undefined;
      const next = { ...cur, grabs: { ...(cur.grabs || {}) } };
      next.grabs[myUid] = { amount: c.amount, username: me.username,
        ts: now() };
      if (Object.keys(next.grabs).length >= cur.count)
        next.status = "empty";
      return next;
    });
    // Derive the grab from the committed snapshot, never from
    // a speculative update-fn run.
    const committedEnv = tx.committed && tx.snapshot &&
      tx.snapshot.exists() ? tx.snapshot.val() : null;
    const myGrab = committedEnv && committedEnv.grabs &&
      committedEnv.grabs[myUid];
    const grabbed = myGrab ? { amount: Number(myGrab.amount) || 0,
      senderUid: committedEnv.senderUid,
      senderName: committedEnv.senderName,
      note: committedEnv.note || "" } : null;
    if (!tx.committed || !grabbed) {
      toast("🧧 Someone grabbed faster — try again!");
      refreshRedEnvelopeCard(envId);
      return;
    }
    await creditUserOnce(myUid, grabbed.amount, 0,
      "red_grab_" + envId + "_" + myUid,
      { type: "red_envelope_grab",
        label: "🧧 Red Envelope grabbed from " + grabbed.senderName });
    const fresh = await db.ref("users/" + myUid + "/credits")
      .once("value").catch(() => null);
    if (fresh && fresh.exists()) me.credits = Number(fresh.val()) || 0;
    showRedEnvelopeAnimation("🎉 You grabbed 🪙 " +
      fmtCredits(grabbed.amount) + "!");
    toast("🧧 You grabbed 🪙 " + fmtCredits(grabbed.amount) + " 🎉", 4500);
    notifyUser(grabbed.senderUid, "🧧", "Envelope grabbed",
      me.username + " grabbed 🪙 " + fmtCredits(grabbed.amount) +
      " from your Red Envelope.", "red_envelope").catch(() => {});
    renderMe();
    refreshRedEnvelopeCard(envId);
    renderRedEnvelopePins();
  } catch (e) {
    toast("🧧 Grab failed. Try again.");
  } finally {
    redEnvelopeBusy = false;
  }
}
async function settleExpiredRedEnvelope(envId) {
  const tx = await luckyTransaction(
    db.ref("redEnvelopes/" + envId), cur => {
    if (!cur || cur.status !== "open" || !cur.expiresAt ||
        cur.expiresAt > now()) return undefined;
    return { ...cur, status: "expired", expiredAt: now(),
      refundedCoins: redEnvelopeUnclaimed(cur) };
  });
  if (!tx.committed || !tx.snapshot.exists()) return false;
  const env = { id: envId, ...tx.snapshot.val() };
  const refund = redEnvelopeUnclaimed(env);
  if (refund > 0) {
    await creditUserOnce(env.senderUid, refund, 0,
      "red_refund_" + envId,
      { type: "red_envelope_refund",
        label: "↩️ Red Envelope unclaimed refund" });
    notifyUser(env.senderUid, "↩️", "Red Envelope refund",
      "Unclaimed 🪙 " + fmtCredits(refund) +
      " returned to your balance.", "red_envelope").catch(() => {});
    if (env.senderUid === myUid && me) {
      const fresh = await db.ref("users/" + myUid + "/credits")
        .once("value").catch(() => null);
      if (fresh && fresh.exists()) me.credits = Number(fresh.val()) || 0;
      renderMe();
    }
  }
  refreshRedEnvelopeCard(envId);
  return true;
}

async function renderAnnouncements() {
  const box = $("announcement-create-box"), list = $("announcements-list");
  if (!list) return;
  if (box) box.classList.toggle("hidden", !isStaff());
  list.innerHTML = `<p class="empty-note">Loading announcements… 📣</p>`;
  try {
    const snap = await db.ref("announcements").limitToLast(100).once("value");
    const items = [];
    if (snap.exists()) snap.forEach(c =>
      items.push({ id: c.key, ...(c.val() || {}) }));
    items.sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
    list.innerHTML = items.length ? items.map(announcementCardHTML).join("")
      : `<p class="empty-note">No announcements yet 📣</p>`;
  } catch (e) {
    list.innerHTML = `<p class="empty-note">Could not load announcements. Try again.</p>`;
  }
}
async function createAnnouncement() {
  if (!isStaff()) return;
  const err = $("announcement-error");
  const title = $("announcement-title").value.trim();
  const body = $("announcement-body").value.trim();
  const fail = (msg) => { err.textContent = msg; err.classList.remove("hidden"); };
  if (!title) return fail("Write an announcement title.");
  if (!body) return fail("Write the announcement message.");
  err.classList.add("hidden");
  const btn = $("announcement-create-btn");
  btn.disabled = true;
  try {
    await db.ref("announcements").push({
      title, body, createdAt: now(), createdBy: myUid,
      createdByName: me.username
    });
    $("announcement-title").value = ""; $("announcement-body").value = "";
    toast("📣 Announcement published!");
    renderAnnouncements();
  } catch (e) { fail("Could not publish. Try again."); }
  finally { btn.disabled = false; }
}
function renderSettings() {
  renderStatusPills();
  const set = (id, val) => { const el = $(id); if (el) el.checked = !!val; };
  set("settings-notifications", hcPrefs.notifications);
  set("settings-sound", hcPrefs.sound);
  set("settings-theme", hcPrefs.theme !== "light");
  set("settings-footprints", hcPrefs.footprints);
  if ($("settings-username"))
    $("settings-username").textContent = me ? "@" + me.username : "—";
  if ($("settings-email"))
    $("settings-email").textContent = (me && me.email) || "—";
  if ($("settings-country"))
    $("settings-country").textContent = me
      ? flagOf(me.country) + " " + (me.country || "—") : "—";
  const pendingBox = $("settings-pending-email-box");
  if (pendingBox) {
    const pending = me && me.pendingEmail;
    pendingBox.classList.toggle("hidden", !pending);
    if (pending && $("settings-pending-email-text"))
      $("settings-pending-email-text").textContent =
        "New email: " + pending + ". Current login email: " +
        (me.email || "—") + ".";
  }
  const blocked = (me && me.blockedUsers) || {};
  const ids = Object.keys(blocked);
  if ($("settings-blocked-note"))
    $("settings-blocked-note").textContent = ids.length
      ? ids.length + " blocked" : "No blocked users";
  const list = $("settings-blocked-list");
  if (list) list.innerHTML = ids.map(uid =>
    `<div class="settings-row"><span>🚫 ${esc(blocked[uid].username || uid)}</span>` +
    `<button type="button" class="btn-soft" data-unblock="${esc(uid)}">Unblock</button></div>`
  ).join("");
}
async function sendPasswordReset() {
  const email = me && me.email;
  if (!email) { toast("No email on this account."); return; }
  try {
    await auth.sendPasswordResetEmail(email);
    toast("📧 Password reset link sent to " + email, 4500);
  } catch (e) { toast("Could not send reset email. Try again."); }
}
/* Owner-approved email change completion (v19z1). The Owner
   only sets users/{uid}/pendingEmail — changing another user's
   Firebase Auth email from this client is impossible, and
   overwriting the DB login email alone would lock them out
   (login resolves username -> mapping email -> Auth). So the
   user confirms here with their password: reauthenticate,
   update Auth email, then sync profile + mapping in one
   multi-path update and send a verification link. If the
   project requires verify-before-update, fall back to that
   link flow; login's pendingEmail fallback + enterApp
   reconciliation keep access working either way. */
async function completePendingEmailChange() {
  const errEl = $("settings-pending-email-error");
  const fail = (msg) => {
    if (errEl) { errEl.textContent = msg; errEl.classList.remove("hidden"); }
  };
  if (errEl) errEl.classList.add("hidden");
  const user = auth.currentUser;
  const pending = me && String(me.pendingEmail || "").trim();
  const password = $("settings-pending-email-password").value;
  if (!user || !pending) return fail("No pending email change.");
  if (!password) return fail("Enter your current password.");
  const btn = $("settings-pending-email-btn");
  btn.disabled = true;
  loading(true);
  try {
    const credential = firebase.auth.EmailAuthProvider
      .credential(user.email, password);
    await user.reauthenticateWithCredential(credential);
    try {
      await user.updateEmail(pending);
    } catch (updateError) {
      const code = (updateError && updateError.code) || "";
      if ((code.includes("operation-not-allowed") ||
           code.includes("requires-recent-login")) &&
          typeof user.verifyBeforeUpdateEmail === "function") {
        await user.verifyBeforeUpdateEmail(pending);
        toast("📧 Open the link sent to " + pending +
          ", then log in again to finish.", 6000);
        return;
      }
      throw updateError;
    }
    // Auth email changed: sync DB now (enterApp also reconciles
    // on next login if this write fails, and login falls back
    // to the pending email meanwhile — no lockout).
    const updates = {};
    updates["users/" + myUid + "/email"] = pending;
    updates["users/" + myUid + "/emailVerified"] = false;
    updates["users/" + myUid + "/pendingEmail"] = null;
    updates["users/" + myUid + "/pendingEmailSetAt"] = null;
    updates["users/" + myUid + "/pendingEmailSetBy"] = null;
    if (me.username)
      updates["usernames/" + me.username] =
        { uid: myUid, email: pending };
    await db.ref().update(updates).catch(() => {});
    me.email = pending;
    me.emailVerified = false;
    delete me.pendingEmail;
    $("settings-pending-email-password").value = "";
    try { await user.sendEmailVerification(); } catch (e) {}
    startVerifyResendCooldown();
    toast("📧 Email changed. Verify the link sent to " + pending, 5000);
    showVerifyScreen(user, pending);
  } catch (e) {
    const code = (e && e.code) || "";
    if (code.includes("wrong-password") ||
        code.includes("invalid-credential") ||
        code.includes("invalid-login-credentials"))
      fail("Wrong password. Try again.");
    else if (code.includes("email-already-in-use"))
      fail("That email is already registered to another account. Contact Admin / Help Center.");
    else if (code.includes("invalid-email"))
      fail("That email address is not valid. Contact Admin / Help Center.");
    else if (code.includes("too-many-requests"))
      fail("Too many tries. Please wait a bit and try again.");
    else fail(friendlyAuthError(e));
  } finally {
    btn.disabled = false;
    loading(false);
  }
}

/* ---------------- XP & credits ---------------- */
async function addXP(amount, announceRoomId) {
  if (!me) return;
  const before = levelFromXP(me.xp);
  const newXP = (me.xp || 0) + amount;
  const after = levelFromXP(newXP);
  await db.ref("users/" + myUid).update({ xp: newXP, level: after });
  if (after > before) {
    toast("🎉 Level up! You are now level " + after);
    if (announceRoomId) {
      db.ref("rooms/" + announceRoomId + "/messages").push({
        system: true, ts: now(),
        text: "🎉 " + me.username + " reached level " + after + "!"
      });
    }
  }
}
async function changeCredits(delta, type, label) {
  // Everyone pays the same way, founder included.
  if (!delta) return me.credits || 0;
  const newBal = Math.max(0, (me.credits || 0) + delta);
  me.credits = newBal; // keep local copy in sync for back-to-back debit/credit
  await db.ref("users/" + myUid).update({ credits: newBal });
  recordCoinHistory(myUid, delta, type || (delta > 0 ? "bonus" : "other"),
    label || (delta > 0 ? "Coins received" : "Coins spent"),
    { balanceAfter: newBal });
  renderMe();
  return newBal;
}

/* ---------------- House fees (paid to the founder) ----------------
   Bot-game 5% fees and solo-game lost bets go to the founder account
   (username "chum") instead of disappearing. Credits use the same
   per-user ledger as bot payouts (creditUserOnce), and each fee is
   recorded under houseFees/{ledgerKey} — a deterministic child key
   rather than push(), so a retried settlement can never double-pay
   or double-record. */
let founderUidCache = null;
async function resolveFounderUid() {
  if (founderUidCache) return founderUidCache;
  const snap = await db.ref("usernames/chum").once("value");
  const val = snap.exists() ? snap.val() : null;
  founderUidCache = (val && val.uid) || null; // only cache a hit
  return founderUidCache;
}
async function recordHouseFee(key, entry) {
  let created = false;
  const result = await db.ref("houseFees/" + key)
    .transaction((cur) => { if (cur) return cur; created = true; return entry; });
  // Keep the Owner profile total in step with the ledger. Guarded by
  // appliedHouseFees/{key} inside the same profile transaction, so a
  // retried settlement can never count one fee twice.
  const fee = Number(entry && entry.fee) || 0;
  if (result.committed && fee) {
    const founderUid = await resolveFounderUid().catch(() => null);
    if (founderUid) {
      await db.ref("users/" + founderUid).transaction((cur) => {
        if (!cur || typeof cur !== "object") return cur;
        const next = botClone(cur);
        next.appliedHouseFees = next.appliedHouseFees || {};
        if (next.appliedHouseFees[key]) return next;
        next.appliedHouseFees[key] = fee;
        next.houseFeesTotal = (Number(next.houseFeesTotal) || 0) + fee;
        return next;
      }).catch(() => {});
    }
  }
  return created;
}
// Credit a house fee to the founder + record it. Returns false when
// there is no founder account (fee skipped) or crediting failed.
async function creditHouseFee(amount, ledgerKey, entry) {
  if (!amount || amount <= 0) return false;
  const founderUid = await resolveFounderUid();
  if (!founderUid) return false;
  const feeSource = {
    lowcard: "LowCard", cricket: "Cricket Bot", ludo: "Ludo",
    gurkha: "Gurkha Battle", patti: "Gurkha Patti",
    "solo-dice": "Dice", "solo-cricket": "Cricket Solo",
    "solo-lucky": "Lucky Number", "solo-slot": "Slot",
    "lucky-draw": "Lucky Draw", "lucky_ticket": "Lucky Draw tickets",
    "red-envelope": "Red Envelope"
  }[entry.type] || entry.type || "game";
  const paid = await creditUserOnce(founderUid, amount, 0, ledgerKey,
    { type: "house_fee", label: "🏦 House fee (" + feeSource + ")" });
  if (!paid) return false;
  await recordHouseFee(ledgerKey, { ...entry, fee: amount, ts: entry.ts || now() });
  return true;
}
// Solo games: a lost bet is house income. Best-effort — a fee failure
// must never break the game itself. Founder losing solo = no transfer.
async function paySoloHouseFee(game, lost, bet, roomId) {
  try {
    if (!me || me.role === "founder") return;
    const founderUid = await resolveFounderUid();
    if (!founderUid || founderUid === myUid) return;
    const ts = now();
    const key = "solo_" + myUid + "_" + ts + "_" +
      Math.random().toString(36).slice(2, 8);
    await creditHouseFee(lost, key, {
      gameId: key, type: "solo-" + game, pot: bet, ts, roomId,
      uid: myUid, username: me.username
    });
  } catch (e) { /* ignore: game result already stands */ }
}

/* ---------------- Invite Friends (referral) ----------------
   Code = my username, link https://halojuwa.com/?ref={username}.
   New user signs up with the code (or link auto-fills it), gets
   30,000 welcome; after they verify email BOTH get +20,000.
   Unlimited referrals. Record: referrals/{newUid}
   {referrerUid, referrerName, username, ts, rewarded}. */
async function maybeClaimReferralReward(user) {
  if (!me || !myUid || me.referralRewardClaimed) return;
  if (coinControl.pauseBonuses) return; // retry after Owner unpauses
  // No retroactive rewards: only accounts created with this system.
  if ((me.createdAt || 0) < REFERRAL_SINCE) return;
  // New user must have verified their email first.
  if (!(user && user.emailVerified) && me.emailVerified !== true) return;
  const code = normalizeReferralCode(me.referral);
  if (!code) return;
  // Resolve referrer (signup record first, else usernames lookup).
  let referrerUid = "", referrerName = code, record = null;
  try {
    const recSnap = await db.ref("referrals/" + myUid).once("value");
    if (recSnap.exists()) {
      record = recSnap.val();
      referrerUid = record.referrerUid || "";
      referrerName = record.referrerName || code;
      if (record.rewarded) return;
    }
    if (!referrerUid) {
      const nameSnap = await db.ref("usernames/" + code).once("value");
      if (nameSnap.exists()) referrerUid = nameSnap.val().uid || "";
    }
  } catch (e) { return; /* retry next login */ }
  let referrerProfile = null;
  if (referrerUid && referrerUid !== myUid) {
    try {
      const pSnap = await db.ref("users/" + referrerUid).once("value");
      referrerProfile = pSnap.exists() ? pSnap.val() : null;
      if (referrerProfile && referrerProfile.username)
        referrerName = referrerProfile.username;
    } catch (e) { return; /* retry next login */ }
  }
  const decision = referralDecision({
    code, username: me.username, uid: myUid, referrerUid,
    referrerProfile, verificationSince: EMAIL_VERIFICATION_SINCE
  });
  if (!decision.eligible) {
    // Invalid/self code can never pay: mark claimed so we stop
    // re-checking. Referrer not verified yet: leave unclaimed so
    // a later login pays out once they verify.
    if (decision.reason === "invalid" || decision.reason === "self") {
      me.referralRewardClaimed = true;
      db.ref("users/" + myUid + "/referralRewardClaimed").set(true)
        .catch(() => {});
    }
    return;
  }
  // Idempotent claim: exactly one tab/login wins the flag, so the
  // +20,000s can never pay twice.
  const claim = await claimStatus(
    "users/" + myUid + "/referralRewardClaimed", null, true);
  if (!claim.committed) return;
  me.referralRewardClaimed = true;
  const amount = coinControl.referralBonus;
  const mine = await adjustUserCredits(myUid, amount, false);
  recordCoinHistory(myUid, amount, "referral",
    "🎁 Referral bonus — invited by " + referrerName,
    { balanceAfter: mine.after });
  const theirs = await adjustUserCredits(referrerUid, amount, false);
  recordCoinHistory(referrerUid, amount, "referral",
    "🎁 Referral reward — " + me.username + " joined",
    { balanceAfter: theirs.after });
  await db.ref("referrals/" + myUid).update({
    referrerUid, referrerName, username: me.username,
    ts: (record && record.ts) || now(), rewarded: true, rewardedAt: now()
  }).catch(() => {});
  // Notifications both sides (notifyUser skips self, so push mine
  // directly).
  db.ref("users/" + myUid + "/notifications").push({
    icon: "🎁", title: "Referral bonus +" + fmtCredits(amount),
    body: "You and " + referrerName + " both got 🪙 " +
      fmtCredits(amount) + " credits. Invite friends to earn more!",
    ts: now(), read: false, type: "referral",
    fromUid: referrerUid, fromName: referrerName
  }).catch(() => {});
  awardCycleTask(referrerUid, "invitesVerified", 1);
  notifyUser(referrerUid, "🎁",
    "Referral reward +" + fmtCredits(amount),
    me.username + " joined with your code and verified email — " +
    "you got 🪙 " + fmtCredits(amount) + " credits!", "referral");
  toast("🎁 Referral bonus! +🪙 " + fmtCredits(amount) +
    " credits — you and " + referrerName + " both earned.", 4500);
}
function openReferral() {
  if (!me) return;
  const code = (me.username || "").toLowerCase();
  $("referral-code").textContent = code;
  $("referral-link").value = referralLinkFor(code);
  $("referral-modal").classList.remove("hidden");
  saveViewState();
  loadReferralStats();
}
async function loadReferralStats() {
  const listEl = $("referral-list");
  listEl.innerHTML = `<p class="empty-note">Loading…</p>`;
  try {
    const snap = await db.ref("referrals")
      .orderByChild("referrerUid").equalTo(myUid).once("value");
    const records = [];
    snap.forEach(child => records.push(child.val()));
    records.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const totals = referralTotals(records);
    $("referral-count").textContent = totals.joined;
    $("referral-earned").textContent = "🪙 " + fmtCredits(totals.earned);
    listEl.innerHTML = records.length ? records.map(r => `
      <div class="card-row">
        <div class="card-info">
          <div class="card-name">${esc(r.username || "user")}</div>
          <div class="card-sub">${r.ts ? "Joined " + fmtDate(r.ts) : ""}</div>
        </div>
        <span class="referral-status${r.rewarded ? " done" : ""}">${
          r.rewarded ? "+🪙 " + fmtCredits(coinControl.referralBonus) + " ✓"
                     : "⏳ waiting email verify"}</span>
      </div>`).join("")
      : `<p class="empty-note">No friends joined yet — share your link! 🎁</p>`;
  } catch (e) {
    listEl.innerHTML =
      `<p class="empty-note">Could not load your referrals. Try again.</p>`;
  }
}
async function copyReferralLink() {
  const link = $("referral-link").value;
  try {
    await navigator.clipboard.writeText(link);
    toast("🔗 Invite link copied!");
  } catch (e) {
    const input = $("referral-link");
    input.focus(); input.select();
    try { document.execCommand("copy"); toast("🔗 Invite link copied!"); }
    catch (e2) { toast("Copy this link: " + link, 4500); }
  }
}
async function shareReferralLink() {
  const link = $("referral-link").value;
  const text = "Join me on HeyChum! 🎁 Sign up with my code " +
    (me ? me.username : "") + " — you get 🪙 " +
    fmtCredits(WELCOME_CREDITS + coinControl.referralBonus) +
    " credits free:";
  if (navigator.share) {
    try { await navigator.share({ title: "HeyChum", text, url: link }); }
    catch (e) { /* user cancelled the share sheet */ }
  } else {
    copyReferralLink();
  }
}

/* ---------------- Home ---------------- */
function normalizeCustomRoom(id, meta) {
  meta = meta || {};
  return {
    id, name: meta.name || "Room", icon: meta.emoji || "💬",
    color: meta.color || "#3b2d6b", desc: meta.desc || "",
    ownerUid: meta.ownerUid || "", ownerName: meta.ownerName || "",
    ownerRole: meta.ownerRole || "", official: !!meta.official,
    games: (meta.games && typeof meta.games === "object") ? meta.games : null,
    kind: meta.official ? "official" : "personal",
    custom: true, createdAt: meta.createdAt || 0
  };
}
// Official game rooms, country rooms, founder official rooms,
// then personal rooms newest first.
function allRooms() {
  const customs = Object.keys(customRooms)
    .map(id => normalizeCustomRoom(id, customRooms[id]));
  const official = customs.filter(r => r.official)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const userRooms = customs.filter(r => !r.official)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return [...GAME_ROOMS, ...COUNTRY_ROOMS, ...official, ...userRooms];
}
function allRoomIds() {
  return [...ROOMS.map(r => r.id), ...Object.keys(customRooms)];
}
function watchRoomCount(roomId) {
  if (watchedRoomCounts[roomId]) return;
  watchedRoomCounts[roomId] = true;
  db.ref("rooms/" + roomId + "/presence").on("value", (s) => {
    roomCounts[roomId] = s.exists() ? Object.keys(s.val()).length : 0;
    // A favorited room's card appears twice (Favorites + its home
    // section), so update every count label for this room.
    document.querySelectorAll('[data-room-count="' + roomId + '"]')
      .forEach(el => { el.textContent = roomCounts[roomId] + " online"; });
    if (currentRoom && currentRoom.id === roomId)
      $("room-online").textContent = roomCounts[roomId] + " online";
  });
}
/* Favorite rooms: users/{uid}/favRooms/{roomId} = true, kept
   live in favRooms. Any room can be favorited (official game,
   country, official custom, anyone's personal room) for quick
   entry from the top of the Chatrooms tab. */
function isFavRoom(roomId) {
  return !!(favRooms && favRooms[roomId]);
}
async function toggleFavRoom(roomId) {
  if (!myUid || !roomId) return;
  const wasFav = isFavRoom(roomId);
  // Optimistic update; the live listener confirms from the DB.
  if (wasFav) delete favRooms[roomId];
  else favRooms[roomId] = true;
  renderRoomList();
  refreshRoomMoreSheet();
  refreshRoomEntryBar();
  try {
    const ref = db.ref("users/" + myUid + "/favRooms/" + roomId);
    if (wasFav) await ref.remove();
    else await ref.set(true);
    toast(wasFav ? "☆ Removed from favorites" : "⭐ Added to favorites");
  } catch (e) {
    toast("Could not update favorites. Try again.");
  }
}
function roomTypeLabel(room) {
  if (room.kind === "game") return "🎮 Official Game";
  if (room.kind === "country") return "🌍 Country";
  if (room.official) return "👑 Official";
  if (room.ownerUid && room.ownerUid === myUid) return "🏠 My room";
  return "🏠 Personal";
}
function roomCardHTML(room, showType) {
  const fav = isFavRoom(room.id);
  return `
    <div class="room-card${room.official ? " official" : ""}">
      <button type="button" class="room-card-main" data-room="${esc(room.id)}">
        <span class="room-icon" style="background:${esc(room.color)}">${esc(room.icon)}</span>
        <span class="room-info">
          <span class="room-name">${esc(room.name)}${room.official ? '<span class="official-badge">👑 OFFICIAL</span>' : ""}${showType ? `<span class="room-type-label">${roomTypeLabel(room)}</span>` : ""}</span>
          <span class="room-desc">${esc(room.desc || (room.custom ? "by " + room.ownerName : ""))}${room.custom && !room.official && room.desc ? " · by " + esc(room.ownerName) : ""}</span>
        </span>
        <span class="room-online" data-room-count="${esc(room.id)}">${roomCounts[room.id] || 0} online</span>
      </button>
      <button type="button" class="room-fav-btn${fav ? " is-fav" : ""}" data-fav-room="${esc(room.id)}" aria-label="${fav ? "Remove" : "Add"} ${esc(room.name)} ${fav ? "from" : "to"} favorites" title="${fav ? "Remove favorite" : "Add to favorites"}">${fav ? "⭐" : "☆"}</button>
    </div>`;
}
/* Chatrooms section collapse state (▾ expanded / ▸ minimized),
   remembered per device in localStorage. Search results are
   always expanded. */
const ROOM_SECTIONS_KEY = "heychum_room_sections_collapsed";
let roomSectionCollapsed = (() => {
  try {
    const raw = localStorage.getItem(ROOM_SECTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (e) { return {}; }
})();
function toggleRoomSection(id) {
  roomSectionCollapsed[id] = !roomSectionCollapsed[id];
  try {
    localStorage.setItem(ROOM_SECTIONS_KEY,
      JSON.stringify(roomSectionCollapsed));
  } catch (e) { /* ignore */ }
  renderRoomList();
}
function renderRoomList() {
  const list = $("room-list");
  if (!list) return;
  const searchEl = $("room-search");
  const q = searchEl ? searchEl.value.trim().toLowerCase() : "";
  const customs = Object.keys(customRooms || {})
    .map(id => normalizeCustomRoom(id, customRooms[id]));
  const byNewest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
  const rooms = allRooms();
  // Auto-clean favorites pointing at deleted rooms (display and
  // DB) once the custom-rooms list has actually loaded.
  if (customRoomsLoaded && myUid) {
    const known = new Set(rooms.map(r => r.id));
    Object.keys(favRooms || {}).forEach(id => {
      if (favRooms[id] && !known.has(id)) {
        delete favRooms[id];
        db.ref("users/" + myUid + "/favRooms/" + id).remove().catch(() => {});
      }
    });
  }
  const sectionHTML = (title, shown, emptyHint, showType, sectionId) => {
    const body = shown.length
      ? shown.map(room => roomCardHTML(room, showType)).join("")
      : `<p class="empty-note room-section-empty">${emptyHint}</p>`;
    if (!sectionId)
      return `<h3 class="room-section-title">${title}</h3>` + body;
    const collapsed = !!roomSectionCollapsed[sectionId];
    return `<button type="button" class="room-section-head"
        data-room-section="${sectionId}" aria-expanded="${!collapsed}"
        title="${collapsed ? "Expand" : "Minimize"}">
        <span class="room-section-title">${title}</span>
        <span class="room-section-count">${shown.length}</span>
        <span class="room-section-chevron">${collapsed ? "▸" : "▾"}</span>
      </button>` + (collapsed ? "" : body);
  };
  if (q) {
    // Search finds ANY room by ROOM NAME only (v19z owner
    // correction — not owner name, not description), incl.
    // other users' personal rooms, to enter or favorite.
    const shown = rooms.filter(room =>
      (room.name || "").toLowerCase().includes(q));
    list.innerHTML = shown.length
      ? sectionHTML("🔍 Search results (" + shown.length + ")", shown, "", true)
      : `<p class="empty-note">No rooms match "${esc(q)}".</p>`;
  } else {
    // Personal rooms are private in the listing: "My Personal
    // Rooms" shows only rooms I own. Other users' personal
    // rooms appear only via search (or my favorites).
    const sections = [
      ["favorites", "⭐ My Favorites", rooms.filter(r => isFavRoom(r.id)),
        "No favorites yet — tap ☆ on any room to add it here for quick entry ⭐", true],
      ["game", "🎮 Official Game Rooms", GAME_ROOMS, "", false],
      ["country", "🌍 Country Rooms", COUNTRY_ROOMS, "", false],
      ["official", "👑 Official Rooms",
        customs.filter(r => r.official).sort(byNewest), "", false],
      ["personal", "🏠 My Personal Rooms",
        customs.filter(r => !r.official && r.ownerUid === myUid).sort(byNewest),
        isFounder()
          ? "Your rooms are official — they show under 👑 Official Rooms above."
          : "No personal rooms yet — create your own above! 🏠", false]
    ];
    list.innerHTML = sections
      .filter(([id, title, shown]) =>
        shown.length || id === "favorites" || id === "personal")
      .map(([id, title, shown, emptyHint, showType]) =>
        sectionHTML(title, shown, emptyHint, showType, id))
      .join("");
  }
  list.querySelectorAll("[data-room-section]").forEach(el =>
    el.addEventListener("click", () =>
      toggleRoomSection(el.dataset.roomSection)));
  list.querySelectorAll("[data-room]").forEach(el =>
    el.addEventListener("click", () =>
      openRoom(rooms.find(r => r.id === el.dataset.room))));
  list.querySelectorAll("[data-fav-room]").forEach(el =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFavRoom(el.dataset.favRoom);
    }));
  const createTitle = $("create-room-title");
  const createSub = $("create-room-sub");
  if (createTitle && createSub) {
    createTitle.textContent = isFounder()
      ? "➕ Create Official Room 👑"
      : "➕ Create your own chatroom";
    createSub.textContent = isFounder()
      ? "Free for founder · no room limit"
      : "Free · up to 5 rooms";
  }
}
function renderChatrooms() {
  renderMe();
  renderRoomList();
}
// Home content merged into the top of Feed: welcome/me card and
// daily buttons render via renderMe(). (v19w: 🏆 Top members
// removed from Feed — the leaderboard lives in the ☰ menu as
// the HeyChum Stars page, no duplicates.)
function renderFeedHeader() {
  renderMe();
}

/* ---------------- Create room + room admin powers ----------------
   Custom rooms live at customRooms/{roomId}; chat data (presence,
   messages, botgame, topic, kicked, muted) lives under
   rooms/{roomId}/ exactly like the default rooms, so every room
   feature works in them. Founder-created rooms are OFFICIAL.
   Room owner (any user, sellers included) can set topic, kick and
   mute in their own room; staff (Owner/Staff/Admin only) can moderate
   ANY room. Sellers and room owners can NOT rename or delete
   rooms — only founder/admin can. Client-enforced. */
const ROOM_EMOJIS = ["💬","🔥","🎵","⚽","🎮","❤️","🌸","🚀","🍀","⭐","👑","💎","🎧","📚","🏏","🎲"];
const MAX_USER_ROOMS = 5;
function myRoomCount(roomsMap) {
  return Object.values(roomsMap || customRooms)
    .filter(r => r && r.ownerUid === myUid).length;
}
const KICK_BAN_MS = 10 * 60 * 1000;
const MUTE_MS = 10 * 60 * 1000;

function canModerateRoom(room) {
  if (!me || !room) return false;
  if (isStaff()) return true;
  return !!(room.custom && room.ownerUid === myUid);
}
/* Lock/silence exemption: room owner + Owner/Staff/Admin team.
   Pure form (role/uid passed in) so it is headless-testable. */
function roomPrivileged(room, role, uid) {
  if (["founder", "staff", "admin"].includes(role)) return true;
  return !!(room && room.custom && uid && room.ownerUid === uid);
}
const roomEntryAllowed = (room, locked, role, uid) =>
  !locked || roomPrivileged(room, role, uid);
const roomChatAllowed = (room, silenced, role, uid) =>
  !silenced || roomPrivileged(room, role, uid);
async function setRoomLockSilence(kind, on) {
  if (!currentRoom || !canModerateRoom(currentRoom))
    return toast("🛡️ Only the room owner or Owner/Staff/Admin can do this.");
  const room = currentRoom;
  try {
    const ref = db.ref("rooms/" + room.id + "/" + kind);
    if (on) await ref.set(true); else await ref.remove();
    const tab = activeChatTab();
    if (tab && tab.kind === "room") tab[kind] = !!on;
    if (kind === "locked") currentRoomLocked = !!on;
    else currentRoomSilenced = !!on;
    await db.ref("rooms/" + room.id + "/messages").push({
      system: true, ts: now(),
      text: kind === "locked"
        ? (on ? "🔒 Room locked by " + me.username +
            ". Only the room owner and Owner/Staff/Admin can enter."
          : "🔓 Room unlocked by " + me.username + ".")
        : (on ? "🔇 Room silenced by " + me.username +
            ". Only the room owner and Owner/Staff/Admin can chat."
          : "🔊 Room silence off by " + me.username + ".")
    }).catch(() => {});
    writeAdminLog(kind === "locked" ? "room_lock" : "room_silence",
      { uid: room.ownerUid || "", username: room.name }, 0,
      on ? "on" : "off").catch(() => {});
    updateMuteUI();
    refreshRoomMoreSheet();
    renderRoomEntryCard();
    toast(kind === "locked"
      ? (on ? "🔒 Room locked" : "🔓 Room unlocked")
      : (on ? "🔇 Room silenced" : "🔊 Silence off"));
    return true;
  } catch (e) {
    toast("Could not update. Try again.");
    refreshRoomMoreSheet();
    return false;
  }
}
async function banRoomUser(uid) {
  const target = modTarget(uid);
  if (!target) return;
  if (!window.confirm("Ban " + target.username + " from " +
      currentRoom.name + "? They cannot re-enter this room."))
    return;
  const roomId = currentRoom.id;
  try {
    await db.ref("rooms/" + roomId + "/banned/" + uid).set(now());
    await db.ref("rooms/" + roomId + "/presence/" + uid).remove();
    await db.ref("rooms/" + roomId + "/messages").push({
      system: true, ts: now(),
      text: "🚫 " + target.username + " was banned from this room by " +
        me.username + "."
    });
    writeAdminLog("room_ban_user",
      { uid, username: target.username }, 0, currentRoom.name)
      .catch(() => {});
    toast("🚫 Banned " + target.username + " from this room");
  } catch (e) { toast("Ban failed. Try again."); }
}
function createRoomError(msg) {
  const el = $("cr-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function openCreateRoom() {
  if (!ensureNotBanned()) return;
  createRoomError("");
  $("cr-cost").textContent = isFounder()
    ? "👑 Founder rooms are OFFICIAL and free to create. Rooms: " +
      myRoomCount() + " (no limit)"
    : "Creating a room is FREE. Rooms: " + myRoomCount() + "/" +
      MAX_USER_ROOMS + ".";
  $("cr-create-btn").textContent = isFounder()
    ? "👑 Create Official Room" : "Create Room · Free";
  // Normal users (incl. room owners) cannot rename/delete later.
  $("cr-note").classList.toggle("hidden", canRenameDeleteRooms());
  document.querySelectorAll("[data-cr-game]").forEach(box => {
    box.checked = !!DEFAULT_ROOM_GAMES[box.dataset.crGame];
  });
  $("cr-emoji-grid").innerHTML = ROOM_EMOJIS.map(e =>
    `<button type="button" data-room-emoji="${e}" class="${e === pickedRoomEmoji ? "selected" : ""}">${e}</button>`).join("");
  $("cr-emoji-grid").querySelectorAll("[data-room-emoji]").forEach(btn =>
    btn.addEventListener("click", () => {
      pickedRoomEmoji = btn.dataset.roomEmoji;
      $("cr-emoji-grid").querySelectorAll("[data-room-emoji]").forEach(b =>
        b.classList.toggle("selected", b.dataset.roomEmoji === pickedRoomEmoji));
    }));
  $("create-room-modal").classList.remove("hidden");
}
async function createRoom() {
  if (!ensureNotBanned() || createRoomBusy) return;
  const name = $("cr-name").value.trim();
  const desc = $("cr-desc").value.trim();
  if (name.length < 8 || name.length > 30)
    return createRoomError("Room name must be more than 7 characters (8–30).");
  if (desc.length > 80)
    return createRoomError("Description must be 80 characters or less.");
  createRoomBusy = true;
  $("cr-create-btn").disabled = true;
  createRoomError("");
  try {
    if (!isFounder()) {
      const snap = await db.ref("customRooms").once("value");
      const existing = snap.exists() ? snap.val() : {};
      if (myRoomCount(existing) >= MAX_USER_ROOMS)
        return createRoomError("You already have 5 rooms (maximum). Contact Staff or Owner if you need a room removed.");
    }
    const roomId = slugifyRoomName(name) + "-" +
      Math.random().toString(36).slice(2, 8);
    const games = {};
    ALL_GAME_KEYS.forEach(k => { games[k] = false; });
    document.querySelectorAll("[data-cr-game]").forEach(box => {
      if (ALL_GAME_KEYS.includes(box.dataset.crGame))
        games[box.dataset.crGame] = !!box.checked;
    });
    const meta = {
      name, emoji: pickedRoomEmoji, desc,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      ownerUid: myUid, ownerName: me.username,
      ownerRole: me.role || "", official: isFounder(), createdAt: now(),
      games
    };
    await db.ref("customRooms/" + roomId).set(meta);
    recordCoinHistory(myUid, 0, "room_create",
      isFounder()
        ? "👑 Created official room: " + name + " (free)"
        : "🏠 Created room: " + name + " (free)",
      { balanceAfter: me.credits || 0, allowZero: true });
    customRooms[roomId] = meta;
    watchRoomCount(roomId);
    $("create-room-modal").classList.add("hidden");
    $("cr-name").value = "";
    $("cr-desc").value = "";
    toast(meta.official
      ? "👑 Official room created: " + name
      : "🏠 Room created: " + name);
    openRoom(normalizeCustomRoom(roomId, meta));
  } catch (e) {
    createRoomError("Could not create the room. Please try again.");
  } finally {
    createRoomBusy = false;
    $("cr-create-btn").disabled = false;
  }
}
/* Room game preference: personal/official custom room owner (or
   staff) chooses which game bots are allowed in the room.
   Country rooms: Owner/Staff/Admin only, saved to
   roomSettings/{roomId}/games. Official game rooms are fixed. */
let roomGamesBusy = false;
function canEditRoomGames(room) {
  if (!room) return false;
  if (room.kind === "country") return isStaff();
  return !!(room.custom && (isStaff() || room.ownerUid === myUid));
}
function openRoomGames() {
  if (!currentRoom || !canEditRoomGames(currentRoom))
    return toast(currentRoom && currentRoom.kind === "country"
      ? "Only Owner/Staff/Admin can change games in country rooms."
      : "Only the room owner or staff can change room games.");
  const enabled = roomGames(currentRoom);
  $("room-games-sub").textContent =
    "Choose which games can be played in " + currentRoom.name + ".";
  document.querySelectorAll("[data-room-game]").forEach(box => {
    box.checked = enabled.includes(box.dataset.roomGame);
  });
  $("room-games-error").classList.add("hidden");
  $("room-games-modal").classList.remove("hidden");
}
async function saveRoomGames() {
  if (!currentRoom || !canEditRoomGames(currentRoom) || roomGamesBusy) return;
  const games = {};
  ALL_GAME_KEYS.forEach(k => { games[k] = false; });
  document.querySelectorAll("[data-room-game]").forEach(box => {
    if (ALL_GAME_KEYS.includes(box.dataset.roomGame))
      games[box.dataset.roomGame] = !!box.checked;
  });
  roomGamesBusy = true;
  $("room-games-save-btn").disabled = true;
  try {
    if (currentRoom.kind === "country") {
      await db.ref("roomSettings/" + currentRoom.id + "/games").set(games);
      roomSettings[currentRoom.id] =
        { ...(roomSettings[currentRoom.id] || {}), games };
    } else {
      await db.ref("customRooms/" + currentRoom.id + "/games").set(games);
      if (customRooms[currentRoom.id])
        customRooms[currentRoom.id] = { ...customRooms[currentRoom.id], games };
      currentRoom = { ...currentRoom, games };
      const tab = activeChatTab();
      if (tab && tab.kind === "room") tab.room = currentRoom;
    }
    $("room-games-modal").classList.add("hidden");
    const on = ALL_GAME_KEYS.filter(k => games[k]);
    toast(on.length
      ? "🎮 Room games: " + on.map(k => GAME_DEFS[k].label).join(", ")
      : "🎮 Games are off in this room.");
  } catch (e) {
    const err = $("room-games-error");
    err.textContent = "Could not save room games. Please try again.";
    err.classList.remove("hidden");
  } finally {
    roomGamesBusy = false;
    $("room-games-save-btn").disabled = false;
  }
}
async function setRoomTopicById(room) {
  if (!room || !canModerateRoom(room)) return false;
  let existing = room.id === (currentRoom && currentRoom.id)
    ? currentRoomTopic : "";
  if (!existing) {
    try {
      const snap = await db.ref("rooms/" + room.id + "/topic").once("value");
      existing = snap.exists() ? String(snap.val() || "") : "";
    } catch (e) { /* prompt with an empty current topic */ }
  }
  const topic = window.prompt(
    "Topic for " + room.name + " (leave empty to clear):", existing);
  if (topic === null) return false;
  const clean = topic.trim().slice(0, 80);
  try {
    if (clean) await db.ref("rooms/" + room.id + "/topic").set(clean);
    else await db.ref("rooms/" + room.id + "/topic").remove();
    await db.ref("rooms/" + room.id + "/messages").push({
      system: true, ts: now(),
      text: clean ? "📌 Topic: " + clean : "📌 Topic cleared."
    });
    writeAdminLog("set_topic",
      { uid: room.ownerUid || "", username: room.name }, 0,
      clean || "topic cleared").catch(() => {});
    toast(clean ? "📌 Topic set" : "📌 Topic cleared");
    return true;
  } catch (e) {
    toast("Could not set the topic. Try again.");
    return false;
  }
}
async function setRoomTopic() {
  if (!currentRoom) return;
  await setRoomTopicById(currentRoom);
}
// Who may kick/mute whom: founder > admin > room owner (own room).
// Sellers (HMT/Mentor/Merchant) are normal users here: admin and
// room owners may kick/mute them. Nobody moderates the Owner, and
// a room owner never moderates staff.
function canModTarget(targetRole, targetUser) {
  if (targetRole === "founder") return false;
  if (isStaff()) return modRank(me.role) > modRank(targetRole);
  // Star VIP: room owner/moderator cannot kick/mute VIP.
  if (targetUser && vipKickProtection(me && me.role, targetUser).protected)
    return false;
  return modRank(targetRole) === 0; // room owner in own room
}
function modTarget(uid) {
  const target = lastRoomUsers[uid];
  if (!target || !currentRoom || !canModerateRoom(currentRoom)) return null;
  if (uid === myUid) { toast("You cannot moderate yourself."); return null; }
  if (target.role === "founder") {
    toast("👑 The owner cannot be kicked or muted.");
    return null;
  }
  if (!canModTarget(target.role, target)) {
    const vipProt = vipKickProtection(me.role, target);
    toast(vipProt.protected
      ? "⭐ Star VIP " + vipProt.vip.label +
        " cannot be kicked or muted by a room owner/moderator."
      : roleName(target.role) + " cannot be kicked or muted by you.");
    return null;
  }
  return target;
}
async function kickRoomUser(uid) {
  const target = modTarget(uid);
  if (!target) return;
  if (!window.confirm("Kick " + target.username + " from " +
      currentRoom.name + "? They cannot re-enter for 10 minutes.")) return;
  const roomId = currentRoom.id;
  try {
    await db.ref("rooms/" + roomId + "/kicked/" + uid).set(now());
    await db.ref("rooms/" + roomId + "/presence/" + uid).remove();
    await db.ref("rooms/" + roomId + "/messages").push({
      system: true, ts: now(),
      text: "👢 " + target.username + " was kicked by " + me.username + "."
    });
    writeAdminLog("kick_user", { uid, username: target.username }, 0,
      currentRoom.name).catch(() => {});
    toast("👢 Kicked " + target.username);
  } catch (e) { toast("Kick failed. Try again."); }
}
async function muteRoomUser(uid) {
  const target = modTarget(uid);
  if (!target) return;
  if (!window.confirm("Mute " + target.username + " for 10 minutes?")) return;
  const roomId = currentRoom.id;
  try {
    await db.ref("rooms/" + roomId + "/muted/" + uid).set(now() + MUTE_MS);
    await db.ref("rooms/" + roomId + "/messages").push({
      system: true, ts: now(),
      text: "🔇 " + target.username + " was muted for 10 minutes by " +
        me.username + "."
    });
    writeAdminLog("mute_user", { uid, username: target.username }, 0,
      currentRoom.name).catch(() => {});
    toast("🔇 Muted " + target.username + " for 10 minutes");
  } catch (e) { toast("Mute failed. Try again."); }
}
// Rename/delete are Owner/Staff/Admin only. Room owners (incl. sellers
// in their own room) keep topic/kick/mute there but cannot rename
// or delete rooms.
async function staffRenameRoom(roomId) {
  if (!canRenameDeleteRooms() || !customRooms[roomId]) return false;
  const meta = customRooms[roomId];
  const nameInput = window.prompt("New room name:", meta.name || "");
  if (nameInput === null) return false;
  const name = nameInput.trim();
  if (name.length < 3 || name.length > 30) {
    toast("Room name must be 3–30 characters.");
    return false;
  }
  const descInput = window.prompt(
    "Room description (optional):", meta.desc || "");
  const desc = descInput === null ? (meta.desc || "") : descInput.trim();
  if (desc.length > 80) {
    toast("Description must be 80 characters or less.");
    return false;
  }
  try {
    await db.ref("customRooms/" + roomId).update({ name, desc });
    customRooms[roomId] = { ...meta, name, desc };
    db.ref("rooms/" + roomId + "/messages").push({
      system: true, ts: now(),
      text: "✏️ This room was renamed to \"" + name + "\" by " +
        me.username + " (staff)."
    }).catch(() => {});
    writeAdminLog("rename_room",
      { uid: meta.ownerUid || "", username: name }, 0).catch(() => {});
    toast("✏️ Room renamed: " + name);
    return true;
  } catch (e) { toast("Rename failed. Try again."); return false; }
}
async function staffDeleteRoom(roomId, btn) {
  if (!canRenameDeleteRooms() || !customRooms[roomId]) return false;
  const meta = customRooms[roomId];
  if (!twoTapConfirm(btn,
      "⚠️ Tap again to delete \"" + (meta.name || roomId) + "\""))
    return false;
  toast("Deleting room…");
  try {
    await db.ref("customRooms/" + roomId).remove();
    delete customRooms[roomId];
    if (findChatTab(chatTabKeyOf("room", roomId)))
      closeChatTab(chatTabKeyOf("room", roomId));
    toast("🗑 Room deleted: " + (meta.name || roomId));
    db.ref("rooms/" + roomId).remove().catch(() => {});
    writeAdminLog("delete_room",
      { uid: meta.ownerUid || "", username: meta.name || roomId }, 0)
      .catch(() => {});
    return true;
  } catch (e) { toast("Delete failed. Try again."); return false; }
}
function updateMuteUI() {
  const input = $("room-input");
  if (!input) return;
  const left = isStaff() ? 0 : minutesLeft(currentMutedUntil, now());
  const silenced = currentRoomSilenced && currentRoom &&
    !roomChatAllowed(currentRoom, true, me && me.role, myUid);
  input.placeholder = silenced
    ? "🔇 Room silenced — owner/team only"
    : left > 0
      ? "🔇 You are muted (" + left + " min left)"
      : "Type a message…";
}

/* ---------------- Chatroom ---------------- */
function joinRoomPresence(room) {
  const ref = db.ref("rooms/" + room.id + "/presence/" + myUid);
  ref.onDisconnect().remove();
  ref.set({
    username: me.username, avatar: me.avatar, color: me.color,
    level: levelFromXP(me.xp), role: me.role || "",
    cyclePoints: isSeller() ? cyclePointsOf(me.cycle) : 0,
    equippedFrame: me.equippedFrame || "",
    equippedBubble: me.equippedBubble || "",
    emailVerified: !!me.emailVerified, ...vipSnapshot(me), ts: now()
  });
}
function leaveRoom() {
  const tab = activeChatTab();
  if (tab && tab.kind === "room") closeChatTab(tab.key);
}


/* Room entry model (v20m): pill + online bar on top, then a
   styled welcome card (welcome/topic, created by, who is here,
   announcement) and entered/exit bubbles. No voice part yet. */
function roomManagerName(room) {
  if (!room) return "HeyChum Team";
  if (room.custom && room.ownerName) return room.ownerName;
  if (room.official) return "HeyChum Owner 👑";
  return "HeyChum Team ⭐";
}
function roomWelcomeText(room) {
  if (currentRoomWelcome) return currentRoomWelcome;
  const name = room ? room.name : "HeyChum";
  const desc = room && room.desc ? "\n" + room.desc : "";
  return "👋 Welcome to " + name + "!" + desc +
    "\n🎮 Play games · 🎁 Send gifts · 🤝 Make friends";
}
function roomHereNames() {
  const names = Object.values(lastRoomUsers || {})
    .map(u => u && u.username).filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  if (!names.length) return "just you so far — say hi! 👋";
  const shown = names.slice(0, 12).join(", ");
  return names.length > 12
    ? shown + " +" + (names.length - 12) + " more" : shown;
}
function renderRoomEntryCard() {
  const card = $("room-entry-card");
  if (!card || !currentRoom) return;
  const room = currentRoom;
  card.innerHTML =
    '<div class="room-entry-flags" aria-hidden="true">' +
      '<i></i><i></i><i></i><i></i><i></i></div>' +
    '<div class="room-entry-welcome"><span class="room-entry-room">' +
      esc(room.icon + " " + room.name) + ':</span> ' +
      esc(roomWelcomeText(room)) + '</div>' +
    (currentRoomTopic
      ? '<div class="room-entry-topic">📌 ' + esc(currentRoomTopic) + '</div>'
      : "") +
    '<div class="room-entry-line">👑 This room is created by <b>' +
      esc(roomManagerName(room)) + '</b></div>' +
    '<div class="room-entry-line">👥 Currently in the room: ' +
      esc(roomHereNames()) + '</div>' +
    (currentRoomAnnouncement
      ? '<div class="room-entry-announce">📣 <b>Announcement:</b> ' +
        esc(currentRoomAnnouncement) + '</div>'
      : "") +
    (currentRoomLocked
      ? '<div class="room-entry-line">🔒 This room is locked.</div>' : "") +
    (currentRoomSilenced
      ? '<div class="room-entry-line">🔇 This room is silenced — only ' +
        'the room owner and Owner/Staff/Admin can chat.</div>' : "");
}
function refreshRoomEntryBar() {
  const favBtn = $("room-fav-btn");
  if (favBtn && currentRoom) {
    const fav = isFavRoom(currentRoom.id);
    favBtn.textContent = fav ? "⭐" : "☆";
    favBtn.title = fav ? "Remove favorite" : "Add to favorites";
    favBtn.setAttribute("aria-label", favBtn.title);
    favBtn.classList.toggle("is-fav", fav);
  }
  const modBtn = $("room-admin-btn");
  if (modBtn && currentRoom) {
    modBtn.classList.toggle("can-mod", canModerateRoom(currentRoom));
    modBtn.title = canModerateRoom(currentRoom)
      ? "Room moderation" : "This room is created by " + roomManagerName(currentRoom);
  }
}
/* Room owner (or Owner/Staff/Admin) edits welcome/announcement
   from the room More sheet; stored rooms/{id}/welcome|announcement. */
async function setRoomEntryText(kind) {
  if (!currentRoom || !canModerateRoom(currentRoom)) return false;
  const isWelcome = kind === "welcome";
  const label = isWelcome ? "Welcome message" : "Room announcement";
  const existing = isWelcome ? currentRoomWelcome : currentRoomAnnouncement;
  const input = window.prompt(
    label + " for " + currentRoom.name + " (leave empty to clear):",
    existing);
  if (input === null) return false;
  const clean = input.trim().slice(0, isWelcome ? 500 : 300);
  try {
    const ref = db.ref("rooms/" + currentRoom.id + "/" + kind);
    if (clean) await ref.set(clean); else await ref.remove();
    if (isWelcome) currentRoomWelcome = clean;
    else currentRoomAnnouncement = clean;
    const tab = activeChatTab();
    if (tab && tab.kind === "room") {
      if (isWelcome) tab.welcome = clean; else tab.announcement = clean;
    }
    renderRoomEntryCard();
    refreshRoomMoreSheet();
    writeAdminLog(isWelcome ? "set_room_welcome" : "set_room_announcement",
      { uid: currentRoom.ownerUid || "", username: currentRoom.name }, 0,
      clean || "cleared").catch(() => {});
    toast(clean ? "✅ " + label + " saved" : "✅ " + label + " cleared");
    return true;
  } catch (e) {
    toast("Could not save. Try again.");
    return false;
  }
}

async function openRoom(room) {
  if (!ensureNotBanned() || !room || openingRoom) return;
  const existing = findChatTab(chatTabKeyOf("room", room.id));
  if (existing) {
    existing.room = room; // fresh name/icon/games
    return activateChatTab(existing.key);
  }
  if (!chatTabCanOpen(null, chatTabs.length)) return chatTabLimitToast();
  openingRoom = true;
  try {
    if (!roomPrivileged(room, me.role, myUid)) {
      const [kickSnap, banSnap, lockSnap] = await Promise.all([
        db.ref("rooms/" + room.id + "/kicked/" + myUid).once("value"),
        db.ref("rooms/" + room.id + "/banned/" + myUid).once("value"),
        db.ref("rooms/" + room.id + "/locked").once("value")
      ]);
      if (banSnap.exists() && banSnap.val()) {
        toast("🚫 You are banned from " + room.name + ".");
        return;
      }
      if (lockSnap.exists() && lockSnap.val() === true &&
          !roomEntryAllowed(room, true, me.role, myUid)) {
        toast("🔒 " + room.name + " is locked. Only the room owner " +
          "and Owner/Staff/Admin can enter.");
        return;
      }
      const kickedAt = kickSnap.exists() ? Number(kickSnap.val()) || 0 : 0;
      if (kickedAt && now() - kickedAt < KICK_BAN_MS) {
        toast("👢 You were kicked from " + room.name + ". Try again in " +
          minutesLeft(kickedAt + KICK_BAN_MS, now()) + " min.");
        return;
      }
    }
  } catch (e) { /* if the check fails, let them in */ }
  finally { openingRoom = false; }
  if (findChatTab(chatTabKeyOf("room", room.id)))
    return activateChatTab(chatTabKeyOf("room", room.id));
  if (!chatTabCanOpen(null, chatTabs.length)) return chatTabLimitToast();
  const tab = createRoomTab(room);
  activateChatTab(tab.key);
}

function renderRoomUsers() {
  const panel = $("room-users-panel");
  const users = lastRoomUsers || {};
  const moderate = canModerateRoom(currentRoom);
  let html = "";
  if (moderate) {
    html += `<div class="room-admin-bar">
      <span class="admin-bar-title">⚙️ Room admin${currentRoom.official ? " · 👑 Official room" : ""}</span>
      <button type="button" class="btn-soft" id="room-topic-btn">📌 Set topic</button>
      ${currentRoom.custom && canRenameDeleteRooms()
        ? '<button type="button" class="btn-soft" id="room-rename-btn">✏️ Rename room</button>' +
          '<button type="button" class="btn-soft danger-soft" id="room-delete-btn">🗑 Delete room</button>'
        : ""}
    </div>`;
  }
  html += Object.keys(users).map(uid => {
    const u = users[uid];
    const chip = `<button class="user-chip" data-user="${uid}">
        ${avatarHTML(u)} ${roomIdNameHTML(u.username, u.role, uid, u.emailVerified, u.cyclePoints, u)}${roomBadgesHTML(u, uid)} <span class="level-badge">Lv ${u.level || 1}</span>
      </button>`;
    if (!moderate || uid === myUid || !canModTarget(u.role, u)) return chip;
    return `<span class="user-chip-wrap">${chip}
      <button type="button" class="mod-btn" data-kick="${uid}" title="Kick ${esc(u.username)}">👢</button>
      <button type="button" class="mod-btn" data-mute="${uid}" title="Mute ${esc(u.username)} 10 min">🔇</button>
      <button type="button" class="mod-btn" data-room-ban="${uid}" title="Ban ${esc(u.username)} from room">🚫</button>
    </span>`;
  }).join("") || `<span class="card-sub">Nobody here yet</span>`;
  html += `<div class="room-id-legend">
      <span class="room-id-name id-founder" title="Owner">👑 O</span>
      <span class="room-id-name id-admin" title="Admin">⭐ A</span>
      <span class="room-id-name id-staff" title="Staff (normal room owner in own room)">🛡️ S</span>
      <span class="room-id-name id-head_mentor" title="Head Mentor">🎓 HMT</span>
      <span class="room-id-name id-mentor" title="Mentor">🧭 MT</span>
      <span class="room-id-name id-merchant" title="Merchant">🏪 M</span>
      <span class="room-id-name id-user" title="User">U</span>
      <span class="room-id-name id-tier-purple" title="Seller 300+ pts">🟣 300</span>
      <span class="room-id-name id-tier-pink" title="Seller 600+ pts">🩷 600</span>
      <span class="room-id-name id-tier-red" title="Seller 1,000+ pts">🔴 1,000</span>
    </div>`;
  panel.innerHTML = html;
  bindUserRows(panel);
  const topicBtn = $("room-topic-btn");
  if (topicBtn) topicBtn.addEventListener("click", setRoomTopic);
  const renameBtn = $("room-rename-btn");
  if (renameBtn) renameBtn.addEventListener("click", () =>
    staffRenameRoom(currentRoom.id).then(() => renderRoomUsers()));
  const deleteBtn = $("room-delete-btn");
  if (deleteBtn) deleteBtn.addEventListener("click", () =>
    staffDeleteRoom(currentRoom.id, deleteBtn));
  panel.querySelectorAll("[data-kick]").forEach(btn =>
    btn.addEventListener("click", () => kickRoomUser(btn.dataset.kick)));
  panel.querySelectorAll("[data-mute]").forEach(btn =>
    btn.addEventListener("click", () => muteRoomUser(btn.dataset.mute)));
  panel.querySelectorAll("[data-room-ban]").forEach(btn =>
    btn.addEventListener("click", () => banRoomUser(btn.dataset.roomBan)));
}

/* Entry bubble (Store > Bubbles): "username [level] has
   entered." in the joiner's equipped bubble style. */
function entryBubbleHTML(u, bubble) {
  const style = bubble && BUBBLE_STYLES.includes(bubble.style)
    ? bubble.style : "gradient";
  const icon = bubble ? bubble.icon : "⭐";
  const vip = vipOf(u);
  return `<span class="entry-bubble bubble-style-${style}">` +
    avatarHTML(u, "entry-avatar") +
    `<span>${esc(icon)} ${vip ? vip.icon + " " : ""}` +
    `${esc((u && u.username) || "user")} [${Number(u && u.level) || 1}] ` +
    `has entered.</span></span>`;
}
function renderRoomExitBubble(u) {
  const box = $("room-messages");
  if (!box || !u || !u.username) return;
  const vip = vipOf(u);
  if (vip && vip.quietEntry) return;
  const div = document.createElement("div");
  div.className = "system-msg entry-bubble-wrap";
  div.innerHTML = `<span class="entry-bubble exit-bubble">` +
    avatarHTML(u, "entry-avatar") +
    `<span>👋 ${vip ? vip.icon + " " : ""}${esc(u.username)} ` +
    `[${Number(u.level) || 1}] has left.</span></span>`;
  box.appendChild(div);
}
function renderRoomEntryBubble(u) {
  const box = $("room-messages");
  if (!box || !u) return;
  const vip = vipOf(u);
  if (vip && vip.quietEntry) return; // quiet VIP entry
  const bubble = u.equippedBubble &&
      bubbleOwned(bubbleById(u.equippedBubble), u)
    ? bubbleById(u.equippedBubble) : null;
  const div = document.createElement("div");
  if (vip && vip.grandEntrance) {
    div.className = "system-msg vip-grand-entry";
    div.innerHTML = `<span class="vip-grand-flags"><i></i><i></i><i></i><i></i><i></i></span>` +
      avatarHTML(u, "entry-avatar") +
      `<span>⭐ ${vip.icon} Star ${vip.label} ${vipNameHTML(u.username, u)} ` +
      `[${Number(u.level) || 1}] has entered 🚩</span>`;
  } else {
    div.className = "system-msg entry-bubble-wrap";
    div.innerHTML = entryBubbleHTML(u, bubble);
  }
  box.appendChild(div);
}
function renderRoomMessage(m, key, animate) {
  const box = $("room-messages");
  if (animate !== false) maybeAnimatePremium(m, key, roomEnteredAt - 2000);
  if (m.system) {
    const div = document.createElement("div");
    div.className = "system-msg" + (m.gift ? " gift" : "") + (m.type === "premiumGift" ? " premium-gift-msg" : "") + (m.game ? " game" : "") + (m.bot ? " bot" : "");
    div.textContent = m.text;
    box.appendChild(div);
    return;
  }
  const mine = m.uid === myUid;
  const div = document.createElement("div");
  div.className = "msg" + (mine ? " mine" : "");
  div.innerHTML = `
    <button data-user="${esc(m.uid)}">${avatarHTML(m)}</button>
    <div class="msg-body">
      <div class="msg-name">${roomIdNameHTML(m.username, m.role, m.uid, m.emailVerified, m.cyclePoints, m)}${roomBadgesHTML(m, m.uid)}<span class="level-badge">Lv ${m.level || 1}</span></div>
      ${m.type === "redEnvelope" ? redEnvelopeCardHTML(m)
        : `<div class="msg-text">${esc(m.text)}</div>`}
      <div class="msg-time">${fmtTime(m.ts)}</div>
    </div>`;
  bindUserRows(div);
  const redBtn = div.querySelector("[data-red-grab]");
  if (redBtn) {
    redBtn.addEventListener("click", () =>
      grabRedEnvelope(redBtn.dataset.redGrab));
    refreshRedEnvelopeCard(redBtn.dataset.redGrab);
  }
  box.appendChild(div);
}

async function sendRoomMessage() {
  if (!ensureNotBanned()) return;
  const input = $("room-input");
  const text = input.value.trim();
  if (!text || !currentRoom) return;
  if (!roomChatAllowed(currentRoom, currentRoomSilenced,
      me.role, myUid)) {
    toast("🔇 This room is silenced. Only the room owner and " +
      "Owner/Staff/Admin can chat.");
    updateMuteUI();
    return;
  }
  if (currentMutedUntil > now() && !isStaff()) {
    toast("🔇 You are muted in this room. " +
      minutesLeft(currentMutedUntil, now()) + " min left.");
    updateMuteUI();
    return;
  }
  input.value = "";
  $("room-emoji-bar").classList.add("hidden");
  if (await handleBotCommand(text)) return;
  await db.ref("rooms/" + currentRoom.id + "/messages").push({
    uid: myUid, username: me.username, avatar: me.avatar, color: me.color,
    level: levelFromXP(me.xp), role: me.role || "",
    cyclePoints: isSeller() ? cyclePointsOf(me.cycle) : 0,
    equippedFrame: me.equippedFrame || "",
    emailVerified: !!me.emailVerified, ...vipSnapshot(me), text, ts: now()
  });
  addXP(5, currentRoom.id);
}

/* ---------------- Gifts + premium animation ----------------
   Normal + premium + Owner/Staff custom gifts all come from the
   merged store catalogue. Premium sends post a type:"premiumGift"
   message in room/PM; every client in that chat (sender too, via
   child_added) plays the big flying animation once per message. */
function showPremiumGift(gift, fromName, toName) {
  const overlay = $("premium-gift-overlay");
  if (!overlay || !gift) return;
  const emojiEl = $("premium-gift-emoji");
  emojiEl.textContent = gift.emoji || "🎁";
  emojiEl.className = "premium-gift-emoji anim-" +
    (["fly", "drive", "sail", "bounce"].includes(gift.anim)
      ? gift.anim : "bounce");
  $("premium-gift-caption").textContent =
    (fromName || "Someone") + " sent " + (gift.name || "a premium gift") +
    (toName ? " to " + toName : " to the room") + "! 💎";
  overlay.classList.remove("hidden");
  // Restart the CSS animation even for back-to-back gifts.
  emojiEl.style.animation = "none";
  void emojiEl.offsetWidth;
  emojiEl.style.animation = "";
  if (premiumOverlayTimer) clearTimeout(premiumOverlayTimer);
  premiumOverlayTimer = setTimeout(hidePremiumGift, 3600);
}
function hidePremiumGift() {
  const overlay = $("premium-gift-overlay");
  if (overlay) overlay.classList.add("hidden");
  if (premiumOverlayTimer) {
    clearTimeout(premiumOverlayTimer); premiumOverlayTimer = null;
  }
}
// Play once per message key, only for fresh messages (PM history
// replay on open must not animate old premium gifts).
function maybeAnimatePremium(m, key, freshAfter) {
  if (!m || m.type !== "premiumGift" || !m.premiumGift) return;
  if (key && premiumSeen[key]) return;
  if (key) premiumSeen[key] = true;
  if ((Number(m.ts) || 0) < (freshAfter || 0)) return;
  showPremiumGift(m.premiumGift, m.fromName || m.username,
    m.toName || "");
}
function giftItemHTML(g) {
  return `<button type="button" class="gift-item${g.premium ? " premium" : ""}" data-gift="${esc(g.id)}">
      <div class="g-emoji${g.premium ? " premium-anim anim-" + esc(g.anim || "bounce") : ""}">${esc(g.emoji)}</div>
      <div class="g-name">${esc(g.name)}</div>
      <div class="g-price">🪙 ${fmtCredits(g.price)}</div>
    </button>`;
}
function renderGiftGrid() {
  const gifts = storeGifts();
  const normal = gifts.filter(g => !g.premium);
  const premium = gifts.filter(g => g.premium);
  $("gift-grid").innerHTML =
    (normal.length ? `<h4 class="gift-group-title">🎁 Gifts</h4>
      <div class="gift-grid">${normal.map(giftItemHTML).join("")}</div>` : "") +
    (premium.length ? `<h4 class="gift-group-title">💎 Premium animated</h4>
      <div class="gift-grid premium">${premium.map(giftItemHTML).join("")}</div>` : "") +
    (!gifts.length ? `<p class="empty-note">No gifts in the store right now.</p>` : "");
  document.querySelectorAll("#gift-grid [data-gift]").forEach(el =>
    el.addEventListener("click", () => {
      const gift = giftById(el.dataset.gift);
      if (gift) sendGift(gift);
    }));
}
function openGiftPicker(target, opts) {
  opts = opts || {};
  giftTarget = target || null;
  giftPreselect = opts.gift || null;
  $("gift-balance").textContent = myCreditsLabel();
  const recipientBox = $("gift-recipient");
  if (giftPreselect) {
    // From Store: gift chosen, now pick the receiver.
    $("gift-title").textContent = "Send " + giftPreselect.emoji + " " +
      giftPreselect.name + " (🪙 " + fmtCredits(giftPreselect.price) + ") to…";
    $("gift-grid").innerHTML = "";
    recipientBox.classList.remove("hidden");
    $("gift-recipient-search").value = "";
    renderGiftRecipients("");
    loadGiftRecipients();
  } else {
    recipientBox.classList.add("hidden");
    $("gift-title").textContent = giftTarget
      ? "Send a gift to " + giftTarget.username
      : "Send a gift in " + (currentRoom ? currentRoom.name : "chat");
    renderGiftGrid();
  }
  $("gift-modal").classList.remove("hidden");
}
async function loadGiftRecipients() {
  try {
    const snap = await db.ref("users").limitToLast(500).once("value");
    if (snap.exists()) allUsers = { ...snap.val(), ...allUsers };
    if (giftPreselect && !$("gift-modal").classList.contains("hidden"))
      renderGiftRecipients($("gift-recipient-search").value);
  } catch (e) { /* list from cache still shows */ }
}
function renderGiftRecipients(query) {
  const q = String(query || "").trim().toLowerCase();
  const users = Object.keys(allUsers)
    .map(uid => ({ uid, ...allUsers[uid] }))
    .filter(u => u.username && u.uid !== myUid && !u.banned)
    .filter(u => !q || u.username.toLowerCase().includes(q))
    .sort((a, b) => ((b.online ? 1 : 0) - (a.online ? 1 : 0)) ||
      a.username.localeCompare(b.username))
    .slice(0, 30);
  $("gift-recipient-list").innerHTML = users.length ? users.map(u => `
    <button type="button" class="gift-recipient-row" data-recipient="${esc(u.uid)}">
      ${avatarHTML(u)}
      <span class="card-info"><span class="card-name">${esc(u.username)}${roleBadge(u.role)}</span>
      <span class="card-sub">${u.online ? "🟢 Online" : "⚪ Offline"} · Lv ${levelFromXP(u.xp)}</span></span>
      <span class="store-send-btn">Send ›</span>
    </button>`).join("")
    : `<p class="empty-note">No user found. Try another username.</p>`;
  document.querySelectorAll("[data-recipient]").forEach(el =>
    el.addEventListener("click", () => {
      const u = allUsers[el.dataset.recipient];
      if (!u || !giftPreselect) return;
      giftTarget = { uid: el.dataset.recipient, username: u.username };
      const gift = giftPreselect;
      giftPreselect = null;
      sendGift(gift);
    }));
}
/* Gift receiver reward (owner direction 2026-12-19): sender
   pays the full price; the receiver gets 5% of the price back
   in coins (rounded, at least 1 coin) to attract users. XP is
   split sender 80% / receiver 20% of a total pool:
   floor(price/1000)*10, at least 10, capped at 500 — so a
   100,000 gift = 500 XP pool (sender 400, receiver 100) and
   the receiver also gets 5,000 coins. This is separate from
   the 5% trail pending paid to the sender's tagger. */
function giftReward(price) {
  const p = Math.max(0, Math.floor(Number(price) || 0));
  const totalXP = Math.min(500, Math.max(10, Math.floor(p / 1000) * 10));
  const receiverXP = Math.round(totalXP * 0.2);
  return {
    coins: coinControlGiftCoins(p, coinControl),
    totalXP, receiverXP, senderXP: totalXP - receiverXP
  };
}
// Credit the receiver's 5% coins + 20% XP in one profile
// transaction (level recomputed from the new XP), then record
// coin history. Best-effort like the other gift side-effects:
// a failure here must not undo the gift itself.
async function creditGiftReceiver(target, gift, reward) {
  try {
    let balanceAfter = null;
    const result = await db.ref("users/" + target.uid)
      .transaction(cur => {
        if (!cur || typeof cur !== "object") return cur;
        const xp = (Number(cur.xp) || 0) + reward.receiverXP;
        balanceAfter = (Number(cur.credits) || 0) + reward.coins;
        return { ...cur, credits: balanceAfter, xp,
          level: levelFromXP(xp) };
      });
    if (!result.committed) return false;
    recordCoinHistory(target.uid, reward.coins, "gift_received",
      "🎁 Gift reward (" + coinControl.giftReceiverPercent + "%): " + gift.emoji + " " + gift.name +
      " from " + me.username,
      balanceAfter != null ? { balanceAfter } : {});
    return true;
  } catch (e) { return false; }
}
async function sendGift(gift) {
  if (!gift || giftBusy) return;
  if (!ensureNotBanned()) return;
  if (giftTarget && giftTarget.uid === myUid) {
    toast("You cannot send a gift to yourself 🎁");
    return;
  }
  if ((me.credits || 0) < gift.price) {
    toast("Not enough coins for " + gift.name + " 🪙");
    return;
  }
  giftBusy = true;
  try {
    const target = giftTarget;
    const reward = giftReward(gift.price);
    const toName = target ? target.username : "the room";
    await changeCredits(-gift.price, "gift_sent",
      "🎁 Gift: " + gift.emoji + " " + gift.name + " to " + toName);
    const premiumMsg = gift.premium ? {
      type: "premiumGift",
      premiumGift: { id: gift.id, emoji: gift.emoji, name: gift.name,
        price: gift.price, premium: true, anim: gift.anim || "bounce" },
      fromUid: myUid, fromName: me.username,
      toUid: target ? target.uid : "", toName: target ? target.username : ""
    } : {};
    if (target) {
      await db.ref("users/" + target.uid + "/giftsReceived")
        .transaction(v => (v || 0) + 1);
      await db.ref("users/" + target.uid + "/giftsReceivedValue")
        .transaction(v => (v || 0) + gift.price).catch(() => {});
      await db.ref("users/" + target.uid + "/giftLog").push({
        fromUid: myUid, fromName: me.username, emoji: gift.emoji,
        name: gift.name, price: gift.price,
        premium: !!gift.premium, ts: now()
      }).catch(() => {});
      await creditGiftReceiver(target, gift, reward);
      notifyUser(target.uid, gift.premium ? "💎" : "🎁",
        gift.premium ? "Premium gift received" : "Gift received",
        me.username + " sent you a " + gift.emoji + " " + gift.name +
        "! You got 🪙 " + fmtCredits(reward.coins) + " (" + coinControl.giftReceiverPercent + "%) + " +
        reward.receiverXP + " XP 🎉",
        "gift");
      awardCycleTask(target.uid, "giftReceivedValue", gift.price);
    }
    recordGiftSentLog(gift, target ? target.uid : "", toName);
    if (currentRoom) recordMyContestActivity({ kind: "gift",
      giftId: gift.id, giftName: gift.name,
      coins: gift.price, gifts: 1 });
    db.ref("giftStats/" + gift.id + "/sentCount")
      .transaction(v => (Number(v) || 0) + 1).catch(() => {});
    recordGiftSentValue(gift.price);
    awardCycleTask(myUid, "giftsSentValue", gift.price);
    if (gift.premium) awardCycleTask(myUid, "premiumSentCount", 1);
    payTrailCommission(gift.price, "sent a gift", "gift");
    const announce = me.username + " sent " + gift.emoji + " " +
      gift.name + " to " + toName + "!";
    if (currentRoom) {
      await db.ref("rooms/" + currentRoom.id + "/messages").push({
        system: true, gift: true, ...premiumMsg, text: announce, ts: now()
      });
    } else if (currentPM && target && currentPM.uid === target.uid) {
      await db.ref("pm/" + pmKey(myUid, target.uid) + "/messages").push({
        uid: myUid, username: me.username, avatar: me.avatar,
        color: me.color, role: me.role || "",
        equippedFrame: me.equippedFrame || "",
        emailVerified: !!me.emailVerified,
        ...premiumMsg, text: announce, ts: now()
      });
      await db.ref("pmThreads/" + myUid + "/" + target.uid).set({
        username: target.username, avatar: currentPM.avatar,
        color: currentPM.color, role: currentPM.role || "",
        last: "You: " + announce, ts: now()
      }).catch(() => {});
      await db.ref("pmThreads/" + target.uid + "/" + myUid).set({
        username: me.username, avatar: me.avatar, color: me.color,
        role: me.role || "", emailVerified: !!me.emailVerified,
        last: announce, ts: now()
      }).catch(() => {});
    } else if (gift.premium) {
      // Store/profile send with no open chat: sender sees the
      // animation now, receiver gets the notification above.
      showPremiumGift(gift, me.username, toName);
    }
    addXP(reward.senderXP, currentRoom && currentRoom.id);
    $("gift-modal").classList.add("hidden");
    giftPreselect = null;
    toast(gift.emoji + " " + gift.name + " sent to " + toName +
      "! +" + reward.senderXP + " XP");
    if (!$("view-store").classList.contains("hidden")) renderStore();
  } finally {
    giftBusy = false;
  }
}

/* ---------------- Peoples & user modal ---------------- */
function bindUserRows(container) {
  container.querySelectorAll("[data-user]").forEach(el => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      openUserModal(el.dataset.user);
    });
  });
}

function renderPeoples() {
  const ref = db.ref("users").limitToLast(500);
  listen(ref, "value", (snap) => {
    allUsers = snap.exists() ? snap.val() : {};
    drawPeoples();
  });
}
/* Peoples grouped sections, HeyChum's own layout: collapsible
   groups with count pill + chevron. Owner expanded by default,
   the rest collapsed; open/closed state persists in-memory for
   the session. Searching switches to flat results (any user);
   Online-only filters within sections and search alike. */
const peoplesSectionOpen = {
  owner: true, staff: false, admins: false, head_mentors: false, mentors: false,
  merchants: false, new_members: false,
  top20: false
};
function peoplesRowHTML(u) {
  const status = (u.bio || "").trim();
  return `
    <div class="card-row peoples-row">
      <button type="button" class="peoples-row-main" data-user="${u.uid}">
        ${avatarHTML(u)}
        <span class="card-info">
          <span class="card-name"><span class="${roomIdClass(u.role, u.uid, u.emailVerified, cyclePointsOf(u.cycle))}">${esc(u.username)}</span>${roleBadge(u.role)}${verifiedBadge(u)} ${flagOf(u.country)}${u.uid === myUid ? " (you)" : ""}</span>
          <span class="card-sub">Lv. ${levelFromXP(u.xp)}${u.country ? " · " + esc(u.country) : ""}</span>
          ${status ? `<span class="card-sub peoples-bio">${esc(status)}</span>` : ""}
        </span>
      </button>
      ${u.uid === myUid ? "" :
        `<button type="button" class="peoples-chat-btn" data-peoples-chat="${u.uid}" aria-label="Chat with ${esc(u.username)}" title="Chat">💬</button>`}
    </div>`;
}
function drawPeoples() {
  const q = $("peoples-search").value.trim().toLowerCase();
  const onlineOnly = $("peoples-online-only").checked;
  const byOnlineXP = (a, b) =>
    ((b.online ? 1 : 0) - (a.online ? 1 : 0)) ||
    ((b.xp || 0) - (a.xp || 0)) ||
    a.username.localeCompare(b.username);
  const byLevelXP = (a, b) =>
    (levelFromXP(b.xp) - levelFromXP(a.xp)) ||
    ((b.xp || 0) - (a.xp || 0)) ||
    a.username.localeCompare(b.username);
  const everyone = Object.keys(allUsers)
    .map(uid => ({ uid, ...allUsers[uid] }))
    .filter(u => u.username)
    .filter(u => !onlineOnly || u.online);
  const list = $("peoples-list");
  if (q) {
    // Search mode: flat results, ANY user, sections replaced.
    const peoplesRank = (u) =>
      roleRank(u.role) || (u.role === "merchant" ? 1 : 0);
    const users = everyone
      .filter(u => u.username.toLowerCase().includes(q))
      .sort((a, b) => (peoplesRank(b) - peoplesRank(a)) || byOnlineXP(a, b));
    list.innerHTML = users.length
      ? users.map(peoplesRowHTML).join("")
      : `<p class="empty-note">No people found.</p>`;
  } else {
    const byRole = (role) =>
      everyone.filter(u => u.role === role).sort(byOnlineXP);
    const nowTs = now();
    const weekAgo = nowTs - 7 * 24 * 60 * 60 * 1000;
    const sections = [
      { id: "owner", title: "👑 Owner", users: byRole("founder") },
      { id: "staff", title: "🛡️ Staff", users: byRole("staff") },
      { id: "admins", title: "⭐ Admins", users: byRole("admin") },
      { id: "head_mentors", title: "🎓 Head Mentors (HMT)", users: byRole("head_mentor") },
      { id: "mentors", title: "🧭 Mentors (MT)", users: byRole("mentor") },
      { id: "merchants", title: "🏪 Merchants (M)", users: byRole("merchant") },
      { id: "new_members", title: "🌱 New Members",
        users: everyone
          .filter(u => Number(u.createdAt) >= weekAgo &&
            Number(u.createdAt) <= nowTs)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          .slice(0, 20) },
      { id: "top20", title: "🏆 Top 20 Levels",
        users: everyone
          .filter(u => !["founder", "staff", "admin"].includes(u.role))
          .sort(byLevelXP).slice(0, 20) }
    ];
    list.innerHTML = sections.map(s => {
      const open = !!peoplesSectionOpen[s.id];
      return `
      <div class="peoples-section">
        <button type="button" class="peoples-section-head"
          data-peoples-section="${s.id}" aria-expanded="${open}">
          <span class="peoples-section-title">${s.title}</span>
          <span class="peoples-count">${s.users.length}</span>
          <span class="peoples-chevron">${open ? "⌃" : "⌄"}</span>
        </button>
        ${open ? `<div class="peoples-section-body">${
          s.users.length ? s.users.map(peoplesRowHTML).join("")
            : `<p class="empty-note peoples-empty">No one yet.</p>`
        }</div>` : ""}
      </div>`;
    }).join("");
    list.querySelectorAll("[data-peoples-section]").forEach(el =>
      el.addEventListener("click", () => {
        const id = el.dataset.peoplesSection;
        peoplesSectionOpen[id] = !peoplesSectionOpen[id];
        drawPeoples();
      }));
  }
  bindUserRows(list);
  list.querySelectorAll("[data-peoples-chat]").forEach(el =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      openPM(el.dataset.peoplesChat);
    }));
}

/* Other-user / owner profile: full page (view-user-profile),
   opened from peoples, feed, room, PM, friends, search.
   Back returns to where the user came from (room/PM reopen). */
async function openUserModal(uid, returnOverride) {
  if (!uid) return;
  if (uid === myUid) { showView("profile"); return; }
  if (returnOverride) {
    profileReturn = returnOverride;
  } else if (currentViewName !== "user-profile") {
    profileReturn = {
      view: currentViewName === "room" ? "chatrooms"
        : currentViewName === "pm" ? "friends" : currentViewName,
      roomId: currentViewName === "room" && currentRoom ? currentRoom.id : null,
      pmUid: currentViewName === "pm" && currentPM ? currentPM.uid : null
    };
  }
  let u = allUsers[uid];
  try {
    const snap = await db.ref("users/" + uid).once("value");
    if (snap.exists()) u = snap.val();
  } catch (e) { /* fall back to cached profile */ }
  if (!u) return toast("User not found.");
  modalUser = { uid, ...u };
  recordFootprint(uid);
  modalUser.footprints = { ...(u.footprints || {}),
    [myUid]: { username: me.username, ts: now() } };
  showView("user-profile");
  window.scrollTo(0, 0);
}
function closeUserProfile() {
  if (currentViewName !== "user-profile") return;
  const r = profileReturn || { view: "feed" };
  if (r.pmUid) { openPM(r.pmUid); return; }
  if (r.roomId) {
    if (activateChatTab(chatTabKeyOf("room", r.roomId))) return;
    const room = ROOMS.find(x => x.id === r.roomId) ||
      (customRooms[r.roomId]
        ? normalizeCustomRoom(r.roomId, customRooms[r.roomId]) : null);
    if (room) { openRoom(room); return; }
  }
  showView(VIEWS.includes(r.view) && r.view !== "user-profile" ? r.view : "feed");
}
function renderUserProfile() {
  const u = modalUser;
  if (!u) return;
  $("up-hero").innerHTML = profileHeroHTML(u, false);
  $("up-stats").innerHTML = profileStatsHTML(u, false);
  $("up-tab-about").innerHTML = profileAboutHTML(u, false);
  const isFriend = !!(me.friends && me.friends[u.uid]);
  const requested = !!sentFriendRequests[u.uid];
  const incoming = !!incomingFriendRequests[u.uid];
  const friendBtn = $("up-friend-btn");
  friendBtn.textContent = isFriend ? "✓ Friends"
    : incoming ? "✅ Accept Friend"
    : requested ? "Request sent ✓" : "➕ Add Friend";
  friendBtn.disabled = isFriend || requested;
  const followBtn = $("up-follow-btn");
  const isFollowing = !!(me.following && me.following[u.uid]);
  followBtn.textContent = isFollowing ? "✓ Following" : "➕ Follow";
  followBtn.classList.toggle("following", isFollowing);
  $("up-buy-btn").classList.toggle("hidden", !isSellerRole(u.role));
  loadProfileSections("up", u.uid);
}

async function sendFriendRequestTo(target) {
  if (!ensureNotBanned() || !target || target.uid === myUid) return false;
  if (me.friends && me.friends[target.uid]) return false;
  await db.ref("friendRequests/" + target.uid + "/" + myUid).set({
    username: me.username, avatar: me.avatar, color: me.color, role: me.role || "",
    emailVerified: !!me.emailVerified, ts: now()
  });
  sentFriendRequests[target.uid] = true;
  notifyUser(target.uid, "🤝", "Friend request",
    me.username + " wants to be your friend", "friend_request");
  toast("Friend request sent to " + target.username + " 🤝");
  return true;
}
async function sendFriendRequest() {
  if (!modalUser) return;
  if (await sendFriendRequestTo(modalUser)) {
    $("up-friend-btn").textContent = "Request sent ✓";
    $("up-friend-btn").disabled = true;
    drawFriendSearch();
  }
}

/* Friends-tab username search: find ANY user and add them.
   Results show Add Friend / Requested / Friends / Accept state;
   tapping the user opens their profile. */
async function drawFriendSearch() {
  const box = $("friends-search-results");
  const input = $("friends-search");
  if (!box || !input || !me) return;
  const q = input.value.trim().toLowerCase();
  const token = ++friendSearchToken;
  if (!q) { box.innerHTML = ""; return; }
  const matches = Object.keys(allUsers)
    .map(uid => ({ uid, ...allUsers[uid] }))
    .filter(u => u.username && u.uid !== myUid &&
      u.username.toLowerCase().includes(q))
    .sort((a, b) => ((b.online ? 1 : 0) - (a.online ? 1 : 0)) ||
      ((b.xp || 0) - (a.xp || 0)) || a.username.localeCompare(b.username))
    .slice(0, 20);
  // Outgoing-request state for matches not sent this session.
  const unknown = matches.filter(u =>
    !(me.friends && me.friends[u.uid]) && !sentFriendRequests[u.uid] &&
    !incomingFriendRequests[u.uid]);
  if (unknown.length) {
    await Promise.all(unknown.map(async (u) => {
      try {
        const snap = await db.ref("friendRequests/" + u.uid + "/" + myUid).once("value");
        if (snap.exists()) sentFriendRequests[u.uid] = true;
      } catch (e) { /* state stays Add Friend */ }
    }));
    if (token !== friendSearchToken) return; // newer search won
  }
  box.innerHTML = matches.length ? matches.map(u => {
    const isFriend = !!(me.friends && me.friends[u.uid]);
    const requested = !!sentFriendRequests[u.uid];
    const incoming = !!incomingFriendRequests[u.uid];
    const btn = isFriend
      ? `<button class="btn-soft" disabled>✓ Friends</button>`
      : incoming
        ? `<button class="btn-soft" data-accept-search="${u.uid}">Accept</button>`
        : requested
          ? `<button class="btn-soft" disabled>Requested ✓</button>`
          : `<button class="btn-soft" data-add-friend="${u.uid}">➕ Add Friend</button>`;
    return `<div class="card-row">
      <button class="friend-search-info" data-user="${u.uid}">
        ${avatarHTML(u)}
        <span class="card-info">
          <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${verifiedBadge(u)} ${flagOf(u.country)}</span>
          <span class="card-sub">Level ${levelFromXP(u.xp)} · ${presenceLabel(u)}</span>
        </span>
      </button>
      <span class="card-actions">${btn}</span>
    </div>`;
  }).join("")
    : `<p class="empty-note">No users match "${esc(q)}".</p>`;
  bindUserRows(box);
  box.querySelectorAll("[data-add-friend]").forEach(el =>
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      const u = allUsers[el.dataset.addFriend];
      if (!u) return;
      el.disabled = true;
      el.textContent = "Sending…";
      try {
        await sendFriendRequestTo({ uid: el.dataset.addFriend, username: u.username });
      } catch (err) { toast("Could not send request. Try again."); }
      drawFriendSearch();
    }));
  box.querySelectorAll("[data-accept-search]").forEach(el =>
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      el.disabled = true;
      await acceptRequest(el.dataset.acceptSearch).catch(() => {});
      drawFriendSearch();
    }));
}

/* ---------------- Friends ---------------- */
function renderFriends() {
  // Requests
  listen(db.ref("friendRequests/" + myUid), "value", (snap) => {
    const reqs = snap.exists() ? snap.val() : {};
    incomingFriendRequests = reqs;
    const ids = Object.keys(reqs);
    $("requests-list").innerHTML = ids.length ? ids.map(uid => `
      <div class="card-row">
        ${avatarHTML(reqs[uid])}
        <span class="card-info">
          <span class="card-name">${esc(reqs[uid].username)}${roleBadge(reqs[uid].role)}${verifiedBadge(reqs[uid])}</span>
          <span class="card-sub">wants to be your friend</span>
        </span>
        <span class="card-actions">
          <button class="btn-soft" data-accept="${uid}">Accept</button>
          <button class="btn-soft" data-decline="${uid}">Decline</button>
        </span>
      </div>`).join("")
      : `<p class="empty-note">No friend requests.</p>`;
    document.querySelectorAll("[data-accept]").forEach(el =>
      el.addEventListener("click", () => acceptRequest(el.dataset.accept)));
    document.querySelectorAll("[data-decline]").forEach(el =>
      el.addEventListener("click", () =>
        db.ref("friendRequests/" + myUid + "/" + el.dataset.decline).remove()));
    drawFriendSearch();
  });
  // Friends list (live profiles)
  listen(db.ref("users").limitToLast(500), "value", (snap) => {
    allUsers = snap.exists() ? snap.val() : {};
    const friendIds = Object.keys(me.friends || {});
    $("friends-list").innerHTML = friendIds.length ? friendIds.map(uid => {
      const u = allUsers[uid] || { username: "…", avatar: "😀" };
      return `<button class="card-row" data-pm="${uid}">
        ${avatarHTML(u)}
        <span class="card-info">
          <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${verifiedBadge(u)} ${flagOf(u.country)}</span>
          <span class="card-sub">Level ${levelFromXP(u.xp)} · ${presenceLabel(u)}</span>
        </span>
        <span>💬</span>
      </button>`;
    }).join("") : `<p class="empty-note">No friends yet. Search a username above to add new friends! 🤝</p>`;
    document.querySelectorAll("[data-pm]").forEach(el =>
      el.addEventListener("click", () => openPM(el.dataset.pm)));
    drawFriendSearch();
  });
  // PM threads
  listen(db.ref("pmThreads/" + myUid), "value", (snap) => {
    const threads = snap.exists() ? snap.val() : {};
    const ids = Object.keys(threads).sort((a, b) => (threads[b].ts || 0) - (threads[a].ts || 0));
    $("pm-threads").innerHTML = ids.length ? ids.map(uid => `
      <button class="card-row" data-pm="${uid}">
        ${avatarHTML(threads[uid])}
        <span class="card-info">
          <span class="card-name">${esc(threads[uid].username)}${roleBadge(threads[uid].role)}${verifiedBadge(threads[uid])}</span>
          <span class="card-sub">${esc(threads[uid].last || "")}</span>
        </span>
        <span class="card-sub">${threads[uid].ts ? fmtTime(threads[uid].ts) : ""}</span>
      </button>`).join("")
      : `<p class="empty-note">No private chats yet.</p>`;
    document.querySelectorAll("#pm-threads [data-pm]").forEach(el =>
      el.addEventListener("click", () => openPM(el.dataset.pm)));
  });
}

async function acceptRequest(fromUid) {
  await db.ref("users/" + myUid + "/friends/" + fromUid).set(true);
  await db.ref("users/" + fromUid + "/friends/" + myUid).set(true);
  await db.ref("friendRequests/" + myUid + "/" + fromUid).remove();
  delete incomingFriendRequests[fromUid];
  notifyUser(fromUid, "🤝", "Friend request accepted",
    me.username + " accepted your friend request", "friend_accepted");
  toast("You are now friends! 🤝");
}

/* ---------------- Private chat ---------------- */
function renderPMMessage(m, key, animate) {
  if (animate !== false)
    maybeAnimatePremium(m, key, pmOpenedAt - 2000);
  const mine = m.uid === myUid;
  const div = document.createElement("div");
  div.className = "msg" + (mine ? " mine" : "") +
    (m.type === "premiumGift" ? " premium-gift-msg" : "");
  div.innerHTML = `
    ${avatarHTML(m)}
    <div class="msg-body">
      <div class="msg-name" style="color:${esc(m.color || "#ff2e7e")}">${vipNameHTML(m.username || "", m)}${roleBadge(m.role)}${verifiedBadge(m)}${vipBadge(m)}</div>
      ${m.type === "redEnvelope" ? redEnvelopeCardHTML(m) : `<div class="msg-text">${esc(m.text)}</div>`}
      <div class="msg-time">${fmtTime(m.ts)}</div>
    </div>`;
  const redBtn = div.querySelector("[data-red-grab]");
  if (redBtn) {
    redBtn.addEventListener("click", () =>
      grabRedEnvelope(redBtn.dataset.redGrab));
    refreshRedEnvelopeCard(redBtn.dataset.redGrab);
  }
  $("pm-messages").appendChild(div);
}
async function openPM(uid) {
  if (!uid || uid === myUid) return;
  const existing = findChatTab(chatTabKeyOf("pm", uid));
  if (!existing && !chatTabCanOpen(null, chatTabs.length))
    return chatTabLimitToast();
  let u = allUsers[uid] || (modalUser && modalUser.uid === uid ? modalUser : null);
  if (!u) {
    const snap = await db.ref("users/" + uid).once("value");
    if (!snap.exists()) return toast("User not found.");
    u = snap.val();
  }
  const pm = { uid, username: u.username, avatar: u.avatar,
    color: u.color, level: levelFromXP(u.xp), role: u.role || "",
    online: u.online, presenceStatus: u.presenceStatus,
    lastSeen: u.lastSeen, emailVerified: u.emailVerified,
    equippedFrame: u.equippedFrame || "", vip: u.vip };
  const tab = existing || createPMTab(pm);
  tab.pm = pm;
  activateChatTab(tab.key);
}

async function sendPM() {
  if (!ensureNotBanned()) return;
  const input = $("pm-input");
  const text = input.value.trim();
  if (!text || !currentPM) return;
  input.value = "";
  $("pm-emoji-bar").classList.add("hidden");
  const msg = { uid: myUid, username: me.username, avatar: me.avatar, color: me.color, role: me.role || "", equippedFrame: me.equippedFrame || "", emailVerified: !!me.emailVerified, ...vipSnapshot(me), text, ts: now() };
  await db.ref("pm/" + pmKey(myUid, currentPM.uid) + "/messages").push(msg);
  await db.ref("pmThreads/" + myUid + "/" + currentPM.uid).set({
    username: currentPM.username, avatar: currentPM.avatar, color: currentPM.color, role: currentPM.role || "",
    last: "You: " + text, ts: now()
  });
  await db.ref("pmThreads/" + currentPM.uid + "/" + myUid).set({
    username: me.username, avatar: me.avatar, color: me.color, role: me.role || "", emailVerified: !!me.emailVerified, last: text, ts: now()
  });
  // Notify at most once per recipient per 5 minutes (sender-side
  // best effort; we cannot see if they have this PM open).
  if (now() - (pmNotifyAt[currentPM.uid] || 0) > 5 * 60 * 1000) {
    pmNotifyAt[currentPM.uid] = now();
    notifyUser(currentPM.uid, "💬", "New message",
      me.username + ": " + text.slice(0, 80), "pm");
  }
  addXP(2);
}

/* ---------------- Feed ----------------
   Post visibility (v20t): a normal user's post (sellers are
   users too) is shown only to the author, the author's friends
   (accepted) and the author's followers. Posts by an active
   Star VIP, Admin, Staff or Owner are shown to every user.
   Owner + Staff can pin any post to the top of everyone's feed
   (pinned = visible to all) and remove the pin anytime; Admin
   cannot pin. Owner/Staff also see every post so they can pin
   and moderate. Existing posts follow the author's CURRENT
   role/VIP, fetched live (60s cache), not the post snapshot. */
const POST_PUBLIC_ROLES = ["founder", "staff", "admin"];
function postAuthorPublic(author, post, atTs) {
  const role = author ? author.role : post && post.role;
  if (POST_PUBLIC_ROLES.includes(role)) return true;
  return !!vipOf(author || post, atTs);
}
function postVisibleTo(post, author, viewer, atTs, authorsByUid) {
  if (!post || !post.uid || !viewer || !viewer.uid) return false;
  if (post.pinned) return true; // pinned: top of every feed
  if (viewer.role === "founder" || viewer.role === "staff")
    return true; // Owner/Staff see all (pin + moderation)
  const audienceOf = (uid, auth, snapshot) => {
    if (viewer.uid === uid) return true;
    if (postAuthorPublic(auth, snapshot, atTs)) return true;
    const vFriends = viewer.friends || {};
    const vFollowing = viewer.following || {};
    const aFriends = (auth && auth.friends) || {};
    const aFollowers = (auth && auth.followers) || {};
    return !!(vFriends[uid] || aFriends[viewer.uid] ||
      vFollowing[uid] || aFollowers[viewer.uid]);
  };
  if (!audienceOf(post.uid, author, post)) return false;
  // Shared post (v20u): viewer must ALSO be in the original
  // author's audience, so sharing never widens a private post.
  // Original pinned / VIP / team posts are public to everyone.
  const orig = post.sharedFrom;
  if (orig && orig.uid && orig.uid !== post.uid && !orig.pinned) {
    const origAuthor = authorsByUid ? authorsByUid[orig.uid] : null;
    if (!audienceOf(orig.uid, origAuthor, orig)) return false;
  }
  return true;
}
const postPinAllowed = (role) => role === "founder" || role === "staff";
const canPinPosts = () => postPinAllowed(me && me.role);
// Pinned first (newest pin first), then VIP Star Boost (24h),
// then newest first inside each group.
function sortFeedPosts(posts, atTs) {
  const at = Number(atTs) || now();
  const pinTs = p => p.pinned ? Number(p.pinnedAt) || 0 : 0;
  const boostOf = p => vipOf(p, at) && p.ts > at - 86400000 ? 1 : 0;
  return [...posts].sort((a, b) =>
    (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
    pinTs(b) - pinTs(a) ||
    boostOf(b) - boostOf(a) ||
    (b.ts || 0) - (a.ts || 0));
}
const viewerForPosts = () => ({ ...(me || {}), uid: myUid });
const postAuthorCache = {}; // uid -> {profile, at}
async function fetchPostAuthors(posts) {
  const authors = {};
  const missing = [];
  [...new Set(posts.flatMap(p => [p && p.uid,
    p && p.sharedFrom && p.sharedFrom.uid]).filter(Boolean))]
    .forEach(uid => {
      if (uid === myUid) { authors[uid] = { ...(me || {}), uid }; return; }
      const c = postAuthorCache[uid];
      if (c && now() - c.at < 60000) { authors[uid] = c.profile; return; }
      missing.push(uid);
    });
  await Promise.all(missing.map(async uid => {
    try {
      const s = await db.ref("users/" + uid).once("value");
      const profile = s.exists() ? { uid, ...s.val() } : null;
      authors[uid] = profile;
      postAuthorCache[uid] = { profile, at: now() };
      if (profile) allUsers[uid] = { ...(allUsers[uid] || {}), ...profile };
    } catch (e) {
      authors[uid] = allUsers[uid] ? { uid, ...allUsers[uid] } : null;
    }
  }));
  return authors;
}
async function ensurePostVisible(postId) {
  try {
    const s = await db.ref("posts/" + postId).once("value");
    if (!s.exists()) { toast("Post not found."); return false; }
    const post = { id: postId, ...s.val() };
    const authors = await fetchPostAuthors([post]);
    if (postVisibleTo(post, authors[post.uid], viewerForPosts(), null, authors))
      return true;
    toast("👥 This post is for friends & followers only.");
    return false;
  } catch (e) {
    toast("Could not load post. Try again.");
    return false;
  }
}
async function togglePinPost(postId, currentlyPinned) {
  if (!canPinPosts())
    return toast("📌 Only Owner and Staff can pin posts.");
  try {
    if (currentlyPinned)
      await db.ref("posts/" + postId).update({
        pinned: null, pinnedAt: null,
        pinnedBy: null, pinnedByName: null });
    else
      await db.ref("posts/" + postId).update({
        pinned: true, pinnedAt: now(),
        pinnedBy: myUid, pinnedByName: (me && me.username) || "" });
    toast(currentlyPinned
      ? "📌 Pin removed" : "📌 Pinned to top for everyone");
  } catch (e) { toast("Could not update pin. Try again."); }
}
const pinButtonHTML = (p) => canPinPosts()
  ? `<button type="button" class="post-pin-btn" data-pin-post="${esc(p.id)}" data-pinned="${p.pinned ? "1" : ""}">${p.pinned ? "📌 Unpin" : "📌 Pin"}</button>`
  : "";
const pinnedBadgeHTML = (p) => p.pinned
  ? `<span class="pinned-badge">📌 Pinned${p.pinnedByName ? " by " + esc(p.pinnedByName) : ""}</span>`
  : "";
/* Reactions + Share (v20u), HeyChum own style.
   Tap Like = 👍; long-press / hover opens the reaction bar.
   Stored posts/{id}/reactions/{uid} = key. Legacy likes/{uid}
   count as 👍 until that user picks a reaction (then migrated). */
const POST_REACTIONS = [
  ["like", "👍", "Like"], ["love", "❤️", "Love"],
  ["care", "🥰", "Care"], ["haha", "😆", "Haha"],
  ["wow", "😮", "Wow"], ["sad", "😢", "Sad"],
  ["angry", "😡", "Angry"]];
const reactionInfo = (k) =>
  POST_REACTIONS.find(r => r[0] === k) || POST_REACTIONS[0];
function postReactionsOf(p) {
  const out = {};
  Object.keys(p.likes || {}).forEach(uid => { out[uid] = "like"; });
  Object.entries(p.reactions || {}).forEach(([uid, k]) => {
    if (POST_REACTIONS.some(r => r[0] === k)) out[uid] = k;
  });
  return out;
}
function reactionSummary(p) {
  const counts = {};
  Object.values(postReactionsOf(p)).forEach(k =>
    counts[k] = (counts[k] || 0) + 1);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const top = POST_REACTIONS.filter(r => counts[r[0]])
    .sort((a, b) => counts[b[0]] - counts[a[0]]).slice(0, 3);
  return { counts, total, top };
}
function postActionsHTML(p) {
  const mine = postReactionsOf(p)[myUid] || "";
  const info = mine ? reactionInfo(mine) : null;
  const sum = reactionSummary(p);
  const commentCount = p.comments ? Object.keys(p.comments).length : 0;
  const shareCount = Number(p.shareCount) || 0;
  return `${sum.total ? `<div class="post-reaction-summary" title="${esc(POST_REACTIONS.filter(r => sum.counts[r[0]]).map(r => r[1] + " " + r[2] + " " + sum.counts[r[0]]).join(" · "))}"><span class="prs-icons">${sum.top.map(r => `<span class="prs-icon prs-${r[0]}">${r[1]}</span>`).join("")}</span> ${sum.total}</div>` : ""}
    <div class="post-actions">
      <span class="post-react-wrap">
        <button type="button" data-react-btn="${esc(p.id)}" class="post-react-btn${mine ? " reacted react-" + mine : ""}" aria-haspopup="true">${info ? info[1] + " " + info[2] : "👍 Like"}</button>
        <span class="post-reaction-bar" role="menu" aria-label="Choose reaction">${POST_REACTIONS.map(r =>
          `<button type="button" data-react="${esc(p.id)}" data-reaction="${r[0]}" class="prb-btn${mine === r[0] ? " active" : ""}" title="${r[2]}" aria-label="${r[2]}"><span class="prb-emoji">${r[1]}</span><small>${r[2]}</small></button>`).join("")}</span>
      </span>
      <button type="button" data-comments="${esc(p.id)}">💬 ${commentCount || ""} Comment</button>
      <button type="button" data-share-post="${esc(p.id)}">↗️ Share${shareCount ? " " + shareCount : ""}</button>
      ${pinButtonHTML(p)}
    </div>`;
}
function sharedOriginalHTML(p) {
  const o = p.sharedFrom;
  if (!o) return "";
  return `<div class="shared-original">
    <div class="post-head">${avatarHTML(o)}
      <span class="card-info">
        <span class="card-name">${vipNameHTML(o.username, o)}${roleBadge(o.role)}${verifiedBadge(o)}${vipBadge(o)}</span>
        <span class="card-sub">${fmtDate(o.ts)} · ${fmtTime(o.ts)}</span>
      </span>
    </div>
    ${o.text ? `<p class="post-text">${esc(o.text)}</p>` : ""}
    ${validPhoto(o.photo) ? `<img class="post-photo" src="${validPhoto(o.photo)}" alt="Shared photo">` : ""}
  </div>`;
}
const postBodyHTML = (p) =>
  `${p.text ? `<p class="post-text">${esc(p.text)}</p>` : ""}
   ${p.sharedFrom ? sharedOriginalHTML(p)
     : validPhoto(p.photo) ? `<img class="post-photo" src="${validPhoto(p.photo)}" alt="Post photo">` : ""}`;
function bindPostActions(container, onChange) {
  if (!container) return;
  const done = () => { if (onChange) onChange(); };
  container.querySelectorAll("[data-react-btn]").forEach(btn => {
    let pressTimer = null, longPressed = false;
    const wrap = btn.closest(".post-react-wrap");
    const open = () => wrap && wrap.classList.add("bar-open");
    const closeSoon = () => setTimeout(() =>
      wrap && wrap.classList.remove("bar-open"), 350);
    btn.addEventListener("pointerdown", () => {
      longPressed = false;
      pressTimer = setTimeout(() => { longPressed = true; open(); }, 420);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev =>
      btn.addEventListener(ev, () => clearTimeout(pressTimer)));
    btn.addEventListener("contextmenu", e => { e.preventDefault(); open(); });
    btn.addEventListener("mouseenter", open);
    if (wrap) wrap.addEventListener("mouseleave", closeSoon);
    btn.addEventListener("click", () => {
      if (longPressed) { longPressed = false; return; }
      setPostReaction(btn.dataset.reactBtn, null).then(done);
    });
  });
  container.querySelectorAll("[data-react]").forEach(btn =>
    btn.addEventListener("click", () => {
      const wrap = btn.closest(".post-react-wrap");
      if (wrap) wrap.classList.remove("bar-open");
      setPostReaction(btn.dataset.react, btn.dataset.reaction).then(done);
    }));
  container.querySelectorAll("[data-comments]").forEach(el =>
    el.addEventListener("click", () => openComments(el.dataset.comments)));
  container.querySelectorAll("[data-share-post]").forEach(el =>
    el.addEventListener("click", () => openSharePost(el.dataset.sharePost)));
  container.querySelectorAll("[data-pin-post]").forEach(el =>
    el.addEventListener("click", async () => {
      await togglePinPost(el.dataset.pinPost, !!el.dataset.pinned);
      done();
    }));
}
async function setPostReaction(postId, key) {
  // key null = tap Like (toggle 👍 / remove any reaction);
  // a key = pick that reaction (same key again removes it).
  if (!ensureNotBanned()) return;
  if (!(await ensurePostVisible(postId))) return;
  try {
    const snap = await db.ref("posts/" + postId).once("value");
    if (!snap.exists()) return toast("Post not found.");
    const post = { id: postId, ...snap.val() };
    const mine = postReactionsOf(post)[myUid] || "";
    const next = key === null ? (mine ? "" : "like")
      : (mine === key ? "" : key);
    const updates = {};
    updates["reactions/" + myUid] = next || null;
    updates["likes/" + myUid] = null; // legacy like migrated
    await db.ref("posts/" + postId).update(updates);
    if (next && next !== mine) {
      addXP(1);
      const info = reactionInfo(next);
      notifyUser(post.uid, info[1], "New reaction",
        me.username + " reacted " + info[1] + " " + info[2] +
        " to your post", "reaction");
    }
  } catch (e) { toast("Could not react. Try again."); }
}
const postLink = (postId) =>
  "https://halojuwa.com/?post=" + encodeURIComponent(postId);
function openSharePost(postId) {
  let sheet = $("share-post-sheet");
  if (!sheet) {
    sheet = document.createElement("div");
    sheet.id = "share-post-sheet";
    sheet.className = "share-sheet-backdrop hidden";
    sheet.innerHTML = `<div class="share-sheet" role="dialog" aria-label="Share post">
      <div class="share-sheet-head"><b>↗️ Share post</b>
        <button type="button" data-share-close aria-label="Close">✕</button></div>
      <textarea id="share-caption" maxlength="500" rows="3"
        placeholder="Say something about this post… (optional)"></textarea>
      <button type="button" class="share-main-btn" data-share-feed>📰 Share to my feed</button>
      <div class="share-row">
        <button type="button" data-share-copy>🔗 Copy link</button>
        <button type="button" data-share-native>📤 More…</button>
      </div>
    </div>`;
    document.body.appendChild(sheet);
    sheet.addEventListener("click", e => {
      if (e.target === sheet || e.target.closest("[data-share-close]"))
        sheet.classList.add("hidden");
    });
    sheet.querySelector("[data-share-feed]").addEventListener("click", async () => {
      const caption = $("share-caption").value.trim();
      sheet.classList.add("hidden");
      await sharePostToFeed(sheet.dataset.postId, caption);
    });
    sheet.querySelector("[data-share-copy]").addEventListener("click", async () => {
      const link = postLink(sheet.dataset.postId);
      try { await navigator.clipboard.writeText(link); toast("🔗 Link copied"); }
      catch (e) { prompt("Copy this link:", link); }
      sheet.classList.add("hidden");
    });
    sheet.querySelector("[data-share-native]").addEventListener("click", async () => {
      const link = postLink(sheet.dataset.postId);
      sheet.classList.add("hidden");
      if (navigator.share) {
        try { await navigator.share({ title: "HeyChum post", url: link }); }
        catch (e) { /* user cancelled */ }
      } else {
        try { await navigator.clipboard.writeText(link); toast("🔗 Link copied"); }
        catch (e) { prompt("Copy this link:", link); }
      }
    });
  }
  sheet.dataset.postId = postId;
  $("share-caption").value = "";
  sheet.classList.remove("hidden");
  $("share-caption").focus();
}
async function sharePostToFeed(postId, caption) {
  if (!ensureNotBanned()) return;
  if (!(await ensurePostVisible(postId))) return;
  try {
    const snap = await db.ref("posts/" + postId).once("value");
    if (!snap.exists()) return toast("Post not found.");
    const orig = snap.val();
    // Sharing a shared post shares the ORIGINAL post.
    const src = orig.sharedFrom && orig.sharedFrom.postId
      ? { ...orig.sharedFrom } : null;
    const sharedFrom = src || {
      postId, uid: orig.uid, username: orig.username || "",
      avatar: orig.avatar || "", color: orig.color || "",
      level: orig.level || 1, role: orig.role || "",
      emailVerified: !!orig.emailVerified,
      equippedFrame: orig.equippedFrame || "",
      vipTier: orig.vipTier || "", vipExpiresAt: orig.vipExpiresAt || 0,
      text: orig.text || "", photo: orig.photo || "",
      ts: orig.ts || 0, pinned: !!orig.pinned };
    await db.ref("posts").push({
      uid: myUid, username: me.username, avatar: me.avatar,
      color: me.color, level: levelFromXP(me.xp),
      role: me.role || "", emailVerified: !!me.emailVerified,
      equippedFrame: me.equippedFrame || "", ...vipSnapshot(me),
      vipBoost: !!vipOf(me), text: caption || "",
      sharedFrom, ts: now(), likes: {}, comments: {}
    });
    const targetId = sharedFrom.postId || postId;
    db.ref("posts/" + targetId + "/shareCount")
      .transaction(v => (Number(v) || 0) + 1).catch(() => {});
    addXP(3);
    notifyUser(sharedFrom.uid, "↗️", "Post shared",
      me.username + " shared your post", "share");
    toast("↗️ Shared to your feed");
    if (currentViewName === "feed") renderFeed();
  } catch (e) { toast("Could not share. Try again."); }
}
let feedRenderToken = 0;
function renderFeed() {
  renderFeedHeader();
  const input = $("feed-input");
  if (input && me)
    input.placeholder = postAuthorPublic(me, { uid: myUid })
      ? "Share something with everyone…"
      : "Share with your friends & followers…";
  const myToken = ++feedRenderToken;
  let seq = 0;
  // Wider window: friends/followers filtering happens after the
  // fetch, so 50 raw posts could leave the feed almost empty.
  const ref = db.ref("posts").orderByChild("ts").limitToLast(200);
  listen(ref, "value", async (snap) => {
    const mySeq = ++seq;
    const byId = {};
    snap.forEach(child => { byId[child.key] = { id: child.key, ...child.val() }; });
    // A pinned post older than the window must still top the feed.
    try {
      const pinSnap = await db.ref("posts")
        .orderByChild("pinned").equalTo(true).once("value");
      pinSnap.forEach(c => { byId[c.key] = { id: c.key, ...c.val() }; });
    } catch (e) { /* pinned inside the window still show */ }
    const all = Object.values(byId);
    const authors = await fetchPostAuthors(all);
    if (myToken !== feedRenderToken || mySeq !== seq ||
        currentViewName !== "feed") return;
    const viewer = viewerForPosts();
    const posts = sortFeedPosts(all.filter(p =>
      postVisibleTo(p, authors[p.uid], viewer, null, authors))).slice(0, 50);
    $("feed-list").innerHTML = posts.length ? posts.map(p =>
      `<article class="post-card${p.pinned ? " pinned" : ""}">
        <div class="post-head">
          <button data-user="${esc(p.uid)}">${avatarHTML(p)}</button>
          <span class="card-info">
            <span class="card-name">${vipNameHTML(p.username, p)}${roleBadge(p.role)}${verifiedBadge(p)}${vipBadge(p)}${pinnedBadgeHTML(p)}${vipOf(p) ? `<span class="vip-boost-badge">🚀 Star Boost</span>` : ""} <span class="level-badge">Lv ${p.level || 1}</span></span>
            <span class="card-sub">${fmtDate(p.ts)} · ${fmtTime(p.ts)}${p.sharedFrom ? " · ↗️ shared a post" : ""}</span>
          </span>
        </div>
        ${postBodyHTML(p)}
        ${postActionsHTML(p)}
      </article>`).join("")
      : `<p class="empty-note">No posts yet. Write the first one! ✍️</p>`;
    bindUserRows($("feed-list"));
    bindPostActions($("feed-list"));
  });
}

async function createPost() {
  if (!ensureNotBanned()) return;
  const input = $("feed-input");
  const text = input.value.trim();
  if (!text) return toast("Write something first ✍️");
  input.value = "";
  await db.ref("posts").push({
    uid: myUid, username: me.username, avatar: me.avatar, color: me.color,
    level: levelFromXP(me.xp), role: me.role || "", emailVerified: !!me.emailVerified,
    equippedFrame: me.equippedFrame || "", ...vipSnapshot(me),
    vipBoost: !!vipOf(me), text, ts: now(), likes: {}, comments: {}
  });
  addXP(10);
  toast(postAuthorPublic(me, { uid: myUid })
    ? "Posted! 📰 Everyone can see it"
    : "Posted! 📰 Friends & followers can see it");
}

const toggleLike = (postId) => setPostReaction(postId, null);

async function openComments(postId) {
  if (!(await ensurePostVisible(postId))) return;
  commentsPostId = postId;
  $("comments-list").innerHTML = "";
  const ref = db.ref("posts/" + postId + "/comments").limitToLast(100);
  ref.off();
  ref.on("child_added", (snap) => {
    const c = snap.val();
    const div = document.createElement("div");
    div.className = "comment";
    div.innerHTML = `${avatarHTML(c)}
      <div class="comment-body">
        <div class="msg-name">${esc(c.username)}${roleBadge(c.role)}${verifiedBadge(c)}</div>
        <div class="msg-text">${esc(c.text)}</div>
        <div class="msg-time">${fmtTime(c.ts)}</div>
      </div>`;
    $("comments-list").appendChild(div);
    scrollBottom($("comments-list"));
  });
  listeners.push({ ref, event: "child_added" });
  $("comments-modal").classList.remove("hidden");
  $("comment-input").focus();
}

async function sendComment() {
  if (!ensureNotBanned()) return;
  const input = $("comment-input");
  const text = input.value.trim();
  if (!text || !commentsPostId) return;
  if (!(await ensurePostVisible(commentsPostId))) return;
  input.value = "";
  await db.ref("posts/" + commentsPostId + "/comments").push({
    uid: myUid, username: me.username, avatar: me.avatar, color: me.color, role: me.role || "", emailVerified: !!me.emailVerified, text, ts: now()
  });
  addXP(3);
}

/* ---------------- Profiles (own / user / owner) ----------------
   Own design: role cover banner (Owner gold crown, Admin orange,
   HMT black/gold, Mentor red, Merchant purple, user blue/pink),
   big avatar, badge + role-coloured name, role title, presence,
   level + XP bar, stats row, About / Posts tabs (gift wall stays).
   No coin balance on profiles — the coin wallet shows it.
   House fees show only to the Owner himself. */
let pickedAvatar = null, pickedColor = null;
const PROFILE_COVERS = ["founder", "staff", "admin", "head_mentor", "mentor", "merchant"];
const profileCoverClass = (role) =>
  "cover-" + (PROFILE_COVERS.includes(role) ? role : "user");
function profilePresenceHTML(u, isOwn) {
  const p = presenceOf(isOwn ? { ...u, online: true } : u);
  if (p === "online") return `<span class="on">🟢 Online now</span>`;
  if (p === "busy") return `<span class="presence-busy">🔴 Busy</span>`;
  if (p === "away") return `<span class="presence-away">🟡 Away</span>`;
  if (!isOwn && u.lastSeen)
    return `⚪ Last seen ${fmtDate(u.lastSeen)} · ${fmtTime(u.lastSeen)}`;
  return "⚪ Offline";
}
function profileAchievementsHTML(u) {
  const chips = [];
  if (u.role === "founder") chips.push("👑 Founder");
  else if (ROLE_INFO[u.role]) chips.push(ROLE_INFO[u.role].icon + " " + ROLE_INFO[u.role].label);
  if (u.emailVerified) chips.push("✓ Verified");
  const vipChip = vipOf(u);
  if (vipChip) chips.push(vipChip.icon + " Star VIP " + vipChip.label);
  const giftVal = Number(u.giftsReceivedValue) || 0;
  const sentVal = giftsSentValueOf(u.cycle && u.cycle.tasks);
  if (giftVal >= 50000 || sentVal >= 50000) chips.push("🎁 Top Gifter");
  const games = gamesCountOf(u.cycle && u.cycle.tasks);
  if (games >= 100) chips.push("🎮 Game Star");
  if (levelFromXP(u.xp) >= 10) chips.push("⭐ Level " + levelFromXP(u.xp));
  if (isSellerRole(u.role) && cyclePointsOf(u.cycle) >= 300)
    chips.push("🏆 Trusted Seller");
  if (!chips.length) chips.push("🌱 New Member");
  return `<div class="profile-achievements">${chips.map(c =>
    `<span class="achievement-chip">${esc(c)}</span>`).join("")}</div>`;
}
function profileHeroHTML(u, isOwn) {
  const lvl = levelFromXP(u.xp);
  const xp = Number(u.xp) || 0;
  const nextXp = xpForLevel(lvl + 1);
  const roleTitle = ROLE_INFO[u.role]
    ? ROLE_INFO[u.role].icon + " " + ROLE_INFO[u.role].label
    : "⭐ HeyChum Member";
  const meta = [u.gender, u.country ? flagOf(u.country) + " " + u.country : ""]
    .filter(Boolean).join(" · ");
  const cover = validPhoto(u.coverPhoto);
  return `<div class="profile-hero">
    <div class="profile-cover ${profileCoverClass(u.role)}">${cover
      ? `<img class="profile-cover-photo" src="${cover}" alt="">`
      : u.role === "founder" ? `<span class="profile-cover-crown">👑</span>` : ""}
      ${isOwn ? `<button type="button" class="cover-camera" data-photo="cover" aria-label="Change cover photo">📷<span>Cover</span></button>` : ""}
    </div>
    <div class="profile-glass">
      <div class="profile-avatar-wrap">
        <div class="avatar-ring">${avatarHTML({ ...u, online: isOwn ? true : !!u.online }, "huge")}</div>
        ${isOwn ? `<button type="button" class="avatar-camera" data-photo="avatar" aria-label="Change profile photo">📷</button>` : ""}
      </div>
      <div class="profile-name">${roomIdNameHTML(u.username || "—", u.role, u.uid, !!u.emailVerified, cyclePointsOf(u.cycle), u)}${roleBadge(u.role, true)}${verifiedBadge(u, true)}${vipBadge(u, true)}${tierBadgeHTML(u)}</div>
      <div class="profile-role-title">${esc(roleTitle)}${u.uplineName ? ` · 🏪 under ${esc(u.uplineName)}` : ""}</div>
      ${u.status ? `<div class="profile-status-line">${esc(u.status)}</div>` : ""}
      <div class="profile-presence">${profilePresenceHTML(u, isOwn)}${meta ? " · " + esc(meta) : ""}</div>
      <div class="profile-presence">📅 Member since ${fmtDate(u.createdAt || now())}</div>
      ${vipOf(u) ? `<div class="profile-vip-status">⭐ Star ${vipOf(u).label} VIP · ${vipOf(u).daysLeft} day(s) left · until ${fmtDate(vipOf(u).expiresAt)}${isOwn ? ` · <button type="button" class="vip-profile-link" data-vip-open>Manage VIP ›</button>` : ""}</div>` : isOwn ? `<div class="profile-vip-status"><button type="button" class="vip-profile-link" data-vip-open>⭐ Get Star VIP ›</button></div>` : ""}
      ${profileAchievementsHTML(u)}
      <button type="button" class="profile-xp-wrap" data-level-guide="${esc(u.uid || "")}" title="How levels and XP work">
        <span class="profile-xp-label"><span>⭐ Level ${lvl}</span><span>${fmtCredits(Math.max(0, nextXp - xp))} XP to Level ${lvl + 1} ›</span></span>
        <span class="xp-bar"><span style="width:${xpProgress(u.xp)}%"></span></span>
        <span class="profile-xp-hint">Tap to see how to level up</span>
      </button>
    </div>
  </div>`;
}
/* Profile stats (v19q owner order + v19u streak +
   v19v tappable Friends/Following/Followers lists +
   v19w Footprints list sheet, own profile only): Friends,
   Following, Followers, Footprints (profile visitors),
   Gift sent, Gift received, Games played, 🔥 Streak.
   No Level/XP cells — hero
   already shows level + XP bar. Gift/game totals fall back
   to seller cycle counters for pre-v19q activity. */
const countOf = (obj) => obj ? Object.keys(obj).length : 0;
function giftSentTotalOf(u) {
  return Math.max(Number(u.giftsSentValue) || 0,
    giftsSentValueOf(u.cycle && u.cycle.tasks));
}
function giftReceivedTotalOf(u) {
  return Math.max(Number(u.giftsReceivedValue) || 0,
    Number(u.cycle && u.cycle.tasks &&
      u.cycle.tasks.giftReceivedValue) || 0);
}
function gamesPlayedTotalOf(u) {
  return Math.max(Number(u.gamesPlayedTotal) || 0,
    gamesCountOf(u.cycle && u.cycle.tasks));
}
function profileStatsHTML(u, isOwn) {
  const giftReceived = giftReceivedTotalOf(u);
  const footprints = countOf(u.footprints);
  const cell = (icon, value, label) =>
    `<div class="profile-stat"><b>${icon} ${value}</b>${label}</div>`;
  const ownerUid = u.uid || (isOwn ? myUid : "");
  const socialCell = (icon, value, label, kind) =>
    `<button type="button" class="profile-stat" data-social-list="${kind}" data-social-uid="${esc(ownerUid)}" title="${label} list"><b>${icon} ${value}</b>${label} ›</button>`;
  return [
    socialCell("🤝", fmtCredits(countOf(u.friends)), "Friends", "friends"),
    socialCell("➡️", fmtCredits(countOf(u.following)), "Following", "following"),
    socialCell("👥", fmtCredits(countOf(u.followers)), "Followers", "followers"),
    isOwn
      ? socialCell("👣", fmtCredits(footprints), "Footprints", "footprints")
      : cell("👣", fmtCredits(footprints), "Footprints"),
    `<button type="button" class="profile-stat" data-stat-detail="sent" data-stat-uid="${esc(u.uid || "")}" title="Gifts sent details"><b>🎁 🪙 ${fmtShortCoins(giftSentTotalOf(u))}</b>Gift sent ›</button>`,
    `<button type="button" class="profile-stat" data-stat-detail="received" data-stat-uid="${esc(u.uid || "")}" title="Gifts received details"><b>💝 🪙 ${fmtShortCoins(giftReceived)}</b>Gift received ›</button>`,
    `<button type="button" class="profile-stat" data-stat-detail="games" data-stat-uid="${esc(u.uid || "")}" title="Games played details"><b>🎮 ${fmtCredits(gamesPlayedTotalOf(u))}</b>Games played ›</button>`,
    `<button type="button" class="profile-stat streak-stat" data-streak-stat="${esc(u.uid || "")}" title="Daily streak"><b>🔥 ${fmtCredits(streakCountOf(u))}</b>Streak ›</button>`
  ].join("");
}

/* Daily streak sheet + auto-claim (v19u). The whole profile
   node is transacted so streak count, bonus credits, the
   deterministic coinHistory entry and notification all land
   in ONE write: refresh / multi-device races re-run the
   transaction, see lastDate already today (or the claim key
   already in coinHistory) and credit nothing twice. */
let streakCheckInFlight = false;
let streakCheckedDate = "";
async function checkDailyStreak() {
  if (!myUid || !me || me.banned || loggingOut ||
      streakCheckInFlight) return;
  const today = localDateStr();
  if (streakCheckedDate === today &&
      me.streak && me.streak.lastDate === today) return;
  streakCheckInFlight = true;
  const uid = myUid;
  try {
    await db.ref("users/" + uid).once("value").catch(() => null);
    let claim = null;
    const result = await db.ref("users/" + uid).transaction(cur => {
      claim = null;
      if (!cur || typeof cur !== "object") return cur;
      const plan = planStreak(cur.streak, today,
        coinControl.pauseBonuses ? {} : streakBonuses());
      if (!plan.changed) return cur;
      const prevStreak = cur.streak || {};
      const next = { ...cur, streak: { ...prevStreak,
        count: plan.count, lastDate: today,
        best: Math.max(Number(prevStreak.best) || 0, plan.count),
        updatedAt: now() } };
      if (plan.bonus && !(cur.coinHistory &&
          cur.coinHistory[plan.claimKey])) {
        const balanceAfter = (Number(cur.credits) || 0) + plan.bonus;
        const ts = now();
        next.credits = balanceAfter;
        next.coinHistory = { ...(cur.coinHistory || {}),
          [plan.claimKey]: { amount: plan.bonus, type: "streak",
            label: "🔥 " + plan.cycleDay + "-day streak bonus",
            balanceAfter, ts } };
        next.notifications = { ...(cur.notifications || {}),
          [plan.claimKey]: { icon: "🔥",
            title: plan.cycleDay + "-day streak bonus!",
            body: "You received 🪙 " + fmtCredits(plan.bonus) +
              " coins for logging in " + plan.count +
              " days in a row 🔥",
            ts, read: false, type: "streak",
            fromUid: "", fromName: "HeyChum" } };
        next.streak.lastBonusDate = today;
        next.streak.lastBonusCycleDay = plan.cycleDay;
        next.streak.totalBonusEarned =
          (Number(prevStreak.totalBonusEarned) || 0) + plan.bonus;
        claim = { cycleDay: plan.cycleDay, count: plan.count,
          amount: plan.bonus, balanceAfter };
      }
      return next;
    });
    if (!result.committed || uid !== myUid) return;
    const fresh = result.snapshot.val();
    if (fresh) {
      me.streak = fresh.streak || me.streak;
      if (claim) me.credits = claim.balanceAfter;
      streakCheckedDate = today;
      renderMe();
      if (currentViewName === "profile") renderProfile();
    }
    if (claim) openStreakSheet(me, true, claim);
  } catch (e) { /* next open / visibility change retries */ }
  finally { streakCheckInFlight = false; }
}
function openStreakSheet(u, isOwn, claim) {
  u = u || me; if (!u) return;
  const count = streakCountOf(u);
  const STREAK_BONUSES = streakBonuses();
  const cycle = streakCycleDay(count);
  const next = nextStreakBonus(count);
  const cells = [];
  for (let d = 1; d <= 30; d++) {
    const milestone = !!STREAK_BONUSES[d];
    cells.push(`<div class="streak-day${d <= cycle ? " done" : ""}` +
      `${d === cycle ? " today" : ""}${milestone ? " milestone" : ""}">` +
      `<span>${d}${milestone ? "🎉" : ""}</span>` +
      (milestone ? `<small>🪙${fmtShortCoins(STREAK_BONUSES[d])}</small>` : "") +
      `</div>`);
  }
  const who = isOwn ? "Your" : "@" + esc(u.username || "user") + "’s";
  $("streak-body").innerHTML = `
    <div class="streak-head"><div class="streak-fire">🔥</div>
      <h2>${count} day${count === 1 ? "" : "s"} streak</h2>
      <p>${who} daily login streak · cycle day ${cycle || 0} / 30</p></div>
    ${claim ? `<div class="streak-reward">🎉 ${claim.cycleDay}-day bonus claimed<br>` +
      `🪙 +${fmtCredits(claim.amount)} coins</div>` : ""}
    <div class="streak-progress"><div style="width:${Math.round(cycle / 30 * 100)}%"></div></div>
    <p class="streak-next">Next bonus: <b>🪙 ${fmtCredits(next.amount)}</b> at cycle day ${next.cycleDay}` +
      ` · in <b>${next.daysUntil} day${next.daysUntil === 1 ? "" : "s"}</b></p>
    <div class="streak-calendar">${cells.join("")}</div>
    <h3>Milestone bonuses</h3>
    ${[7, 14, 21, 30].map(d =>
      `<div class="xp-source-row"><span>🔥 ${d} days in a row</span>` +
      `<b>🪙 ${fmtCredits(STREAK_BONUSES[d])}</b></div>`).join("")}
    <h3>How it works</h3>
    <p class="level-guide-text">Open HeyChum every day to keep the streak alive. ` +
      `Miss one day and it resets to Day 1. Bonuses are paid automatically at ` +
      `7, 14, 21 and 30 days. After Day 30 a new 30-day bonus cycle starts, ` +
      `while your total streak keeps counting (31, 32, …). Daily Spin is separate.</p>`;
  $("streak-modal").classList.remove("hidden");
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-streak-stat]");
  if (!el) return;
  const uid = el.dataset.streakStat;
  if (!uid || uid === myUid) openStreakSheet(me, true);
  else if (modalUser && modalUser.uid === uid)
    openStreakSheet(modalUser, false);
  else if (allUsers[uid]) openStreakSheet({ uid, ...allUsers[uid] }, false);
  else openStreakSheet(me, true);
});
/* Follow system: users/{me}/following/{uid} + mirrored
   users/{uid}/followers/{me}, both timestamps. */
async function toggleFollowUser(target) {
  if (!ensureNotBanned() || !target || target.uid === myUid) return false;
  const isFollowing = !!(me.following && me.following[target.uid]);
  try {
    if (isFollowing) {
      await db.ref("users/" + myUid + "/following/" + target.uid).remove();
      await db.ref("users/" + target.uid + "/followers/" + myUid).remove();
      if (me.following) delete me.following[target.uid];
      if (target.followers) delete target.followers[myUid];
      toast("Unfollowed " + target.username);
    } else {
      await db.ref("users/" + myUid + "/following/" + target.uid).set(now());
      await db.ref("users/" + target.uid + "/followers/" + myUid).set(now());
      me.following = me.following || {};
      me.following[target.uid] = now();
      target.followers = target.followers || {};
      target.followers[myUid] = now();
      notifyUser(target.uid, "👥", "New follower",
        me.username + " started following you", "follow");
      toast("Following " + target.username + " 👥");
    }
    if (allUsers[target.uid]) allUsers[target.uid].followers = target.followers;
    if (allUsers[myUid]) allUsers[myUid].following = me.following;
    return true;
  } catch (e) {
    toast("Could not update follow. Try again.");
    return false;
  }
}
async function toggleFollow() {
  if (!modalUser || modalUser.uid === myUid) return;
  const btn = $("up-follow-btn");
  btn.disabled = true;
  await toggleFollowUser(modalUser);
  btn.disabled = false;
  renderUserProfile();
}
/* Footprints: visiting another profile records the visitor
   (unique by uid, latest time) on that profile. */
function recordFootprint(uid) {
  if (!uid || uid === myUid || !me || !hcPrefs.footprints) return;
  db.ref("users/" + uid + "/footprints/" + myUid).set({
    username: me.username, avatar: me.avatar, color: me.color,
    role: me.role || "", emailVerified: !!me.emailVerified, ts: now()
  }).catch(() => {});
}
/* v19w: Footprints open as a list sheet (same style as
   Friends/Following/Followers) from the profile stat — the
   old profile-bottom section was removed as a duplicate.
   Own profile only: visitors are private. */
/* You may know (Facebook style, mutual friends only):
   friends of my friends who are not me / not already my
   friend, ranked by mutual-friend count. v19t: placed
   between the About/Posts tabs and the All posts section
   on own profile, outside the tab panels so it stays
   visible on either tab. */
let youMayKnowToken = 0;
async function renderYouMayKnow() {
  const box = $("you-may-know");
  if (!box || !me) return;
  // allUsers loads via Peoples/Friends listeners; on a direct
  // profile landing it may be empty — fetch once so mutual
  // friends still show.
  const token = ++youMayKnowToken;
  if (Object.keys(me.friends || {}).some(fid => !allUsers[fid])) {
    try {
      const snap = await db.ref("users").limitToLast(500).once("value");
      if (token !== youMayKnowToken) return;
      if (snap.exists()) allUsers = { ...snap.val(), ...allUsers };
    } catch (e) { /* suggestions stay empty */ }
  }
  const myFriends = Object.keys(me.friends || {});
  const mutual = {};
  myFriends.forEach(fid => {
    const friend = allUsers[fid];
    Object.keys((friend && friend.friends) || {}).forEach(cid => {
      if (cid === myUid || (me.friends && me.friends[cid])) return;
      mutual[cid] = (mutual[cid] || 0) + 1;
    });
  });
  const people = Object.entries(mutual)
    .filter(([uid]) => allUsers[uid] && allUsers[uid].username)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  box.innerHTML = `<div class="profile-extra-title">👋 You may know</div>` +
    (people.length ? people.map(([uid, count]) => {
      const u = { uid, ...allUsers[uid] };
      const requested = !!sentFriendRequests[uid];
      const incoming = !!incomingFriendRequests[uid];
      const btn = incoming
        ? `<button type="button" class="btn-soft" data-ymk-accept="${uid}">Accept</button>`
        : requested
          ? `<button type="button" class="btn-soft" disabled>Requested ✓</button>`
          : `<button type="button" class="btn-soft" data-ymk-add="${uid}">➕ Add Friend</button>`;
      return `<div class="ymk-row">
        <button type="button" class="ymk-main" data-user="${uid}">
          ${avatarHTML(u)}
          <span class="card-info">
            <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${verifiedBadge(u)} ${flagOf(u.country)}</span>
            <span class="card-sub">${count} mutual friend${count === 1 ? "" : "s"} · Lv ${levelFromXP(u.xp)}</span>
          </span>
        </button>${btn}
      </div>`;
    }).join("")
      : `<p class="empty-note">No suggestions yet — add friends and mutual friends will appear here 👋</p>`);
  bindUserRows(box);
  box.querySelectorAll("[data-ymk-add]").forEach(el =>
    el.addEventListener("click", async () => {
      const u = allUsers[el.dataset.ymkAdd];
      if (!u) return;
      el.disabled = true; el.textContent = "Sending…";
      try {
        await sendFriendRequestTo({ uid: el.dataset.ymkAdd, username: u.username });
      } catch (e) { toast("Could not send request. Try again."); }
      renderYouMayKnow();
    }));
  box.querySelectorAll("[data-ymk-accept]").forEach(el =>
    el.addEventListener("click", async () => {
      el.disabled = true;
      await acceptRequest(el.dataset.ymkAccept).catch(() => {});
      renderProfile();
    }));
}
function profileAboutHTML(u, isOwn) {
  return `<div class="profile-about-card">
    <div class="profile-about-title">About me</div>
    ${u.bio ? `<p class="profile-bio">${esc(u.bio)}</p>`
      : `<p class="empty-note">${isOwn ? "No bio yet — tap Edit Profile ✏️" : "No bio yet."}</p>`}
    ${isSellerRole(u.role) ? `<p class="profile-seller-note">🏪 <b>Coin seller</b> ${tierBadgeHTML(u)}<br><span class="card-sub">Buy coins: private-chat this seller to arrange payment.</span></p>` : ""}
  </div>`;
}
/* Level & XP guide (v19r): tap Level/XP bar on any profile.
   XP sources below match real addXP grants in this file. */
const XP_SOURCES = [
  ["💬", "Chatroom message", "+5 XP"],
  ["✉️", "Private message (PM)", "+2 XP"],
  ["📰", "Feed post", "+10 XP"],
  ["💬", "Comment on a post", "+3 XP"],
  ["❤️", "Like a post", "+1 XP"],
  ["🎁", "Send a gift", "80% of gift XP"],
  ["💝", "Receive a gift", "20% XP + " + coinControl.giftReceiverPercent + "% coins"],
  ["🎮", "Play a solo game", "+5 XP"],
  ["🏆", "Win a bot game (LowCard/Cricket/Ludo/Gurkha Battle/Gurkha Patti)", "+20 XP"],
  ["🎡", "Daily Spin (once a day)", "+10 XP"]
];
function openLevelGuide(u) {
  u = u || me; if (!u) return;
  const xp = Number(u.xp) || 0, lvl = levelFromXP(xp);
  const cur = xpForLevel(lvl), next = xpForLevel(lvl + 1);
  const rows = [];
  for (let l = Math.max(1, lvl - 1); l <= lvl + 5; l++)
    rows.push(`<div class="level-row${l === lvl ? " current" : ""}"><span>⭐ Level ${l}${l === lvl ? " · you" : ""}</span><b>${fmtCredits(xpForLevel(l))} XP</b><span>${l === 1 ? "start" : "+" + fmtCredits(xpForLevel(l) - xpForLevel(l - 1)) + " XP"}</span></div>`);
  $("level-guide-body").innerHTML = `
    <div class="level-guide-head"><div class="level-guide-star">⭐</div>
      <h2>Level ${lvl}</h2><p>@${esc(u.username || "")} · ${fmtCredits(xp)} XP total</p></div>
    <div class="xp-bar big"><div style="width:${xpProgress(xp)}%"></div></div>
    <p class="level-guide-progress">${fmtCredits(xp - cur)} / ${fmtCredits(next - cur)} XP in this level · <b>${fmtCredits(next - xp)} XP to Level ${lvl + 1}</b></p>
    <h3>How XP works</h3>
    <p class="level-guide-text">XP never goes down and never expires. Every level needs more XP than the last: Level 2 at 100 XP, Level 3 at 400, Level 4 at 900, Level 5 at 1,600 — each level adds 100 XP more than the previous jump. Level up is announced in your chatroom 🎉</p>
    <h3>How to earn XP</h3>
    ${XP_SOURCES.map(([i, t, v]) => `<div class="xp-source-row"><span>${i} ${t}</span><b>${v}</b></div>`).join("")}
    <p class="level-guide-text">🎁 Gift XP: every 1,000 gift coins = 10 XP (minimum 10, maximum 500). Sender gets 80%, receiver gets 20% — and the receiver also gets <b>${coinControl.giftReceiverPercent}% of the gift price in coins</b>. Example: a 100,000 gift gives sender 400 XP, receiver 100 XP + 🪙 ${fmtCredits(coinControlGiftCoins(100000, coinControl))}.</p>
    <h3>Level table</h3>${rows.join("")}
    <h3>💡 Tips</h3>
    <p class="level-guide-text">Chat every day, post and comment on Feed, send gifts, play games and spin daily. Big premium gifts give the biggest XP (up to 400 for the sender). Higher level shows in Peoples Top 20 and on your profile.</p>`;
  $("level-guide-modal").classList.remove("hidden");
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-level-guide]");
  if (!el) return;
  const uid = el.dataset.levelGuide;
  openLevelGuide(uid && uid === myUid ? me : (allUsers[uid] ? { uid, ...allUsers[uid] } : me));
});
/* Stat detail sheets (v19s): Gifts Sent / Gifts Received as a
   GRID of gift cards (big emoji, ×count badge, name below),
   Games Played as grid per game — own HeyChum pink style.
   Recent list under the grid shows who/when. Logs recorded
   going forward: giftSentLog, giftLog (existing), gameLog. */
async function openStatDetail(kind, uid) {
  uid = uid || myUid;
  const body = $("stat-detail-body");
  const titles = { sent: "🎁 Gifts Sent", received: "💝 Gifts Received",
    games: "🎮 Games Played" };
  const paths = { sent: "giftSentLog", received: "giftLog", games: "gameLog" };
  body.innerHTML = `<h3>${titles[kind] || "Details"}</h3>
    <p class="empty-note">Loading…</p>`;
  $("stat-detail-modal").classList.remove("hidden");
  let entries = [];
  try {
    const snap = await db.ref("users/" + uid + "/" + paths[kind])
      .orderByChild("ts").limitToLast(200).once("value");
    snap.forEach(c => entries.push(c.val()));
    entries.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (e) { entries = []; }
  if (!entries.length) {
    body.innerHTML = `<h3>${titles[kind]}</h3>
      <p class="empty-note">${kind === "games"
        ? "No game details yet — play a game and it will show here 🎮"
        : "No gift details yet — gifts will show here 🎁"}</p>`;
    return;
  }
  const groups = {};
  entries.forEach(e => {
    const key = kind === "games" ? (e.name || "Game")
      : (e.emoji || "🎁") + "|" + (e.name || "Gift");
    groups[key] = groups[key] || { count: 0, value: 0,
      icon: kind === "games" ? (e.icon || "🎮") : (e.emoji || "🎁"),
      name: e.name || (kind === "games" ? "Game" : "Gift") };
    groups[key].count++;
    groups[key].value += Number(kind === "games" ? e.bet : e.price) || 0;
  });
  const cards = Object.values(groups)
    .sort((a, b) => b.count - a.count || b.value - a.value);
  const totalCoins = entries.reduce((s, e) =>
    s + (Number(kind === "games" ? e.bet : e.price) || 0), 0);
  const recent = entries.slice(0, 20).map(e => {
    const who = kind === "sent" ? "to " + (e.toName || "someone")
      : kind === "received" ? "from " + (e.fromName || "someone") : "";
    const main = kind === "games"
      ? `${esc(e.icon || "🎮")} ${esc(e.name || "Game")} · ${esc(e.result || "Played")}`
      : `${esc(e.emoji || "🎁")} ${esc(e.name || "Gift")} ${esc(who)}`;
    const coins = Number(kind === "games" ? e.bet : e.price) || 0;
    return `<div class="stat-recent-row">
      <span class="stat-recent-info"><b>${main}</b>
      <span>${e.ts ? fmtDate(e.ts) + " · " + fmtTime(e.ts) : ""}</span></span>
      <span class="stat-recent-coins">🪙 ${fmtCredits(coins)}</span></div>`;
  }).join("");
  body.innerHTML = `<h3>${titles[kind]}</h3>
    <p class="stat-detail-total">${kind === "games"
      ? fmtCredits(entries.length) + " games · 🪙 " + fmtCredits(totalCoins) + " total bets"
      : fmtCredits(entries.length) + " gifts · 🪙 " + fmtCredits(totalCoins) + " total"}</p>
    <div class="stat-grid">${cards.map(g => `
      <div class="stat-grid-card">
        <span class="stat-grid-count">×${g.count}</span>
        <span class="stat-grid-icon">${esc(g.icon)}</span>
        <span class="stat-grid-name">${esc(g.name)}</span>
        <span class="stat-grid-value">🪙 ${fmtCredits(g.value)}</span>
      </div>`).join("")}</div>
    <h4 class="stat-recent-title">Recent</h4>${recent}`;
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-stat-detail]");
  if (el) openStatDetail(el.dataset.statDetail, el.dataset.statUid);
});

/* Social lists (v19v + v19w Footprints): Friends / Following /
   Followers stats are tappable on own + other profiles and
   open a list sheet (avatar, name + badge, level, online, PM,
   tap = profile). Own Following list has Unfollow, own
   Followers list has Follow back, Friends list has PM.
   Footprints (who visited) is own-profile only, newest first,
   with visited time — other profiles show the count only. */
let socialListState = null;
const SOCIAL_LIST_TITLES = { friends: "🤝 Friends",
  following: "➡️ Following", followers: "👥 Followers",
  footprints: "👣 Footprints" };
const SOCIAL_LIST_EMPTY = {
  friends: "No friends yet 🤝",
  following: "Not following anyone yet ➡️",
  followers: "No followers yet 👥",
  footprints: "No profile visits yet 👣" };
async function openSocialList(kind, ownerUid) {
  if (!SOCIAL_LIST_TITLES[kind]) return;
  ownerUid = ownerUid || myUid;
  if (kind === "footprints" && ownerUid !== myUid) return; // private
  const body = $("social-list-body");
  body.innerHTML = `<h3>${SOCIAL_LIST_TITLES[kind]}</h3>
    <p class="empty-note">Loading…</p>`;
  $("social-list-modal").classList.remove("hidden");
  let owner = ownerUid === myUid ? me
    : (modalUser && modalUser.uid === ownerUid ? modalUser
      : allUsers[ownerUid]);
  try {
    const snap = await db.ref("users/" + ownerUid).once("value");
    if (snap.exists()) owner = snap.val();
  } catch (e) { /* fall back to cached profile */ }
  if (!owner) {
    body.innerHTML = `<h3>${SOCIAL_LIST_TITLES[kind]}</h3>
      <p class="empty-note">User not found.</p>`;
    return;
  }
  if (ownerUid === myUid) {
    me.friends = owner.friends || me.friends;
    me.following = owner.following || me.following;
    me.followers = owner.followers || me.followers;
    me.footprints = owner.footprints || me.footprints;
  }
  // Footprints records carry the visit time; newest visit first.
  const visits = kind === "footprints"
    ? Object.entries(owner.footprints || {})
        .map(([uid, v]) => ({ uid, ts: (v && v.ts) || 0, snap: v || {} }))
        .sort((a, b) => b.ts - a.ts)
    : null;
  const ids = visits ? visits.map(v => v.uid)
    : Object.keys(owner[kind] || {});
  const users = await Promise.all(ids.map(async (uid, i) => {
    let u = uid === myUid ? me : allUsers[uid];
    if (!u) {
      try {
        const snap = await db.ref("users/" + uid).once("value");
        if (snap.exists()) u = snap.val();
      } catch (e) { /* row falls back to placeholder */ }
    }
    const snap = visits ? visits[i].snap : {};
    const row = { uid, ...(u || {}),
      username: (u && u.username) || snap.username || "user",
      avatar: (u && u.avatar) || snap.avatar || "😀",
      color: (u && u.color) || snap.color,
      role: (u && u.role) || snap.role || "",
      emailVerified: u ? u.emailVerified : snap.emailVerified };
    if (visits) row.visitedTs = visits[i].ts;
    return row;
  }));
  if (!visits) users.sort((x, y) =>
    ((y.online ? 1 : 0) - (x.online ? 1 : 0)) ||
    ((y.xp || 0) - (x.xp || 0)) ||
    String(x.username || "").localeCompare(String(y.username || "")));
  socialListState = { kind, ownerUid,
    ownerName: owner.username || "user", users };
  renderSocialList();
}
function renderSocialList() {
  const st = socialListState;
  if (!st) return;
  const isOwn = st.ownerUid === myUid;
  const rows = st.users.map(u => {
    const isMe = u.uid === myUid;
    const iFollow = !!(me.following && me.following[u.uid]);
    let action = "";
    if (isMe) action = `<span class="social-list-you">You</span>`;
    else if (st.kind === "following" && isOwn)
      action = `<button type="button" class="btn-soft social-list-action" data-social-unfollow="${esc(u.uid)}">Unfollow</button>`;
    else if (st.kind === "followers" && isOwn)
      action = iFollow
        ? `<button type="button" class="btn-soft social-list-action" disabled>✓ Following</button>`
        : `<button type="button" class="btn-soft social-list-action" data-social-followback="${esc(u.uid)}">➕ Follow back</button>`;
    return `<div class="card-row social-list-row">
      <button type="button" class="friend-search-info" data-social-profile="${esc(u.uid)}">
        ${avatarHTML(u)}
        <span class="card-info">
          <span class="card-name">${esc(u.username || "user")}${roleBadge(u.role)}${verifiedBadge(u)} ${flagOf(u.country)}</span>
          <span class="card-sub">Level ${levelFromXP(u.xp)} · ${presenceLabel(u)}${st.kind === "footprints" && u.visitedTs ? " · 👣 " + fmtDate(u.visitedTs) + " " + fmtTime(u.visitedTs) : ""}</span>
        </span>
      </button>
      <span class="card-actions">
        ${action}
        ${isMe ? "" : `<button type="button" class="btn-soft social-list-pm" data-social-pm="${esc(u.uid)}" title="Private message">💬 PM</button>`}
      </span>
    </div>`;
  }).join("");
  $("social-list-body").innerHTML = `
    <h3>${SOCIAL_LIST_TITLES[st.kind]}</h3>
    <p class="stat-detail-total">${isOwn ? "Your" : "@" + esc(st.ownerName) + "’s"} ${st.kind} · ${fmtCredits(st.users.length)}</p>
    ${st.users.length ? rows
      : `<p class="empty-note">${SOCIAL_LIST_EMPTY[st.kind]}</p>`}`;
  const body = $("social-list-body");
  body.querySelectorAll("[data-social-profile]").forEach(el =>
    el.addEventListener("click", () => {
      $("social-list-modal").classList.add("hidden");
      openUserModal(el.dataset.socialProfile);
    }));
  body.querySelectorAll("[data-social-pm]").forEach(el =>
    el.addEventListener("click", () => {
      $("social-list-modal").classList.add("hidden");
      openPM(el.dataset.socialPm);
    }));
  body.querySelectorAll("[data-social-unfollow]").forEach(el =>
    el.addEventListener("click", async () => {
      const u = st.users.find(x => x.uid === el.dataset.socialUnfollow);
      if (!u) return;
      el.disabled = true; el.textContent = "…";
      if (await toggleFollowUser(u)) {
        st.users = st.users.filter(x => x.uid !== u.uid);
        if (currentViewName === "profile") renderProfile();
      }
      renderSocialList();
    }));
  body.querySelectorAll("[data-social-followback]").forEach(el =>
    el.addEventListener("click", async () => {
      const u = st.users.find(x => x.uid === el.dataset.socialFollowback);
      if (!u) return;
      el.disabled = true; el.textContent = "…";
      await toggleFollowUser(u);
      if (currentViewName === "profile") renderProfile();
      renderSocialList();
    }));
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-social-list]");
  if (el) openSocialList(el.dataset.socialList, el.dataset.socialUid);
});

/* Leaderboard (v19w): ☰ menu 🏆 Leaderboard opens the full
   "🏆 HeyChum Stars" page — HeyChum's own pink/navy design
   (podium top 3, ranked list, sticky your-rank bar). Tabs:
   ⭐ Level (XP) · 🎁 Top gift sender · 💝 Top gift receiver ·
   🎮 Top games · 👥 Top followers · 🔥 Top streak (current
   valid streak). More categories can be added later; Contests
   and Announcements are separate future work. The old Feed
   "🏆 Top members" preview was removed (duplicate). */
const LB_CATEGORIES = {
  level: { score: (u) => Number(u.xp) || 0,
    scoreText: (u) => "Lv " + levelFromXP(u.xp) + " · " +
      fmtCredits(Number(u.xp) || 0) + " XP",
    empty: "No stars yet ⭐ Chat, post and play to earn XP!",
    hint: "⭐ You are not ranked yet — earn XP to join the stars!" },
  giftSent: { score: (u) => giftSentTotalOf(u),
    scoreText: (u) => "🪙 " + fmtCredits(giftSentTotalOf(u)) + " sent",
    empty: "No gift senders yet 🎁 Send a gift to shine!",
    hint: "🎁 You are not ranked yet — send a gift to join!" },
  giftReceived: { score: (u) => giftReceivedTotalOf(u),
    scoreText: (u) => "🪙 " + fmtCredits(giftReceivedTotalOf(u)) +
      " received",
    empty: "No gift receivers yet 💝",
    hint: "💝 You are not ranked yet — receive a gift to join!" },
  games: { score: (u) => gamesPlayedTotalOf(u),
    scoreText: (u) => "🎮 " + fmtCredits(gamesPlayedTotalOf(u)) +
      " games",
    empty: "No gamers yet 🎮 Play a game in a chatroom!",
    hint: "🎮 You are not ranked yet — play a game to join!" },
  followers: { score: (u) => countOf(u.followers),
    scoreText: (u) => "👥 " + fmtCredits(countOf(u.followers)) +
      " followers",
    empty: "No followers yet 👥",
    hint: "👥 You are not ranked yet — get your first follower!" },
  streak: { score: (u) => streakCountOf(u),
    scoreText: (u) => "🔥 " + fmtCredits(streakCountOf(u)) + " days",
    empty: "No streaks yet 🔥 Open HeyChum every day!",
    hint: "🔥 You are not ranked yet — start your daily streak!" }
};
let lbTab = "level";
let lbUsers = null;      // cached user list (null = not loaded)
let lbLoading = false;
let lbError = false;
let lbToken = 0;
function openLeaderboard(keepReturn) {
  if (!keepReturn && currentViewName !== "leaderboard")
    leaderboardReturnView = ["room", "pm"].includes(currentViewName)
      ? "menu" : currentViewName;
  showView("leaderboard");
  window.scrollTo(0, 0);
}
function closeLeaderboard() {
  if (currentViewName !== "leaderboard") return;
  const back = VIEWS.includes(leaderboardReturnView) &&
      leaderboardReturnView !== "leaderboard"
    ? leaderboardReturnView : "menu";
  if (back === "coin-history") openCoinHistory("menu");
  else if ((back === "room" || back === "pm") && activeChatTab())
    activateChatTab(activeChatTabKey);
  else showView(back);
}
async function loadLeaderboard(force) {
  if (lbLoading || (lbUsers && !force)) return;
  lbLoading = true;
  const token = ++lbToken;
  if (!lbUsers) renderLeaderboardBody();
  try {
    const snap = await db.ref("users").limitToLast(500).once("value");
    if (token !== lbToken) return;
    const map = snap.exists() ? snap.val() : {};
    // My live profile wins over the snapshot copy (fresh XP etc.).
    if (me && myUid) map[myUid] = { ...(map[myUid] || {}), ...me };
    allUsers = { ...allUsers, ...map };
    lbUsers = Object.entries(map)
      .map(([uid, u]) => ({ uid, ...(u || {}) }))
      .filter(u => u.username && !u.banned &&
        !["founder", "staff"].includes(u.role));
    lbError = false;
  } catch (e) {
    if (token !== lbToken) return;
    if (!lbUsers) lbError = true;
  } finally {
    if (token === lbToken) {
      lbLoading = false;
      if (currentViewName === "leaderboard") renderLeaderboardBody();
    }
  }
}
function lbRankedUsers() {
  const cat = LB_CATEGORIES[lbTab] || LB_CATEGORIES.level;
  return (lbUsers || [])
    .filter(u => !["founder", "staff"].includes(u.role)) // Owner/Staff never ranked
    .map(u => ({ ...u, lbScore: cat.score(u) }))
    .filter(u => u.lbScore > 0)
    .sort((a, b) => (b.lbScore - a.lbScore) ||
      ((Number(b.xp) || 0) - (Number(a.xp) || 0)) ||
      String(a.username).localeCompare(String(b.username)));
}
function renderLeaderboard() {
  document.querySelectorAll("[data-lb-tab]").forEach(t =>
    t.classList.toggle("active", t.dataset.lbTab === lbTab));
  if (!lbUsers && !lbLoading) loadLeaderboard();
  renderLeaderboardBody();
}
function renderLeaderboardBody() {
  const body = $("lb-body");
  const myRank = $("lb-my-rank");
  if (!body || !myRank) return;
  const cat = LB_CATEGORIES[lbTab] || LB_CATEGORIES.level;
  if (!lbUsers) {
    body.innerHTML = lbError
      ? `<p class="empty-note">Could not load the leaderboard.</p>
         <button type="button" class="btn-soft lb-retry" data-lb-retry>↻ Try again</button>`
      : `<p class="empty-note">Loading stars… ⭐</p>`;
    myRank.classList.add("hidden");
    return;
  }
  const ranked = lbRankedUsers();
  const myIndex = ranked.findIndex(u => u.uid === myUid);
  if (!ranked.length) {
    body.innerHTML = `<p class="empty-note">${cat.empty}</p>`;
  } else {
    const medals = ["🥇", "🥈", "🥉"];
    const podiumOrder = [1, 0, 2].filter(i => ranked[i]);
    const podium = `<div class="lb-podium">` + podiumOrder.map(i => {
      const u = ranked[i];
      return `<button type="button" class="lb-pod lb-pod-${i + 1}${u.uid === myUid ? " lb-me" : ""}" data-lb-user="${esc(u.uid)}">
        ${i === 0 ? `<span class="lb-crown">👑</span>` : `<span class="lb-crown lb-crown-empty"></span>`}
        <span class="lb-pod-avatar">${avatarHTML(u, i === 0 ? "big" : "")}</span>
        <span class="lb-pod-name">${medals[i]} ${esc(u.username)}${roleBadge(u.role)}${verifiedBadge(u)}</span>
        <span class="lb-pod-score">${cat.scoreText(u)}</span>
      </button>`;
    }).join("") + `</div>`;
    const rows = ranked.slice(3, 50).map((u, j) => {
      const rank = j + 4;
      return `<button type="button" class="card-row lb-row${u.uid === myUid ? " lb-me" : ""}" data-lb-user="${esc(u.uid)}">
        <span class="lb-rank">${rank}</span>
        ${avatarHTML(u)}
        <span class="card-info">
          <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${verifiedBadge(u)} ${flagOf(u.country)}</span>
          <span class="card-sub">Level ${levelFromXP(u.xp)} · ${presenceLabel(u)}</span>
        </span>
        <span class="lb-score">${cat.scoreText(u)}</span>
      </button>`;
    }).join("");
    body.innerHTML = podium + rows;
  }
  myRank.classList.remove("hidden");
  myRank.innerHTML = isFounder()
    ? `<span>👑 Owner — not ranked in HeyChum Stars</span>`
    : me && me.role === "staff"
    ? `<span>🛡️ Staff — not ranked in HeyChum Stars</span>`
    : myIndex >= 0
    ? `<span>⭐ Your rank <b>#${myIndex + 1}</b> · ${cat.scoreText(ranked[myIndex])}</span><span>Keep going 🔥</span>`
    : `<span>${cat.hint}</span>`;
}
document.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-lb-tab]");
  if (tab) {
    lbTab = tab.dataset.lbTab;
    renderLeaderboard();
    return;
  }
  if (e.target.closest("[data-lb-retry]")) {
    lbError = false;
    loadLeaderboard(true);
    return;
  }
  if (e.target.closest("#lb-refresh-btn")) {
    loadLeaderboard(true);
    return;
  }
  if (e.target.closest("#lb-my-rank")) {
    openOwnProfile();
    return;
  }
  const userBtn = e.target.closest("[data-lb-user]");
  if (userBtn) {
    const uid = userBtn.dataset.lbUser;
    if (uid === myUid) openOwnProfile();
    else openUserModal(uid);
  }
});

/* Profile Posts (v19s), Facebook-style in English:
   "All posts" + Filters, circle avatar + "Share your
   feelings..." composer + photo icon, [Reel] [Live video],
   [Manage posts]. Own profile only for composer/manage. */
const profilePostsState = {};
function profilePostCardHTML(p, manage, author) {
  return `<article class="post-card${p.pinned ? " pinned" : ""}">
    <div class="post-head">${avatarHTML(p)}
      <span class="card-info">
        <span class="card-name">${vipNameHTML(p.username, p)}${roleBadge(p.role)}${verifiedBadge(p)}${vipBadge(p)}${pinnedBadgeHTML(p)}${vipOf(p) ? `<span class="vip-boost-badge">🚀 Star Boost</span>` : ""}</span>
        <span class="card-sub">${fmtDate(p.ts)} · ${fmtTime(p.ts)}${p.sharedFrom ? " · ↗️ shared a post" : ""}</span>
      </span>
      ${manage ? `<button type="button" class="post-delete-btn" data-delete-post="${esc(p.id)}" title="Delete post">🗑️ Delete</button>` : ""}
    </div>
    ${postBodyHTML(p)}
    ${postActionsHTML(p)}
  </article>`;
}
function renderProfilePosts(prefix) {
  const st = profilePostsState[prefix];
  const el = $(prefix + "-tab-posts");
  if (!st || !el) return;
  const isOwn = st.uid === myUid;
  // Same visibility as Feed (v20t): normal posts only for the
  // author, friends and followers; pinned posts show to all.
  const visiblePosts = st.posts.filter(p =>
    postVisibleTo(p, st.author, viewerForPosts(), null, st.authors));
  const shown = visiblePosts.filter(p =>
    st.filter === "photos" ? !!validPhoto(p.photo)
    : st.filter === "text" ? !validPhoto(p.photo) : true);
  el.innerHTML = `
    <div class="fb-posts-head">
      <span class="fb-posts-title">All posts</span>
      <button type="button" class="fb-filters-btn" data-fb-filters>Filters</button>
    </div>
    <div class="fb-filter-row ${st.filtersOpen ? "" : "hidden"}">
      ${[["all", "All"], ["photos", "🖼️ Photos"], ["text", "✍️ Text"]].map(([k, label]) =>
        `<button type="button" class="fb-filter-chip ${st.filter === k ? "active" : ""}" data-fb-filter="${k}">${label}</button>`).join("")}
    </div>
    ${isOwn ? `
    <div class="fb-composer">
      <div class="fb-composer-row">
        ${avatarHTML(me)}
        <input type="text" class="fb-composer-input" maxlength="500"
          placeholder="Share your feelings..." aria-label="Share your feelings">
        <button type="button" class="fb-photo-btn" data-fb-photo title="Add photo" aria-label="Add photo">🖼️</button>
        <input type="file" accept="image/*" class="hidden" data-fb-photo-input aria-label="Choose post photo">
      </div>
      ${st.photoData ? `<div class="fb-photo-preview">
        <img src="${st.photoData}" alt="Selected photo">
        <button type="button" data-fb-photo-remove aria-label="Remove photo">✕</button></div>` : ""}
      <div class="fb-composer-actions">
        <button type="button" class="fb-action-btn" data-fb-reel>🎬 Reel</button>
        <button type="button" class="fb-action-btn" data-fb-live>📹 Live video</button>
        <button type="button" class="fb-post-btn" data-fb-post>Post</button>
      </div>
    </div>
    <button type="button" class="fb-manage-btn" data-fb-manage>💬 Manage posts${st.manage ? " ✓" : ""}</button>` : ""}
    <div class="fb-posts-list">${shown.length
      ? shown.map(p => profilePostCardHTML(p, isOwn && st.manage, st.author)).join("")
      : `<p class="empty-note">${st.posts.length && !visiblePosts.length
          ? "👥 Posts here are for friends & followers only"
          : st.filter === "all"
          ? "No posts yet 📰" : "No " + st.filter + " posts yet 📰"}</p>`}</div>`;
  const input = el.querySelector(".fb-composer-input");
  if (input && st.draft) input.value = st.draft;
  if (input) input.addEventListener("input", () => { st.draft = input.value; });
  el.querySelector("[data-fb-filters]").addEventListener("click", () => {
    st.filtersOpen = !st.filtersOpen; renderProfilePosts(prefix);
  });
  el.querySelectorAll("[data-fb-filter]").forEach(btn =>
    btn.addEventListener("click", () => {
      st.filter = btn.dataset.fbFilter; renderProfilePosts(prefix);
    }));
  bindPostActions(el, () => loadProfileSections(prefix, st.uid));
  el.querySelectorAll("[data-delete-post]").forEach(btn =>
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this post?")) return;
      try {
        await db.ref("posts/" + btn.dataset.deletePost).remove();
        toast("Post deleted ✓");
        loadProfileSections(prefix, st.uid);
      } catch (e) { toast("Could not delete post."); }
    }));
  if (!isOwn) return;
  el.querySelector("[data-fb-reel]").addEventListener("click", () =>
    toast("🎬 Reel coming soon!"));
  el.querySelector("[data-fb-live]").addEventListener("click", () =>
    toast("📹 Live video coming soon!"));
  el.querySelector("[data-fb-manage]").addEventListener("click", () => {
    st.manage = !st.manage; renderProfilePosts(prefix);
    if (st.manage) toast("Manage posts: tap 🗑️ Delete on a post");
  });
  const fileInput = el.querySelector("[data-fb-photo-input]");
  el.querySelector("[data-fb-photo]").addEventListener("click", () =>
    fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type || ""))
      return toast("Please choose an image 📷");
    toast("Adding photo… 📷");
    try {
      st.photoData = await compressProfilePhoto(file, "post");
      renderProfilePosts(prefix);
    } catch (e) { toast("Could not add photo. Try another image."); }
  });
  const removeBtn = el.querySelector("[data-fb-photo-remove]");
  if (removeBtn) removeBtn.addEventListener("click", () => {
    st.photoData = ""; renderProfilePosts(prefix);
  });
  el.querySelector("[data-fb-post]").addEventListener("click", async () => {
    if (!ensureNotBanned()) return;
    const text = (input.value || "").trim();
    if (!text && !st.photoData)
      return toast("Write something or add a photo first ✍️");
    try {
      await db.ref("posts").push({
        uid: myUid, username: me.username, avatar: me.avatar,
        color: me.color, level: levelFromXP(me.xp),
        role: me.role || "", emailVerified: !!me.emailVerified,
        equippedFrame: me.equippedFrame || "", ...vipSnapshot(me),
        vipBoost: !!vipOf(me),
        text, photo: st.photoData || "", ts: now(),
        likes: {}, comments: {}
      });
      st.draft = ""; st.photoData = "";
      addXP(10);
      toast(postAuthorPublic(me, { uid: myUid })
        ? "Posted! 📰 Everyone can see it"
        : "Posted! 📰 Friends & followers can see it");
      loadProfileSections(prefix, st.uid);
    } catch (e) { toast("Could not post. Try again."); }
  });
}
async function loadProfileSections(prefix, uid) {
  const token = ++profileLoadToken;
  const postsEl = $(prefix + "-tab-posts");
  if (postsEl && !profilePostsState[prefix])
    postsEl.innerHTML = `<p class="empty-note">Loading posts…</p>`;
  try {
    const snap = await db.ref("users/" + uid + "/giftLog")
      .orderByChild("ts").limitToLast(20).once("value");
    if (token !== profileLoadToken) return;
    const gifts = [];
    snap.forEach(c => gifts.push(c.val()));
    gifts.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    renderGiftWall(prefix, gifts);
  } catch (e) { /* gift wall stays as-is */ }
  try {
    const snap = await db.ref("posts").orderByChild("uid")
      .equalTo(uid).limitToLast(50).once("value");
    if (token !== profileLoadToken || !postsEl) return;
    const posts = [];
    snap.forEach(c => posts.push({ id: c.key, ...c.val() }));
    // Author's current role/VIP decides visibility (v20t).
    const authors = await fetchPostAuthors(
      posts.length ? posts : [{ uid }]);
    if (token !== profileLoadToken || !postsEl) return;
    const prev = profilePostsState[prefix] || {};
    profilePostsState[prefix] = {
      uid, posts: sortFeedPosts(posts), author: authors[uid] || null,
      authors,
      filter: prev.uid === uid ? prev.filter || "all" : "all",
      filtersOpen: !!prev.filtersOpen, manage: !!prev.manage,
      draft: prev.uid === uid ? prev.draft || "" : "",
      photoData: prev.uid === uid ? prev.photoData || "" : ""
    };
    renderProfilePosts(prefix);
  } catch (e) {
    if (token === profileLoadToken && postsEl)
      postsEl.innerHTML = `<p class="empty-note">Could not load posts.</p>`;
  }
}
function renderGiftWall(prefix, gifts) {
  const wall = $(prefix + "-wall");
  if (!wall) return;
  if (!gifts.length) { wall.innerHTML = ""; return; }
  const byEmoji = {};
  gifts.forEach(g => {
    const e = g.emoji || "🎁";
    byEmoji[e] = byEmoji[e] || { count: 0, value: 0 };
    byEmoji[e].count++;
    byEmoji[e].value += Number(g.price) || 0;
  });
  const top = Object.entries(byEmoji)
    .sort((a, b) => b[1].value - a[1].value).slice(0, 8);
  const total = gifts.reduce((sum, g) => sum + (Number(g.price) || 0), 0);
  wall.innerHTML = `<div class="gift-wall">
    <div class="gift-wall-head"><b>🎁 Gift wall</b>
      <span>Received 🪙 ${fmtCredits(total)} in gifts</span></div>
    <div class="gift-wall-row">${top.map(([emoji, v]) =>
      `<span class="gift-wall-item" title="🪙 ${fmtCredits(v.value)}">${esc(emoji)}${v.count > 1 ? `<small>×${v.count}</small>` : ""}</span>`).join("")}</div>
  </div>`;
}
/* Compress a picked photo in the browser: cover cropped 16:9
   max 1000px wide, avatar square max 400px, JPEG ~0.72,
   shrinking quality/size until under ~180KB. Stored as a data
   URL in the user profile (no Firebase Storage). */
async function compressProfilePhoto(file, kind) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const ratio = kind === "cover" ? 16 / 9 : kind === "post" ? 4 / 3 : 1;
    let cropW = img.naturalWidth, cropH = img.naturalWidth / ratio;
    if (cropH > img.naturalHeight) {
      cropH = img.naturalHeight; cropW = img.naturalHeight * ratio;
    }
    const sx = (img.naturalWidth - cropW) / 2;
    const sy = (img.naturalHeight - cropH) / 2;
    let outW = Math.min(kind === "avatar" ? 400 : 1000, Math.round(cropW));
    for (let attempt = 0; attempt < 8; attempt++) {
      const outH = Math.round(outW / ratio);
      const canvas = document.createElement("canvas");
      canvas.width = outW; canvas.height = outH;
      canvas.getContext("2d").drawImage(img, sx, sy, cropW, cropH, 0, 0, outW, outH);
      for (const q of [0.72, 0.6, 0.5, 0.4]) {
        const data = canvas.toDataURL("image/jpeg", q);
        if (data.length < 245000) return data; // ~180KB binary
      }
      outW = Math.round(outW * 0.8);
    }
    return canvas.toDataURL("image/jpeg", 0.4);
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function handleProfilePhoto(kind, file) {
  if (!file || !me) return;
  if (!/^image\//.test(file.type || "")) {
    toast("Please choose an image 📷");
    return;
  }
  toast("Uploading photo… 📷");
  try {
    const data = await compressProfilePhoto(file, kind);
    const field = kind === "cover" ? "coverPhoto" : "avatarPhoto";
    await db.ref("users/" + myUid).update({ [field]: data });
    me[field] = data;
    allUsers[myUid] = allUsers[myUid] || {}; allUsers[myUid][field] = data;
    toast(kind === "cover" ? "Cover photo updated ✓" : "Profile photo updated ✓");
    renderProfile();
    renderMenuUser();
  } catch (e) {
    toast("Could not upload photo. Try another image.");
  }
}
async function removeProfilePhoto(kind) {
  const field = kind === "cover" ? "coverPhoto" : "avatarPhoto";
  try {
    await db.ref("users/" + myUid).update({ [field]: null });
    me[field] = null;
    allUsers[myUid] = allUsers[myUid] || {}; allUsers[myUid][field] = null;
    toast("Photo removed ✓");
    renderProfile();
    renderMenuUser();
  } catch (e) {
    toast("Could not remove photo.");
  }
}
function bindProfileTabs(attr, prefix) {
  document.querySelectorAll("[" + attr + "]").forEach(btn =>
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute(attr);
      document.querySelectorAll("[" + attr + "]").forEach(b =>
        b.classList.toggle("active", b === btn));
      ["about", "posts"].forEach(t =>
        $(prefix + "-tab-" + t).classList.toggle("hidden", t !== tab));
    }));
}
function renderProfile() {
  if (!me) return;
  pickedAvatar = me.avatar; pickedColor = me.color;
  $("profile-hero").innerHTML = profileHeroHTML(me, true);
  $("profile-stats").innerHTML = profileStatsHTML(me, true);
  $("my-tab-about").innerHTML = profileAboutHTML(me, true);
  renderHouseFeesTotal();
  $("profile-status").value = me.status || "";
  $("profile-bio").value = me.bio || "";
  if ($("profile-locked-username"))
    $("profile-locked-username").textContent = "@" + (me.username || "—");
  if ($("profile-locked-country"))
    $("profile-locked-country").textContent =
      flagOf(me.country) + " " + (me.country || "—");
  if ($("profile-locked-email"))
    $("profile-locked-email").textContent = me.email || "—";
  $("avatar-picker").innerHTML = AVATARS.map(a =>
    `<button data-avatar="${a}" class="${a === pickedAvatar ? "selected" : ""}">${a}</button>`).join("");
  $("color-picker").innerHTML = COLORS.map(c =>
    `<button data-color="${c}" class="swatch ${c === pickedColor ? "selected" : ""}" style="background:${c}">●</button>`).join("");
  document.querySelectorAll("[data-avatar]").forEach(el =>
    el.addEventListener("click", () => {
      pickedAvatar = el.dataset.avatar;
      document.querySelectorAll("[data-avatar]").forEach(b =>
        b.classList.toggle("selected", b.dataset.avatar === pickedAvatar));
    }));
  document.querySelectorAll("[data-color]").forEach(el =>
    el.addEventListener("click", () => {
      pickedColor = el.dataset.color;
      document.querySelectorAll("[data-color]").forEach(b =>
        b.classList.toggle("selected", b.dataset.color === pickedColor));
    }));
  document.querySelectorAll("[data-photo]").forEach(btn =>
    btn.addEventListener("click", () =>
      $(btn.dataset.photo + "-photo-input").click()));
  $("cover-remove-btn").classList.toggle("hidden", !validPhoto(me.coverPhoto));
  $("avatar-remove-btn").classList.toggle("hidden", !validPhoto(me.avatarPhoto));
  renderYouMayKnow();
  loadProfileSections("my", myUid);
}

// Founder only: total house fees earned (full houseFees ledger).
// Shown ONLY on the Owner's own profile, never to other users.
async function renderHouseFeesTotal() {
  const el = $("profile-house-fees");
  if (!el) return;
  if (!me || me.role !== "founder") {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.classList.remove("hidden");
  el.textContent = "🏦 House fees earned: …";
  try {
    const snap = await db.ref("houseFees").once("value");
    let total = 0;
    snap.forEach(child => { total += (child.val() && child.val().fee) || 0; });
    if (me && me.role === "founder")
      el.textContent = "🏦 House fees earned: 🪙 " + fmtCredits(total);
  } catch (e) {
    el.textContent = "🏦 House fees earned: —";
  }
}

async function saveProfile() {
  const patch = {
    avatar: pickedAvatar || me.avatar,
    color: pickedColor || me.color,
    status: $("profile-status").value.trim().slice(0, 60),
    bio: $("profile-bio").value.trim()
  };
  await db.ref("users/" + myUid).update(patch);
  Object.assign(me, patch); // hero updates now, listener confirms
  toast("Profile saved ✓");
  $("profile-edit-box").classList.add("hidden");
  renderProfile();
  renderMenuUser();
}

/* ---------------- Coins wallet page ----------------
   Full in-app page (view-coin-history): total balance, Buy /
   Transfer, Daily Spin row, spending totals, history with
   All/In/Out/week/30d chips + category selector. Entry points:
   menu coin card, profile Coins button, merchant Coins tab,
   notification tap. Back/✕ returns to the view came from. */
async function openCoinHistory(returnViewOverride) {
  if (returnViewOverride && VIEWS.includes(returnViewOverride) &&
      returnViewOverride !== "coin-history" &&
      returnViewOverride !== "room" && returnViewOverride !== "pm") {
    coinHistoryReturnView = returnViewOverride; // refresh restore
  } else if (currentViewName !== "coin-history") {
    coinHistoryReturnView =
      currentViewName === "room" ? "chatrooms"
      : currentViewName === "pm" ? "friends"
      : VIEWS.includes(currentViewName) ? currentViewName : "feed";
  }
  coinHistoryFilter = "all";
  coinHistoryCategory = "all";
  const catEl = $("history-category");
  if (catEl) catEl.value = "all";
  coinHistoryLoadError = "";
  document.querySelectorAll("[data-history-filter]").forEach(chip =>
    chip.classList.toggle("active", chip.dataset.historyFilter === "all"));
  renderCoinsSummary();
  const errEl = $("coin-history-error");
  if (errEl) { errEl.textContent = ""; errEl.classList.add("hidden"); }
  $("history-list").innerHTML = `<p class="empty-note">Loading…</p>`;
  showView("coin-history");
  window.scrollTo(0, 0);
  try {
    const snap = await db.ref("users/" + myUid + "/coinHistory")
      .orderByChild("ts").limitToLast(500).once("value");
    coinHistoryEntries = [];
    snap.forEach(child => {
      const v = child.val();
      if (v && typeof v === "object") coinHistoryEntries.push(v);
    });
    coinHistoryEntries.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (e) {
    coinHistoryEntries = [];
    coinHistoryLoadError =
      "⚠️ Could not load coin history. Check your connection and try again." +
      (e && e.message ? " (" + e.message + ")" : "");
  }
  renderCoinHistory();
}
function closeCoinHistory() {
  if (currentViewName !== "coin-history") return;
  const back = VIEWS.includes(coinHistoryReturnView) &&
      coinHistoryReturnView !== "coin-history"
    ? coinHistoryReturnView : "feed";
  showView(back);
}
function renderCoinsSummary() {
  const balEl = $("coin-history-balance");
  if (balEl) balEl.textContent = fmtCredits(me && me.credits);
  const spinSub = $("coins-spin-sub");
  if (spinSub && me)
    spinSub.textContent = me.lastSpin === todayStr()
      ? (me.lastSpinPrize
          ? "Won +🪙 " + fmtCredits(me.lastSpinPrize) + " today"
          : "Used today ✓ — back tomorrow")
      : "Spin free — win 10,000–100,000";
  // Spending = gifts sent + game bets (negative entries only).
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const dayStart = startOfDay.getTime();
  const weekStart = dayStart - ((startOfDay.getDay() + 6) % 7) * 86400000;
  const monthStart = new Date(startOfDay.getFullYear(),
    startOfDay.getMonth(), 1).getTime();
  let today = 0, week = 0, month = 0;
  coinHistoryEntries.forEach(e => {
    const amt = Number(e.amount) || 0;
    if (amt >= 0) return;
    if (!["gift_sent", "game_solo", "game_bot"].includes(e.type)) return;
    const ts = Number(e.ts) || 0;
    if (ts >= dayStart) today += -amt;
    if (ts >= weekStart) week += -amt;
    if (ts >= monthStart) month += -amt;
  });
  const setSpend = (id, v) => { const el = $(id); if (el) el.textContent = fmtCredits(v); };
  setSpend("coins-spend-today", today);
  setSpend("coins-spend-week", week);
  setSpend("coins-spend-month", month);
}
function renderCoinHistory() {
  renderCoinsSummary();
  const errEl = $("coin-history-error");
  if (errEl) {
    errEl.textContent = coinHistoryLoadError || "";
    errEl.classList.toggle("hidden", !coinHistoryLoadError);
  }
  if (coinHistoryLoadError) {
    $("history-list").innerHTML =
      `<p class="empty-note">${esc(coinHistoryLoadError)}</p>` +
      `<button type="button" id="coin-history-retry-btn" class="history-retry-btn">🔁 Try again</button>`;
    const retry = $("coin-history-retry-btn");
    if (retry) retry.addEventListener("click", openCoinHistory);
    return;
  }
  const entries = coinHistoryEntries
    .filter(e => coinHistoryMatches(e, coinHistoryFilter,
      coinHistoryCategory))
    .slice(0, 100);
  $("history-list").innerHTML = entries.length ? entries.map(e => {
    const amount = Number(e.amount) || 0;
    const cls = amount > 0 ? "pos" : amount < 0 ? "neg" : "zero";
    const sign = amount > 0 ? "+" : "";
    return `<div class="history-row">
      <span class="history-icon">${COIN_HISTORY_ICONS[e.type] || "🪙"}</span>
      <span class="history-info">
        <span class="history-label">${esc(e.label || "Coin change")}${e.unlimited ? " (unlimited ∞)" : ""}</span>
        <span class="history-date">${e.ts ? fmtDate(e.ts) + " · " + fmtTime(e.ts) : ""}</span>
      </span>
      <span class="history-amount ${cls}">${sign}${fmtCredits(amount)}${e.unlimited ? " ∞" : ""}
        ${e.balanceAfter != null
          ? `<span class="history-balance">balance 🪙 ${fmtCredits(e.balanceAfter)}</span>` : ""}
      </span>
    </div>`;
  }).join("")
    : `<p class="empty-note">No coin history here yet for this filter. Play a game, invite friends or spin to get started! 🪙</p>`;
}

/* ---------------- Buy Coins + Store pages ----------------
   Buy: coin packages for Apple App Store / Google Play in the
   HeyChum app (store in-app purchase is not available on the
   web yet, so the store buttons are "coming soon"). Coin
   amounts only — prices are set in the store, never invented
   here. Merchants still sell coins in chat (see Peoples).
   Store: gifts / premium / frames tabs. Back
   returns to walletReturnView (menu or Coins page). */
const COIN_PACKAGES = [10000, 50000, 100000, 500000, 1000000];
function openBuyCoins(keepReturn) {
  if (!keepReturn && !["buy-coins", "store"].includes(currentViewName))
    walletReturnView = currentViewName;
  showView("buy-coins");
  window.scrollTo(0, 0);
  renderBuyCoins();
}
function renderBuyCoins() {
  const bal = $("buy-coins-balance");
  if (bal) bal.textContent = myCreditsLabel();
  const list = $("buy-coins-packages");
  if (!list) return;
  list.innerHTML = COIN_PACKAGES.map(amount => `
    <div class="coin-package-card">
      <div class="coin-package-head">
        <span class="coin-package-icon">🪙</span>
        <span class="card-info">
          <span class="card-name">${fmtCredits(amount)} coins</span>
          <span class="card-sub">Price set in store</span>
        </span>
      </div>
      <div class="coin-package-stores">
        <button type="button" class="coin-store-btn" disabled
          aria-disabled="true"
          title="Coming soon in HeyChum app">🍎 App Store</button>
        <button type="button" class="coin-store-btn" disabled
          aria-disabled="true"
          title="Coming soon in HeyChum app">▶ Google Play</button>
      </div>
      <p class="coin-package-soon">Coming soon in HeyChum app</p>
    </div>`).join("");
}
function openStore(keepReturn) {
  if (!keepReturn && !["buy-coins", "store"].includes(currentViewName))
    walletReturnView = currentViewName;
  showView("store");
  window.scrollTo(0, 0);
}
function storeRemoveBtnHTML(kind, id) {
  if (!canManageStore()) return "";
  return `<button type="button" class="store-remove-btn" data-store-remove="${kind}:${esc(id)}">🗑 Remove</button>`;
}
/* Gifts: search + All/Premium/Popular/Special chips + price
   sort, 4-column grid. Popular ranks by real sent count
   (giftStats); before any sends it shows flagged trending. */
function filteredStoreGifts() {
  let gifts = storeGifts();
  const q = storeGiftSearch.trim().toLowerCase();
  if (q) gifts = gifts.filter(g =>
    g.name.toLowerCase().includes(q) ||
    String(g.label || "").toLowerCase().includes(q));
  if (storeGiftFilter === "premium")
    gifts = gifts.filter(g => g.premium);
  else if (storeGiftFilter === "special")
    gifts = gifts.filter(g => g.special);
  else if (storeGiftFilter === "popular") {
    const sent = gifts.filter(g => giftSentCount(g) > 0)
      .sort((a, b) => giftSentCount(b) - giftSentCount(a));
    gifts = sent.length ? sent : gifts.filter(g => g.popular);
  }
  if (storeGiftSort === "low")
    gifts = [...gifts].sort((a, b) => a.price - b.price);
  else if (storeGiftSort === "high")
    gifts = [...gifts].sort((a, b) => b.price - a.price);
  return gifts;
}
function storeGiftCardHTML(g) {
  const sent = giftSentCount(g);
  return `<div class="store-gift-card${g.premium ? " premium" : ""}">
      ${g.premium ? `<span class="store-diamond-badge" title="Premium">💎</span>` : ""}
      <button type="button" class="store-gift-tap" data-store-send="${esc(g.id)}"
        aria-label="Send ${esc(g.name)}">
        <span class="store-gift-tile">
          <span class="store-card-emoji${g.premium ? " premium-anim anim-" + esc(g.anim || "bounce") : ""}">${esc(g.emoji)}</span>
          ${g.label ? `<span class="store-gift-label">${esc(g.label)}</span>` : ""}
        </span>
        <span class="store-card-name">${esc(g.name)}</span>
        <span class="store-price-pill">🪙 ${fmtShortCredits(g.price)}</span>
        ${storeGiftFilter === "popular" && sent
          ? `<span class="store-sent-count">🔥 ${fmtCredits(sent)} sent</span>` : ""}
      </button>
      ${storeRemoveBtnHTML("gift", g.id)}
    </div>`;
}
function storeFrameCardHTML(f) {
  const own = frameOwnership(f, me);
  if (f.vipTier && !own) {
    const tier = VIP_TIERS[f.vipTier];
    return `<div class="store-card frame-card vip-store-card">
      <div class="store-frame-stage"><span class="store-season-badge">⭐ VIP</span>
        <div class="store-frame-preview" style="--frame-gradient:${frameGradientCSS(f)}">${avatarHTML({ ...(me || {}), uid: myUid, online: undefined, equippedFrame: f.id, vip: { tier: f.vipTier, expiresAt: now() + 86400000 } }, "big")}</div></div>
      <div class="store-card-name">${esc(f.name)}</div>
      <div class="store-card-sub">${tier.icon} Star ${tier.label} VIP · while active</div>
      <button type="button" class="store-send-btn vip-get-btn" data-vip-open>⭐ Get Star VIP</button>
    </div>`;
  }
  const equipped = !!(me && me.equippedFrame === f.id && own && !own.expired);
  const saleOpen = frameSaleOpen(f);
  let btn, priceLine;
  if (own && own.expired) {
    priceLine = "Expired";
    btn = saleOpen
      ? `<button type="button" class="store-send-btn" data-frame-buy="${esc(f.id)}">🪙 ${fmtShortCredits(f.price)} · Buy again</button>`
      : `<button type="button" class="store-send-btn" disabled>Season ended</button>`;
  } else if (equipped) {
    priceLine = f.vipTier ? "⭐ VIP · until " + fmtDate(own.expiresAt)
      : own.forever ? "Owned · Forever"
      : "Owned · until " + fmtDate(own.expiresAt);
    btn = `<button type="button" class="store-send-btn equipped" data-frame-equip="${esc(f.id)}">✓ Wearing · Take off</button>`;
  } else if (own) {
    priceLine = f.vipTier ? "⭐ VIP · until " + fmtDate(own.expiresAt)
      : own.forever ? "Owned · Forever"
      : "Owned · until " + fmtDate(own.expiresAt);
    btn = `<button type="button" class="store-send-btn" data-frame-equip="${esc(f.id)}">Equip</button>`;
  } else if (!saleOpen) {
    priceLine = "🪙 " + fmtShortCredits(f.price) + " · " + (f.days || 30) + " days";
    btn = `<button type="button" class="store-send-btn" disabled>Season ended</button>`;
  } else {
    priceLine = "🪙 " + fmtShortCredits(f.price) + " · " +
      (f.seasonal ? (f.days || 30) + " days" : "Forever");
    btn = `<button type="button" class="store-send-btn" data-frame-buy="${esc(f.id)}">🪙 ${fmtShortCredits(f.price)}</button>`;
  }
  return `<div class="store-card frame-card">
      <div class="store-frame-stage">
        ${f.seasonal ? `<span class="store-season-badge">Until Dec 31</span>` : ""}
        <div class="store-frame-preview" style="--frame-gradient:${frameGradientCSS(f)}">${avatarHTML({ ...(me || {}), uid: myUid, online: undefined, equippedFrame: f.id, ownedFrames: { [f.id]: true } }, "big")}</div>
      </div>
      <div class="store-card-name">${esc(f.name)}</div>
      <div class="store-card-sub">${esc(priceLine)}</div>
      ${btn}
      ${f.vipTier ? "" : storeRemoveBtnHTML("frame", f.id)}
    </div>`;
}
function storeBubbleCardHTML(b) {
  const owned = bubbleOwned(b, me);
  if (b.vipTier && !owned) {
    const tier = VIP_TIERS[b.vipTier];
    return `<div class="store-bubble-card vip-store-card">
      <div class="store-bubble-stage">${entryBubbleHTML((me && me.username) || "you", levelFromXP(me && me.xp), b)}</div>
      <div class="store-card-name">${esc(b.name)}</div>
      <div class="store-card-sub">${tier.icon} Star ${tier.label} VIP · while active</div>
      <button type="button" class="store-send-btn vip-get-btn" data-vip-open>⭐ Get Star VIP</button>
    </div>`;
  }
  const equipped = !!(me && me.equippedBubble === b.id);
  const btn = equipped
    ? `<button type="button" class="store-send-btn equipped" data-bubble-equip="${esc(b.id)}">✓ Wearing · Take off</button>`
    : owned
      ? `<button type="button" class="store-send-btn" data-bubble-equip="${esc(b.id)}">Equip</button>`
      : `<button type="button" class="store-send-btn" data-bubble-buy="${esc(b.id)}">🪙 ${fmtShortCredits(b.price)}</button>`;
  return `<div class="store-bubble-card">
      <div class="store-bubble-stage">${entryBubbleHTML((me && me.username) || "you",
        levelFromXP(me && me.xp), b)}</div>
      <div class="store-card-name">${esc(b.name)}</div>
      <div class="store-card-sub">${b.vipTier && owned ? "⭐ VIP · while active"
        : owned ? "Owned · Forever"
        : "🪙 " + fmtShortCredits(b.price) + " · Forever"}</div>
      ${btn}
      ${b.vipTier ? "" : storeRemoveBtnHTML("bubble", b.id)}
    </div>`;
}
function storeEmojiPackCardHTML(pack) {
  const owned = !!(me && me.ownedEmojiPacks && me.ownedEmojiPacks[pack.id]);
  return `<div class="store-emoji-card">
      <div class="store-emoji-head"><span class="store-emoji-icon">${esc(pack.icon)}</span>
        <span><b>${esc(pack.name)}</b>
        <small>${owned ? "✓ Unlocked · in your emoji picker"
          : "🪙 " + fmtShortCredits(pack.price) + " · Forever"}</small></span></div>
      <div class="store-emoji-preview">${pack.emojis.map(e =>
        `<span>${esc(e)}</span>`).join("")}</div>
      ${owned
        ? `<button type="button" class="store-send-btn equipped" disabled>✓ Unlocked</button>`
        : `<button type="button" class="store-send-btn" data-pack-buy="${esc(pack.id)}">🪙 ${fmtShortCredits(pack.price)} · Unlock</button>`}
      ${storeRemoveBtnHTML("emojiPack", pack.id)}
    </div>`;
}
function renderStore() {
  const bal = $("store-balance");
  if (bal) bal.textContent = myCreditsLabel();
  if (!["gifts", "frames", "bubbles", "emoji"].includes(storeTab))
    storeTab = "gifts";
  document.querySelectorAll("[data-store-tab]").forEach(t =>
    t.classList.toggle("active", t.dataset.storeTab === storeTab));
  ["gifts", "frames", "bubbles", "emoji"].forEach(tab =>
    $("store-panel-" + tab).classList.toggle("hidden", tab !== storeTab));
  // Gifts
  document.querySelectorAll("[data-gift-filter]").forEach(c =>
    c.classList.toggle("active", c.dataset.giftFilter === storeGiftFilter));
  const sortBtn = $("store-gift-sort-btn");
  if (sortBtn) sortBtn.textContent = storeGiftSort === "low"
    ? "↕ Price ↑" : storeGiftSort === "high" ? "↕ Price ↓" : "↕ Sort";
  const searchEl = $("store-gift-search");
  if (searchEl && searchEl.value !== storeGiftSearch)
    searchEl.value = storeGiftSearch;
  const gifts = filteredStoreGifts();
  $("store-gift-list").innerHTML = gifts.map(storeGiftCardHTML).join("") ||
    `<p class="empty-note store-empty">No gifts match. Try another search 🎁</p>`;
  // Frames: wearing now / always / seasonal / mine
  const frames = storeFrames();
  const always = frames.filter(f => !f.seasonal);
  const seasonal = frames.filter(f => f.seasonal);
  const mine = frames.filter(f => frameOwnership(f, me));
  const wearing = me && me.equippedFrame ? frameById(me.equippedFrame) : null;
  const wearingOwn = wearing ? frameOwnership(wearing, me) : null;
  $("store-wearing-now").innerHTML = `<div class="store-wearing-card">
      ${avatarHTML({ ...(me || {}), uid: myUid, online: undefined }, "big")}
      <span class="store-wearing-text"><small>WEARING NOW</small>
      <b>${wearing && wearingOwn && !wearingOwn.expired
        ? esc(wearing.name) : "No frame"}</b>
      <span>Pick one below. It shows around your picture everywhere on HeyChum.</span></span>
      ${wearing && wearingOwn && !wearingOwn.expired
        ? `<button type="button" class="btn-soft" data-frame-equip="${esc(wearing.id)}">Take off</button>` : ""}
    </div>`;
  $("store-frames-count").textContent = always.length;
  $("store-frame-list").innerHTML = always.map(storeFrameCardHTML).join("") ||
    `<p class="empty-note">No frames right now.</p>`;
  $("store-seasonal-list").innerHTML = seasonal.map(storeFrameCardHTML).join("") ||
    `<p class="empty-note">No seasonal frames right now.</p>`;
  $("store-mine-count").textContent = mine.length;
  $("store-mine-list").innerHTML = mine.map(storeFrameCardHTML).join("") ||
    `<p class="empty-note">You own no frames yet 🖼️</p>`;
  // Bubbles
  const bubbles = storeBubbles();
  const wearingBubbleRaw = me && me.equippedBubble
    ? bubbleById(me.equippedBubble) : null;
  const wearingBubble = wearingBubbleRaw &&
      bubbleOwned(wearingBubbleRaw, me) ? wearingBubbleRaw : null;
  $("store-bubble-wearing").innerHTML = `<div class="store-wearing-card bubble">
      <span class="store-wearing-text"><small>ENTERING ROOMS AS</small>
      ${wearingBubble
        ? entryBubbleHTML((me && me.username) || "you",
            levelFromXP(me && me.xp), wearingBubble)
        : `<b>No bubble</b><span>Pick one below for your room entry.</span>`}</span>
      ${wearingBubble
        ? `<button type="button" class="btn-soft" data-bubble-equip="${esc(wearingBubble.id)}">Take off</button>` : ""}
    </div>
    <h3 class="store-section-title">Bubbles <span class="store-count">${bubbles.length}</span></h3>`;
  $("store-bubble-list").innerHTML = bubbles.map(storeBubbleCardHTML).join("") ||
    `<p class="empty-note">No bubbles right now.</p>`;
  // Emoji packs
  $("store-emoji-list").innerHTML =
    storeEmojiPacks().map(storeEmojiPackCardHTML).join("") ||
    `<p class="empty-note">No emoji packs right now.</p>`;
  $("store-manage").classList.toggle("hidden", !canManageStore());
  document.querySelectorAll("[data-store-send]").forEach(el =>
    el.addEventListener("click", () => {
      const gift = giftById(el.dataset.storeSend);
      if (gift) openGiftPicker(null, { gift });
    }));
  document.querySelectorAll("[data-frame-buy]").forEach(el =>
    el.addEventListener("click", () => buyFrame(el.dataset.frameBuy)));
  document.querySelectorAll("[data-frame-equip]").forEach(el =>
    el.addEventListener("click", () => toggleEquipFrame(el.dataset.frameEquip)));
  document.querySelectorAll("[data-bubble-buy]").forEach(el =>
    el.addEventListener("click", () => buyBubble(el.dataset.bubbleBuy)));
  document.querySelectorAll("[data-bubble-equip]").forEach(el =>
    el.addEventListener("click", () => toggleEquipBubble(el.dataset.bubbleEquip)));
  document.querySelectorAll("[data-pack-buy]").forEach(el =>
    el.addEventListener("click", () => buyEmojiPack(el.dataset.packBuy)));
  document.querySelectorAll("[data-store-remove]").forEach(el =>
    el.addEventListener("click", () => removeStoreItem(el)));
  document.querySelectorAll("[data-vip-open]").forEach(el =>
    el.addEventListener("click", () => openVip("store")));
}
/* Frame equip must show at once on profile/feed/menu, not only
   Store (user reported "frames is not changed" in v19z8). */
function refreshFrameViews() {
  try {
    if (currentViewName === "profile") renderProfile();
    if (currentViewName === "user-profile" &&
        typeof renderUserProfile === "function") renderUserProfile();
    if (currentViewName === "feed") renderFeed();
    if (currentViewName === "menu") renderMenuUser();
  } catch (e) { /* view re-renders on next open anyway */ }
}
async function applyStoreBurn(price, label) {
  const split = coinControlStoreSplit(price, coinControl);
  if (split.owner <= 0) return split;
  try {
    const founderUid = await resolveFounderUid();
    if (!founderUid) return split;
    const credited = await adjustUserCredits(founderUid, split.owner, false);
    recordCoinHistory(founderUid, split.owner, "store_income",
      "🏪 Store income (" + (100 - coinControl.storeBurnPercent) +
      "% kept, " + coinControl.storeBurnPercent + "% burned): " + label,
      { balanceAfter: credited.after });
    if (founderUid === myUid && me) {
      me.credits = credited.after; renderMe();
    }
  } catch (e) { /* purchase already stands */ }
  return split;
}
async function buyFrame(frameId) {
  const frame = frameById(frameId);
  if (!frame || !me) return;
  if (frame.vipTier && !frameOwnership(frame, me))
    return openVip("store");
  const own = frameOwnership(frame, me);
  if (own && !own.expired) return toggleEquipFrame(frameId);
  if (!frameSaleOpen(frame))
    return toast("🎄 " + frame.name + " season ended. Come back next season!");
  if ((me.credits || 0) < frame.price)
    return toast("Not enough coins for " + frame.name + " 🪙");
  await changeCredits(-frame.price, "frame_buy",
    "🖼️ Frame: " + frame.name);
  await applyStoreBurn(frame.price, "Frame: " + frame.name);
  const record = frame.seasonal
    ? { boughtAt: now(), expiresAt: now() + (frame.days || 30) * 86400000 }
    : true;
  me.ownedFrames = { ...(me.ownedFrames || {}), [frameId]: record };
  me.equippedFrame = frameId;
  await db.ref("users/" + myUid).update({
    ["ownedFrames/" + frameId]: record, equippedFrame: frameId
  }).catch(() => {});
  toast("🖼️ " + frame.name + " bought and equipped!" +
    (frame.seasonal ? " (" + (frame.days || 30) + " days)" : ""));
  renderStore(); renderMe(); refreshFrameViews();
}
async function toggleEquipFrame(frameId) {
  if (!me) return;
  const frame = frameById(frameId);
  const own = frameOwnership(frame, me);
  if (!own) return;
  if (own.expired)
    return toast("🖼️ " + frame.name + " expired. Buy again in Store.");
  const next = me.equippedFrame === frameId ? "" : frameId;
  me.equippedFrame = next;
  await db.ref("users/" + myUid + "/equippedFrame").set(next || null)
    .catch(() => {});
  toast(next ? "🖼️ " + (frame ? frame.name : "Frame") + " equipped!"
    : "🖼️ Frame taken off.");
  renderStore(); renderMe(); refreshFrameViews();
}
async function buyBubble(bubbleId) {
  const bubble = bubbleById(bubbleId);
  if (!bubble || !me) return;
  if (bubble.vipTier && !bubbleOwned(bubble, me))
    return openVip("store");
  if (bubbleOwned(bubble, me))
    return toggleEquipBubble(bubbleId);
  if ((me.credits || 0) < bubble.price)
    return toast("Not enough coins for " + bubble.name + " 🪙");
  await changeCredits(-bubble.price, "bubble_buy",
    "💬 Bubble: " + bubble.name);
  await applyStoreBurn(bubble.price, "Bubble: " + bubble.name);
  me.ownedBubbles = { ...(me.ownedBubbles || {}), [bubbleId]: true };
  me.equippedBubble = bubbleId;
  await db.ref("users/" + myUid).update({
    ["ownedBubbles/" + bubbleId]: true, equippedBubble: bubbleId
  }).catch(() => {});
  toast("💬 " + bubble.name + " bubble bought and equipped!");
  renderStore(); renderMe();
}
async function toggleEquipBubble(bubbleId) {
  if (!me || !bubbleOwned(bubbleById(bubbleId), me)) return;
  const next = me.equippedBubble === bubbleId ? "" : bubbleId;
  me.equippedBubble = next;
  await db.ref("users/" + myUid + "/equippedBubble").set(next || null)
    .catch(() => {});
  const bubble = bubbleById(bubbleId);
  toast(next ? "💬 " + (bubble ? bubble.name : "Bubble") + " equipped!"
    : "💬 Bubble taken off.");
  renderStore(); renderMe();
}
async function buyEmojiPack(packId) {
  const pack = emojiPackById(packId);
  if (!pack || !me) return;
  if (me.ownedEmojiPacks && me.ownedEmojiPacks[packId])
    return toast("😀 " + pack.name + " already unlocked.");
  if ((me.credits || 0) < pack.price)
    return toast("Not enough coins for " + pack.name + " 🪙");
  await changeCredits(-pack.price, "emoji_pack_buy",
    "😀 Emoji pack: " + pack.name);
  await applyStoreBurn(pack.price, "Emoji pack: " + pack.name);
  me.ownedEmojiPacks = { ...(me.ownedEmojiPacks || {}), [packId]: true };
  await db.ref("users/" + myUid + "/ownedEmojiPacks/" + packId)
    .set(true).catch(() => {});
  rebuildEmojiBars();
  toast("😀 " + pack.name + " unlocked! Open the emoji picker 🎉");
  renderStore(); renderMe();
}
/* Owner + Staff store management. Every write re-checks the
   role, so Admin/seller/normal accounts cannot add or remove
   even if they force the hidden form visible. */
function storeManageGuard() {
  if (canManageStore()) return true;
  toast("🚫 Only Owner and Staff can manage the store.");
  return false;
}
function validStoreNamePrice(name, price) {
  if (name.length < 2 || name.length > 30) {
    toast("Name must be 2–30 characters."); return false;
  }
  if (!validStorePrice(price)) {
    toast("Price must be 1–10,000,000 coins."); return false;
  }
  return true;
}
const newStoreId = (kind) => "custom-" + kind + "-" +
  now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
async function addStoreGift() {
  if (!storeManageGuard()) return;
  const name = $("store-new-gift-name").value.trim();
  const emoji = $("store-new-gift-emoji").value.trim();
  const price = Math.floor(Number($("store-new-gift-price").value));
  const premium = $("store-new-gift-premium").checked;
  const popular = $("store-new-gift-popular").checked;
  const special = $("store-new-gift-special").checked;
  if (!validStoreNamePrice(name, price)) return;
  if (!emoji || emoji.length > 8)
    return toast("Add an emoji / icon text (max 8 characters).");
  await db.ref("storeGifts/" + newStoreId("gift")).set({
    name, emoji, price, premium, popular, special,
    createdBy: myUid, createdByName: me.username, ts: now()
  });
  ["store-new-gift-name", "store-new-gift-emoji",
    "store-new-gift-price"].forEach(id => { $(id).value = ""; });
  ["store-new-gift-premium", "store-new-gift-popular",
    "store-new-gift-special"].forEach(id => { $(id).checked = false; });
  storeTab = "gifts";
  storeGiftFilter = premium ? "premium" : special ? "special"
    : popular ? "popular" : "all";
  toast("🎁 Gift added: " + emoji + " " + name);
  renderStore();
}
async function addStoreFrame() {
  if (!storeManageGuard()) return;
  const name = $("store-new-frame-name").value.trim();
  const gradient = $("store-new-frame-gradient").value;
  const price = Math.floor(Number($("store-new-frame-price").value));
  if (!validStoreNamePrice(name, price)) return;
  if (!FRAME_GRADIENTS[gradient]) return toast("Pick a frame colour.");
  await db.ref("storeFrames/" + newStoreId("frame")).set({
    name, gradient, price,
    createdBy: myUid, createdByName: me.username, ts: now()
  });
  $("store-new-frame-name").value = "";
  $("store-new-frame-price").value = "";
  storeTab = "frames";
  toast("🖼️ Frame added: " + name);
  renderStore();
}
async function addStoreBubble() {
  if (!storeManageGuard()) return;
  const name = $("store-new-bubble-name").value.trim();
  const icon = $("store-new-bubble-icon").value.trim() || "💬";
  const style = $("store-new-bubble-style").value;
  const price = Math.floor(Number($("store-new-bubble-price").value));
  if (!validStoreNamePrice(name, price)) return;
  if (icon.length > 8 || !BUBBLE_STYLES.includes(style))
    return toast("Pick a bubble icon and style.");
  await db.ref("storeBubbles/" + newStoreId("bubble")).set({
    name, icon, style, price,
    createdBy: myUid, createdByName: me.username, ts: now()
  });
  $("store-new-bubble-name").value = "";
  $("store-new-bubble-icon").value = "";
  $("store-new-bubble-price").value = "";
  storeTab = "bubbles";
  toast("💬 Bubble added: " + icon + " " + name);
  renderStore();
}
async function addStoreEmojiPack() {
  if (!storeManageGuard()) return;
  const name = $("store-new-pack-name").value.trim();
  const icon = $("store-new-pack-icon").value.trim() || "😀";
  const price = Math.floor(Number($("store-new-pack-price").value));
  const emojis = $("store-new-pack-emojis").value.trim()
    .split(/\s+/).filter(Boolean).slice(0, 24);
  if (!validStoreNamePrice(name, price)) return;
  if (icon.length > 8 || !emojis.length)
    return toast("Add pack icon and at least one emoji.");
  await db.ref("storeEmojiPacks/" + newStoreId("pack")).set({
    name, icon, emojis, price,
    createdBy: myUid, createdByName: me.username, ts: now()
  });
  ["store-new-pack-name", "store-new-pack-icon",
    "store-new-pack-emojis", "store-new-pack-price"]
    .forEach(id => { $(id).value = ""; });
  storeTab = "emoji";
  toast("😀 Emoji pack added: " + icon + " " + name);
  renderStore();
}
async function removeStoreItem(btn) {
  if (!storeManageGuard()) return;
  const [kind, id] = String(btn.dataset.storeRemove || "").split(":");
  const item = kind === "gift" ? giftById(id)
    : kind === "frame" ? frameById(id)
    : kind === "bubble" ? bubbleById(id)
    : kind === "emojiPack" ? emojiPackById(id) : null;
  if (!item) return;
  if (!btn.dataset.armed) {
    btn.dataset.armed = "1";
    btn.textContent = "⚠️ Tap again to remove " + item.name;
    btn.classList.add("armed");
    setTimeout(() => {
      if (btn.isConnected) {
        delete btn.dataset.armed;
        btn.textContent = "🗑 Remove";
        btn.classList.remove("armed");
      }
    }, 4000);
    return;
  }
  const node = { gift: "storeGifts/", frame: "storeFrames/",
    bubble: "storeBubbles/", emojiPack: "storeEmojiPacks/" }[kind];
  if (!node) return;
  if (item.custom) await db.ref(node + id).remove();
  else await db.ref(node + id).set({
    removed: true, removedBy: myUid, ts: now()
  });
  toast("🗑 Removed " + item.name + " from the store.");
  renderStore();
}
function closeWalletPage(name) {
  if (currentViewName !== name) return;
  const back = VIEWS.includes(walletReturnView) &&
      walletReturnView !== name ? walletReturnView : "menu";
  if (back === "coin-history") openCoinHistory("menu");
  else if ((back === "room" || back === "pm") && activeChatTab())
    activateChatTab(activeChatTabKey);
  else showView(back);
}

/* ---------------- Room mini-games ---------------- */
let gameBusy = false;
const gameState = {
  lowcard:    { bet: 50 },
  cricketbot: { bet: 50 },
  ludo:       { bet: 50 },
  gurkha:     { bet: 1000 },
  patti:      { bet: 500, option: "red" },
  dice:    { bet: 25, guess: "high" },
  cricket: { bet: 25 },
  lucky:   { bet: 25, number: 7 },
  slot:    { bet: 25 }
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
/* Custom bet: every game has chips + a custom amount input.
   Any integer amount from MIN_BET up to the player's balance. */
const MIN_BET = 10;
const GAME_PLAY_BUTTONS = {
  lowcard: ["lowcard-start-btn", "🃏 Start LowCard"],
  cricketbot: ["cricketbot-start-btn", "🏏 Start Cricket Bot"],
  ludo: ["ludo-start-btn", "🏁 Start Ludo"],
  gurkha: ["gurkha-start-btn", "⚔️ Start Gurkha Battle"],
  dice: ["dice-play-btn", "🎲 Roll Dice"],
  cricket: ["cricket-play-btn", "🏏 Bat!"],
  lucky: ["lucky-play-btn", "🍀 Draw Number"],
  slot: ["slot-play-btn", "🎰 Spin Slot"]
};
const validBetAmount = (amount) =>
  Number.isInteger(amount) && amount >= MIN_BET &&
  coinControlBetAllowed(amount, coinControl);
const betMaxMessage = () => coinControl.betMax > 0
  ? "Bet must be 🪙 " + MIN_BET + " – " + fmtCredits(coinControl.betMax) +
    " (Owner bet max)."
  : "Bet must be at least 🪙 " + MIN_BET + " credits — any custom amount.";
// Read + validate the custom bet input for a game. Returns the
// amount, or null (after showing the error) when invalid.
function readCustomBet(game) {
  const input = $(game + "-custom-bet");
  const amount = input ? Math.floor(Number(input.value))
    : gameState[game].bet;
  if (!validBetAmount(amount)) {
    gameError(betMaxMessage());
    if (input) input.focus();
    return null;
  }
  gameState[game].bet = amount;
  return amount;
}

function updateBalanceDisplays() {
  const bal = myCreditsLabel();
  ["gift-balance", "games-balance", "tc-balance", "store-balance",
    "buy-coins-balance"].forEach(id => {
    const el = $(id);
    if (el) el.textContent = bal;
  });
  if (typeof renderCoinsSummary === "function" &&
      currentViewName === "coin-history") renderCoinsSummary();
  const menuBal = $("menu-coin-balance");
  if (menuBal && me) menuBal.textContent = fmtShortCoins(me.credits);
}
function gameError(msg) {
  const el = $("games-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function setGameBusy(busy) {
  gameBusy = busy;
  document.querySelectorAll(
    "#games-modal button:not(.modal-close):not(.game-help-btn), #games-modal input")
    .forEach(b => { b.disabled = busy; });
}
function renderGameSelections() {
  document.querySelectorAll("[data-game-bet]").forEach(chip =>
    chip.classList.toggle("selected",
      gameState[chip.dataset.gameBet].bet === Number(chip.dataset.amount)));
  // Chips set the custom input; typing updates the bet + button.
  // Never overwrite the input while the user is typing in it.
  Object.keys(GAME_PLAY_BUTTONS).forEach(game => {
    const input = $(game + "-custom-bet");
    if (input && document.activeElement !== input)
      input.value = gameState[game].bet;
    const [btnId, label] = GAME_PLAY_BUTTONS[game];
    const btn = $(btnId);
    if (btn) btn.textContent =
      label + " · 🪙 " + fmtCredits(gameState[game].bet);
  });
  document.querySelectorAll("[data-dice-guess]").forEach(chip =>
    chip.classList.toggle("selected", gameState.dice.guess === chip.dataset.diceGuess));
  document.querySelectorAll("[data-lucky-number]").forEach(chip =>
    chip.classList.toggle("selected", gameState.lucky.number === Number(chip.dataset.luckyNumber)));
  const pattiInput = $("patti-custom-bet");
  if (pattiInput && document.activeElement !== pattiInput)
    pattiInput.value = gameState.patti.bet;
  if (typeof renderPattiTiles === "function") renderPattiTiles();
  if (typeof renderBotGames === "function") renderBotGames();
  updateBalanceDisplays();
}
function selectGameTab(name) {
  const enabled = roomGames(currentRoom);
  if (!enabled.length) {
    document.querySelectorAll("[data-game-tab]").forEach(tab =>
      tab.classList.remove("active"));
    ALL_GAME_KEYS.forEach(g => $("game-" + g).classList.add("hidden"));
    gameError("");
    return;
  }
  if (!enabled.includes(name)) name = enabled[0];
  document.querySelectorAll("[data-game-tab]").forEach(tab =>
    tab.classList.toggle("active", tab.dataset.gameTab === name));
  ALL_GAME_KEYS.forEach(g =>
    $("game-" + g).classList.toggle("hidden", g !== name));
  gameError("");
}
function openGames() {
  if (!ensureNotBanned()) return;
  if (!currentRoom) return toast("Join a chat room to play games 🎮");
  $("games-result").textContent = "";
  gameError("");
  const enabled = roomGames(currentRoom);
  document.querySelectorAll("[data-game-tab]").forEach(tab =>
    tab.classList.toggle("hidden", !enabled.includes(tab.dataset.gameTab)));
  const offNote = $("games-off-note");
  offNote.textContent = "🎮 Games are off in this room." +
    (isStaff() && currentRoom.kind === "country"
      ? " Owner/Staff/Admin: More → 🎮 Room Games to enable games here."
      : "");
  offNote.classList.toggle("hidden", enabled.length > 0);
  const note = $("games-room-note");
  if (currentRoom.kind === "game") {
    note.textContent = "👑 Official room — only " +
      GAME_DEFS[currentRoom.game].label + " can be played here.";
    note.classList.remove("hidden");
  } else if ((currentRoom.custom || currentRoom.kind === "country") &&
      enabled.length && enabled.length < ALL_GAME_KEYS.length) {
    note.textContent = "🎮 This room allows: " +
      enabled.map(k => GAME_DEFS[k].label).join(", ") + ".";
    note.classList.remove("hidden");
  } else {
    note.classList.add("hidden");
  }
  renderGameSelections();
  renderBotGames();
  const running = botGame && botGame.phase !== "finished"
    ? botUiType(botGame.type) : null;
  selectGameTab(running && enabled.includes(running)
    ? running : (enabled[0] || "lowcard"));
  $("games-modal").classList.remove("hidden");
}
async function announceGame(roomId, text) {
  await db.ref("rooms/" + roomId + "/messages").push({
    system: true, game: true, ts: now(), text
  });
}
// Shared game flow: validate + deduct bet, run animation/outcome,
// credit payout, announce in room, +5 XP. outcomeFn returns
// { payout, announce, result } — payout is total credits credited back.
async function playGame(game, animate, outcomeFn) {
  if (gameBusy) return;
  if (!currentRoom) return toast("Join a chat room to play games 🎮");
  if (!isGameEnabledInRoom(currentRoom, game))
    return gameError(gamesBlockedMessage(currentRoom));
  const bet = readCustomBet(game);
  if (bet === null) return;
  if ((me.credits || 0) < bet) {
    gameError("Not enough credits — you need 🪙 " + fmtCredits(bet) +
      " but have 🪙 " + fmtCredits(me.credits) +
      ". Lower your custom bet, invite friends or spin!");
    return;
  }
  const roomId = currentRoom.id;
  setGameBusy(true);
  gameError("");
  $("games-result").textContent = "";
  try {
    const soloLabel = { dice: "🎲 Dice", cricket: "🏏 Cricket Solo",
      lucky: "🍀 Lucky Number", slot: "🎰 Slot" }[game] || "🎮 Game";
    await changeCredits(-bet, "game_solo", soloLabel + " bet");
    awardCycleTask(myUid, "gamesCount", 1);
    recordGamePlayed();
    payTrailCommission(bet, "placed a game bet");
    updateBalanceDisplays();
    await animate();
    const outcome = outcomeFn(bet);
    if (outcome.payout > 0)
      await changeCredits(outcome.payout, "game_solo", soloLabel + " winnings");
    // Whatever part of the bet was lost is house income for the founder.
    if (outcome.payout < bet)
      await paySoloHouseFee(game, bet - outcome.payout, bet, roomId);
    updateBalanceDisplays();
    recordGameLog({ game, name: soloLabel.replace(/^\S+\s/, ""),
      icon: soloLabel.split(" ")[0], bet, won: outcome.payout > bet,
      result: outcome.payout > bet ? "Won 🪙 " + fmtCredits(outcome.payout)
        : outcome.payout === bet ? "Bet back 🪙 " + fmtCredits(outcome.payout)
        : outcome.payout > 0 ? "Won 🪙 " + fmtCredits(outcome.payout)
        : "Lost 🪙 " + fmtCredits(bet) });
    await announceGame(roomId, outcome.announce);
    $("games-result").textContent = outcome.result;
    toast(outcome.result);
    addXP(5, roomId);
  } catch (e) {
    gameError("Something went wrong with the game. Please try again.");
  } finally {
    setGameBusy(false);
    renderGameSelections();
    renderBotGames();
  }
}

async function playDice() {
  const stage = $("dice-stage");
  const faces = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  await playGame("dice", async () => {
    stage.classList.add("rolling");
    const cycler = setInterval(() =>
      { stage.textContent = faces[Math.floor(Math.random() * 6)]; }, 90);
    await sleep(950);
    clearInterval(cycler);
    stage.classList.remove("rolling");
  }, (bet) => {
    const roll = 1 + Math.floor(Math.random() * 6);
    stage.textContent = faces[roll - 1];
    const guess = gameState.dice.guess;
    const won = guess === "high" ? roll >= 4 : roll <= 3;
    const guessLabel = guess === "high" ? "High" : "Low";
    if (won) {
      const payout = bet * 2;
      return {
        payout,
        announce: "🎲 " + me.username + " rolled " + roll + " (" + guessLabel +
          ") and won " + payout + " credits!",
        result: "🎲 You rolled " + roll + " — you won " + payout + " credits! 🎉"
      };
    }
    return {
      payout: 0,
      announce: "🎲 " + me.username + " rolled " + roll + " (guessed " + guessLabel +
        ") and lost " + bet + " credits.",
      result: "🎲 You rolled " + roll + " — unlucky, lost " + bet + " credits."
    };
  });
}

async function playCricket() {
  const stage = $("cricket-stage");
  await playGame("cricket", async () => {
    stage.textContent = "🏏";
    stage.classList.add("swinging");
    await sleep(1000);
    stage.classList.remove("swinging");
  }, (bet) => {
    // Weighted outcomes: [runs|"OUT", weight]
    const table = [[0, 28], [1, 25], [2, 18], [3, 8], [4, 9], [6, 5], ["OUT", 7]]; // ~97% return
    let r = Math.random() * 100, outcome = 0;
    for (const [value, weight] of table) {
      if (r < weight) { outcome = value; break; }
      r -= weight;
    }
    if (outcome === "OUT") {
      stage.textContent = "☝️ OUT!";
      return {
        payout: 0,
        announce: "🏏 " + me.username + " is OUT! Lost " + bet + " credits.",
        result: "🏏 OUT! You lost " + bet + " credits."
      };
    }
    const mult = outcome === 6 ? 3 : outcome === 4 ? 2
      : (outcome === 3 || outcome === 2) ? 1.5 : outcome === 1 ? 1 : 0;
    const payout = Math.round(bet * mult);
    stage.textContent = outcome === 6 ? "🏏 SIX! 🎉"
      : outcome === 4 ? "🏏 FOUR! 🎉" : "🏏 " + outcome + (outcome === 1 ? " run" : " runs");
    if (outcome === 6) return {
      payout,
      announce: "🏏 " + me.username + " hit a SIX! Won " + payout + " credits!",
      result: "🏏 SIX! You won " + payout + " credits! 🎉"
    };
    if (outcome === 4) return {
      payout,
      announce: "🏏 " + me.username + " hit a FOUR! Won " + payout + " credits!",
      result: "🏏 FOUR! You won " + payout + " credits! 🎉"
    };
    if (outcome === 1) return {
      payout,
      announce: "🏏 " + me.username + " scored 1 run and got their " + bet + " credits back.",
      result: "🏏 1 run — your " + bet + " credits back."
    };
    if (outcome === 0) return {
      payout: 0,
      announce: "🏏 " + me.username + " scored 0 and lost " + bet + " credits.",
      result: "🏏 0 runs — lost " + bet + " credits."
    };
    return {
      payout,
      announce: "🏏 " + me.username + " scored " + outcome + " runs and won " + payout + " credits!",
      result: "🏏 " + outcome + " runs — you won " + payout + " credits! 🎉"
    };
  });
}

async function playLucky() {
  const stage = $("lucky-stage");
  await playGame("lucky", async () => {
    stage.classList.add("drawing");
    const cycler = setInterval(() =>
      { stage.textContent = "🍀 " + (1 + Math.floor(Math.random() * 10)); }, 90);
    await sleep(950);
    clearInterval(cycler);
    stage.classList.remove("drawing");
  }, (bet) => {
    const drawn = 1 + Math.floor(Math.random() * 10);
    const pick = gameState.lucky.number;
    stage.textContent = "🍀 " + drawn;
    if (drawn === pick) {
      const payout = bet * 8;
      return {
        payout,
        announce: "🍀 " + me.username + " picked " + pick + " — exact match! Won " + payout + " credits!",
        result: "🍀 Exact match " + drawn + "! You won " + payout + " credits! 🎉"
      };
    }
    if (Math.abs(drawn - pick) === 1) return {
      payout: bet,
      announce: "🍀 " + me.username + " picked " + pick + ", drawn " + drawn +
        " — so close! Got their " + bet + " credits back.",
      result: "🍀 Drawn " + drawn + " — off by one, your " + bet + " credits back."
    };
    return {
      payout: 0,
      announce: "🍀 " + me.username + " picked " + pick + ", drawn " + drawn +
        " and lost " + bet + " credits.",
      result: "🍀 Drawn " + drawn + " — lost " + bet + " credits."
    };
  });
}


/* ---------------- Slot (solo) ----------------
   3 reels, weighted symbols. Payouts (total credited back):
   7️⃣7️⃣7️⃣ = 50x JACKPOT · 💎💎💎 = 25x · ⭐⭐⭐ = 15x ·
   any other three of a kind = 10x · pair of ⭐/💎/7️⃣ = 2x ·
   any other pair = bet back (1x). Exact RTP ≈ 87.7%. */
const SLOT_SYMBOLS = [
  ["🍒", 25], ["🍋", 22], ["🍇", 20], ["🔔", 15],
  ["⭐", 10], ["💎", 5], ["7️⃣", 3]
];
function randomSlotSymbol() {
  const total = SLOT_SYMBOLS.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [symbol, weight] of SLOT_SYMBOLS) {
    if (r < weight) return symbol;
    r -= weight;
  }
  return SLOT_SYMBOLS[0][0];
}
function slotPayout(reels, bet) {
  const [a, b, c] = reels;
  if (a === b && b === c) {
    const mult = a === "7️⃣" ? 50 : a === "💎" ? 25 : a === "⭐" ? 15 : 10;
    return { mult, payout: bet * mult, jackpot: a === "7️⃣" };
  }
  if (a === b || b === c || a === c) {
    const pairSymbol = a === b || a === c ? a : b;
    const mult = ["⭐", "💎", "7️⃣"].includes(pairSymbol) ? 2 : 1;
    return { mult, payout: bet * mult, jackpot: false };
  }
  return { mult: 0, payout: 0, jackpot: false };
}
async function playSlot() {
  const reels = [randomSlotSymbol(), randomSlotSymbol(), randomSlotSymbol()];
  const reelEls = [$("slot-reel-1"), $("slot-reel-2"), $("slot-reel-3")];
  await playGame("slot", async () => {
    const cyclers = reelEls.map((el, i) => {
      el.classList.add("spinning");
      return setInterval(() => {
        el.textContent = SLOT_SYMBOLS[
          Math.floor(Math.random() * SLOT_SYMBOLS.length)][0];
      }, 80 + i * 20);
    });
    // Reels stop one by one, left to right.
    for (let i = 0; i < 3; i++) {
      await sleep(550);
      clearInterval(cyclers[i]);
      reelEls[i].classList.remove("spinning");
      reelEls[i].textContent = reels[i];
    }
  }, (bet) => {
    const { mult, payout, jackpot } = slotPayout(reels, bet);
    const shown = reels.join(" ");
    if (jackpot) return {
      payout,
      announce: "🎰 JACKPOT! " + me.username + " hit " + shown +
        " and won " + payout + " credits (50×)! 🎉",
      result: "🎰 JACKPOT! " + shown + " — you won " + payout +
        " credits (50×)! 🎉"
    };
    if (payout > 0) return {
      payout,
      announce: "🎰 " + me.username + " spun " + shown + (mult === 1
        ? " and got their bet back."
        : " and won " + payout + " credits (" + mult + "×)!"),
      result: "🎰 " + shown + (mult === 1
        ? " — pair! Bet back (" + payout + " credits)."
        : " — you won " + payout + " credits (" + mult + "×)! 🎉")
    };
    return {
      payout: 0,
      announce: "🎰 " + me.username + " spun " + shown + " and lost " +
        bet + " credits.",
      result: "🎰 " + shown + " — unlucky, lost " + bet + " credits."
    };
  });
}

/* ---------------- Multiplayer bot games (LowCard + Cricket Bot + Ludo) ----------------
   One shared game per room at rooms/{roomId}/botgame. Every client in the
   room ticks once per second; phase changes, joins and draws are RTDB
   transactions, so the game keeps moving even if the host leaves.
   Announcements and payouts are queued inside the game state and claimed
   by one client at a time. Payouts/refunds also carry a per-user ledger
   key, making credit settlement idempotent if a queue item is retried. */

// BOTGAME_PURE_START
const BOT_BETS = [10, 25, 50, 100, 250];
const BOT_JOIN_MS = 30000;
const BOT_DRAW_MS = 20000;
const BOT_ROUND_END_MS = 5000;
const BOT_STUCK_MS = 180000;
const BOT_CRICKET_MAX_ROUNDS = 30;
const BOT_LUDO_TRACK = 52;      // token steps from start (0) to finish (52)
const BOT_LUDO_MAX_ROLLS = 200; // then the furthest token wins
const BOT_LUDO_ROLL_MS = 2500;  // auto-roll pace, one roll per tick
const BOT_GURKHA_MAX_PLAYERS = 20;
const BOT_GURKHA_HP = 100;
const BOT_GURKHA_TURN_MS = 8000; // ATTACK button window, then auto-attack
const BOT_WARRIOR_UID = "__gurkha_bot__"; // house-funded solo opponent

function botClone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}
function botGameTitle(type) {
  return type === "cricket" ? "Cricket Bot"
    : type === "ludo" ? "Ludo"
    : type === "gurkha" ? "Gurkha Battle"
    : type === "patti" ? "Gurkha Patti" : "LowCard";
}
function botGameIcon(type) {
  return type === "cricket" ? "🏏" : type === "ludo" ? "🏁"
    : type === "gurkha" ? "⚔️" : type === "patti" ? "🗡️" : "🃏";
}
// Bot state type <-> games-panel tab key (only cricket differs).
function botUiType(type) {
  return type === "cricket" ? "cricketbot" : type;
}
function botTypeFromUi(uiType) {
  return uiType === "cricketbot" ? "cricket" : uiType;
}
function botPlayerEntries(state) {
  return Object.keys((state && state.players) || {})
    .map(uid => ({ uid, ...state.players[uid] }))
    .sort((a, b) => ((a.joinedAt || 0) - (b.joinedAt || 0)) || a.uid.localeCompare(b.uid));
}
function botAlivePlayers(state) {
  return botPlayerEntries(state).filter(p => p.alive);
}
function botNames(players) {
  return players.map(p => p.name).join(", ");
}
function addBotEvent(state, text, ts, kind) {
  state.events = state.events || {};
  state.eventSeq = (state.eventSeq || 0) + 1;
  const id = state.gameId + "_" + state.eventSeq;
  state.events[id] = {
    id, seq: state.eventSeq, text, kind: kind || "info",
    announced: false, createdAt: ts, claimedBy: "", claimedAt: 0
  };
  // Keep every unannounced event plus the newest announced ones for context.
  const events = Object.values(state.events).sort((a, b) => a.seq - b.seq);
  const announced = events.filter(e => e.announced);
  announced.slice(0, Math.max(0, announced.length - 25)).forEach(e => {
    delete state.events[e.id];
  });
  return id;
}
function addBotPayout(state, uid, amount, xp, reason, ts, extra) {
  if (amount <= 0 && !(xp > 0) && reason !== "housebank") return;
  // House-fee payouts have no uid yet: the founder is resolved from
  // usernames/chum at settlement time. Their id is deterministic per
  // game, so the fee can only ever be queued (and paid) once.
  if (!uid && reason !== "housefee" && reason !== "housebank") return;
  state.pendingPayouts = state.pendingPayouts || {};
  const id = reason === "housefee"
    ? state.gameId + "_housefee"
    : reason === "housebank"
    ? state.gameId + "_housebank"
    : state.gameId + "_" + reason + "_" + uid;
  if (!state.pendingPayouts[id]) {
    state.pendingPayouts[id] = {
      id, uid: uid || "", amount, xp: xp || 0, reason, gameId: state.gameId,
      done: false, createdAt: ts, claimedBy: "", claimedAt: 0,
      ...(extra || {})
    };
  }
}
function randomLowCard(rng) {
  const random = rng || Math.random;
  const value = 2 + Math.floor(random() * 13); // 2..14 (Ace high)
  const suits = ["♠", "♥", "♦", "♣"];
  const suit = suits[Math.floor(random() * suits.length)];
  const rank = value === 14 ? "A" : value === 13 ? "K" : value === 12 ? "Q"
    : value === 11 ? "J" : String(value);
  return { value, rank, suit, label: rank + suit };
}
function randomCricketCard(rng) {
  const random = rng || Math.random;
  const table = [
    [{ kind: "runs", runs: 1, label: "1 run" }, 30],
    [{ kind: "runs", runs: 2, label: "2 runs" }, 20],
    [{ kind: "runs", runs: 3, label: "3 runs" }, 10],
    [{ kind: "runs", runs: 4, label: "4 runs" }, 12],
    [{ kind: "runs", runs: 6, label: "6 runs" }, 8],
    [{ kind: "out", runs: 0, label: "OUT" }, 15],
    [{ kind: "umpire", runs: 0, label: "3rd UMPIRE" }, 5]
  ];
  let roll = random() * 100;
  for (const [card, weight] of table) {
    if (roll < weight) return { ...card };
    roll -= weight;
  }
  return { kind: "runs", runs: 1, label: "1 run" };
}
function botDrawEventText(state, player) {
  return "🤖 " + player.name + " drew " + player.card.label +
    (state.type === "cricket" && player.card.kind === "runs"
      ? " (total " + ((player.runs || 0) + player.card.runs) + " runs)" : "") + ".";
}
function createBotGameState(type, bet, hostUid, hostPlayer, ts, gameId, carry, houseFeePercent) {
  const state = {
    gameId, type, hostUid, hostName: hostPlayer.name,
    houseFeePercent: houseFeePercent != null ? houseFeePercent : 5,
    bet, pot: bet, phase: "joining", round: 1,
    players: { [hostUid]: { ...hostPlayer, alive: true, card: null, runs: 0, umpire: false, pos: 0, hp: BOT_GURKHA_HP, shield: false, joinedAt: ts, betPaid: bet } },
    phaseEndsAt: ts + BOT_JOIN_MS, createdAt: ts, lastActionAt: ts,
    winner: null, winners: [], pendingWinners: null, cancelled: false,
    turnUid: null, rolls: 0, lastRoll: null, battleLog: [], attacks: 0,
    eventSeq: (carry && carry.eventSeq) || 0,
    events: botClone((carry && carry.events) || {}),
    pendingPayouts: botClone((carry && carry.pendingPayouts) || {}),
    recentWinners: botClone((carry && carry.recentWinners) || [])
  };
  addBotEvent(state,
    "🤖 " + botGameIcon(type) + " " + botGameTitle(type) + " started by " + hostPlayer.name +
    "! Bet " + bet + " credits. Tap Join in 🎮 Games or type !j to join! (30s)",
    ts, "start");
  return state;
}
function joinBotGameState(input, uid, player, ts) {
  if (!input || input.type === "patti" || input.phase !== "joining" || input.players[uid]) return null;
  if (input.type === "gurkha" &&
      Object.keys(input.players).length >= BOT_GURKHA_MAX_PLAYERS) return null;
  const state = botClone(input);
  state.players[uid] = { ...player, alive: true, card: null, runs: 0, umpire: false, pos: 0, hp: BOT_GURKHA_HP, shield: false, joinedAt: ts, betPaid: state.bet };
  state.pot = (state.pot || 0) + state.bet;
  state.lastActionAt = ts;
  const count = Object.keys(state.players).length;
  addBotEvent(state,
    "🤖 " + player.name + " joined " + botGameTitle(state.type) +
    " (" + count + " players, pot " + state.pot + " credits).",
    ts, "join");
  return state;
}
function drawBotGameState(input, uid, card, ts) {
  if (!input || input.phase !== "drawing") return null;
  const player = input.players && input.players[uid];
  if (!player || !player.alive || player.card) return null;
  const state = botClone(input);
  state.players[uid].card = botClone(card);
  state.lastActionAt = ts;
  addBotEvent(state, botDrawEventText(state, state.players[uid]), ts, "draw");
  return state;
}
function recordRecentWinner(state, entry) {
  state.recentWinners = (state.recentWinners || [])
    .filter(w => w.gameId !== state.gameId);
  state.recentWinners.push({ gameId: state.gameId, type: state.type, ...entry });
  state.recentWinners = state.recentWinners.slice(-10);
}
function finishBotGameState(state, winnerUids, ts) {
  const winners = [...new Set(winnerUids || [])]
    .filter(uid => state.players[uid]);
  state.phase = "finished";
  state.phaseEndsAt = ts;
  state.finishedAt = ts;
  state.pendingWinners = null;
  state.winners = winners;
  state.winner = winners.length === 1 ? winners[0] : null;
  if (!winners.length) {
    addBotEvent(state, "🤖 " + botGameTitle(state.type) + " finished with no winner.", ts, "finish");
    return state;
  }
  const pot = state.pot || 0;
  const prizePool = Math.floor(pot *
    (100 - (state.houseFeePercent != null ? state.houseFeePercent : 5)) / 100);
  const share = Math.floor(prizePool / winners.length);
  // The Owner-set house fee (default 5%, plus rounding remainder) goes to the
  // founder instead of disappearing — even if the founder won.
  const fee = pot - share * winners.length;
  state.houseFee = fee;
  let houseAmount = fee;
  winners.forEach(uid => {
    if (uid === BOT_WARRIOR_UID) houseAmount += share; // bot prize -> house
    else addBotPayout(state, uid, share, 20, "winner", ts);
  });
  if (state.type === "gurkha") {
    // Every other warrior earns +5 XP for fighting (winner gets +20).
    botPlayerEntries(state).forEach(p => {
      if (!winners.includes(p.uid) && p.uid !== BOT_WARRIOR_UID)
        addBotPayout(state, p.uid, 0, 5, "xp", ts);
    });
  }
  if (houseAmount > 0) addBotPayout(state, "", houseAmount, 0, "housefee", ts,
    { pot, gameType: state.type });
  const names = botNames(winners.map(uid => ({ name: state.players[uid].name })));
  recordRecentWinner(state, {
    names: winners.map(uid => state.players[uid].name),
    pot, share, fee, ts
  });
  addBotEvent(state, (winners.length === 1
    ? "🤖 🏆 " + names + " wins " + share + " credits!"
    : "🤖 🏆 " + names + " split the pot and win " + share + " credits each!") +
    (fee > 0 ? " 🏦 House fee " + fee + " credits." : ""),
    ts, "finish");
  return state;
}
function cancelBotGameState(state, ts, reason) {
  state.phase = "finished";
  state.phaseEndsAt = ts;
  state.finishedAt = ts;
  state.cancelled = true;
  state.winner = null;
  state.winners = [];
  state.pendingWinners = null;
  botPlayerEntries(state).filter(p => p.uid !== BOT_WARRIOR_UID).forEach(p =>
    // Refund what was actually deducted (betPaid). Games created
    // before 2026-12-18l may have betPaid 0 for the founder, who
    // really was not charged then; legacy entries without betPaid
    // paid the full bet.
    addBotPayout(state, p.uid,
      p.betPaid != null ? p.betPaid : state.bet, 0, "refund", ts));
  addBotEvent(state, "🤖 " + (reason || "Not enough players") +
    " — " + botGameTitle(state.type) + " cancelled and bets refunded.", ts, "cancel");
  return state;
}
function resolveBotRoundState(state, ts) {
  const alive = botAlivePlayers(state);
  state.phase = "roundEnd";
  state.phaseEndsAt = ts + BOT_ROUND_END_MS;
  state.lastActionAt = ts;
  state.pendingWinners = null;

  if (state.type === "lowcard") {
    const lowestValue = Math.min(...alive.map(p => p.card.value));
    const lowest = alive.filter(p => p.card.value === lowestValue);
    if (lowest.length === alive.length) {
      addBotEvent(state,
        "🤖 Everyone tied for lowest (" + lowest[0].card.rank + ") — nobody is eliminated. Redraw!",
        ts, "round");
      return state;
    }
    lowest.forEach(p => { state.players[p.uid].alive = false; });
    addBotEvent(state,
      "🤖 Lowest card was " + lowest[0].card.rank + " — " + botNames(lowest) +
      (lowest.length === 1 ? " is" : " are") + " eliminated!",
      ts, "eliminate");
    const remaining = botAlivePlayers(state);
    if (remaining.length === 1) state.pendingWinners = [remaining[0].uid];
    else addBotEvent(state, "🤖 Remaining: " + botNames(remaining) + ".", ts, "round");
    return state;
  }

  // Cricket Bot: apply runs / umpire saves / OUT eliminations.
  alive.forEach(p => {
    const player = state.players[p.uid];
    if (p.card.kind === "runs") {
      player.runs = (player.runs || 0) + p.card.runs;
    } else if (p.card.kind === "umpire") {
      player.umpire = true;
      addBotEvent(state, "🤖 " + p.name + " now holds a 3rd Umpire save.", ts, "umpire");
    } else if (p.card.kind === "out") {
      if (player.umpire) {
        player.umpire = false;
        addBotEvent(state, "🤖 " + p.name + " was saved by the 3rd Umpire!", ts, "umpire");
      } else {
        player.alive = false;
        addBotEvent(state,
          "🤖 " + p.name + " is OUT and eliminated (" + (player.runs || 0) + " runs).",
          ts, "eliminate");
      }
    }
  });
  const remaining = botAlivePlayers(state);
  if (remaining.length === 1) {
    state.pendingWinners = [remaining[0].uid];
  } else if (remaining.length === 0) {
    const bestRuns = Math.max(...alive.map(p => state.players[p.uid].runs || 0));
    state.pendingWinners = alive
      .filter(p => (state.players[p.uid].runs || 0) === bestRuns)
      .map(p => p.uid);
    addBotEvent(state,
      "🤖 Everyone is out! Highest score wins with " + bestRuns + " runs.",
      ts, "round");
  } else if (state.round >= BOT_CRICKET_MAX_ROUNDS) {
    const bestRuns = Math.max(...remaining.map(p => p.runs || 0));
    state.pendingWinners = remaining.filter(p => (p.runs || 0) === bestRuns).map(p => p.uid);
    addBotEvent(state,
      "🤖 " + BOT_CRICKET_MAX_ROUNDS + " rounds played — highest score wins with " + bestRuns + " runs.",
      ts, "round");
  } else {
    addBotEvent(state,
      "🤖 Remaining: " + remaining.map(p => p.name + " (" + (p.runs || 0) + " runs)").join(", ") + ".",
      ts, "round");
  }
  return state;
}
/* ---- Ludo (multiplayer race) ----
   One token per player on a 52-step track: pos 0 = start,
   pos 52 = finished (exact roll needed; overshoot bounces back).
   The bot auto-rolls in turn order; rolling a 6 gives an extra
   turn. Landing on an opponent's token captures it back to start.
   First token home wins the pot; after BOT_LUDO_MAX_ROLLS total
   rolls the furthest token wins (ties split). */
function ludoMove(pos, roll) {
  const raw = pos + roll;
  if (raw === BOT_LUDO_TRACK) return { to: BOT_LUDO_TRACK, finished: true, bounced: false };
  if (raw > BOT_LUDO_TRACK)
    return { to: BOT_LUDO_TRACK - (raw - BOT_LUDO_TRACK), finished: false, bounced: true };
  return { to: raw, finished: false, bounced: false };
}
function applyLudoRoll(state, uid, roll, ts) {
  const player = state.players[uid];
  const from = player.pos || 0;
  const move = ludoMove(from, roll);
  player.pos = move.to;
  state.rolls = (state.rolls || 0) + 1;
  // Capture: opponents sharing the landing square go back to start
  // (never on the start square itself or the finish).
  const captured = [];
  if (move.to > 0 && move.to < BOT_LUDO_TRACK) {
    botPlayerEntries(state).forEach(other => {
      if (other.uid !== uid && (other.pos || 0) === move.to) {
        state.players[other.uid].pos = 0;
        captured.push(other.name);
      }
    });
  }
  const extra = roll === 6 && !move.finished;
  state.lastRoll = {
    uid, name: player.name, roll, from, to: move.to,
    captured, extra, bounced: move.bounced, finished: move.finished, ts
  };
  let text = "🏁 " + player.name + " rolled " + roll + " 🎲 token " +
    from + " → " + move.to + "/" + BOT_LUDO_TRACK + ".";
  if (move.bounced) text += " Overshoot — bounced back!";
  if (captured.length)
    text += " 💥 Captured " + captured.join(", ") + " — back to start!";
  if (move.finished) text += " 🏆 " + player.name + " reached home!";
  else if (extra) text += " Rolled a 6 — extra turn!";
  addBotEvent(state, text, ts, "roll");
  state.lastActionAt = ts;
  if (move.finished) return finishBotGameState(state, [uid], ts);
  if (state.rolls >= BOT_LUDO_MAX_ROLLS) {
    const entries = botPlayerEntries(state);
    const best = Math.max(...entries.map(p => p.pos || 0));
    const winners = entries.filter(p => (p.pos || 0) === best)
      .map(p => p.uid);
    addBotEvent(state,
      "🏁 " + BOT_LUDO_MAX_ROLLS + " rolls played — furthest token wins at " +
      best + "/" + BOT_LUDO_TRACK + ".", ts, "round");
    return finishBotGameState(state, winners, ts);
  }
  if (!extra) {
    const order = botPlayerEntries(state).map(p => p.uid);
    const idx = order.indexOf(uid);
    state.turnUid = order[(idx + 1) % order.length];
  }
  state.phase = "playing";
  state.phaseEndsAt = ts + BOT_LUDO_ROLL_MS;
  return state;
}
/* ---- Gurkha Battle (Nepali vibes, HeyChum own design) ----
   2-20 warriors, HP 100 each. In turn order a warrior attacks a
   random alive rival (ATTACK button / !attack, auto-attack after
   BOT_GURKHA_TURN_MS): damage 10-30, 15% critical = double,
   defender shield blocks half once, attacker may gain a shield
   (15%) or a heal card (12%, +15 HP). HP 0 = eliminated; last
   warrior standing wins the pot minus the 5% house fee. */
function gurkhaLog(state, text) {
  state.battleLog = state.battleLog || [];
  state.battleLog.push(text);
  if (state.battleLog.length > 30)
    state.battleLog = state.battleLog.slice(-30);
}
function applyGurkhaAttack(state, uid, ts, rng, auto) {
  const random = rng || Math.random;
  const attacker = state.players[uid];
  if (!attacker || !attacker.alive) return state;
  const rivals = botAlivePlayers(state).filter(p => p.uid !== uid);
  if (!rivals.length) return finishBotGameState(state, [uid], ts);
  const targetEntry = rivals[Math.floor(random() * rivals.length)];
  const target = state.players[targetEntry.uid];
  let damage = 10 + Math.floor(random() * 21); // 10..30
  const critical = random() < 0.15;
  if (critical) damage *= 2;
  let shielded = false;
  if (target.shield) {
    target.shield = false;
    damage = Math.floor(damage / 2);
    shielded = true;
  }
  target.hp = Math.max(0, (target.hp != null ? target.hp : BOT_GURKHA_HP) - damage);
  state.attacks = (state.attacks || 0) + 1;
  let text = "⚔️ " + attacker.name + " strikes " + target.name +
    " with khukuri for " + damage + " damage" +
    (critical ? " 💥 CRITICAL!" : "") +
    (shielded ? " 🛡️ shield blocked half!" : "") +
    (auto ? " (auto-attack)" : "") +
    " — " + target.name + " HP " + target.hp + "/" + BOT_GURKHA_HP + ".";
  if (target.hp <= 0) {
    target.alive = false;
    text += " 💀 " + target.name + " is eliminated!";
  }
  // Attacker bonuses: shield for the next hit, or a heal card.
  if (random() < 0.15 && !attacker.shield) {
    attacker.shield = true;
    text += " 🛡️ " + attacker.name + " gains a shield!";
  } else if (random() < 0.12 && attacker.hp < BOT_GURKHA_HP) {
    const healed = Math.min(15, BOT_GURKHA_HP - attacker.hp);
    attacker.hp += healed;
    text += " 💚 Heal card! " + attacker.name + " +" + healed +
      " HP (" + attacker.hp + "/" + BOT_GURKHA_HP + ").";
  }
  gurkhaLog(state, text);
  addBotEvent(state, text, ts, "attack");
  state.lastActionAt = ts;
  const remaining = botAlivePlayers(state);
  if (remaining.length === 1) {
    gurkhaLog(state, "🏆 " + remaining[0].name +
      " is the last Gurkha warrior standing!");
    return finishBotGameState(state, [remaining[0].uid], ts);
  }
  // Next alive warrior in join order; wrap = new round.
  const order = botPlayerEntries(state).map(p => p.uid);
  let idx = order.indexOf(uid);
  for (let step = 0; step < order.length; step++) {
    idx = (idx + 1) % order.length;
    if (idx === 0) state.round = (state.round || 1) + 1;
    if (state.players[order[idx]].alive) break;
  }
  state.turnUid = order[idx];
  state.phase = "battle";
  state.phaseEndsAt = ts + BOT_GURKHA_TURN_MS;
  return state;
}
function attackBotGameState(input, uid, ts, rng) {
  if (!input || input.type !== "gurkha" || input.phase !== "battle") return null;
  if (input.turnUid !== uid) return null;
  const player = input.players && input.players[uid];
  if (!player || !player.alive) return null;
  return applyGurkhaAttack(botClone(input), uid, ts, rng, false);
}
function beginBotDrawingRound(state, ts) {
  if (state.type === "gurkha") {
    const order = botPlayerEntries(state);
    order.forEach(p => {
      state.players[p.uid].hp = BOT_GURKHA_HP;
      state.players[p.uid].shield = false;
      state.players[p.uid].alive = true;
    });
    state.phase = "battle";
    state.round = 1;
    state.attacks = 0;
    state.battleLog = [];
    state.turnUid = order.length ? order[0].uid : null;
    state.phaseEndsAt = ts + BOT_GURKHA_TURN_MS;
    state.lastActionAt = ts;
    const text = "🏔️🇳🇵 Gurkha Battle started! " + order.length +
      " warriors, HP " + BOT_GURKHA_HP + " each. Tap ⚔️ ATTACK or type " +
      "!attack on your turn — last warrior wins the pot! " +
      (order.length ? order[0].name + " attacks first…" : "");
    gurkhaLog(state, text);
    addBotEvent(state, text, ts, "round");
    return state;
  }
  if (state.type === "ludo") {
    const order = botPlayerEntries(state);
    order.forEach(p => { state.players[p.uid].pos = 0; });
    state.phase = "playing";
    state.turnUid = order.length ? order[0].uid : null;
    state.rolls = 0;
    state.lastRoll = null;
    state.phaseEndsAt = ts + BOT_LUDO_ROLL_MS;
    state.lastActionAt = ts;
    addBotEvent(state,
      "🏁 Ludo race started! First token to " + BOT_LUDO_TRACK +
      " wins the pot. Rolling a 6 gives an extra turn, landing on a " +
      "rival captures them. " +
      (order.length ? order[0].name + " rolls first…" : ""),
      ts, "round");
    return state;
  }
  botPlayerEntries(state).forEach(p => {
    if (p.alive) state.players[p.uid].card = null;
  });
  state.phase = "drawing";
  state.phaseEndsAt = ts + BOT_DRAW_MS;
  state.lastActionAt = ts;
  addBotEvent(state,
    "🤖 Round " + state.round + ": draw your " +
    (state.type === "cricket" ? "cricket card" : "card") +
    "! Tap Draw in 🎮 Games or type !d (20s).",
    ts, "round");
  return state;
}
function advanceBotGameState(input, ts, rng) {
  if (!input || input.phase === "finished") return null;
  const state = botClone(input);
  const players = botPlayerEntries(state);
  const alive = botAlivePlayers(state);

  if (!state.phaseEndsAt || !["joining", "drawing", "roundEnd", "playing", "battle", "betting", "revealWait", "revealing"].includes(state.phase)) {
    if (ts - (state.createdAt || 0) > BOT_STUCK_MS)
      return cancelBotGameState(state, ts, "The game got stuck");
    return null;
  }

  if (state.type === "patti") {
    if (state.phase === "betting") {
      if (ts < state.phaseEndsAt) return null;
      if (!pattiBetEntries(state).length)
        return cancelBotGameState(state, ts, "No bets were placed");
      state.phase = "revealWait";
      state.phaseEndsAt = ts + BOT_PATTI_REVEAL_GRACE_MS;
      state.lastActionAt = ts;
      addBotEvent(state,
        "🗡️ Betting closed — 🪙 " + state.pot + " on the table. " +
        "Revealing the sealed cards…", ts, "round");
      return state;
    }
    if (state.phase === "revealWait") {
      if (ts < state.phaseEndsAt) return null;
      return cancelBotGameState(state, ts,
        "The round could not be settled");
    }
    if (state.phase === "revealing") {
      if (ts < state.phaseEndsAt) return null;
      return finishPattiState(state, ts);
    }
    return null;
  }

  if (state.phase === "joining") {
    if (ts < state.phaseEndsAt) return null;
    if (players.length < 2)
      return cancelBotGameState(state, ts, "Not enough players");
    state.round = 1;
    addBotEvent(state,
      "🤖 Joining closed: " + players.length + " players, pot " + state.pot + " credits. Good luck!",
      ts, "round");
    return beginBotDrawingRound(state, ts);
  }

  if (state.phase === "drawing") {
    if (alive.length === 0) return cancelBotGameState(state, ts, "No players remained");
    if (alive.length === 1) return finishBotGameState(state, [alive[0].uid], ts);
    const allDrawn = alive.every(p => p.card);
    if (!allDrawn && ts < state.phaseEndsAt) return null;
    if (!allDrawn) {
      alive.filter(p => !p.card).forEach(p => {
        state.players[p.uid].card = state.type === "cricket"
          ? randomCricketCard(rng) : randomLowCard(rng);
        addBotEvent(state,
          botDrawEventText(state, state.players[p.uid]) + " (auto-draw)",
          ts, "draw");
      });
    }
    return resolveBotRoundState(state, ts);
  }

  if (state.phase === "playing") {
    // Ludo: one auto-roll per tick for the player whose turn it is.
    if (players.length < 2)
      return cancelBotGameState(state, ts, "Not enough players");
    if (ts < state.phaseEndsAt) return null;
    const turnUid = state.players[state.turnUid]
      ? state.turnUid : players[0].uid;
    const random = rng || Math.random;
    const roll = 1 + Math.floor(random() * 6);
    return applyLudoRoll(state, turnUid, roll, ts);
  }

  if (state.phase === "battle") {
    // Gurkha Battle: auto-attack when the turn timer runs out.
    const warriors = botAlivePlayers(state);
    if (warriors.length === 1)
      return finishBotGameState(state, [warriors[0].uid], ts);
    if (!warriors.length) return cancelBotGameState(state, ts, "No warriors remained");
    if (ts < state.phaseEndsAt) return null;
    const turnUid = state.players[state.turnUid] &&
      state.players[state.turnUid].alive ? state.turnUid : warriors[0].uid;
    return applyGurkhaAttack(state, turnUid, ts, rng, true);
  }

  if (state.phase === "roundEnd") {
    if (ts < state.phaseEndsAt) return null;
    if (state.pendingWinners && state.pendingWinners.length)
      return finishBotGameState(state, state.pendingWinners, ts);
    if (alive.length === 1) return finishBotGameState(state, [alive[0].uid], ts);
    if (alive.length === 0) return cancelBotGameState(state, ts, "No players remained");
    state.round = (state.round || 1) + 1;
    return beginBotDrawingRound(state, ts);
  }
  return null;
}
/* ---- Gurkha Patti (R Red/Crimson vs B Blue/Himalaya card battle) ----
   HeyChum own Nepali design. The first bet opens the round (no free opening);
   the deal is sealed before betting (only its SHA-256 fingerprint is stored
   in the shared state, the opener's device keeps the secret seed).
   60s betting on a side (1.8x total) or on the winning hand
   (Pair/Jutt 2.5x, Color 10x, Run 15x, Double Run 100x,
   Trio/Tirel 150x). Losing bets are house income; winnings are
   paid by the house, so the round settles one net house amount
   (positive = house profit, negative = house pays out). */
const BOT_PATTI_BET_MS = 60000;
const BOT_PATTI_REVEAL_MS = 6000;
const BOT_PATTI_REVEAL_GRACE_MS = 30000; // opener must reveal the seed
const BOT_PATTI_MIN_BET = 100;
const BOT_PATTI_MAX_BET = 20000;
const BOT_PATTI_MAX_BETS = 50;
const BOT_PATTI_MAX_TOTAL = 1000000;
const PATTI_OPTIONS = {
  red:       { label: "🔴 R · Red (Crimson)", mult: 1.8 },
  blue:      { label: "🔵 B · Blue (Himalaya)", mult: 1.8 },
  jutt:      { label: "👥 Jutt · Pair",   mult: 2.5 },
  color:     { label: "🎨 Color (same suit)", mult: 10 },
  run:       { label: "📈 Run",           mult: 15 },
  doublerun: { label: "💎 Double Run",    mult: 100 },
  tirel:     { label: "👑 Trio · Tirel",  mult: 150 }
};
const PATTI_ALIASES = {
  red: "red", r: "red", crimson: "red",
  blue: "blue", b: "blue", bl: "blue", himalaya: "blue",
  jutt: "jutt", pair: "jutt", j: "jutt",
  color: "color", colour: "color", flush: "color",
  run: "run", seq: "run", sequence: "run",
  doublerun: "doublerun", "double-run": "doublerun", dr: "doublerun",
  pure: "doublerun", pureseq: "doublerun",
  tirel: "tirel", trail: "tirel", trio: "tirel", t: "tirel"
};
function pattiOptionKey(word) {
  return PATTI_ALIASES[String(word || "").toLowerCase()] || null;
}
// Deterministic PRNG from the secret seed (xmur3 + sfc32), so the
// revealed seed rebuilds the exact same deal for verification.
function pattiRngFromSeed(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const next = () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
  let a = next(), b = next(), c = next(), d = next();
  return () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}
function pattiCard(value, suit) {
  const rank = value === 14 ? "A" : value === 13 ? "K" : value === 12 ? "Q"
    : value === 11 ? "J" : String(value);
  return { value, suit, rank, label: rank + suit };
}
function pattiDealFromSeed(seed) {
  const rng = pattiRngFromSeed(String(seed));
  const suits = ["♠", "♥", "♦", "♣"];
  const deck = [];
  suits.forEach(suit => {
    for (let v = 2; v <= 14; v++) deck.push(pattiCard(v, suit));
  });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { red: deck.slice(0, 3), blue: deck.slice(3, 6) };
}
// Teen Patti hand evaluation. Category: trio 6 > double run 5 >
// run 4 > color 3 > pair 2 > high 1. Tiebreak arrays compare
// lexicographically; runs rank A-K-Q, then A-2-3, then K-Q-J..4-3-2.
function pattiEvalHand(cards) {
  const values = cards.map(c => c.value).sort((x, y) => y - x);
  const flush = cards.every(c => c.suit === cards[0].suit);
  const uniq = [...new Set(values)];
  let seqScore = 0;
  if (uniq.length === 3) {
    if (values[0] === 14 && values[1] === 3 && values[2] === 2) seqScore = 13.5;
    else if (values[0] - values[2] === 2) seqScore = values[0];
  }
  if (uniq.length === 1)
    return { key: "tirel", name: "Trio · Tirel", cat: 6, tie: [values[0]] };
  if (seqScore && flush)
    return { key: "doublerun", name: "Double Run", cat: 5, tie: [seqScore] };
  if (seqScore)
    return { key: "run", name: "Run", cat: 4, tie: [seqScore] };
  if (flush)
    return { key: "color", name: "Color", cat: 3, tie: values };
  if (uniq.length === 2) {
    const pairValue = values[0] === values[1] ? values[0] : values[1];
    const kicker = values.find(v => v !== pairValue);
    return { key: "jutt", name: "Pair · Jutt", cat: 2, tie: [pairValue, kicker] };
  }
  return { key: "high", name: "High card", cat: 1, tie: values };
}
function pattiCompareHands(redCards, blueCards) {
  const red = pattiEvalHand(redCards);
  const blue = pattiEvalHand(blueCards);
  let cmp = red.cat - blue.cat;
  for (let i = 0; cmp === 0 && i < Math.max(red.tie.length, blue.tie.length); i++)
    cmp = (red.tie[i] || 0) - (blue.tie[i] || 0);
  if (cmp === 0) {
    // Fixed card order settles a still-equal hand: higher card,
    // then suit ♠ > ♥ > ♦ > ♣. Every round has one winning side.
    const suitRank = { "♠": 4, "♥": 3, "♦": 2, "♣": 1 };
    const order = cards => [...cards].sort((x, y) =>
      (y.value - x.value) || (suitRank[y.suit] - suitRank[x.suit]));
    const r = order(redCards), b = order(blueCards);
    for (let i = 0; cmp === 0 && i < 3; i++)
      cmp = (r[i].value - b[i].value) ||
        (suitRank[r[i].suit] - suitRank[b[i].suit]);
  }
  const side = cmp >= 0 ? "red" : "blue";
  return { side, red, blue, winning: side === "red" ? red : blue };
}
function pattiBetEntries(state) {
  return Object.values((state && state.bets) || {})
    .sort((a, b) => ((a.ts || 0) - (b.ts || 0)) ||
      String(a.id).localeCompare(String(b.id)));
}
function createPattiGameState(hostUid, hostPlayer, ts, gameId, seedHash, carry) {
  const state = {
    gameId, type: "patti", hostUid, hostName: hostPlayer.name,
    bet: 0, pot: 0, phase: "betting", round: 1,
    players: {}, bets: {}, betSeq: 0,
    seedHash, seed: "", cards: null,
    winningSide: "", winningHand: "", winningHandName: "",
    redHandName: "", blueHandName: "", houseNet: 0, totalPayout: 0,
    roadmap: botClone((carry && carry.type === "patti" && carry.roadmap) || []),
    phaseEndsAt: ts + BOT_PATTI_BET_MS, createdAt: ts, lastActionAt: ts,
    winner: null, winners: [], pendingWinners: null, cancelled: false,
    turnUid: null, rolls: 0, lastRoll: null, battleLog: [], attacks: 0,
    eventSeq: (carry && carry.eventSeq) || 0,
    events: botClone((carry && carry.events) || {}),
    pendingPayouts: botClone((carry && carry.pendingPayouts) || {}),
    recentWinners: botClone((carry && carry.recentWinners) || [])
  };
  addBotEvent(state,
    "🗡️ Gurkha Patti round opened by " + hostPlayer.name +
    " with the first bet! 🔴 R Red vs 🔵 B Blue — bet for 60s with !bet r 500 / !bet b 500 " +
    "or tap a tile in 🎮 Games. Sealed deal 🔒 " +
    String(seedHash).slice(0, 12) + "…",
    ts, "start");
  return state;
}
// Returns { state } on success or { error } with the reason.
function placePattiBetState(input, uid, player, option, amount, ts, betId, betMax) {
  if (!input || input.type !== "patti" || input.phase !== "betting")
    return { error: "Betting is closed for this round." };
  if (!PATTI_OPTIONS[option]) return { error: "Pick a valid bet tile." };
  const maxBet = betMax > 0 ? Math.min(BOT_PATTI_MAX_BET, betMax)
    : BOT_PATTI_MAX_BET;
  if (!Number.isInteger(amount) || amount < BOT_PATTI_MIN_BET ||
      amount > maxBet)
    return { error: "Each bet must be 🪙 " + BOT_PATTI_MIN_BET +
      " – " + maxBet + "." };
  const mine = pattiBetEntries(input).filter(b => b.uid === uid);
  if (mine.length >= BOT_PATTI_MAX_BETS)
    return { error: "Max " + BOT_PATTI_MAX_BETS + " bets per round." };
  const myTotal = mine.reduce((sum, b) => sum + b.amount, 0);
  if (myTotal + amount > BOT_PATTI_MAX_TOTAL)
    return { error: "Max 🪙 " + BOT_PATTI_MAX_TOTAL + " per player per round." };
  const state = botClone(input);
  state.bets = state.bets || {};
  state.bets[betId] = { id: betId, uid, name: player.name, option, amount, ts };
  const existing = state.players[uid];
  state.players[uid] = {
    ...player, alive: true, card: null, runs: 0, umpire: false, pos: 0,
    hp: BOT_GURKHA_HP, shield: false,
    joinedAt: existing ? existing.joinedAt : ts,
    betPaid: (existing ? existing.betPaid || 0 : 0) + amount
  };
  state.pot = (state.pot || 0) + amount;
  state.lastActionAt = ts;
  addBotEvent(state,
    "🗡️ " + player.name + " bet 🪙 " + amount + " on " +
    PATTI_OPTIONS[option].label + " (" + PATTI_OPTIONS[option].mult + "×).",
    ts, "bet");
  return { state };
}
function settlePattiState(input, seed, ts) {
  if (!input || input.type !== "patti" ||
      !["betting", "revealWait"].includes(input.phase)) return null;
  const state = botClone(input);
  const deal = pattiDealFromSeed(seed);
  const result = pattiCompareHands(deal.red, deal.blue);
  state.seed = String(seed);
  state.cards = deal;
  state.winningSide = result.side;
  state.winningHand = result.winning.key;
  state.winningHandName = result.winning.name;
  state.redHandName = result.red.name;
  state.blueHandName = result.blue.name;
  state.phase = "revealing";
  state.revealAt = ts;
  state.phaseEndsAt = ts + BOT_PATTI_REVEAL_MS;
  state.lastActionAt = ts;
  const bets = pattiBetEntries(state);
  const byUser = {};
  bets.forEach(bet => {
    byUser[bet.uid] = byUser[bet.uid] || { stake: 0, payout: 0 };
    byUser[bet.uid].stake += bet.amount;
    const won = bet.option === result.side ||
      bet.option === result.winning.key;
    if (won)
      byUser[bet.uid].payout +=
        Math.floor(bet.amount * PATTI_OPTIONS[bet.option].mult);
  });
  let totalPayout = 0;
  const winners = [];
  Object.keys(byUser).forEach(uid => {
    const entry = byUser[uid];
    totalPayout += entry.payout;
    if (entry.payout > 0) winners.push(uid);
    // Winnings land together as one credit; every bettor earns XP.
    addBotPayout(state, uid, entry.payout, entry.payout > 0 ? 20 : 5,
      "patti", ts);
  });
  state.totalPayout = totalPayout;
  state.winners = winners;
  state.winner = winners.length === 1 ? winners[0] : null;
  // House keeps losing bets and pays winnings: one net settlement.
  state.houseNet = (state.pot || 0) - totalPayout;
  if (state.houseNet !== 0)
    addBotPayout(state, "", state.houseNet, 0, "housebank", ts,
      { pot: state.pot || 0, gameType: "patti" });
  state.roadmap = [...(state.roadmap || []), {
    side: result.side, hand: result.winning.key,
    handName: result.winning.name, ts
  }].slice(-20);
  return state;
}
function finishPattiState(state, ts) {
  recordRecentWinner(state, {
    names: (state.winners || [])
      .map(uid => state.players[uid] && state.players[uid].name)
      .filter(Boolean),
    side: state.winningSide, handName: state.winningHandName,
    pot: state.pot || 0, share: state.totalPayout || 0, ts
  });
  state.phase = "finished";
  state.phaseEndsAt = ts;
  state.finishedAt = ts;
  const sideLabel = state.winningSide === "red"
    ? "🔴 R · Red (Crimson)" : "🔵 B · Blue (Himalaya)";
  const cardsText = cards => cards.map(c => c.label).join(" ");
  addBotEvent(state,
    "🗡️ Gurkha Patti result: 🔴 R " + cardsText(state.cards.red) +
    " (" + state.redHandName + ") vs 🔵 B " + cardsText(state.cards.blue) +
    " (" + state.blueHandName + ") — " + sideLabel + " wins with " +
    state.winningHandName + "! Paid out 🪙 " + state.totalPayout +
    " on 🪙 " + state.pot + " of bets. Seed revealed — verify in 🎮 Games 🔓",
    ts, "finish");
  return state;
}
// BOTGAME_PURE_END

function botGameRef(roomId) {
  return db.ref("rooms/" + roomId + "/botgame");
}
function botPlayerSnapshot() {
  return {
    name: me.username, avatar: me.avatar || "😀", color: me.color || "#2a3460",
    role: me.role || "", level: levelFromXP(me.xp)
  };
}
function pruneBotLedger(ledger) {
  const entries = Object.entries(ledger || {})
    .sort((a, b) => ((a[1] && a[1].ts) || 0) - ((b[1] && b[1].ts) || 0));
  entries.slice(0, Math.max(0, entries.length - 200)).forEach(([key]) => {
    delete ledger[key];
  });
  return ledger;
}
function pruneCoinHistory(history) {
  const entries = Object.entries(history || {})
    .sort((a, b) => ((a[1] && a[1].ts) || 0) - ((b[1] && b[1].ts) || 0));
  entries.slice(0, Math.max(0, entries.length - 200)).forEach(([key]) => {
    delete history[key];
  });
  return history;
}
function addHistoryInProfile(profile, ledgerKey, amount, history) {
  if (!history) return;
  profile.coinHistory = profile.coinHistory || {};
  const key = "h_" + String(ledgerKey).replace(/[^a-zA-Z0-9_-]/g, "_");
  if (!profile.coinHistory[key]) {
    profile.coinHistory[key] = {
      amount, type: history.type || "other",
      label: history.label || "Coin change",
      balanceAfter: profile.credits || 0, ts: now()
    };
  }
  pruneCoinHistory(profile.coinHistory);
}
async function debitCreditsOnce(amount, ledgerKey, history) {
  const ref = db.ref("users/" + myUid);
  await ref.once("value"); // prime the local cache before transacting
  const result = await ref.transaction((profile) => {
    if (!profile) return;
    const next = botClone(profile);
    next.botGameLedger = next.botGameLedger || {};
    if (next.botGameLedger[ledgerKey]) return next;
    if ((next.credits || 0) < amount) return;
    next.credits = (next.credits || 0) - amount;
    next.botGameLedger[ledgerKey] = { amount: -amount, ts: now() };
    pruneBotLedger(next.botGameLedger);
    addHistoryInProfile(next, ledgerKey, -amount, history);
    return next;
  });
  if (result.committed && result.snapshot.exists()) {
    me.credits = result.snapshot.val().credits || 0;
    renderMe();
  }
  return result.committed;
}
async function creditUserOnce(uid, amount, xp, ledgerKey, history) {
  const ref = db.ref("users/" + uid);
  await ref.once("value");
  const result = await ref.transaction((profile) => {
    if (!profile) return;
    const next = botClone(profile);
    next.botGameLedger = next.botGameLedger || {};
    if (next.botGameLedger[ledgerKey]) return next;
    next.credits = (next.credits || 0) + amount;
    if (xp) {
      next.xp = (next.xp || 0) + xp;
      next.level = levelFromXP(next.xp);
    }
    next.botGameLedger[ledgerKey] = { amount, xp: xp || 0, ts: now() };
    pruneBotLedger(next.botGameLedger);
    addHistoryInProfile(next, ledgerKey, amount, history);
    return next;
  });
  return result.committed;
}

function botError(msg) {
  gameError(msg);
  if (msg) toast(msg);
}
async function startBotGame(uiType, betOverride) {
  if (botBusy || gameBusy) return;
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  if (!isGameEnabledInRoom(currentRoom, uiType))
    return botError(gamesBlockedMessage(currentRoom));
  const type = botTypeFromUi(uiType);
  const bet = betOverride != null
    ? Math.floor(Number(betOverride)) : readCustomBet(uiType);
  if (bet === null) return;
  if (!validBetAmount(bet))
    return botError(betMaxMessage());
  gameState[uiType].bet = bet;
  if (botGame && botGame.phase !== "finished")
    return botError("A " + botGameTitle(botGame.type) + " game is already running in this room.");
  if ((me.credits || 0) < bet)
    return botError("Not enough credits — you need 🪙 " +
      fmtCredits(bet) + " but have 🪙 " + fmtCredits(me.credits) + ".");

  const roomId = currentRoom.id;
  const gameId = type + "_" + now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  let debited = false;
  let committed = false;
  botBusy = true;
  botError("");
  renderBotGames();
  try {
    debited = await debitCreditsOnce(bet, "debit_" + gameId,
      { type: "game_bot",
        label: botGameIcon(type) + " " + botGameTitle(type) + " bet" });
    if (!debited)
      return botError("Not enough credits to start this game.");
    const result = await botGameRef(roomId).transaction((current) => {
      if (current && current.phase !== "finished") return;
      return createBotGameState(type, bet, myUid, botPlayerSnapshot(), now(), gameId, current, coinControl.houseFeePercent);
    });
    committed = result.committed;
    if (!committed) {
      if (debited)
        await creditUserOnce(myUid, bet, 0, "refund_" + gameId,
          { type: "refund",
            label: "↩️ Refund: " + botGameTitle(type) + " bet" });
      return botError("A bot game is already running in this room." +
        (debited ? " Your bet was refunded." : ""));
    }
    awardCycleTask(myUid, "gamesCount", 1);
    recordGamePlayed();
    recordGameLog({ game: type, name: botGameTitle(type),
      icon: botGameIcon(type), bet, result: "Started game" });
    payTrailCommission(bet, "placed a game bet");
    selectGameTab(uiType);
    toast(botGameIcon(type) + " " + botGameTitle(type) + " started! Waiting for players…");
    await processBotGameQueues(roomId);
  } catch (e) {
    if (debited && !committed) {
      try {
        await creditUserOnce(myUid, bet, 0, "refund_" + gameId,
          { type: "refund",
            label: "↩️ Refund: " + botGameTitle(type) + " bet" });
      } catch (ignored) {}
    }
    botError("Could not start the game. Please try again.");
  } finally {
    botBusy = false;
    renderGameSelections();
    renderBotGames();
  }
}

async function joinBotGame() {
  if (botBusy || gameBusy) return;
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  const roomId = currentRoom.id;
  botBusy = true;
  botError("");
  renderBotGames();
  let debited = false;
  let committed = false;
  let attemptId = "";
  let bet = 0;
  try {
    const snap = await botGameRef(roomId).once("value");
    const game = snap.exists() ? snap.val() : null;
    if (!game || game.phase !== "joining")
      return botError("No bot game is open for joining right now.");
    if (!isGameEnabledInRoom(currentRoom, botUiType(game.type)))
      return botError(gamesBlockedMessage(currentRoom));
    if (game.players && game.players[myUid])
      return botError("You already joined this game.");
    if (game.type === "gurkha" &&
        Object.keys(game.players || {}).length >= BOT_GURKHA_MAX_PLAYERS)
      return botError("⚔️ Gurkha Battle is full (20 warriors).");
    bet = game.bet;
    if ((me.credits || 0) < bet)
      return botError("Not enough credits — joining needs 🪙 " + bet + ".");
    attemptId = game.gameId + "_join_" + myUid + "_" + now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    debited = await debitCreditsOnce(bet, "debit_" + attemptId,
      { type: "game_bot",
        label: botGameIcon(game.type) + " " + botGameTitle(game.type) + " bet" });
    if (!debited)
      return botError("Not enough credits to join this game.");
    const result = await botGameRef(roomId).transaction((current) =>
      joinBotGameState(current, myUid, botPlayerSnapshot(), now()));
    committed = result.committed;
    if (!committed) {
      if (debited)
        await creditUserOnce(myUid, bet, 0, "refund_" + attemptId,
          { type: "refund",
            label: "↩️ Refund: " + botGameTitle(game.type) + " bet" });
      return botError("Could not join — the game may have started." +
        (debited ? " Your bet was refunded." : ""));
    }
    awardCycleTask(myUid, "gamesCount", 1);
    recordGamePlayed();
    recordGameLog({ game: game.type, name: botGameTitle(game.type),
      icon: botGameIcon(game.type), bet, result: "Joined game" });
    payTrailCommission(bet, "placed a game bet");
    selectGameTab(botUiType(game.type));
    toast("🎮 You joined " + botGameTitle(game.type) + "! Good luck!");
    await processBotGameQueues(roomId);
  } catch (e) {
    if (debited && !committed && attemptId) {
      try {
        await creditUserOnce(myUid, bet, 0, "refund_" + attemptId,
          { type: "refund", label: "↩️ Refund: bot game bet" });
      } catch (ignored) {}
    }
    botError("Could not join the game. Please try again.");
  } finally {
    botBusy = false;
    renderGameSelections();
    renderBotGames();
  }
}

async function drawBotCard() {
  if (botBusy || gameBusy) return;
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  const roomId = currentRoom.id;
  botBusy = true;
  botError("");
  renderBotGames();
  try {
    const snap = await botGameRef(roomId).once("value");
    const game = snap.exists() ? snap.val() : null;
    if (!game || game.phase !== "drawing")
      return botError(game && game.type === "ludo"
        ? "🏁 Ludo rolls automatically — watch the race in 🎮 Games!"
        : "No card draw is open right now.");
    const player = game.players && game.players[myUid];
    if (!player || !player.alive)
      return botError("You are not an active player in this game.");
    if (player.card)
      return botError("You already drew " + player.card.label + " this round.");
    const card = game.type === "cricket" ? randomCricketCard() : randomLowCard();
    const result = await botGameRef(roomId).transaction((current) =>
      drawBotGameState(current, myUid, card, now()));
    if (!result.committed)
      return botError("Your draw did not go through — you may have already drawn.");
    toast(botGameIcon(game.type) + " You drew " + card.label + "!");
    await processBotGameQueues(roomId);
    await botGameTick(roomId, true);
  } catch (e) {
    botError("Could not draw a card. Please try again.");
  } finally {
    botBusy = false;
    renderBotGames();
  }
}

async function attackBotGame() {
  if (botBusy || gameBusy) return;
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  const roomId = currentRoom.id;
  botBusy = true;
  botError("");
  renderBotGames();
  try {
    const snap = await botGameRef(roomId).once("value");
    const game = snap.exists() ? snap.val() : null;
    if (!game || game.type !== "gurkha" || game.phase !== "battle")
      return botError("No Gurkha Battle is fighting right now.");
    const player = game.players && game.players[myUid];
    if (!player || !player.alive)
      return botError("You are not an alive warrior in this battle.");
    if (game.turnUid !== myUid) {
      const turn = game.players[game.turnUid];
      return botError("⏳ Wait for your turn" +
        (turn ? " — " + turn.name + " attacks now." : "."));
    }
    const result = await botGameRef(roomId).transaction((current) =>
      attackBotGameState(current, myUid, now()));
    if (!result.committed)
      return botError("Your attack did not go through — turn may have moved.");
    toast("⚔️ Khukuri strike!");
    await processBotGameQueues(roomId);
    await botGameTick(roomId, true);
  } catch (e) {
    botError("Could not attack. Please try again.");
  } finally {
    botBusy = false;
    renderBotGames();
  }
}


/* Solo play: host can add one house-funded Bot Warrior during
   joining, so Gurkha Battle works even when nobody else is in
   the room. Bot bet joins the pot; if the bot wins, its prize
   goes to the house (see finishBotGameState). */
async function addBotWarrior() {
  if (botBusy || gameBusy) return;
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  const roomId = currentRoom.id;
  botBusy = true; botError(""); renderBotGames();
  try {
    const result = await botGameRef(roomId).transaction((current) => {
      if (!current || current.type !== "gurkha" ||
          current.phase !== "joining" || current.hostUid !== myUid ||
          current.players[BOT_WARRIOR_UID] ||
          Object.keys(current.players).length >= BOT_GURKHA_MAX_PLAYERS)
        return;
      const state = botClone(current);
      state.players[BOT_WARRIOR_UID] = {
        name: "🤖 Bot Warrior", avatar: "🤖", color: "#7f1d2d",
        role: "", level: 1, alive: true, card: null, runs: 0,
        umpire: false, pos: 0, hp: BOT_GURKHA_HP, shield: false,
        joinedAt: now(), betPaid: state.bet
      };
      state.pot = (state.pot || 0) + state.bet;
      state.lastActionAt = now();
      addBotEvent(state,
        "🤖 Bot Warrior joined Gurkha Battle (pot " + state.pot +
        " credits). Host can tap ▶️ Start Battle Now!",
        now(), "join");
      return state;
    });
    if (!result.committed)
      return botError("Bot Warrior can be added by the host while joining is open.");
    toast("🤖 Bot Warrior added! Tap ▶️ Start Battle Now");
    await processBotGameQueues(roomId);
  } catch (e) {
    botError("Could not add Bot Warrior. Please try again.");
  } finally {
    botBusy = false; renderBotGames();
  }
}
/* Host shortcut: skip the rest of the 30s joining wait. */
async function startBattleNow() {
  if (botBusy || gameBusy) return;
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  const roomId = currentRoom.id;
  botBusy = true; botError(""); renderBotGames();
  try {
    const result = await botGameRef(roomId).transaction((current) => {
      if (!current || current.type !== "gurkha" ||
          current.phase !== "joining" || current.hostUid !== myUid ||
          Object.keys(current.players || {}).length < 2) return;
      const state = botClone(current);
      state.phaseEndsAt = now() - 1;
      return state;
    });
    if (!result.committed)
      return botError("Need at least 2 warriors — wait for a friend or add 🤖 Bot Warrior.");
    await botGameTick(roomId, true);
  } catch (e) {
    botError("Could not start the battle. Please try again.");
  } finally {
    botBusy = false; renderBotGames();
  }
}

/* ---- Gurkha Patti live flow (sealed deal + betting) ---- */
async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map(b => b.toString(16).padStart(2, "0")).join("");
}
function pattiSeedKey(gameId) { return "heychum_patti_seed_" + gameId; }
function newPattiSeed() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}
// No free opening (v20e): !start only shows the betting panel and
// prompts for the first bet, which is what opens the round.
function promptPattiBet() {
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  if (!isGameEnabledInRoom(currentRoom, "patti"))
    return botError(gamesBlockedMessage(currentRoom));
  $("games-modal").classList.remove("hidden");
  selectGameTab("patti");
  renderGameSelections();
  if (botGame && botGame.type === "patti" && botGame.phase === "betting")
    toast("🗡️ Betting is open — pick a tile and amount, then tap Place Bet, or type !bet r 500 / !bet b 500");
  else if (botGame && botGame.phase !== "finished")
    botError("A " + botGameTitle(botGame.type) +
      " game is already running in this room.");
  else
    toast("🗡️ Pick a tile and amount, then tap Start & Bet — your first bet opens the round! Or type !bet r 500 / !bet b 500");
}
async function placePattiBet(option, amountOverride) {
  if (botBusy || gameBusy) return;
  if (!currentRoom || !me) return toast("Join a chat room to play games 🎮");
  if (!isGameEnabledInRoom(currentRoom, "patti"))
    return botError(gamesBlockedMessage(currentRoom));
  const amount = amountOverride != null
    ? Math.floor(Number(amountOverride)) : readCustomBet("patti");
  if (amount === null) return;
  const pattiMax = coinControlBetMax(coinControl, BOT_PATTI_MAX_BET);
  if (!Number.isInteger(amount) || amount < BOT_PATTI_MIN_BET ||
      amount > pattiMax)
    return botError("Each bet must be 🪙 " + BOT_PATTI_MIN_BET +
      " – " + pattiMax + ".");
  if ((me.credits || 0) < amount)
    return botError("Not enough credits — you need 🪙 " +
      fmtCredits(amount) + " but have 🪙 " + fmtCredits(me.credits) + ".");
  if (!PATTI_OPTIONS[option])
    return botError("Pick a bet tile first — R Red, B Blue or a hand.");
  const roomId = currentRoom.id;
  botBusy = true;
  botError("");
  renderBotGames();
  let debited = false, committed = false, betId = "";
  try {
    const snap = await botGameRef(roomId).once("value");
    const game = snap.exists() ? snap.val() : null;
    if (game && game.phase !== "finished" &&
        !(game.type === "patti" && game.phase === "betting"))
      return botError("A " + botGameTitle(game.type) +
        " game is already running in this room.");
    // No round open? This bet opens one (no free opening): seal a
    // fresh deal now, create the round and place the bet in the
    // same transaction, so a round never exists without a bet.
    const newGameId = "patti_" + now().toString(36) + "_" +
      Math.random().toString(36).slice(2, 8);
    const seed = newPattiSeed();
    const seedHash = await sha256Hex(seed);
    betId = newGameId + "_bet_" + myUid + "_" + now().toString(36) +
      "_" + Math.random().toString(36).slice(2, 7);
    debited = await debitCreditsOnce(amount, "debit_" + betId,
      { type: "game_bot",
        label: "🗡️ Gurkha Patti bet · " + PATTI_OPTIONS[option].label });
    if (!debited) return botError("Not enough credits for this bet.");
    let rejectReason = "";
    const result = await botGameRef(roomId).transaction((current) => {
      if (current && current.type === "patti" &&
          current.phase === "betting") {
        const placed = placePattiBetState(current, myUid,
          botPlayerSnapshot(), option, amount, now(), betId, coinControl.betMax);
        if (placed.error) { rejectReason = placed.error; return; }
        return placed.state;
      }
      if (current && current.phase !== "finished") {
        rejectReason = "A " + botGameTitle(current.type) +
          " game is already running in this room.";
        return;
      }
      const opened = createPattiGameState(myUid, botPlayerSnapshot(),
        now(), newGameId, seedHash, current);
      const placed = placePattiBetState(opened, myUid,
        botPlayerSnapshot(), option, amount, now(), betId, coinControl.betMax);
      if (placed.error) { rejectReason = placed.error; return; }
      return placed.state;
    });
    committed = result.committed;
    if (!committed) {
      await creditUserOnce(myUid, amount, 0, "refund_" + betId,
        { type: "refund", label: "↩️ Refund: Gurkha Patti bet" });
      return botError((rejectReason || "Betting just closed.") +
        " Your bet was refunded.");
    }
    const after = result.snapshot.exists() ? result.snapshot.val() : null;
    const openedRound = !!(after && after.gameId === newGameId &&
      after.hostUid === myUid);
    if (openedRound) {
      // The secret seed stays on the opener's device until reveal;
      // only its SHA-256 fingerprint is shared before betting.
      try { localStorage.setItem(pattiSeedKey(newGameId), seed); }
      catch (e) {}
    }
    const firstBet = !after ||
      pattiBetEntries(after).filter(b => b.uid === myUid).length <= 1;
    if (firstBet) {
      awardCycleTask(myUid, "gamesCount", 1);
      recordGamePlayed();
    }
    recordGameLog({ game: "patti", name: "Gurkha Patti", icon: "🗡️",
      bet: amount, contestPlayed: firstBet ? 1 : 0,
      result: "Bet " + PATTI_OPTIONS[option].label });
    payTrailCommission(amount, "placed a game bet");
    gameState.patti.option = option;
    selectGameTab("patti");
    toast((openedRound
      ? "🗡️ Round opened with your bet: 🪙 "
      : "🗡️ Bet placed: 🪙 ") + fmtCredits(amount) + " on " +
      PATTI_OPTIONS[option].label + " (" +
      PATTI_OPTIONS[option].mult + "×)!" +
      (openedRound ? " Betting open 60s!" : ""));
    await processBotGameQueues(roomId);
  } catch (e) {
    if (debited && !committed && betId) {
      try {
        await creditUserOnce(myUid, amount, 0, "refund_" + betId,
          { type: "refund", label: "↩️ Refund: Gurkha Patti bet" });
      } catch (ignored) {}
    }
    botError("Could not place the bet. Please try again.");
  } finally {
    botBusy = false;
    renderGameSelections();
    renderBotGames();
  }
}
// The opener's device reveals the seed once betting closes; the
// hash check inside the transaction proves it is the sealed deal.
let pattiRevealBusy = false;
async function maybeRevealPatti(roomId, gameOverride) {
  const game = gameOverride || botGame;
  if (pattiRevealBusy || !game || game.type !== "patti" ||
      game.phase !== "revealWait") return;
  let seed = "";
  try { seed = localStorage.getItem(pattiSeedKey(game.gameId)) || ""; }
  catch (e) {}
  if (!seed) return; // not the opener — grace timer refunds if stuck
  pattiRevealBusy = true;
  try {
    const hash = await sha256Hex(seed);
    if (hash !== game.seedHash) return;
    const result = await botGameRef(roomId).transaction((current) => {
      if (!current || current.gameId !== game.gameId ||
          current.type !== "patti" || current.phase !== "revealWait" ||
          current.seedHash !== hash) return;
      return settlePattiState(current, seed, now()) || undefined;
    });
    if (result.committed) {
      try { localStorage.removeItem(pattiSeedKey(game.gameId)); }
      catch (e) {}
      await processBotGameQueues(roomId);
    }
  } catch (e) { /* next tick retries */ }
  finally { pattiRevealBusy = false; }
}
async function verifyPattiDeal() {
  const game = botGame;
  if (!game || game.type !== "patti" || !game.seed)
    return toast("Seed is revealed after the result 🔒");
  try {
    const hash = await sha256Hex(game.seed);
    const deal = pattiDealFromSeed(game.seed);
    const same = JSON.stringify(deal) === JSON.stringify(game.cards);
    toast(hash === game.seedHash && same
      ? "✅ Verified! Seed matches the sealed fingerprint and rebuilds the exact cards."
      : "⚠️ Verification failed — please report this round to Staff.");
  } catch (e) {
    toast("Could not verify on this device.");
  }
}

async function handleBotCommand(text) {
  const clean = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (clean === "!j" || clean === "!join") {
    const uiType = botGame ? botUiType(botGame.type) : "lowcard";
    if (botGame && botGame.phase === "joining" &&
        !isGameEnabledInRoom(currentRoom, uiType)) {
      toast(gamesBlockedMessage(currentRoom));
      return true;
    }
    joinBotGame(); return true;
  }
  if (clean === "!d" || clean === "!draw") { drawBotCard(); return true; }
  if (clean === "!attack") { attackBotGame(); return true; }
  const bidCmd = clean.match(/^!bid ([\d,]+)$/);
  if (bidCmd) {
    if (!isGameEnabledInRoom(currentRoom, "gurkha")) {
      toast("!bid works in Official Gurkha Battle room ⚔️");
      return true;
    }
    const bet = Number(bidCmd[1].replace(/,/g, ""));
    if (!validBetAmount(bet)) {
      toast(betMaxMessage() + " e.g. !bid 1000");
      return true;
    }
    gameState.gurkha.bet = bet;
    $("games-modal").classList.remove("hidden");
    renderGameSelections();
    selectGameTab("gurkha");
    if (botGame && botGame.phase === "joining") joinBotGame();
    else startBotGame("gurkha", bet);
    return true;
  }
  if (clean === "!start" || clean === "!start patti") {
    promptPattiBet();
    return true;
  }
  const betCmd = clean.match(/^!(?:bet|bt) ([a-z-]+) ([\d,]+)$/);
  if (betCmd) {
    const option = pattiOptionKey(betCmd[1]);
    const amount = Number(betCmd[2].replace(/,/g, ""));
    if (!option) {
      toast("Bet options: r/red, b/blue, jutt, color, run, doublerun, tirel — e.g. !bet r 500");
      return true;
    }
    if (!isGameEnabledInRoom(currentRoom, "patti")) {
      toast(gamesBlockedMessage(currentRoom));
      return true;
    }
    $("games-modal").classList.remove("hidden");
    selectGameTab("patti");
    placePattiBet(option, amount);
    return true;
  }
  if (clean.startsWith("!bet") || clean.startsWith("!bt")) {
    toast("Use !bet r 500 (Red), !bet b 500 (Blue) or !bet tirel 100 (jutt, color, run, doublerun)");
    return true;
  }
  const start = clean.match(/^!start (lowcard|cricket|ludo|gurkha)(?: (\d+))?$/);
  if (start) {
    const uiType = start[1] === "cricket" ? "cricketbot" : start[1];
    if (!isGameEnabledInRoom(currentRoom, uiType)) {
      toast(gamesBlockedMessage(currentRoom));
      return true;
    }
    const bet = start[2] ? Number(start[2]) : gameState[uiType].bet;
    if (!validBetAmount(bet)) {
      toast(betMaxMessage() + " e.g. !start lowcard 777");
      return true;
    }
    gameState[uiType].bet = bet;
    $("games-modal").classList.remove("hidden");
    renderGameSelections();
    selectGameTab(uiType);
    startBotGame(uiType, bet);
    return true;
  }
  if (clean.startsWith("!start")) {
    toast("Use !bet r 500 / !bet b 500 (Gurkha Patti), !start lowcard 50, !start cricket 50, !start ludo 50 or !start gurkha 1000");
    return true;
  }
  return false;
}

async function claimBotQueueItem(roomId, collection, id, doneField) {
  const result = await botGameRef(roomId).transaction((current) => {
    if (!current || !current[collection] || !current[collection][id]) return;
    const item = current[collection][id];
    if (item[doneField]) return;
    if (item.claimedBy && now() - (item.claimedAt || 0) < 15000) return;
    const next = botClone(current);
    next[collection][id].claimedBy = myUid;
    next[collection][id].claimedAt = now();
    return next;
  });
  return result.committed;
}
async function markBotQueueItem(roomId, collection, id, doneField) {
  await botGameRef(roomId).transaction((current) => {
    if (!current || !current[collection] || !current[collection][id]) return;
    const next = botClone(current);
    next[collection][id][doneField] = true;
    next[collection][id].claimedBy = "";
    next[collection][id].claimedAt = 0;
    return next;
  });
}
async function releaseBotQueueItem(roomId, collection, id) {
  await botGameRef(roomId).transaction((current) => {
    if (!current || !current[collection] || !current[collection][id]) return;
    const next = botClone(current);
    next[collection][id].claimedBy = "";
    next[collection][id].claimedAt = 0;
    return next;
  });
}

async function processBotGameQueues(roomId) {
  if (botProcessBusy || !myUid) return;
  botProcessBusy = true;
  try {
    const snap = await botGameRef(roomId).once("value");
    if (!snap.exists()) return;
    const game = snap.val();

    const events = Object.values(game.events || {})
      .filter(e => !e.announced)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, 30);
    for (const event of events) {
      if (!await claimBotQueueItem(roomId, "events", event.id, "announced")) continue;
      try {
        await db.ref("rooms/" + roomId + "/messages").push({
          system: true, game: true, bot: true, botEventId: event.id,
          text: event.text, ts: now()
        });
        await markBotQueueItem(roomId, "events", event.id, "announced");
      } catch (e) {
        await releaseBotQueueItem(roomId, "events", event.id);
      }
    }

    const payouts = Object.values(game.pendingPayouts || {})
      .filter(p => !p.done)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(0, 30);
    for (const payout of payouts) {
      if (!await claimBotQueueItem(roomId, "pendingPayouts", payout.id, "done")) continue;
      try {
        let paid;
        if (payout.reason === "housebank") {
          // Gurkha Patti house settlement: positive = house profit
          // (losing bets), negative = house pays the winnings gap.
          const founderUid = await resolveFounderUid();
          if (!founderUid) paid = true;
          else if (payout.amount > 0) paid = await creditHouseFee(
            payout.amount, "bank_" + payout.gameId, {
              gameId: payout.gameId, type: "patti",
              pot: payout.pot != null ? payout.pot : (game.pot || 0),
              ts: payout.createdAt || now(), roomId
            });
          else paid = await creditUserOnce(founderUid, payout.amount, 0,
            "bank_" + payout.gameId,
            { type: "house_fee",
              label: "🏦 Gurkha Patti house payout" });
          if (paid && payout.amount < 0)
            await recordHouseFee("bank_" + payout.gameId, {
              gameId: payout.gameId, type: "patti",
              pot: payout.pot != null ? payout.pot : (game.pot || 0),
              fee: payout.amount, ts: payout.createdAt || now(), roomId
            });
        } else if (payout.reason === "housefee") {
          // Resolve the founder now; no founder account = fee skipped.
          // Ledger key fee_{gameId} makes retries idempotent.
          const founderUid = await resolveFounderUid();
          paid = !founderUid || await creditHouseFee(
            payout.amount, "fee_" + payout.gameId, {
              gameId: payout.gameId,
              type: payout.gameType || game.type,
              pot: payout.pot != null ? payout.pot : (game.pot || 0),
              ts: payout.createdAt || now(), roomId
            });
        } else {
          const gameLabel = botGameIcon(game.type) + " " + botGameTitle(game.type);
          paid = await creditUserOnce(
            payout.uid, payout.amount, payout.xp || 0, "payout_" + payout.id,
            payout.reason === "refund"
              ? { type: "refund", label: "↩️ Refund: " + gameLabel + " bet" }
              : payout.reason === "patti"
              ? { type: "game_bot", label: gameLabel + " winnings 🗡️" }
              : payout.reason === "xp"
              ? { type: "game_bot", label: gameLabel + " warrior XP ⚔️" }
              : { type: "game_bot", label: gameLabel + " winnings 🏆" });
        }
        if (paid && (payout.reason === "winner" ||
            payout.reason === "patti") && payout.uid) {
          const wp = game.players && game.players[payout.uid];
          recordContestActivity(roomId, {
            key: "win_" + payout.id, uid: payout.uid,
            username: (wp && wp.name) ||
              (allUsers[payout.uid] && allUsers[payout.uid].username) ||
              "user",
            country: (allUsers[payout.uid] &&
              allUsers[payout.uid].country) || "",
            kind: "game", game: game.type, coins: 0,
            played: 0, won: 1, ts: payout.createdAt || now() });
        }
        if (paid) await markBotQueueItem(roomId, "pendingPayouts", payout.id, "done");
        else await releaseBotQueueItem(roomId, "pendingPayouts", payout.id);
      } catch (e) {
        await releaseBotQueueItem(roomId, "pendingPayouts", payout.id);
      }
    }

    if (game.phase === "finished" && game.winners && game.winners.includes(myUid) &&
        botFinishedToastId !== game.gameId &&
        now() - (game.finishedAt || 0) < 120000) {
      botFinishedToastId = game.gameId;
      toast("🏆 You won the " + botGameTitle(game.type) + " pot!");
    }
  } catch (e) {
    // The next 1-second tick retries queue processing.
  } finally {
    botProcessBusy = false;
  }
}

let botTransitionAttemptKey = "";
let botTransitionAttemptAt = 0;
async function botGameTick(roomId, force) {
  // v20s: background room tabs keep ticking; only the visible
  // room renders its game pane.
  const tab = findChatTab(chatTabKeyOf("room", roomId));
  if (!tab) return;
  const visible = isChatTabVisible(tab);
  if (visible) renderBotGames();
  const game = tab.botGame;
  if (!game) return;

  const alive = botAlivePlayers(game);
  const allDrawn = game.phase === "drawing" &&
    (alive.length <= 1 || alive.every(p => p.card));
  const due = game.phase !== "finished" && now() >= (game.phaseEndsAt || 0);
  const stuck = game.phase !== "finished" &&
    (!game.phaseEndsAt || !["joining", "drawing", "roundEnd", "playing", "battle", "betting", "revealWait", "revealing"].includes(game.phase)) &&
    now() - (game.createdAt || 0) > BOT_STUCK_MS;

  if (game.type === "patti" && game.phase === "revealWait")
    maybeRevealPatti(roomId, game);
  if ((due || allDrawn || stuck) && !botTransitionBusy) {
    const key = [game.gameId, game.phase, game.round, game.phaseEndsAt, allDrawn, game.turnUid || "", game.attacks || 0].join("|");
    if (force || key !== botTransitionAttemptKey || now() - botTransitionAttemptAt > 2000) {
      botTransitionAttemptKey = key;
      botTransitionAttemptAt = now();
      botTransitionBusy = true;
      try {
        const captured = {
          gameId: game.gameId, phase: game.phase,
          round: game.round, phaseEndsAt: game.phaseEndsAt
        };
        await botGameRef(roomId).transaction((current) => {
          if (!current || current.gameId !== captured.gameId ||
              current.phase !== captured.phase || current.round !== captured.round ||
              current.phaseEndsAt !== captured.phaseEndsAt) return;
          return advanceBotGameState(current, now()) || undefined;
        });
      } catch (e) {
        // Another client may have advanced it; the listener will refresh us.
      } finally {
        botTransitionBusy = false;
      }
    }
  }
  const hasPending =
    Object.values(game.events || {}).some(e => !e.announced) ||
    Object.values(game.pendingPayouts || {}).some(p => !p.done);
  if (hasPending || force) await processBotGameQueues(roomId);
}

function botPhaseLabel(game) {
  if (!game) return "";
  if (game.phase === "joining") return "Joining open";
  if (game.phase === "drawing") return "Round " + game.round + " · draw your card";
  if (game.phase === "roundEnd") return "Round " + game.round + " result";
  if (game.phase === "battle") {
    const turn = game.players && game.players[game.turnUid];
    return "Round " + game.round + " · " +
      botAlivePlayers(game).length + " warriors alive" +
      (turn ? " · ⚔️ " + turn.name + "'s turn" : "");
  }
  if (game.phase === "playing") {
    const turn = game.players && game.players[game.turnUid];
    return "Roll " + ((game.rolls || 0) + 1) + "/" + BOT_LUDO_MAX_ROLLS +
      (turn ? " · " + turn.name + "'s turn" : "");
  }
  if (game.phase === "betting") return "Betting open";
  if (game.phase === "revealWait") return "Betting closed · revealing…";
  if (game.phase === "revealing") return "Revealing cards…";
  if (game.cancelled) return "Cancelled · bets refunded";
  return "Finished";
}
function botCardHTML(game, player) {
  if (game.type === "gurkha") {
    const hp = player.hp != null ? player.hp : BOT_GURKHA_HP;
    return `<span class="bot-card${player.alive ? "" : " out"}">${player.alive ? "❤️ " + hp : "💀"}${player.shield ? " 🛡️" : ""}</span>`;
  }
  if (game.type === "ludo") {
    const pos = player.pos || 0;
    const last = game.lastRoll;
    const dice = last && player.uid === last.uid
      ? " 🎲" + last.roll : "";
    return `<span class="bot-card${pos >= BOT_LUDO_TRACK ? " umpire" : ""}">${pos >= BOT_LUDO_TRACK ? "🏆" : "♟️ " + pos}${dice}</span>`;
  }
  if (!player.card) {
    return `<span class="bot-card waiting">${player.alive ? "🂠" : "💀"}</span>`;
  }
  const card = player.card;
  let cls = "";
  if (game.type === "lowcard" && (card.suit === "♥" || card.suit === "♦")) cls = " red";
  if (game.type === "cricket" && card.kind === "out") cls = " out";
  if (game.type === "cricket" && card.kind === "umpire") cls = " umpire";
  return `<span class="bot-card${cls}">${esc(card.label)}</span>`;
}
function gurkhaStatusHTML(game) {
  const seconds = game.phase === "finished" ? 0
    : Math.max(0, Math.ceil(((game.phaseEndsAt || 0) - now()) / 1000));
  const players = botPlayerEntries(game)
    .sort((a, b) => ((b.hp != null ? b.hp : BOT_GURKHA_HP) -
      (a.hp != null ? a.hp : BOT_GURKHA_HP)) ||
      ((a.joinedAt || 0) - (b.joinedAt || 0)));
  const winnerNames = (game.winners || [])
    .map(uid => game.players[uid] && game.players[uid].name).filter(Boolean);
  const log = (game.battleLog || []).slice(-8);
  return `
    <div class="gurkha-banner">
      <div class="prayer-flags" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
      <div class="gurkha-banner-title">🏔️🇳🇵 Gurkha Battle ⚔️</div>
      <div class="gurkha-banner-sub">${esc(botPhaseLabel(game))} · Host ${esc(game.hostName)} · Bet 🪙 ${fmtCredits(game.bet)}</div>
      <div class="gurkha-pot">🏆 Pot 🪙 ${fmtCredits(game.pot)}${game.phase === "finished" ? "" : " · ⏳ " + seconds + "s"}</div>
      ${winnerNames.length && game.phase === "finished"
        ? `<div class="gurkha-winner">👑🏆 ${esc(winnerNames.join(", "))} wins the battle!</div>` : ""}
      ${game.cancelled ? `<div class="gurkha-winner">↩️ Battle cancelled — bets refunded</div>` : ""}
    </div>
    <div class="bot-players">
      ${players.map(p => {
        const hp = p.hp != null ? p.hp : BOT_GURKHA_HP;
        const pct = Math.max(0, Math.min(100, hp));
        return `
        <div class="bot-player${p.alive ? "" : " eliminated"}${game.phase === "battle" && game.turnUid === p.uid ? " gurkha-turn" : ""}">
          ${avatarHTML(p)}
          <div class="bot-player-info">
            <div class="bot-player-name">${p.alive ? "⚔️" : "💀"} ${esc(p.name)}${roleBadge(p.role)}${p.uid === game.hostUid ? " · host" : ""}${p.uid === myUid ? " · you" : ""}${p.shield ? " 🛡️" : ""}</div>
            <div class="bot-player-sub">${game.phase === "joining" ? "joined the battle" :
              p.alive ? (game.phase === "battle" && game.turnUid === p.uid
                ? "⚔️ attacking now…" : "still fighting")
              : "💀 eliminated"}</div>
            <div class="gurkha-hp"><div class="gurkha-hp-fill${pct <= 25 ? " low" : pct <= 55 ? " mid" : ""}" style="width:${pct}%"></div><span>HP ${hp}/${BOT_GURKHA_HP}</span></div>
          </div>
          ${botCardHTML(game, p)}
        </div>`;
      }).join("")}
    </div>
    ${log.length ? `<div class="gurkha-log"><div class="gurkha-log-title">⚔️ Battle log</div>${log.map(line => `<div class="gurkha-log-line">${esc(line)}</div>`).join("")}</div>` : ""}`;
}
function pattiCardHTML(card, shown) {
  if (!shown || !card)
    return `<span class="patti-card patti-card-back">🂠</span>`;
  const red = card.suit === "♥" || card.suit === "♦";
  return `<span class="patti-card${red ? " red" : ""}">${esc(card.label)}</span>`;
}
function pattiStatusHTML(game) {
  const seconds = game.phase === "finished" ? 0
    : Math.max(0, Math.ceil(((game.phaseEndsAt || 0) - now()) / 1000));
  const bets = pattiBetEntries(game);
  const totals = {};
  bets.forEach(b => { totals[b.option] = (totals[b.option] || 0) + b.amount; });
  let shownCount = 0;
  if (game.phase === "finished") shownCount = 6;
  else if (game.phase === "revealing")
    shownCount = Math.min(6,
      Math.floor((now() - (game.revealAt || now())) / 900) + 1);
  const sideHTML = (side, label, handName) => {
    const cards = game.cards ? game.cards[side] : [null, null, null];
    const winner = game.phase === "finished" && game.winningSide === side;
    return `
    <div class="patti-side patti-side-${side}${winner ? " winner" : ""}">
      <div class="patti-side-name">${label}${winner ? " 👑" : ""}</div>
      <div class="patti-cards">${cards.map((card, i) =>
        pattiCardHTML(card, shownCount > i * 2 + (side === "blue" ? 1 : 0))
      ).join("")}</div>
      <div class="patti-side-hand">${game.phase === "finished"
        ? esc(handName || "") : "🪙 " + fmtCredits(totals[side] || 0) + " bet"}</div>
    </div>`;
  };
  const roadmap = (game.roadmap || []).slice(-14);
  return `
    <div class="patti-banner">
      <div class="prayer-flags" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
      <div class="patti-banner-title">🏔️🗡️ Gurkha Patti 🇳🇵</div>
      <div class="patti-banner-sub">${esc(botPhaseLabel(game))} · Opened by ${esc(game.hostName)}${game.phase === "betting" ? " · ⏳ " + seconds + "s to bet" : ""}</div>
      <div class="patti-pot">🎲 Total bets 🪙 ${fmtCredits(game.pot || 0)} · ${bets.length} bet${bets.length === 1 ? "" : "s"}</div>
      ${game.phase === "finished" && !game.cancelled
        ? `<div class="patti-winner">👑 ${game.winningSide === "red" ? "🔴 R · Red" : "🔵 B · Blue"} wins with ${esc(game.winningHandName)}! Paid 🪙 ${fmtCredits(game.totalPayout || 0)}</div>` : ""}
      ${game.cancelled ? `<div class="patti-winner">↩️ Round cancelled — every bet refunded</div>` : ""}
    </div>
    <div class="patti-sides">
      ${sideHTML("red", "🔴 R · Red", game.redHandName)}
      <div class="patti-vs">VS</div>
      ${sideHTML("blue", "🔵 B · Blue", game.blueHandName)}
    </div>
    <div class="patti-seal">${game.seed
      ? `🔓 Seed <code>${esc(String(game.seed).slice(0, 16))}…</code> <button type="button" class="btn-soft patti-verify-btn" data-patti-verify="1">✅ Verify deal</button>`
      : `🔒 Sealed deal fingerprint <code>${esc(String(game.seedHash || "").slice(0, 16))}…</code>`}</div>
    ${roadmap.length ? `<div class="patti-roadmap"><span class="patti-roadmap-title">🗺️ Recent winners</span>${roadmap.map(r =>
      `<span class="patti-road-dot ${r.side}" title="${esc(r.handName || "")}">${r.side === "red" ? "R" : "B"}</span>`).join("")}</div>` : ""}`;
}
function renderPattiTiles() {
  document.querySelectorAll("[data-patti-option]").forEach(tile =>
    tile.classList.toggle("selected",
      gameState.patti.option === tile.dataset.pattiOption));
  const game = botGame && botGame.type === "patti" ? botGame : null;
  const totals = {};
  if (game) pattiBetEntries(game).forEach(b => {
    totals[b.option] = (totals[b.option] || 0) + b.amount;
  });
  document.querySelectorAll("[data-patti-total]").forEach(el => {
    const total = totals[el.dataset.pattiTotal] || 0;
    el.textContent = total ? "🪙 " + fmtCredits(total) + " bet" : "";
  });
  const myBetsEl = $("patti-my-bets");
  if (myBetsEl) {
    const mine = game
      ? pattiBetEntries(game).filter(b => b.uid === myUid) : [];
    myBetsEl.innerHTML = mine.length
      ? `<div class="patti-my-title">🎯 My bets (${mine.length}/${BOT_PATTI_MAX_BETS} · 🪙 ${fmtCredits(mine.reduce((s, b) => s + b.amount, 0))})</div>` +
        mine.map(b => `<div class="patti-my-row"><span>${PATTI_OPTIONS[b.option].label}</span><b>🪙 ${fmtCredits(b.amount)} · ${PATTI_OPTIONS[b.option].mult}×</b></div>`).join("")
      : "";
  }
}
function botStatusHTML(uiType) {
  const type = botTypeFromUi(uiType);
  const game = botGame;
  if (!game) {
    return `<p class="bot-empty">No bot game running in this room. Start one above, then friends can join from 🎮 Games or by typing <b>!j</b>.</p>`;
  }
  if (game.type !== type) {
    return `<p class="bot-empty">${game.phase === "finished" ? "The last game was" : "A"} <b>${botGameIcon(game.type)} ${botGameTitle(game.type)}</b> game ${game.phase === "finished" ? "in this room." : "is running in this room. Open its tab to join."}</p>`;
  }
  if (game.type === "gurkha") return gurkhaStatusHTML(game);
  if (game.type === "patti") return pattiStatusHTML(game);
  const seconds = game.phase === "finished" ? 0
    : Math.max(0, Math.ceil(((game.phaseEndsAt || 0) - now()) / 1000));
  const players = botPlayerEntries(game);
  const winnerNames = (game.winners || [])
    .map(uid => game.players[uid] && game.players[uid].name).filter(Boolean);
  return `
    <div class="bot-status-head">
      <div>
        <div class="bot-status-title">${botGameIcon(game.type)} ${botGameTitle(game.type)} · ${esc(botPhaseLabel(game))}</div>
        <div class="bot-status-sub">Host ${esc(game.hostName)} · Bet 🪙 ${game.bet} · Pot <span class="bot-pot">🪙 ${game.pot}</span>${winnerNames.length ? " · 🏆 " + esc(winnerNames.join(", ")) : ""}</div>
      </div>
      ${game.phase === "finished" ? "" : `<span class="bot-countdown">⏳ ${seconds}s</span>`}
    </div>
    <div class="bot-players">
      ${players.map(p => `
        <div class="bot-player${p.alive ? "" : " eliminated"}">
          ${avatarHTML(p)}
          <div class="bot-player-info">
            <div class="bot-player-name">${esc(p.name)}${roleBadge(p.role)}${p.uid === game.hostUid ? " · host" : ""}${p.uid === myUid ? " · you" : ""}</div>
            <div class="bot-player-sub">${game.type === "ludo"
              ? "🏁 " + (p.pos || 0) + "/" + BOT_LUDO_TRACK + " · " +
                Math.round(((p.pos || 0) / BOT_LUDO_TRACK) * 100) + "%" +
                (game.phase === "joining" ? " · joined"
                  : game.phase === "playing" && game.turnUid === p.uid
                    ? " · 🎲 rolling…" : "")
              : p.alive
              ? (game.type === "cricket"
                  ? (p.runs || 0) + " runs" + (p.umpire ? " · 🛡️ 3rd Umpire" : "") +
                    (game.phase === "drawing" && !p.card ? " · waiting to draw" : "")
                  : (game.phase === "joining" ? "joined" :
                     game.phase === "drawing" && !p.card ? "waiting to draw" : "still in"))
              : "💀 eliminated" + (game.type === "cricket" ? " · " + (p.runs || 0) + " runs" : "")}</div>
            ${game.type === "ludo" ? `<div class="ludo-track"><div class="ludo-fill" style="width:${Math.min(100, Math.round(((p.pos || 0) / BOT_LUDO_TRACK) * 100))}%"></div><span class="ludo-token" style="left:${Math.min(100, Math.round(((p.pos || 0) / BOT_LUDO_TRACK) * 100))}%">♟️</span></div>` : ""}
          </div>
          ${botCardHTML(game, p)}
        </div>`).join("")}
    </div>`;
}
function renderBotGames() {
  const lowStatus = $("lowcard-status");
  const cricketStatus = $("cricketbot-status");
  const ludoStatus = $("ludo-status");
  const gurkhaStatus = $("gurkha-status");
  const pattiStatus = $("patti-status");
  if (!lowStatus || !cricketStatus || !ludoStatus || !gurkhaStatus || !pattiStatus) return;
  lowStatus.innerHTML = botStatusHTML("lowcard");
  cricketStatus.innerHTML = botStatusHTML("cricketbot");
  ludoStatus.innerHTML = botStatusHTML("ludo");
  gurkhaStatus.innerHTML = botStatusHTML("gurkha");
  pattiStatus.innerHTML = botStatusHTML("patti");
  renderPattiTiles();
  renderGameWinners();
  const active = !!(botGame && botGame.phase !== "finished");
  const pattiActive = !!(botGame && botGame.type === "patti" &&
    botGame.phase !== "finished");
  const pattiBetBtn = $("patti-bet-btn");
  if (pattiBetBtn) {
    const bettingOpen = pattiActive && botGame.phase === "betting";
    const blocked = active && !bettingOpen;
    pattiBetBtn.disabled = botBusy || gameBusy || blocked;
    pattiBetBtn.textContent = bettingOpen
      ? "🎯 Bet 🪙 " + fmtCredits(gameState.patti.bet) + " on " +
        PATTI_OPTIONS[gameState.patti.option].label
      : blocked
      ? "🎮 Another game is running in this room"
      : "🗡️ Start & Bet 🪙 " + fmtCredits(gameState.patti.bet) +
        " on " + PATTI_OPTIONS[gameState.patti.option].label;
  }
  document.querySelectorAll("[data-patti-option]").forEach(tile => {
    tile.disabled = botBusy || gameBusy || (active && !pattiActive) ||
      (pattiActive && botGame.phase !== "betting");
  });
  document.querySelectorAll('[data-game-bet="patti"]').forEach(chip => {
    chip.disabled = botBusy || gameBusy;
  });
  const pattiInput = $("patti-custom-bet");
  if (pattiInput) pattiInput.disabled = botBusy || gameBusy;

  const myPlayer = botGame && myUid && botGame.players ? botGame.players[myUid] : null;
  const controls = [
    ["lowcard", "lowcard"], ["cricketbot", "cricket"], ["ludo", "ludo"],
    ["gurkha", "gurkha"]
  ];
  controls.forEach(([uiType, type]) => {
    const isThisGame = active && botGame.type === type;
    const startBtn = $(uiType + "-start-btn");
    const joinBtn = $(uiType + "-join-btn");
    const drawBtn = $(uiType + "-draw-btn");
    if (startBtn) startBtn.disabled = botBusy || gameBusy || active;
    if (joinBtn) {
      joinBtn.disabled = botBusy || gameBusy || !isThisGame ||
        botGame.phase !== "joining" || !!myPlayer;
      joinBtn.textContent = isThisGame && botGame.phase === "joining" && !myPlayer
        ? "➕ Join for 🪙 " + fmtCredits(botGame.bet)
        : myPlayer && isThisGame ? "✅ Joined" : "➕ Join Game";
    }
    if (drawBtn) {
      drawBtn.disabled = botBusy || gameBusy || !isThisGame ||
        botGame.phase !== "drawing" || !myPlayer || !myPlayer.alive || !!myPlayer.card;
      drawBtn.textContent = myPlayer && myPlayer.card && isThisGame
        ? "✅ Drew " + myPlayer.card.label
        : type === "cricket" ? "🏏 Draw Card" : "🃏 Draw Card";
      // Ludo has no draw button (auto-rolls); drawBtn is null there.
    }
    if (uiType === "gurkha") {
      const hint = $("gurkha-hint");
      const botBtn = $("gurkha-bot-btn");
      const nowBtn = $("gurkha-start-now-btn");
      const count = isThisGame ? Object.keys(botGame.players || {}).length : 0;
      const secs = isThisGame
        ? Math.max(0, Math.ceil(((botGame.phaseEndsAt || 0) - now()) / 1000)) : 0;
      if (botBtn) botBtn.disabled = botBusy || gameBusy || !isThisGame ||
        botGame.phase !== "joining" || botGame.hostUid !== myUid ||
        !!(botGame.players && botGame.players[BOT_WARRIOR_UID]);
      if (nowBtn) nowBtn.disabled = botBusy || gameBusy || !isThisGame ||
        botGame.phase !== "joining" || botGame.hostUid !== myUid || count < 2;
      if (hint) {
        hint.textContent = !isThisGame
          ? (active ? "🎮 Another game is running in this room — wait for it to finish."
            : "Pick your bid (bet), tap ⚔️ Start, then friends tap Join — or add 🤖 Bot Warrior to play solo.")
          : botGame.phase === "joining"
            ? "⏳ Joining open " + secs + "s · " + count + " warrior(s) · bid 🪙 " +
              fmtCredits(botGame.bet) + " each" +
              (count < 2 ? " — need 1 more warrior (friend joins, or host adds 🤖 Bot Warrior)."
                : botGame.hostUid === myUid ? " — tap ▶️ Start Battle Now or wait."
                : " — battle starts when the timer ends.")
            : botGame.phase === "battle"
              ? (botGame.turnUid === myUid ? "⚔️ Your turn — tap ATTACK!"
                : "⏳ Battle fighting — wait for your turn.")
              : "";
      }
      const attackBtn = $("gurkha-attack-btn");
      if (attackBtn) {
        const myTurn = isThisGame && botGame.phase === "battle" &&
          botGame.turnUid === myUid && myPlayer && myPlayer.alive;
        attackBtn.disabled = botBusy || gameBusy || !myTurn;
        attackBtn.textContent = myTurn ? "⚔️ ATTACK!"
          : isThisGame && botGame.phase === "battle"
            ? "⏳ Wait your turn" : "⚔️ ATTACK";
        attackBtn.classList.toggle("gurkha-attack-ready", !!myTurn);
      }
    }
    document.querySelectorAll('[data-game-bet="' + uiType + '"]').forEach(chip => {
      chip.disabled = botBusy || gameBusy || active;
    });
    const betInput = $(uiType + "-custom-bet");
    if (betInput) betInput.disabled = botBusy || gameBusy || active;
  });
  updateBalanceDisplays();
}



/* ---------------- Game help + recent winners (v20c) ----------------
   Every official game pane gets an ⓘ How to play button (works
   before joining / betting) opening this sheet, plus a recent
   winners box. Bot-game winners are recorded in the room's
   botgame state (recentWinners, carried across rounds); solo
   winners come from my own gameLog. HeyChum own wording/design. */
const GAME_HELP = {
  lowcard: {
    title: "🃏 LowCard — How to play",
    sub: "Multiplayer pot game · last player standing wins",
    sections: [
      ["▶️ Start & join", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance) and tap <b>Start LowCard</b> — or type <b>!start lowcard 50</b> in chat. Joining stays open <b>30 seconds</b>; friends join with the <b>Join Game</b> button or <b>!j</b>. Everyone pays the same bet into the pot. Fewer than 2 players? The game cancels and every bet is refunded."],
      ["🃏 How a round works", "Each round, every player still in draws one card (tap <b>Draw Card</b> or type <b>!d</b>; you get 20 seconds, then the bot draws for you). Ace is high, 2 is the lowest card."],
      ["🏆 Win & lose", "The <b>lowest card is eliminated</b> each round. If everyone ties for lowest, nobody goes out and you redraw. The <b>last player standing wins the pot</b>."],
      ["💰 Payout & XP", "Winner takes <b>95% of the pot</b> — a 5% house fee goes to the Owner. Winner also earns <b>+20 XP</b>."]
    ]
  },
  cricketbot: {
    title: "🏏 Cricket Bot — How to play",
    sub: "Multiplayer pot game · score runs, dodge OUT",
    sections: [
      ["▶️ Start & join", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance) and tap <b>Start Cricket Bot</b> — or type <b>!start cricket 50</b>. Joining stays open <b>30 seconds</b>; join with the button or <b>!j</b>. Everyone pays the same bet into the pot. Fewer than 2 players? Bets are refunded."],
      ["🏏 How a round works", "Each round you draw one card (tap <b>Draw Card</b> or type <b>!d</b>; 20 seconds, then the bot draws for you): <b>1, 2, 3, 4 or 6 runs</b> add to your score, <b>OUT</b> eliminates you, and a <b>3rd UMPIRE</b> card is a save you keep — it cancels your next OUT."],
      ["🏆 Win & lose", "Last player standing wins. If everyone goes out in the same round, the <b>highest runs</b> wins (ties split). After 30 rounds the highest score among players still in wins."],
      ["💰 Payout & XP", "Winner takes <b>95% of the pot</b> — a 5% house fee goes to the Owner. Winner also earns <b>+20 XP</b>."]
    ]
  },
  ludo: {
    title: "🏁 Ludo — How to play",
    sub: "Multiplayer pot race · first token home wins",
    sections: [
      ["▶️ Start & join", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance) and tap <b>Start Ludo</b> — or type <b>!start ludo 50</b>. Joining stays open <b>30 seconds</b>; join with the button or <b>!j</b>. Everyone pays the same bet into the pot. Fewer than 2 players? Bets are refunded."],
      ["🎲 How the race works", "No buttons to press — the bot auto-rolls the dice in turn order, one roll every few seconds. Your token races along a <b>52-step track</b>. Rolling a <b>6 gives an extra turn</b>. Landing on a rival's square <b>captures</b> them back to start."],
      ["🏆 Win & lose", "First token to land <b>exactly on 52</b> wins — overshooting bounces back, so the last steps are tense! If 200 rolls pass with no finisher, the furthest token wins (ties split)."],
      ["💰 Payout & XP", "Winner takes <b>95% of the pot</b> — a 5% house fee goes to the Owner. Winner also earns <b>+20 XP</b>."]
    ]
  },
  gurkha: {
    title: "⚔️ Gurkha Battle — How to play",
    sub: "🏔️🇳🇵 Nepali warrior battle · last warrior standing",
    sections: [
      ["▶️ Start & join", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance) and tap <b>Start Gurkha Battle</b> — or type <b>!start gurkha 1000</b> / <b>!bid 1000</b>. Joining stays open <b>30 seconds</b> for <b>2–20 warriors</b>; join with the button or <b>!j</b> / <b>!join</b>. Alone in the room? Host taps <b>🤖 Add Bot Warrior</b> to play solo, then <b>▶️ Start Battle Now</b> to skip the wait. Everyone pays the same bet into the pot. Fewer than 2 warriors? Bets are refunded."],
      ["⚔️ How battle works", "Every warrior starts with <b>HP 100</b>. In turn order, tap <b>⚔️ ATTACK</b> (or type <b>!attack</b>) to strike a random rival with your khukuri for <b>10–30 damage</b>. Wait too long (8 seconds) and the bot auto-attacks for you."],
      ["💥 Specials", "<b>Critical hit</b> (15% chance) doubles damage. A <b>shield</b> blocks half of one hit. After attacking you may gain a shield (15%) or a <b>heal card</b> (12%, +15 HP). HP 0 = eliminated 💀."],
      ["🏆 Win, payout & XP", "The <b>last warrior standing wins 95% of the pot</b> — a 5% house fee goes to the Owner. Winner earns <b>+20 XP</b>, every other warrior earns <b>+5 XP</b> for fighting."]
    ]
  },
  patti: {
    title: "🗡️ Gurkha Patti — How to play",
    sub: "🏔️🇳🇵 R Red (Crimson) vs B Blue (Himalaya) · three cards each",
    sections: [
      ["▶️ Start & bet", "There is no free opening — <b>your first bet opens the round</b>. Pick a tile and an amount, then tap <b>Start &amp; Bet</b>, or type <b>!bet r 500</b> (R = Red) or <b>!bet b 500</b> (B = Blue) in chat and that bet opens the round for 60 seconds of betting. The deal is sealed before betting: its fingerprint shows in the panel, and the secret seed is revealed after the result so anyone can tap <b>✅ Verify deal</b> and rebuild the exact cards."],
      ["🎯 Place your bets (60 seconds)", "Tap a tile, pick an amount, tap <b>Place Bet</b> (or <b>Start &amp; Bet</b> for the first bet) — or type <b>!bet r 500</b> / <b>!bet b 500</b> in chat (full names red/blue also work; hands: jutt, color, run, doublerun, tirel). Each bet is 🪙 <b>100–20,000</b>; you can place several bets, up to 50 bets and 🪙 1,000,000 per round. You may even back both sides."],
      ["🏆 Win & lose", "Cards flip one by one and the stronger three-card hand wins — no ties. <b>R (Red · Crimson)</b> or <b>B (Blue · Himalaya)</b> pays <b>1.8× total</b> (stake included) when that side wins. Hand bets pay only when the <b>winning</b> side holds that hand: <b>Jutt/Pair 2.5× · Color (same suit) 10× · Run 15× · Double Run 100× · Trio/Tirel 150×</b>. Hand strength: Trio &gt; Double Run &gt; Run &gt; Color &gt; Pair &gt; High card."],
      ["💰 Payout & XP", "Winnings land together as one credit when the round settles. The house keeps losing bets and pays winnings from the house bank. Bettors who win earn <b>+20 XP</b>, other bettors <b>+5 XP</b>. A round that cannot settle refunds every bet."]
    ]
  },
  dice: {
    title: "🎲 Dice — How to play",
    sub: "Solo game · guess Low or High",
    sections: [
      ["▶️ How to play", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance), choose <b>Low (1–3)</b> or <b>High (4–6)</b>, then tap <b>Roll Dice</b>. No chat command — Dice is played from this panel, and your result is announced in the room."],
      ["🏆 Win & lose", "Guess the half correctly and you win <b>2× your bet</b> back (your stake plus the same amount again). Guess wrong and the bet is lost."],
      ["💰 House & XP", "Lost bets go to the house (Owner). Every roll earns <b>+5 XP</b>, win or lose."]
    ]
  },
  cricket: {
    title: "🏏 Cricket Solo — How to play",
    sub: "Solo game · one ball, big shot or OUT",
    sections: [
      ["▶️ How to play", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance), then tap <b>Bat!</b> One ball is bowled and your shot is decided. No chat command — played from this panel, result announced in the room."],
      ["🏆 Win & lose", "<b>SIX = 3×</b> your bet · <b>FOUR = 2×</b> · <b>2–3 runs = 1.5×</b> · <b>1 run = bet back</b> · <b>0 runs or OUT = bet lost</b>. Payouts are the total credited back."],
      ["💰 House & XP", "Whatever part of the bet you lose goes to the house (Owner). Every ball earns <b>+5 XP</b>, win or lose."]
    ]
  },
  lucky: {
    title: "🍀 Lucky Number — How to play",
    sub: "Solo game · pick 1–10",
    sections: [
      ["▶️ How to play", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance), tap your lucky number from <b>1 to 10</b>, then tap <b>Draw Number</b>. No chat command — played from this panel, result announced in the room."],
      ["🏆 Win & lose", "Exact match pays <b>8× your bet</b>. Off by one and your <b>bet comes back</b>. Anything else loses the bet."],
      ["💰 House & XP", "Lost bets go to the house (Owner). Every draw earns <b>+5 XP</b>, win or lose."]
    ]
  },
  slot: {
    title: "🎰 Slot — How to play",
    sub: "Solo game · three reels, jackpot 50×",
    sections: [
      ["▶️ How to play", "Pick a bet chip or type any custom amount (min 🪙 10, up to your balance), then tap <b>Spin Slot</b>. The three reels stop one by one. No chat command — played from this panel, result announced in the room."],
      ["🏆 Win & lose", "7️⃣7️⃣7️⃣ = <b>50× JACKPOT</b> · 💎💎💎 = <b>25×</b> · ⭐⭐⭐ = <b>15×</b> · any other three of a kind = <b>10×</b> · a pair of ⭐, 💎 or 7️⃣ = <b>2×</b> · any other pair = <b>bet back</b> · no pair = bet lost. Payouts are the total credited back."],
      ["💰 House & XP", "Whatever part of the bet you lose goes to the house (Owner). Every spin earns <b>+5 XP</b>, win or lose."]
    ]
  }
};
const GAME_WINNER_KEYS = {
  lowcard: "lowcard", cricketbot: "cricket", ludo: "ludo",
  gurkha: "gurkha", patti: "patti"
};
function gameWinnersHTML(key) {
  const botType = GAME_WINNER_KEYS[key];
  if (botType) {
    const list = ((botGame && botGame.recentWinners) || [])
      .filter(w => w.type === botType).slice(-5).reverse();
    // A just-finished game also counts before it is recorded.
    if (botGame && botGame.type === botType &&
        botGame.phase === "finished" && !botGame.cancelled &&
        (botGame.winners || []).length &&
        !list.some(w => w.gameId === botGame.gameId)) {
      list.unshift({
        names: botGame.winners
          .map(uid => botGame.players[uid] && botGame.players[uid].name)
          .filter(Boolean),
        side: botGame.winningSide, handName: botGame.winningHandName,
        pot: botGame.pot || 0,
        share: botType === "patti" ? (botGame.totalPayout || 0)
          : Math.floor(Math.floor((botGame.pot || 0) * 0.95) /
              botGame.winners.length),
        ts: botGame.finishedAt || 0
      });
    }
    if (!list.length)
      return `<div class="game-winners-title">🏆 Recent winners</div>` +
        `<p class="game-winners-empty">No winner in this room yet — be the first! 🎉</p>`;
    return `<div class="game-winners-title">🏆 Recent winners</div>` +
      list.map(w => {
        const side = w.side
          ? (w.side === "red" ? "🔴 R · Red" : "🔵 B · Blue") +
            (w.handName ? " · " + esc(w.handName) : "") + " — "
          : "";
        const names = (w.names || []).length
          ? esc(w.names.join(", ")) : "No paid winner";
        const when = w.ts ? " · " + fmtTime(w.ts) : "";
        return `<div class="game-winner-row"><span>🏆 ${side}<b>${names}</b>${when}</span>` +
          `<b class="game-winner-amt">🪙 ${fmtCredits(w.share || 0)}</b></div>`;
      }).join("");
  }
  // Solo games: my own recent wins from the game log.
  const wins = Object.values((me && me.gameLog) || {})
    .filter(e => e && e.game === key &&
      /^Won/.test(String(e.result || "")))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 5);
  if (!wins.length)
    return `<div class="game-winners-title">🏆 My recent wins</div>` +
      `<p class="game-winners-empty">No win yet — your next play could be the one! 🍀</p>`;
  return `<div class="game-winners-title">🏆 My recent wins</div>` +
    wins.map(e => `<div class="game-winner-row"><span>${esc(e.icon || "🎮")} ` +
      `<b>${esc(me.username || "You")}</b> · ${esc(e.result)}` +
      `${e.ts ? " · " + fmtTime(e.ts) : ""}</span>` +
      `<b class="game-winner-amt">bet 🪙 ${fmtCredits(e.bet || 0)}</b></div>`).join("");
}
function renderGameWinners() {
  ALL_GAME_KEYS.forEach(key => {
    const el = $(key + "-winners");
    if (el) el.innerHTML = gameWinnersHTML(key);
  });
}
function openGameHelp(key) {
  const help = GAME_HELP[key];
  if (!help) return;
  $("game-help-title").textContent = help.title;
  $("game-help-sub").textContent = help.sub;
  $("game-help-body").innerHTML = help.sections.map(([head, body]) => {
    const liveBody = body
      .replace(/95% of the pot/g,
        (100 - coinControl.houseFeePercent) + "% of the pot")
      .replace(/a 5% house fee/g,
        "a " + coinControl.houseFeePercent + "% house fee");
    return `<div class="game-help-item"><b>${head}</b><span>${liveBody}</span></div>`;
  }).join("");
  $("game-help-winners").innerHTML = gameWinnersHTML(key);
  $("game-help-modal").classList.remove("hidden");
}


/* ---------------- 📊 Coin Business (Owner only, v20g) ----------------
   Founder-only dashboard: where every coin is and how it moves.
   Aggregates users' coinHistory + gift/game logs + houseFees ledger.
   Staff/Admin never see it: section is .owner-only (hidden in staff
   mode) and every render/live path is founder-guarded. */
// COINBIZ_PURE_START
function coinBizCutoffDate(period, atTs) {
  if (period === "all") return "";
  const days = period === "today" ? 0 : period === "7d" ? 6 : 29;
  const d = new Date(nepalDateStr(atTs) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}
const coinBizInPeriod = (ts, cutoff) =>
  !cutoff || (!!ts && nepalDateStr(ts) >= cutoff);
const COIN_BIZ_ROLE_LABELS = { founder: "👑 Owner", staff: "🛡️ Staff",
  admin: "⭐ Admin", head_mentor: "🎓 HMT", mentor: "🧭 Mentor",
  merchant: "🏪 Merchant", "": "👤 User" };
const COIN_BIZ_SOURCE_LABELS = { lowcard: "🃏 LowCard",
  cricket: "🏏 Cricket Bot", ludo: "🏁 Ludo", gurkha: "⚔️ Gurkha Battle",
  patti: "🗡️ Gurkha Patti (house net)", "solo-dice": "🎲 Dice",
  "solo-cricket": "🏏 Cricket Solo", "solo-lucky": "🍀 Lucky Number",
  "solo-slot": "🎰 Slot", "lucky-draw": "🎟️ Lucky Draw",
  lucky_ticket: "🎟️ Lucky Draw tickets",
  "red-envelope": "🧧 Red Envelope", other: "🏦 Other house fee" };
const COIN_BIZ_TYPE_LABELS = {
  admin_add: "🔄 Created / reloaded", admin_remove: "➖ Owner removed",
  signup: "🎉 Welcome bonus", spin: "🎡 Daily Spin", streak: "🔥 Streak bonus",
  referral: "🎁 Referral bonus", daily: "🎁 Daily bonus", bonus: "🎁 Bonus",
  frame_buy: "🖼️ Frame", bubble_buy: "💬 Bubble",
  emoji_pack_buy: "😀 Emoji pack", vip_buy: "⭐ Star VIP",
  vip_daily: "⭐ VIP daily coins", lucky_ticket: "🎟️ Lucky Draw ticket",
  contest_funding: "🎉 Contest prize pool", contest_prize: "🏆 Contest prize",
  contest_refund: "↩️ Contest refund",
  lucky_win: "🏆 Lucky Draw prize", lucky_refund: "↩️ Lucky Draw refund", red_envelope_sent: "🧧 Red Envelope sent",
  red_envelope_grab: "🧧 Red Envelope grabbed", red_envelope_refund: "↩️ Red Envelope refund", gift_sent: "🎁 Gift sent",
  gift_received: "💝 Gift reward received", game_solo: "🎮 Solo game",
  game_bot: "🃏 Chatroom game", refund: "↩️ Refund",
  house_fee: "🏦 House fee", trail: "🏷️ Trail paid",
  transfer_out: "💸 Transfer out", transfer_in: "📥 Transfer in",
  merchant_sale: "🏪 Seller sale out", merchant_buy: "🏪 Seller buy in",
  role_fee: "🎖️ Role coins", room_create: "🏠 Room created",
  stock_merge: "🏪 Stock merged", store_income: "🏪 Store income",
  other: "🪙 Other"
};
const COIN_BIZ_BONUS_TYPES = ["signup", "spin", "streak", "referral",
  "daily", "bonus", "vip_daily", "lucky_win", "lucky_refund", "red_envelope_grab", "red_envelope_refund"];
const COIN_BIZ_STORE_TYPES = ["frame_buy", "bubble_buy", "emoji_pack_buy", "vip_buy", "lucky_ticket", "red_envelope_sent"];
function coinBizGameName(label, type) {
  const text = String(label || "");
  const games = ["Gurkha Patti", "Gurkha Battle", "Cricket Solo",
    "Cricket Bot", "Lucky Number", "LowCard", "Ludo", "Dice", "Slot"];
  const hit = games.find(g => text.toLowerCase().includes(g.toLowerCase()));
  if (hit) return hit;
  if (/house fee/i.test(text)) {
    const m = text.match(/\(([^)]+)\)/);
    if (m) return m[1];
  }
  return type === "game_solo" ? "Solo game" :
    type === "game_bot" ? "Chatroom game" : "";
}
function coinBizGiftName(label) {
  const text = String(label || "").trim();
  let m = text.match(/Gift:\s*(.+?)\s+to\s+.+$/i);
  if (m) return m[1].trim();
  m = text.match(/Gift reward \(5%\):\s*(.+?)\s+from\s+.+$/i);
  if (m) return m[1].trim();
  return "";
}
function coinBizItemName(label, type) {
  const text = String(label || "").trim();
  const m = text.match(/^(?:🖼️\s*Frame|💬\s*Bubble|😀\s*Emoji pack|⭐\s*Star VIP):\s*(.+)$/);
  if (m) return m[1].trim();
  return COIN_BIZ_TYPE_LABELS[type] || "Store item";
}
function coinBizCounterparty(label) {
  const text = String(label || "");
  const patterns = [
    /Transferred to\s+([^\s—"]+)/i, /Received from\s+([^\s—"]+)/i,
    /Sold coins to\s+([^\s—"]+)/i,
    /Bought coins from merchant\s+([^\s—"]+)/i,
    /coins from\s+([^\s(]+)/i, /coins given to\s+([^\s(]+)/i,
    /Gift:.*\s+to\s+([^\s]+)$/i, /Gift reward.*\s+from\s+([^\s]+)$/i
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  return "";
}
function coinBizCategories(type, amount) {
  const cats = ["inOut"];
  if (amount > 0) cats.push("totalIn");
  if (amount < 0) cats.push("totalOut");
  if (type === "admin_add" && amount > 0) cats.push("created");
  if (COIN_BIZ_BONUS_TYPES.includes(type) && amount > 0)
    cats.push("bonuses", "bonus:" + type);
  if (COIN_BIZ_STORE_TYPES.includes(type) && amount < 0) cats.push("store");
  if (type === "gift_sent" && amount < 0) cats.push("gift", "topGift");
  if (type === "gift_received" && amount > 0)
    cats.push("giftReceived", "receivers", "topReceivers");
  if (["game_solo", "game_bot"].includes(type) && amount < 0)
    cats.push("gameBets", "topGame");
  if (["game_solo", "game_bot"].includes(type) && amount > 0)
    cats.push("gameWon");
  if (type === "refund" && amount > 0) cats.push("refunds");
  if (type === "house_fee") cats.push("houseCoinHistory");
  if (type === "trail" && amount > 0) cats.push("trailPaid");
  if (type === "transfer_out" && amount < 0)
    cats.push("transfers", "topTransfer");
  if (type === "transfer_in" && amount > 0)
    cats.push("transfersIn", "receivers", "topReceivers");
  if (type === "merchant_sale" && amount < 0)
    cats.push("sellerSales", "topTransfer");
  if (type === "merchant_buy" && amount > 0)
    cats.push("sellerBuys", "receivers", "topReceivers");
  if (type === "role_fee" && amount > 0)
    cats.push("roleCoins", "receivers", "topReceivers");
  if (type === "role_fee" && amount < 0) cats.push("roleDeductions");
  if (type === "admin_remove" && amount < 0) cats.push("removed");
  if (type === "store_income" && amount > 0) cats.push("storeIncome");
  return cats;
}
function coinBizBreakdown(rows, keyFn, valueFn) {
  const map = {};
  (rows || []).forEach(row => {
    const raw = keyFn(row);
    const key = raw && raw.key != null ? String(raw.key) : String(raw || "—");
    const label = raw && raw.label != null ? String(raw.label) : key;
    const uid = raw && raw.uid ? raw.uid : "";
    if (!map[key]) map[key] = { key, label, uid, total: 0, count: 0 };
    map[key].total += Number(valueFn(row)) || 0;
    map[key].count += 1;
  });
  const out = Object.values(map).sort((a, b) =>
    (Math.abs(b.total) - Math.abs(a.total)) ||
    a.label.localeCompare(b.label));
  const denom = out.reduce((s, r) => s + Math.abs(r.total), 0);
  out.forEach(r => { r.share = denom ? Math.abs(r.total) / denom : 0; });
  return out;
}
function coinBizRowSearchText(row) {
  return [row.username, row.roleLabel, row.label, row.note, row.type,
    row.typeLabel, row.game, row.gift, row.item, row.counterparty,
    row.sourceLabel, row.date, row.spenderName, row.sellerName,
    row.roomId, row.gameId].filter(Boolean).join(" ").toLowerCase();
}
function coinBizFilterRows(rows, query, group) {
  const q = String(query || "").trim().toLowerCase();
  const g = String(group || "");
  return (rows || []).filter(row =>
    (!g || row.filterGroup === g) &&
    (!q || coinBizRowSearchText(row).includes(q)));
}
function aggregateCoinBusiness(usersObj, feesArr, period, atTs, settingsRaw) {
  const cutoff = coinBizCutoffDate(period, atTs);
  const roleKeys = ["founder", "staff", "admin", "head_mentor",
    "mentor", "merchant", ""];
  const byRole = {};
  roleKeys.forEach(r => { byRole[r] = { role: r, users: 0, balance: 0 }; });
  const totals = { circulation: 0, ownerBalance: 0, usersBalance: 0,
    created: 0, bonuses: 0, bonusBreakdown: {}, storeSpent: 0,
    giftSpent: 0, giftCount: 0, giftReceivedCoins: 0, gameBet: 0,
    gameWon: 0, gameCount: 0, refunds: 0, houseFees: 0,
    houseBySource: {}, houseAllTime: 0, trailPaid: 0,
    trailPending: 0, trailDue: 0, transfersTotal: 0, transfersCount: 0,
    sellerSales: 0, sellerSalesCount: 0, roleFees: 0,
    adminRemoved: 0, totalIn: 0, totalOut: 0, usersCount: 0,
    createdCount: 0, bonusCount: 0, storeCount: 0, giftTxnCount: 0,
    gameBetTxnCount: 0, gameWonCount: 0, refundCount: 0,
    houseCount: 0, trailPaidCount: 0, roleCount: 0,
    removedCount: 0, inCount: 0, outCount: 0 };
  const perUser = {};
  const transactions = [];
  const houseTransactions = [];
  const trailPendingRows = [];
  const todayNepal = nepalDateStr(atTs);
  Object.keys(usersObj || {}).forEach(uid => {
    const u = usersObj[uid] || {};
    if (!u.username) return;
    const balance = Number(u.credits) || 0;
    const role = roleKeys.includes(u.role || "") ? (u.role || "") : "";
    byRole[role].users += 1;
    byRole[role].balance += balance;
    totals.circulation += balance;
    if (role === "founder") totals.ownerBalance += balance;
    else totals.usersBalance += balance;
    totals.usersCount += 1;
    const pu = perUser[uid] = { uid, username: u.username, role,
      balance, lastSeen: Number(u.lastSeen) || 0,
      createdAt: Number(u.createdAt) || 0,
      transferOut: 0, transferIn: 0, gameBet: 0, gameWon: 0,
      giftSpent: 0, giftCount: 0, gameCount: 0, giftReceivedCoins: 0,
      storeSpent: 0, received: 0, created: 0, bonuses: 0,
      trailPaid: 0, trailPending: 0, trailDue: 0, sellerSales: 0,
      roleCoins: 0, refunds: 0, removed: 0,
      sellerUsageToday: 0, sellerUsageMonth: 0,
      sellerUsageTodayCount: 0, sellerUsageMonthCount: 0,
      sellerLimits: effectiveSellerLimits(role,
        u.sellerTransferLimits, settingsRaw),
      houseFees: 0, totalIn: 0, totalOut: 0, entries: [] };
    // Trail pending is a "right now" figure, whatever the period tab.
    const plan = trailPendingPlan(u.trailPending, todayNepal);
    totals.trailPending += plan.pendingTotal;
    totals.trailDue += plan.dueTotal;
    pu.trailPending = plan.pendingTotal;
    pu.trailDue = plan.dueTotal;
    Object.keys(u.trailPending || {}).sort().forEach(date => {
      const bucket = u.trailPending[date] || {};
      const bucketAmount = Math.max(0,
        Math.floor(Number(bucket.amount) || 0));
      if (!bucketAmount) return;
      const byUser = Object.entries(bucket.byUser || {})
        .filter(([, v]) => (Number(v && v.amount) || 0) > 0);
      const rowBase = { uid, username: u.username, sellerName: u.username,
        role, roleLabel: COIN_BIZ_ROLE_LABELS[role], date,
        ts: Number(bucket.updatedAt) || 0, type: "trail_pending",
        typeLabel: "⏳ Trail pending",
        label: "Trail pending for " + date + " Nepal",
        note: (date < todayNepal ? "Due to pay" :
          date === todayNepal ? "Today pending" : "Future bucket") +
          " · spending 🪙 " + (Number(bucket.spending) || 0) +
          " (gift 🪙 " + (Number(bucket.giftSpending) || 0) +
          " · game 🪙 " + (Number(bucket.gameSpending) || 0) + ")",
        categories: ["trailPending"] };
      if (byUser.length) byUser.forEach(([spenderUid, v]) => {
        trailPendingRows.push({ ...rowBase,
          id: "trail:" + uid + ":" + date + ":" + spenderUid,
          amount: Number(v.amount) || 0, spenderUid,
          spenderName: v.name || spenderUid,
          note: rowBase.note + " · spender " + (v.name || spenderUid) +
            " spent 🪙 " + (Number(v.spending) || 0) });
      });
      else trailPendingRows.push({ ...rowBase,
        id: "trail:" + uid + ":" + date, amount: bucketAmount,
        spenderUid: "", spenderName: "" });
    });
    Object.entries(u.coinHistory || {}).forEach(([entryId, e]) => {
      if (e && SELLER_LIMIT_ROLES[role] &&
          ["merchant_sale", "transfer_out"].includes(e.type) &&
          (Number(e.amount) || 0) < 0 && e.ts) {
        const entryDate = nepalDateStr(e.ts);
        if (entryDate === todayNepal) {
          pu.sellerUsageToday += Math.abs(Number(e.amount) || 0);
          pu.sellerUsageTodayCount += 1;
        }
        if (entryDate.slice(0, 7) === todayNepal.slice(0, 7)) {
          pu.sellerUsageMonth += Math.abs(Number(e.amount) || 0);
          pu.sellerUsageMonthCount += 1;
        }
      }
      if (!e || !coinBizInPeriod(Number(e.ts) || 0, cutoff)) return;
      const amt = Number(e.amount) || 0, abs = Math.abs(amt);
      const type = e.type || "other";
      pu.entries.push(e);
      transactions.push({ id: uid + ":" + entryId, uid,
        username: u.username, role,
        roleLabel: COIN_BIZ_ROLE_LABELS[role], amount: amt,
        ts: Number(e.ts) || 0, date: e.ts ? nepalDateStr(e.ts) : "",
        type, typeLabel: COIN_BIZ_TYPE_LABELS[type] || type,
        label: e.label || COIN_BIZ_TYPE_LABELS[type] || type,
        note: e.remarks || "", remarks: e.remarks || "",
        balanceAfter: e.balanceAfter != null ? Number(e.balanceAfter) : null,
        game: coinBizGameName(e.label, type),
        gift: coinBizGiftName(e.label),
        item: coinBizItemName(e.label, type),
        counterparty: coinBizCounterparty(e.label),
        categories: coinBizCategories(type, amt) });
      if (amt > 0) totals.inCount += 1;
      if (amt < 0) totals.outCount += 1;
      if (amt > 0) { pu.totalIn += amt; totals.totalIn += amt; }
      if (amt < 0) { pu.totalOut += abs; totals.totalOut += abs; }
      if (type === "admin_add" && amt > 0) {
        pu.created += amt; totals.created += amt; totals.createdCount += 1;
      } else if (["signup", "spin", "streak", "referral", "daily",
          "bonus", "vip_daily"].includes(type) && amt > 0) {
        pu.bonuses += amt; totals.bonuses += amt; totals.bonusCount += 1;
        totals.bonusBreakdown[type] =
          (totals.bonusBreakdown[type] || 0) + amt;
      } else if (["frame_buy", "bubble_buy", "emoji_pack_buy", "vip_buy", "lucky_ticket", "red_envelope_sent"]
          .includes(type) && amt < 0) {
        pu.storeSpent += abs; totals.storeSpent += abs; totals.storeCount += 1;
      } else if (type === "gift_sent" && amt < 0) {
        pu.giftSpent += abs; totals.giftSpent += abs; totals.giftTxnCount += 1;
      } else if (type === "gift_received" && amt > 0) {
        pu.giftReceivedCoins += amt; totals.giftReceivedCoins += amt;
        pu.received += amt;
      } else if (["game_solo", "game_bot"].includes(type)) {
        if (amt < 0) { pu.gameBet += abs; totals.gameBet += abs; totals.gameBetTxnCount += 1; }
        if (amt > 0) { pu.gameWon += amt; totals.gameWon += amt; totals.gameWonCount += 1; }
      } else if (type === "refund" && amt > 0) {
        totals.refunds += amt; totals.refundCount += 1; pu.refunds += amt;
      } else if (type === "house_fee") {
        pu.houseFees += amt; // cross-check vs ledger below
      } else if (type === "trail" && amt > 0) {
        pu.trailPaid += amt; totals.trailPaid += amt; totals.trailPaidCount += 1;
      } else if (type === "transfer_out" && amt < 0) {
        pu.transferOut += abs;
        totals.transfersTotal += abs; totals.transfersCount += 1;
      } else if (type === "transfer_in" && amt > 0) {
        pu.transferIn += amt; pu.received += amt;
      } else if (type === "merchant_sale" && amt < 0) {
        pu.transferOut += abs; pu.sellerSales += abs;
        totals.sellerSales += abs; totals.sellerSalesCount += 1;
      } else if (type === "merchant_buy" && amt > 0) {
        pu.transferIn += amt; pu.received += amt;
      } else if (type === "role_fee") {
        if (amt > 0) { totals.roleFees += amt; totals.roleCount += 1; pu.roleCoins += amt; pu.received += amt; }
      } else if (type === "admin_remove" && amt < 0) {
        totals.adminRemoved += abs; totals.removedCount += 1; pu.removed += abs;
      }
    });
    Object.values(u.giftSentLog || {}).forEach(g => {
      if (g && coinBizInPeriod(Number(g.ts) || 0, cutoff)) {
        pu.giftCount += 1; totals.giftCount += 1;
      }
    });
    Object.values(u.gameLog || {}).forEach(g => {
      if (g && coinBizInPeriod(Number(g.ts) || 0, cutoff)) {
        pu.gameCount += 1; totals.gameCount += 1;
      }
    });
    pu.entries.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  });
  (feesArr || []).forEach((f, i) => {
    const fee = Number(f && f.fee) || 0;
    totals.houseAllTime += fee;
    if (!coinBizInPeriod(Number(f && f.ts) || 0, cutoff)) return;
    totals.houseFees += fee; totals.houseCount += 1;
    const src = (f && f.type) || "other";
    totals.houseBySource[src] = (totals.houseBySource[src] || 0) + fee;
    const feeUid = (f && f.uid) || "";
    const feeUser = feeUid && perUser[feeUid];
    houseTransactions.push({ id: "house:" + ((f && f.id) || i),
      uid: feeUid, username: (f && f.username) ||
        (feeUser ? feeUser.username : "House / room"),
      role: feeUser ? feeUser.role : "",
      roleLabel: feeUser ? COIN_BIZ_ROLE_LABELS[feeUser.role] : "🏦 House",
      amount: fee, ts: Number(f && f.ts) || 0,
      date: f && f.ts ? nepalDateStr(f.ts) : "",
      type: "house_fee", typeLabel: "🏦 House fee",
      label: (COIN_BIZ_SOURCE_LABELS[src] || src) +
        (fee < 0 ? " house payout" : " house fee"),
      note: [f && f.pot != null ? "pot 🪙 " + (Number(f.pot) || 0) : "",
        f && f.roomId ? "room " + f.roomId : "",
        f && f.gameId ? "game " + f.gameId : ""].filter(Boolean).join(" · "),
      source: src, sourceLabel: COIN_BIZ_SOURCE_LABELS[src] || src,
      game: coinBizGameName(COIN_BIZ_SOURCE_LABELS[src] || src, "house_fee"),
      roomId: (f && f.roomId) || "", gameId: (f && f.gameId) || "",
      categories: ["houseFees"] });
  });
  transactions.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  houseTransactions.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  trailPendingRows.sort((a, b) => (b.ts || 0) - (a.ts || 0) ||
    String(b.date).localeCompare(String(a.date)));
  const top = (key) => Object.values(perUser)
    .filter(u => (u[key] || 0) > 0)
    .sort((a, b) => (b[key] - a[key]) ||
      a.username.localeCompare(b.username)).slice(0, 10);
  const sellerUsage = Object.values(perUser)
    .filter(u => SELLER_LIMIT_ROLES[u.role])
    .map(u => ({ ...u,
      dailyPercent: u.sellerLimits.dailyMax
        ? u.sellerUsageToday / u.sellerLimits.dailyMax * 100 : 0,
      monthlyPercent: u.sellerLimits.monthlyMax
        ? u.sellerUsageMonth / u.sellerLimits.monthlyMax * 100 : 0 }))
    .map(u => ({ ...u, nearPercent: Math.max(u.dailyPercent,
      u.monthlyPercent) }))
    .sort((a, b) => (b.nearPercent - a.nearPercent) ||
      (b.sellerUsageMonth - a.sellerUsageMonth));
  return { period, cutoff, totals, byRole, perUser, transactions,
    sellerUsage,
    houseTransactions, trailPendingRows,
    topTransferSenders: top("transferOut"),
    topGameSpenders: top("gameBet"),
    topGiftSpenders: top("giftSpent"),
    topReceivers: top("received"),
    topBalances: top("balance") };
}
function coinBizBurnReport(agg, settingsRaw) {
  const settings = normalizeCoinControl(settingsRaw);
  const t = agg.totals;
  const storeBurned = Math.round(t.storeSpent *
    settings.storeBurnPercent / 100);
  const createdParts = {
    ownerCreated: t.created, bonuses: t.bonuses,
    giftRewards: t.giftReceivedCoins, trailPaid: t.trailPaid,
    gameWinnings: t.gameWon, refunds: t.refunds
  };
  const burnedParts = {
    storeBurned, giftSpent: t.giftSpent, gameBets: t.gameBet,
    ownerRemoved: t.adminRemoved
  };
  const created = Object.values(createdParts).reduce((s, v) => s + v, 0);
  const burned = Object.values(burnedParts).reduce((s, v) => s + v, 0);
  const ratio = created > 0 ? burned / created : (burned > 0 ? Infinity : 0);
  const health = created <= 0 ? "healthy"
    : ratio >= 0.8 ? "healthy" : ratio >= 0.5 ? "watch" : "warning";
  const byDate = {};
  (agg.transactions || []).forEach(r => {
    const date = r.date || (r.ts ? nepalDateStr(r.ts) : "");
    if (!date) return;
    const day = byDate[date] = byDate[date] || { date, created: 0,
      burned: 0, ownerCreated: 0, bonuses: 0, storeBurned: 0,
      giftSpent: 0, gameBets: 0, gameWinnings: 0 };
    const abs = Math.abs(Number(r.amount) || 0);
    if (r.categories.includes("created")) {
      day.created += abs; day.ownerCreated += abs;
    } else if (r.categories.includes("bonuses")) {
      day.created += abs; day.bonuses += abs;
    } else if (r.categories.includes("giftReceived") ||
        r.categories.includes("trailPaid") ||
        r.categories.includes("refunds")) {
      day.created += abs;
    } else if (r.categories.includes("gameWon")) {
      day.created += abs; day.gameWinnings += abs;
    }
    if (r.categories.includes("store")) {
      const b = Math.round(abs * settings.storeBurnPercent / 100);
      day.burned += b; day.storeBurned += b;
    } else if (r.categories.includes("gift")) {
      day.burned += abs; day.giftSpent += abs;
    } else if (r.categories.includes("gameBets")) {
      day.burned += abs; day.gameBets += abs;
    } else if (r.categories.includes("removed")) {
      day.burned += abs;
    }
  });
  const daily = Object.values(byDate).sort((a, b) =>
    b.date.localeCompare(a.date)).map(day => ({
      ...day, net: day.created - day.burned,
      ratio: day.created > 0 ? day.burned / day.created :
        (day.burned > 0 ? Infinity : 0)
    }));
  return { created, burned, net: created - burned, ratio, health,
    createdParts, burnedParts,
    storeOwnerIncome: Math.max(0, t.storeSpent - storeBurned),
    storeBurnPercent: settings.storeBurnPercent, daily };
}
function coinBizAlerts(agg, settingsRaw) {
  const settings = normalizeCoinControl(settingsRaw);
  const bigTransfers = settings.bigTransferThreshold > 0
    ? (agg.transactions || []).filter(r =>
        (r.categories.includes("transfers") ||
         r.categories.includes("sellerSales")) &&
        Math.abs(r.amount) >= settings.bigTransferThreshold)
      .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    : [];
  const bonusByUser = {};
  (agg.transactions || []).filter(r => r.categories.includes("bonuses"))
    .forEach(r => {
      const row = bonusByUser[r.uid] = bonusByUser[r.uid] || {
        uid: r.uid, username: r.username, role: r.role,
        total: 0, count: 0, types: {} };
      row.total += Math.abs(r.amount); row.count += 1;
      row.types[r.type] = (row.types[r.type] || 0) + Math.abs(r.amount);
    });
  const bonusFarming = settings.bonusFarmingThreshold > 0
    ? Object.values(bonusByUser)
        .filter(u => u.total >= settings.bonusFarmingThreshold)
        .sort((a, b) => b.total - a.total)
    : [];
  const circulation = coinControlCirculationStatus(
    agg.totals.circulation, settings);
  const alerts = [];
  if (circulation.level === "exceeded") alerts.push({
    type: "circulation", severity: "danger",
    title: "🌍 Circulation target exceeded",
    detail: agg.totals.circulation + " / " + circulation.target +
      " coins (" + Math.round(circulation.percent) + "%)",
    amount: agg.totals.circulation });
  else if (circulation.level === "warning") alerts.push({
    type: "circulation", severity: "warning",
    title: "🌍 Circulation near target",
    detail: agg.totals.circulation + " / " + circulation.target +
      " coins (" + Math.round(circulation.percent) + "%)",
    amount: agg.totals.circulation });
  bigTransfers.slice(0, 10).forEach(r => alerts.push({
    type: "bigTransfer", severity: "warning",
    title: "💸 Big transfer · " + r.username,
    detail: r.label, uid: r.uid, amount: Math.abs(r.amount), ts: r.ts }));
  bonusFarming.slice(0, 10).forEach(u => alerts.push({
    type: "bonusFarming", severity: "warning",
    title: "🎁 Possible bonus farming · " + u.username,
    detail: u.count + " bonuses in period", uid: u.uid,
    amount: u.total, count: u.count }));
  return { alerts, bigTransfers, bonusFarming, circulation };
}
// OWNER_REVENUE_PURE_START
function aggregateOwnerRevenue(entries, period, atTs) {
  const cutoff = coinBizCutoffDate(period, atTs);
  const rows = (entries || []).map(e => ({
    id: e.id || "", amountNpr: Math.max(0, Number(e.amountNpr) || 0),
    fromName: String(e.fromName || ""), coins: Math.max(0,
      Number(e.coins) || 0), costNpr: Math.max(0, Number(e.costNpr) || 0),
    note: String(e.note || ""), date: String(e.date || ""),
    ts: Number(e.ts) || 0, createdBy: e.createdBy || ""
  })).filter(e => !cutoff ||
    ((e.date || (e.ts ? nepalDateStr(e.ts) : "")) >= cutoff))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) ||
      (b.ts || 0) - (a.ts || 0));
  const cash = rows.reduce((s, e) => s + e.amountNpr, 0);
  const coins = rows.reduce((s, e) => s + e.coins, 0);
  const cost = rows.reduce((s, e) => s + e.costNpr, 0);
  return { period, cutoff, rows, count: rows.length, cash, coins, cost,
    profit: cash - cost,
    avgNprPer1000Coins: coins > 0 ? cash / coins * 1000 : 0,
    coinsPerNpr: cash > 0 ? coins / cash : 0,
    avgCashPerEntry: rows.length ? cash / rows.length : 0 };
}
// OWNER_REVENUE_PURE_END
function coinBizDetailData(agg, key, settingsRaw) {
  const t = agg.totals;
  const txns = agg.transactions || [];
  const byCat = cat => txns.filter(r => r.categories.includes(cat));
  const absVal = r => Math.abs(Number(r.amount) || 0);
  const signedVal = r => Number(r.amount) || 0;
  const userKey = r => ({ key: "user:" + r.uid, label: r.username, uid: r.uid });
  const roleKey = r => ({ key: "role:" + (r.role || ""),
    label: COIN_BIZ_ROLE_LABELS[r.role || ""] || "👤 User" });
  const typeKey = r => ({ key: "type:" + r.type,
    label: r.typeLabel || COIN_BIZ_TYPE_LABELS[r.type] || r.type });
  const gameKey = r => ({ key: "game:" + (r.game || "Game"),
    label: "🎮 " + (r.game || "Game") });
  const giftKey = r => ({ key: "gift:" + (r.gift || "Gift"),
    label: r.gift || "🎁 Gift" });
  const itemKey = r => ({ key: "item:" + (r.item || r.typeLabel),
    label: r.item || r.typeLabel });
  const counterKey = r => ({ key: "counter:" + (r.counterparty || "—"),
    label: r.counterparty || "—" });
  const sourceKey = r => ({ key: "source:" + r.source,
    label: r.sourceLabel || COIN_BIZ_SOURCE_LABELS[r.source] || r.source });
  const dateKey = r => ({ key: "date:" + (r.date || nepalDateStr(r.ts)),
    label: "📅 " + (r.date || nepalDateStr(r.ts)) + " Nepal" });
  const spenderKey = r => ({ key: "spender:" + (r.spenderUid || r.spenderName || "—"),
    label: r.spenderName || "—", uid: r.spenderUid || "" });
  const ranked = metric => Object.values(agg.perUser)
    .filter(u => (u[metric] || 0) > 0)
    .sort((a, b) => (b[metric] - a[metric]) ||
      a.username.localeCompare(b.username));
  const finish = (def) => {
    const rows = (def.rows || []).slice().sort((a, b) =>
      def.rowKind === "balance"
        ? (b.amount - a.amount) || a.username.localeCompare(b.username)
        : (b.ts || 0) - (a.ts || 0));
    const valueFn = def.valueFn || absVal;
    rows.forEach(r => {
      r.value = valueFn(r);
      r.filterGroup = def.filterKey ? def.filterKey(r).key : "";
    });
    const total = def.total != null ? def.total :
      rows.reduce((s, r) => s + valueFn(r), 0);
    const breakdowns = (def.breakdowns || []).map(([title, keyFn]) => ({
      title, rows: coinBizBreakdown(rows, keyFn, valueFn)
    })).filter(b => b.rows.length);
    return { key, title: def.title, note: def.note || "",
      rowKind: def.rowKind || "transaction", rows,
      movementRows: def.movementRows || [],
      rankedUsers: def.rankedUsers || [], metric: def.metric || "",
      total, count: def.count != null ? def.count : rows.length,
      breakdowns, summary: def.summary || [],
      period: agg.period, cutoff: agg.cutoff };
  };
  const snapshot = (title, users, note) => {
    const uids = new Set(users.map(u => u.uid));
    return finish({ title, note, rowKind: "balance",
      rows: users.map(u => ({ id: "balance:" + u.uid, uid: u.uid,
        username: u.username, role: u.role,
        roleLabel: COIN_BIZ_ROLE_LABELS[u.role || ""],
        amount: u.balance, ts: u.lastSeen || u.createdAt || 0,
        label: "Balance now", note: COIN_BIZ_ROLE_LABELS[u.role || ""],
        type: "balance", typeLabel: "💰 Balance now" })),
      movementRows: txns.filter(r => uids.has(r.uid)),
      breakdowns: [["By role", roleKey], ["By user", userKey]],
      filterKey: roleKey,
      summary: [["Users", users.length],
        ["Period coin in", users.reduce((s, u) => s + u.totalIn, 0)],
        ["Period coin out", users.reduce((s, u) => s + u.totalOut, 0)]] });
  };
  const txnDef = (title, rows, breakdowns, extra) => finish({
    title, rows, breakdowns,
    filterKey: breakdowns && breakdowns[0] ? breakdowns[0][1] : null,
    ...(extra || {}) });
  if (key === "circulation") return snapshot("🌍 Coins in circulation",
    Object.values(agg.perUser),
    "Balance now for every user. Period movements are listed below the balances.");
  if (key === "ownerBalance") return snapshot("👑 Owner balance",
    Object.values(agg.perUser).filter(u => u.role === "founder"),
    "Owner balance now, with Owner coin movements in the selected period below.");
  if (key === "usersBalance") return snapshot("👥 All users balance",
    Object.values(agg.perUser).filter(u => u.role !== "founder"),
    "Every non-Owner balance now, with period movements below.");
  if (key === "topBalances") return snapshot("💰 Top balances",
    ranked("balance"), "All users ranked by balance now — not only Top 10.");
  if (key.startsWith("role:")) {
    const role = key.slice(5);
    return snapshot((COIN_BIZ_ROLE_LABELS[role] || "👤 User") + " balance",
      Object.values(agg.perUser).filter(u => (u.role || "") === role),
      "Balance now for this role, with period movements below.");
  }
  if (key.startsWith("user:")) {
    const uid = key.slice(5), u = agg.perUser[uid];
    if (!u) return finish({ title: "👤 User circulation", rows: [] });
    return txnDef("👤 " + u.username + " circulation",
      txns.filter(r => r.uid === uid),
      [["By type", typeKey], ["By game", gameKey], ["By gift", giftKey]],
      { valueFn: signedVal, total: u.totalIn - u.totalOut,
        note: (COIN_BIZ_ROLE_LABELS[u.role || ""] || "👤 User") +
          " · balance now 🪙 " + u.balance.toLocaleString("en-US"),
        summary: [["Balance now", u.balance], ["Total in", u.totalIn],
          ["Total out", u.totalOut], ["Transfer out", u.transferOut],
          ["Transfer in", u.transferIn], ["Game bets", u.gameBet],
          ["Game winnings", u.gameWon], ["Gift spent", u.giftSpent],
          ["Store spent", u.storeSpent], ["Trail paid", u.trailPaid],
          ["Trail pending now", u.trailPending || 0]] });
  }
  if (key === "houseFees" || key.startsWith("house:")) {
    const source = key.startsWith("house:") ? key.slice(6) : "";
    const rows = (agg.houseTransactions || [])
      .filter(r => !source || r.source === source);
    return txnDef(source
      ? "🏦 House fees · " + (COIN_BIZ_SOURCE_LABELS[source] || source)
      : "🏦 House fees by game / source", rows,
      [["By game / source", sourceKey], ["By user", userKey],
       ["By Nepal date", dateKey]],
      { valueFn: signedVal,
        note: "Ledger total for the selected period. Negative Gurkha Patti rows are house payouts.",
        summary: [["All-time house fees", t.houseAllTime],
          ["Period house fees", t.houseFees]] });
  }
  if (key === "trailPending") {
    return txnDef("⏳ Trail pending (now)", agg.trailPendingRows || [],
      [["By seller receiving trail", userKey], ["By Nepal date", dateKey],
       ["By spender", spenderKey]],
      { rowKind: "pending",
        note: "Right-now pending buckets. Due buckets are paid after 00:00 Nepal time; period tabs do not hide pending coins.",
        summary: [["Pending now", t.trailPending],
          ["Due to pay", t.trailDue]] });
  }
  if (key === "burnReport") {
    const burn = coinBizBurnReport(agg, settingsRaw);
    const rows = txns.filter(r => r.categories.some(c =>
      ["created", "bonuses", "giftReceived", "trailPaid", "gameWon",
       "refunds", "store", "gift", "gameBets", "removed"].includes(c)));
    return txnDef("🔥 Burn report · created vs burned", rows,
      [["By Nepal date", dateKey], ["By type", typeKey], ["By user", userKey]],
      { valueFn: signedVal, total: burn.net,
        note: "Health: " + burn.health + " · burn ratio " +
          (burn.ratio === Infinity ? "∞" : Math.round(burn.ratio * 100) + "%") +
          " · store burn uses current " + burn.storeBurnPercent + "% setting",
        summary: [["Coins created", burn.created],
          ["Coins burned / spent sink", burn.burned], ["Net created", burn.net],
          ["Store burned", burn.burnedParts.storeBurned],
          ["Store income to Owner", burn.storeOwnerIncome]] });
  }
  if (key === "alerts" || key === "bigTransfers" ||
      key === "bonusFarming") {
    const report = coinBizAlerts(agg, settingsRaw);
    if (key === "bonusFarming") {
      const flagged = new Set(report.bonusFarming.map(u => u.uid));
      return txnDef("🚨 Possible bonus farming",
        txns.filter(r => flagged.has(r.uid) &&
          r.categories.includes("bonuses")),
        [["By user", userKey], ["By bonus type", typeKey]],
        { note: "Users at/above the Owner bonus-farming threshold in this period.",
          summary: [["Flagged users", report.bonusFarming.length],
            ["Flagged bonus coins", report.bonusFarming
              .reduce((sum, u) => sum + u.total, 0)]] });
    }
    return txnDef(key === "alerts" ? "🚨 Owner alerts" : "💸 Big transfers",
      report.bigTransfers,
      [["By sender", userKey], ["By receiver / buyer", counterKey],
       ["By type", typeKey]],
      { note: report.alerts.length
          ? report.alerts.map(a => a.title).join(" · ")
          : "No Owner alerts in this period.",
        summary: [["Alerts", report.alerts.length],
          ["Big transfers", report.bigTransfers.length],
          ["Bonus-farming users", report.bonusFarming.length],
          ["Circulation", agg.totals.circulation]] });
  }
  if (key === "sellerLimits") {
    const rows = txns.filter(r => SELLER_LIMIT_ROLES[r.role] &&
      r.categories.includes("topTransfer"));
    return txnDef("🏪 Seller transfer limits usage", rows,
      [["By seller", userKey], ["By type", typeKey], ["By role", roleKey]],
      { note: "Seller sales + transfers in selected period. Dashboard usage shows today/month Nepal against limits.",
        summary: [["Sellers", (agg.sellerUsage || []).length],
          ["Near limit (80%+)", (agg.sellerUsage || [])
            .filter(u => u.nearPercent >= 80).length]] });
  }
  const defs = {
    created: ["🔄 Created / reloaded", byCat("created"),
      [["By user", userKey], ["By Nepal date", dateKey]]],
    bonuses: ["🎁 Bonuses given", byCat("bonuses"),
      [["By bonus type", typeKey], ["By user", userKey]]],
    store: ["🛍️ Store spent", byCat("store"),
      [["By item", itemKey], ["By store type", typeKey], ["By user", userKey]]],
    gift: ["🎁 Gift spent", byCat("gift"),
      [["By gift", giftKey], ["By sender", userKey],
       ["By receiver", counterKey]],
      { summary: [["Gift log count", t.giftCount],
        ["Gift reward coins to receivers", t.giftReceivedCoins]] }],
    giftReceived: ["💝 Gift reward coins received", byCat("giftReceived"),
      [["By gift", giftKey], ["By receiver", userKey],
       ["By sender", counterKey]]],
    gameBets: ["🎮 Game bets", byCat("gameBets"),
      [["By game", gameKey], ["By user", userKey]],
      { summary: [["Game log count", t.gameCount],
        ["Game winnings paid", t.gameWon], ["Refunds", t.refunds]] }],
    gameWon: ["🏆 Game winnings paid", byCat("gameWon"),
      [["By game", gameKey], ["By user", userKey]]],
    refunds: ["↩️ Game refunds", byCat("refunds"),
      [["By game", gameKey], ["By user", userKey]]],
    transfers: ["💸 Transfers", byCat("transfers"),
      [["By sender", userKey], ["By receiver", counterKey],
       ["By Nepal date", dateKey]],
      { summary: [["Transfer in recorded", byCat("transfersIn")
          .reduce((s, r) => s + absVal(r), 0)]] }],
    transfersIn: ["📥 Transfers received", byCat("transfersIn"),
      [["By receiver", userKey], ["By sender", counterKey]]],
    sellerSales: ["🏪 Seller coin sales", byCat("sellerSales"),
      [["By seller", userKey], ["By buyer", counterKey],
       ["By seller role", roleKey]]],
    roleCoins: ["🎖️ Role coins given", byCat("roleCoins"),
      [["By receiver", userKey], ["By approver", counterKey]],
      { summary: [["Approver deductions", byCat("roleDeductions")
          .reduce((s, r) => s + absVal(r), 0)]] }],
    trailPaid: ["🧾 Trail paid", byCat("trailPaid"),
      [["By seller receiving trail", userKey], ["By Nepal date", dateKey]]],
    removed: ["➖ Owner removed", byCat("removed"),
      [["By user", userKey], ["By Nepal date", dateKey]]],
    inOut: ["⬇️ Total in / ⬆️ Total out", txns,
      [["By type", typeKey], ["By user", userKey], ["By role", roleKey]],
      { valueFn: signedVal, total: t.totalIn - t.totalOut,
        summary: [["Total in", t.totalIn], ["Total out", t.totalOut],
          ["Net", t.totalIn - t.totalOut]] }],
    totalIn: ["⬇️ Total coin in", byCat("totalIn"),
      [["By type", typeKey], ["By user", userKey]]],
    totalOut: ["⬆️ Total coin out", byCat("totalOut"),
      [["By type", typeKey], ["By user", userKey]]],
    topTransfer: ["💸 Top transfer senders", byCat("topTransfer"),
      [["By sender", userKey], ["By type", typeKey],
       ["By receiver / buyer", counterKey]],
      { rankedUsers: ranked("transferOut"), metric: "transferOut",
        note: "All senders ranked — transfers plus seller coin sales." }],
    topGame: ["🎮 Top game spenders", byCat("topGame"),
      [["By spender", userKey], ["By game", gameKey]],
      { rankedUsers: ranked("gameBet"), metric: "gameBet",
        note: "All game spenders ranked for the selected period." }],
    topGift: ["🎁 Top gift spenders", byCat("topGift"),
      [["By spender", userKey], ["By gift", giftKey]],
      { rankedUsers: ranked("giftSpent"), metric: "giftSpent",
        note: "All gift spenders ranked for the selected period." }],
    topReceivers: ["📥 Top receivers", byCat("topReceivers"),
      [["By receiver", userKey], ["By type", typeKey],
       ["By sender", counterKey]],
      { rankedUsers: ranked("received"), metric: "received",
        note: "Transfers in + seller buys + gift rewards + role coins." }],
    receivers: ["📥 Receivers", byCat("receivers"),
      [["By receiver", userKey], ["By type", typeKey]]]
  };
  if (key.startsWith("bonus:")) {
    const type = key.slice(6);
    return txnDef(COIN_BIZ_TYPE_LABELS[type] || "🎁 Bonus",
      byCat(key), [["By user", userKey], ["By Nepal date", dateKey]]);
  }
  const def = defs[key];
  if (!def) return finish({ title: "📊 Coin details", rows: [],
    note: "No detail is available for this card." });
  return txnDef(def[0], def[1], def[2], def[3]);
}
// COINBIZ_PURE_END
let coinBizPeriod = "today";
let coinBizFees = [];
let coinBizAgg = null;
let coinBizDetailStack = [];
let coinBizDetailQuery = "";
let coinBizDetailFilter = "";
let coinBizDetailLimit = 100;
let coinBizLiveStarted = false;
const COIN_BIZ_PERIOD_LABELS = { today: "Today (Nepal)",
  "7d": "Last 7 days (Nepal)", "30d": "Last 30 days (Nepal)",
  all: "All time" };
function coinBizNepalTime(ts) {
  if (!ts) return "No time recorded";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kathmandu", year: "numeric", month: "short",
      day: "numeric", hour: "numeric", minute: "2-digit"
    }).format(new Date(ts)) + " Nepal";
  } catch (e) {
    return nepalDateStr(ts) + " Nepal";
  }
}
function coinBizCard(label, value, sub, detailKey) {
  return `<button type="button" class="coin-biz-card" ` +
    `data-coinbiz-detail="${esc(detailKey)}" ` +
    `aria-label="${esc(label)} details"><span>${label} <i>›</i></span>` +
    `<b>🪙 ${fmtShortCoins(value)}</b>` +
    `<small>${fmtCredits(value)}${sub ? " · " + sub : ""}</small></button>`;
}
function coinBizTopHTML(title, rows, key, subFn, detailKey) {
  const body = rows.length ? rows.map((u, i) =>
    `<button type="button" class="coin-biz-row" data-coinbiz-user="${esc(u.uid)}">` +
    `<span class="coin-biz-rank">${i + 1}</span>` +
    `<span class="card-info"><span class="card-name">${esc(u.username)}` +
    `${roleBadge(u.role || null)}</span>` +
    `<span class="card-sub">${COIN_BIZ_ROLE_LABELS[u.role] || "👤 User"}` +
    `${subFn ? " · " + subFn(u) : ""}</span></span>` +
    `<b class="coin-biz-amt">🪙 ${fmtCredits(u[key])}</b></button>`).join("")
    : `<p class="empty-note">Nothing in this period yet.</p>`;
  const heading = detailKey
    ? `<button type="button" class="coin-biz-heading coin-biz-heading-btn" ` +
      `data-coinbiz-detail="${esc(detailKey)}">${title} <span>›</span></button>`
    : `<h5 class="coin-biz-heading">${title}</h5>`;
  return heading + `<div class="coin-biz-list">${body}</div>`;
}
function bindCoinBizOpeners(root) {
  (root || document).querySelectorAll("[data-coinbiz-detail]")
    .forEach(el => {
      if (el.dataset.coinbizBound) return;
      el.dataset.coinbizBound = "1";
      el.addEventListener("click", () =>
        openCoinBizDetail(el.dataset.coinbizDetail));
      el.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openCoinBizDetail(el.dataset.coinbizDetail);
        }
      });
    });
  (root || document).querySelectorAll("[data-coinbiz-user]")
    .forEach(el => {
      if (el.dataset.coinbizUserBound) return;
      el.dataset.coinbizUserBound = "1";
      el.addEventListener("click", () =>
        openCoinBizDetail("user:" + el.dataset.coinbizUser));
    });
}
function renderCoinBusiness() {
  const body = $("coin-biz-body");
  if (!body) return;
  if (!isFounder()) {
    body.innerHTML = "";
    const modal = $("coin-biz-detail-modal");
    if (modal) modal.classList.add("hidden");
    coinBizDetailStack = [];
    return;
  }
  document.querySelectorAll("[data-coinbiz-period]").forEach(btn => {
    btn.classList.toggle("active",
      btn.dataset.coinbizPeriod === coinBizPeriod);
    if (!btn.dataset.bound) {
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        coinBizPeriod = btn.dataset.coinbizPeriod;
        coinBizDetailLimit = 100;
        renderCoinBusiness();
      });
    }
  });
  const search = $("coin-biz-search");
  if (search && !search.dataset.bound) {
    search.dataset.bound = "1";
    search.addEventListener("input", renderCoinBusiness);
  }
  const agg = aggregateCoinBusiness(adminUsers, coinBizFees,
    coinBizPeriod, now(), coinControl);
  coinBizAgg = agg;
  const t = agg.totals;
  const periodLabel = COIN_BIZ_PERIOD_LABELS[coinBizPeriod];
  const bonusSub = Object.entries(t.bonusBreakdown)
    .map(([k, v]) => k + " " + fmtShortCoins(v)).join(" · ");
  const houseRows = Object.entries(t.houseBySource)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([k, v]) =>
      `<button type="button" class="coin-biz-role-row coin-biz-row-btn" ` +
      `data-coinbiz-detail="house:${esc(k)}"><span>` +
      `${COIN_BIZ_SOURCE_LABELS[k] || esc(k)}</span>` +
      `<b>🪙 ${fmtCredits(v)} ›</b></button>`).join("");
  const roleRows = Object.values(agg.byRole).map(r =>
    `<button type="button" class="coin-biz-role-row coin-biz-row-btn" ` +
    `data-coinbiz-detail="role:${esc(r.role)}"><span>` +
    `${COIN_BIZ_ROLE_LABELS[r.role]} <small>(${r.users} users)</small></span>` +
    `<b>🪙 ${fmtCredits(r.balance)} ›</b></button>`).join("");
  const burn = coinBizBurnReport(agg, coinControl);
  const alertReport = coinBizAlerts(agg, coinControl);
  const burnHealth = { healthy: "🟢 Healthy", watch: "🟡 Watch",
    warning: "🔴 Warning" }[burn.health];
  const burnRatioText = burn.ratio === Infinity ? "∞"
    : Math.round(burn.ratio * 100) + "%";
  const burnDailyRows = burn.daily.slice(0, 7).map(day =>
    `<button type="button" class="coin-biz-role-row coin-biz-row-btn" ` +
    `data-coinbiz-detail="burnReport"><span>📅 ${esc(day.date)} Nepal` +
    `<small> created 🪙 ${fmtCredits(day.created)} · burned 🪙 ` +
    `${fmtCredits(day.burned)}</small></span><b>` +
    `${day.ratio === Infinity ? "∞" : Math.round(day.ratio * 100) + "%"} ›</b></button>`
  ).join("");
  const alertRows = alertReport.alerts.length
    ? alertReport.alerts.map(a => a.uid
        ? `<button type="button" class="coin-biz-row" data-coinbiz-user="${esc(a.uid)}">` +
          `<span class="card-info"><span class="card-name">${esc(a.title)}</span>` +
          `<span class="card-sub">${esc(a.detail)}</span></span>` +
          `<b class="coin-biz-amt">🪙 ${fmtCredits(a.amount)}</b></button>`
        : `<button type="button" class="coin-biz-row" data-coinbiz-detail="alerts">` +
          `<span class="card-info"><span class="card-name">${esc(a.title)}</span>` +
          `<span class="card-sub">${esc(a.detail)}</span></span>` +
          `<b class="coin-biz-amt">🪙 ${fmtCredits(a.amount)}</b></button>`).join("")
    : `<p class="empty-note">🟢 No Owner alerts in this period.</p>`;
  const circulationWarning = alertReport.circulation.level === "exceeded"
    ? `<div class="coin-biz-alert danger">🚨 Circulation target exceeded: 🪙 ${fmtCredits(t.circulation)} / ${fmtCredits(alertReport.circulation.target)} (${Math.round(alertReport.circulation.percent)}%)</div>`
    : alertReport.circulation.level === "warning"
    ? `<div class="coin-biz-alert warning">⚠️ Circulation near target: 🪙 ${fmtCredits(t.circulation)} / ${fmtCredits(alertReport.circulation.target)} (${Math.round(alertReport.circulation.percent)}%)</div>`
    : "";
  const q = search ? search.value.trim().toLowerCase() : "";
  const searchRows = q ? Object.values(agg.perUser)
    .filter(u => u.username.toLowerCase().includes(q))
    .sort((a, b) => b.balance - a.balance).slice(0, 20) : null;
  body.innerHTML =
    `<p class="auth-sub">Showing: <b>${periodLabel}</b> · live from coin history + house-fee ledger · tap any card for details</p>` +
    `<div class="coin-biz-grid">` +
    coinBizCard("🌍 Coins in circulation (now)", t.circulation,
      t.usersCount + " users", "circulation") +
    coinBizCard("👑 Owner balance", t.ownerBalance, "", "ownerBalance") +
    coinBizCard("👥 All users balance", t.usersBalance, "", "usersBalance") +
    coinBizCard("🏦 House fees (period)", t.houseFees,
      "all time " + fmtCredits(t.houseAllTime), "houseFees") +
    coinBizCard("🔄 Created / reloaded", t.created,
      t.createdCount + " entries", "created") +
    coinBizCard("🎁 Bonuses given", t.bonuses, bonusSub, "bonuses") +
    coinBizCard("🛍️ Store spent", t.storeSpent,
      t.storeCount + " purchases", "store") +
    coinBizCard("🎁 Gift spent", t.giftSpent, t.giftCount + " gifts", "gift") +
    coinBizCard("🎮 Game bets", t.gameBet, t.gameCount + " games", "gameBets") +
    coinBizCard("🏆 Game winnings paid", t.gameWon,
      t.gameWonCount + " payouts", "gameWon") +
    coinBizCard("↩️ Game refunds", t.refunds,
      t.refundCount + " refunds", "refunds") +
    coinBizCard("💸 Transfers", t.transfersTotal,
      t.transfersCount + " transfers", "transfers") +
    coinBizCard("🏪 Seller coin sales", t.sellerSales,
      t.sellerSalesCount + " sales", "sellerSales") +
    coinBizCard("🎖️ Role coins given", t.roleFees,
      t.roleCount + " roles", "roleCoins") +
    coinBizCard("🧾 Trail paid", t.trailPaid,
      t.trailPaidCount + " payouts", "trailPaid") +
    coinBizCard("⏳ Trail pending (now)", t.trailPending,
      "due " + fmtCredits(t.trailDue), "trailPending") +
    coinBizCard("➖ Owner removed", t.adminRemoved,
      t.removedCount + " entries", "removed") +
    coinBizCard("⬇️ Total in / ⬆️ Total out", t.totalIn,
      "out " + fmtCredits(t.totalOut), "inOut") +
    `</div>` +
    `<button type="button" class="coin-biz-heading coin-biz-heading-btn" ` +
    `data-coinbiz-detail="circulation">💰 Balance now by role <span>›</span></button>` +
    `<div class="coin-biz-roles">${roleRows}</div>` +
    `<button type="button" class="coin-biz-heading coin-biz-heading-btn" ` +
    `data-coinbiz-detail="houseFees">🏦 House fees by game / source (period) <span>›</span></button>` +
    `<div class="coin-biz-roles">${houseRows ||
      '<p class="empty-note">No house fees in this period.</p>'}</div>` +
    circulationWarning +
    `<button type="button" class="coin-biz-heading coin-biz-heading-btn" ` +
    `data-coinbiz-detail="burnReport">🔥 Burn report · created vs burned <span>›</span></button>` +
    `<div class="coin-biz-grid">` +
    coinBizCard("🪙 Coins created", burn.created,
      "reload + bonuses + rewards", "burnReport") +
    coinBizCard("🔥 Burned / spent sink", burn.burned,
      burnHealth + " · ratio " + burnRatioText, "burnReport") +
    coinBizCard("📈 Net created", burn.net,
      burn.net > 0 ? "circulation pressure up" : "sink covering creation",
      "burnReport") +
    coinBizCard("🏪 Store burned", burn.burnedParts.storeBurned,
      coinControl.storeBurnPercent + "% burn · Owner 🪙 " +
      fmtCredits(burn.storeOwnerIncome), "store") +
    `</div>` +
    `<div class="coin-biz-roles">${burnDailyRows ||
      '<p class="empty-note">No daily burn data in this period.</p>'}</div>` +
    `<button type="button" class="coin-biz-heading coin-biz-heading-btn" ` +
    `data-coinbiz-detail="alerts">🚨 Owner alerts (${alertReport.alerts.length}) <span>›</span></button>` +
    `<div class="coin-biz-list">${alertRows}</div>` +
    `<div class="coin-biz-grid">` +
    coinBizCard("💸 Big transfers", alertReport.bigTransfers
      .reduce((sum, r) => sum + Math.abs(r.amount), 0),
      alertReport.bigTransfers.length + " at/above 🪙 " +
      fmtCredits(coinControl.bigTransferThreshold), "bigTransfers") +
    coinBizCard("🎁 Bonus-farming flags", alertReport.bonusFarming
      .reduce((sum, u) => sum + u.total, 0),
      alertReport.bonusFarming.length + " users at/above 🪙 " +
      fmtCredits(coinControl.bonusFarmingThreshold), "bonusFarming") +
    `</div>` +
    `<button type="button" class="coin-biz-heading coin-biz-heading-btn" ` +
    `data-coinbiz-detail="sellerLimits">🏪 Seller transfer usage / near limit <span>›</span></button>` +
    `<div class="coin-biz-list">` + (agg.sellerUsage.length
      ? agg.sellerUsage.slice(0, 10).map(u =>
          `<button type="button" class="coin-biz-row" data-coinbiz-user="${esc(u.uid)}">` +
          `<span class="card-info"><span class="card-name">${esc(u.username)}` +
          `${roleBadge(u.role || null)}${u.sellerLimits.hasOverride ? " · override" : ""}</span>` +
          `<span class="card-sub">${COIN_BIZ_ROLE_LABELS[u.role]} · today 🪙 ` +
          `${fmtCredits(u.sellerUsageToday)}${u.sellerLimits.dailyMax ? " / " + fmtCredits(u.sellerLimits.dailyMax) : ""}` +
          ` · month 🪙 ${fmtCredits(u.sellerUsageMonth)}${u.sellerLimits.monthlyMax ? " / " + fmtCredits(u.sellerLimits.monthlyMax) : ""}` +
          `${u.sellerLimits.perTransferMax ? " · per-transfer max 🪙 " + fmtCredits(u.sellerLimits.perTransferMax) : ""}` +
          `${u.sellerLimits.min ? " · min 🪙 " + fmtCredits(u.sellerLimits.min) : ""}</span></span>` +
          `<b class="coin-biz-amt">${u.nearPercent >= 100 ? "🚨" : u.nearPercent >= 80 ? "⚠️" : ""} ${Math.round(u.nearPercent)}%</b></button>`).join("")
      : `<p class="empty-note">No sellers yet.</p>`) + `</div>` +
    (searchRows
      ? coinBizTopHTML("🔍 Search results (" + searchRows.length + ")",
          searchRows, "balance", u => "tap for circulation", "circulation")
      : coinBizTopHTML("💸 Top 10 transfer senders",
            agg.topTransferSenders, "transferOut", null, "topTransfer") +
        coinBizTopHTML("🎮 Top 10 game spenders",
            agg.topGameSpenders, "gameBet",
            u => u.gameCount + " games · won 🪙 " + fmtCredits(u.gameWon),
            "topGame") +
        coinBizTopHTML("🎁 Top 10 gift spenders",
            agg.topGiftSpenders, "giftSpent",
            u => u.giftCount + " gifts", "topGift") +
        coinBizTopHTML("📥 Top 10 receivers", agg.topReceivers, "received",
            u => "transfer in 🪙 " + fmtCredits(u.transferIn),
            "topReceivers") +
        coinBizTopHTML("💰 Top 10 balances", agg.topBalances, "balance",
            null, "topBalances"));
  bindCoinBizOpeners(body);
  bindCoinBizOpeners(document.querySelector(".admin-stats"));
  const modal = $("coin-biz-detail-modal");
  if (modal && !modal.classList.contains("hidden") &&
      coinBizDetailStack.length)
    renderCoinBizDetailSheet(true);
}
function openCoinBizDetail(key) {
  if (!isFounder() || !key) return;
  if (!coinBizAgg)
    coinBizAgg = aggregateCoinBusiness(adminUsers, coinBizFees,
      coinBizPeriod, now(), coinControl);
  if (coinBizDetailStack[coinBizDetailStack.length - 1] !== key)
    coinBizDetailStack.push(key);
  coinBizDetailQuery = "";
  coinBizDetailFilter = "";
  coinBizDetailLimit = 100;
  $("coin-biz-detail-modal").classList.remove("hidden");
  renderCoinBizDetailSheet();
}
function coinBizDetailBack() {
  coinBizDetailStack.pop();
  coinBizDetailQuery = "";
  coinBizDetailFilter = "";
  coinBizDetailLimit = 100;
  if (!coinBizDetailStack.length) {
    $("coin-biz-detail-modal").classList.add("hidden");
    return;
  }
  renderCoinBizDetailSheet();
}
function coinBizAmountHTML(amount) {
  const v = Number(amount) || 0;
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return `<b class="coin-biz-detail-amt ${v >= 0 ? "in" : "out"}">` +
    `${sign}🪙 ${fmtCredits(Math.abs(v))}</b>`;
}
function coinBizDetailRowHTML(row, agg) {
  const user = row.uid ? agg.perUser[row.uid] : null;
  const meta = [];
  if (row.rowKind === "balance" || row.type === "balance") {
    if (user) meta.push("period in 🪙 " + fmtCredits(user.totalIn) +
      " · out 🪙 " + fmtCredits(user.totalOut));
    meta.push(row.ts ? "last seen " + coinBizNepalTime(row.ts)
      : "balance now");
  } else {
    meta.push(coinBizNepalTime(row.ts));
    if (row.counterparty) meta.push("with " + row.counterparty);
    if (row.game) meta.push(row.game);
    if (row.gift) meta.push(row.gift);
    if (row.balanceAfter != null)
      meta.push("balance after 🪙 " + fmtCredits(row.balanceAfter));
  }
  if (row.note) meta.push(row.note);
  if (row.remarks) meta.push("“" + row.remarks + "”");
  const inner =
    `<span class="card-info"><span class="card-name">${esc(row.username)}` +
    `${row.role ? roleBadge(row.role) : ""}</span>` +
    `<span class="card-sub">${esc(row.label || row.typeLabel || "")}</span>` +
    `<span class="card-sub">${esc(meta.join(" · "))}</span></span>` +
    coinBizAmountHTML(row.amount);
  return row.uid
    ? `<button type="button" class="coin-biz-row coin-biz-detail-row" ` +
      `data-coinbiz-user="${esc(row.uid)}">${inner}</button>`
    : `<div class="coin-biz-row coin-biz-detail-row">${inner}</div>`;
}
function renderCoinBizDetailSheet(keepTools) {
  if (!isFounder()) return;
  const key = coinBizDetailStack[coinBizDetailStack.length - 1];
  const modal = $("coin-biz-detail-modal");
  if (!key || !modal) return;
  if (!coinBizAgg || coinBizAgg.period !== coinBizPeriod)
    coinBizAgg = aggregateCoinBusiness(adminUsers, coinBizFees,
      coinBizPeriod, now(), coinControl);
  const agg = coinBizAgg;
  const detail = coinBizDetailData(agg, key, coinControl);
  $("coin-biz-detail-title").textContent = detail.title;
  $("coin-biz-detail-sub").textContent =
    COIN_BIZ_PERIOD_LABELS[coinBizPeriod] +
    (detail.note ? " · " + detail.note : "");
  document.querySelectorAll("[data-coinbiz-detail-period]").forEach(btn => {
    btn.classList.toggle("active",
      btn.dataset.coinbizDetailPeriod === coinBizPeriod);
    if (!btn.dataset.bound) {
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        coinBizPeriod = btn.dataset.coinbizDetailPeriod;
        coinBizDetailLimit = 100;
        renderCoinBusiness();
      });
    }
  });
  const back = $("coin-biz-detail-back");
  back.textContent = coinBizDetailStack.length > 1
    ? "‹ Back" : "‹ Coin Business";
  if (!back.dataset.bound) {
    back.dataset.bound = "1";
    back.addEventListener("click", coinBizDetailBack);
  }
  const search = $("coin-biz-detail-search");
  const filter = $("coin-biz-detail-filter");
  const primary = detail.breakdowns[0];
  const filterOptions = primary ? primary.rows : [];
  if (!filterOptions.some(r => r.key === coinBizDetailFilter))
    coinBizDetailFilter = "";
  filter.innerHTML = `<option value="">All groups</option>` +
    filterOptions.map(r =>
      `<option value="${esc(r.key)}">${esc(r.label)} (${r.count})</option>`
    ).join("");
  filter.value = coinBizDetailFilter;
  if (!keepTools) search.value = coinBizDetailQuery;
  if (!search.dataset.bound) {
    search.dataset.bound = "1";
    search.addEventListener("input", () => {
      coinBizDetailQuery = search.value;
      coinBizDetailLimit = 100;
      renderCoinBizDetailSheet(true);
    });
  }
  if (!filter.dataset.bound) {
    filter.dataset.bound = "1";
    filter.addEventListener("change", () => {
      coinBizDetailFilter = filter.value;
      coinBizDetailLimit = 100;
      renderCoinBizDetailSheet(true);
    });
  }
  const filtered = coinBizFilterRows(detail.rows,
    coinBizDetailQuery, coinBizDetailFilter);
  const filteredTotal = filtered.reduce((s, r) =>
    s + (Number(r.value) || 0), 0);
  const shown = filtered.slice(0, coinBizDetailLimit);
  const summary = detail.summary.length
    ? `<div class="coin-biz-detail-summary">` + detail.summary.map(([k, v]) =>
        `<div><span>${esc(k)}</span><b>🪙 ${fmtCredits(v)}</b></div>`
      ).join("") + `</div>` : "";
  const ranked = detail.rankedUsers.length
    ? `<h5 class="coin-biz-heading">🏆 All users ranked (${detail.rankedUsers.length})</h5>` +
      `<div class="coin-biz-list">` + detail.rankedUsers.map((u, i) =>
        `<button type="button" class="coin-biz-row" data-coinbiz-user="${esc(u.uid)}">` +
        `<span class="coin-biz-rank">${i + 1}</span>` +
        `<span class="card-info"><span class="card-name">${esc(u.username)}` +
        `${roleBadge(u.role || null)}</span><span class="card-sub">` +
        `${COIN_BIZ_ROLE_LABELS[u.role] || "👤 User"} · balance 🪙 ` +
        `${fmtCredits(u.balance)}</span></span>` +
        `<b class="coin-biz-amt">🪙 ${fmtCredits(u[detail.metric])}</b></button>`
      ).join("") + `</div>` : "";
  const breakdowns = detail.breakdowns.map((b, bi) =>
    `<h5 class="coin-biz-heading">${esc(b.title)}</h5>` +
    `<div class="coin-biz-roles">` + b.rows.map(r =>
      `<button type="button" class="coin-biz-role-row coin-biz-row-btn" ` +
      `data-coinbiz-breakdown="${esc(r.key)}" data-coinbiz-breakdown-index="${bi}" ` +
      `data-coinbiz-breakdown-uid="${esc(r.uid || "")}" ` +
      `data-coinbiz-breakdown-label="${esc(r.label)}">` +
      `<span>${esc(r.label)} <small>(${r.count} · ` +
      `${Math.round((r.share || 0) * 100)}%)</small></span>` +
      `<b>🪙 ${fmtCredits(r.total)} ›</b></button>`).join("") +
    `</div>`).join("");
  const movement = detail.movementRows.length
    ? `<h5 class="coin-biz-heading">🧾 Period movements (${detail.movementRows.length})</h5>` +
      `<div class="coin-biz-list">` +
      coinBizFilterRows(detail.movementRows, coinBizDetailQuery, "")
        .slice(0, coinBizDetailLimit)
        .map(r => coinBizDetailRowHTML(r, agg)).join("") + `</div>` : "";
  const rowTitle = detail.rowKind === "balance" ? "💰 Balances now"
    : detail.rowKind === "pending" ? "⏳ Pending trail rows"
    : "🧾 Transactions (newest first)";
  $("coin-biz-detail-body").innerHTML =
    `<div class="coin-biz-detail-total"><span>Period total</span>` +
    `<b>🪙 ${fmtCredits(detail.total)}</b>` +
    `<small>${detail.count} ${detail.rowKind === "balance" ? "users" : "entries"}` +
    ` · showing ${shown.length} of ${filtered.length} filtered` +
    ` · filtered total 🪙 ${fmtCredits(filteredTotal)}</small></div>` +
    summary + ranked + breakdowns +
    `<h5 class="coin-biz-heading">${rowTitle}</h5>` +
    (shown.length
      ? `<div class="coin-biz-list">` +
        shown.map(r => coinBizDetailRowHTML(
          { ...r, rowKind: detail.rowKind }, agg)).join("") + `</div>`
      : `<p class="empty-note">No rows match this period/search/filter.</p>`) +
    (filtered.length > shown.length
      ? `<button type="button" id="coin-biz-detail-more" class="btn-soft coin-biz-more">Show more (${filtered.length - shown.length} left)</button>`
      : "") + movement;
  bindCoinBizOpeners($("coin-biz-detail-body"));
  const more = $("coin-biz-detail-more");
  if (more) more.addEventListener("click", () => {
    coinBizDetailLimit += 100;
    renderCoinBizDetailSheet(true);
  });
  $("coin-biz-detail-body").querySelectorAll("[data-coinbiz-breakdown]")
    .forEach(el => el.addEventListener("click", () => {
      const bKey = el.dataset.coinbizBreakdown;
      const uid = el.dataset.coinbizBreakdownUid;
      if (uid) return openCoinBizDetail("user:" + uid);
      if (bKey.startsWith("role:")) return openCoinBizDetail(bKey);
      if (bKey.startsWith("source:"))
        return openCoinBizDetail("house:" + bKey.slice(7));
      if (key === "bonuses" && bKey.startsWith("type:"))
        return openCoinBizDetail("bonus:" + bKey.slice(5));
      if (el.dataset.coinbizBreakdownIndex === "0") {
        coinBizDetailFilter = bKey;
      } else {
        coinBizDetailQuery = el.dataset.coinbizBreakdownLabel
          .replace(/^[^\p{L}\p{N}]+/u, "").trim();
        search.value = coinBizDetailQuery;
      }
      coinBizDetailLimit = 100;
      renderCoinBizDetailSheet(true);
    }));
}


/* Owner Coin Control + private Revenue Tracker UI (v20g).
   Both sections live only inside Owner Panel (.owner-only) and
   every render/write path re-checks isFounder(). Revenue NPR
   values are never rendered outside this Owner-only section. */
// luckyDrawHouseFeePercent is legacy-only (pre-v20r draws);
 // new draws have no house-fee %, so it is not an editable field.
const COIN_CONTROL_FIELDS = Object.keys(COIN_CONTROL_DEFAULTS)
  .filter(k => k !== "luckyDrawHouseFeePercent");
const COIN_CONTROL_LABELS = {
  dailyCreationLimit: "Daily creation/reload limit", spinMax: "Spin max",
  streak7: "Streak 7d", streak14: "Streak 14d", streak21: "Streak 21d",
  streak30: "Streak 30d", referralBonus: "Referral bonus",
  houseFeePercent: "House fee %", giftReceiverPercent: "Gift receiver %",
  storeBurnPercent: "Store burn %", betMax: "Bet max",
  circulationTarget: "Circulation target", pauseBonuses: "Pause bonuses",
  pauseSpin: "Pause spin", bigTransferThreshold: "Big-transfer alert",
  bonusFarmingThreshold: "Bonus-farming alert",
  hmtPerTransferMax: "HMT per-transfer max", hmtDailyMax: "HMT daily max",
  hmtMonthlyMax: "HMT monthly max", hmtMin: "HMT minimum",
  mentorPerTransferMax: "Mentor per-transfer max",
  mentorDailyMax: "Mentor daily max",
  mentorMonthlyMax: "Mentor monthly max", mentorMin: "Mentor minimum",
  merchantPerTransferMax: "Merchant per-transfer max",
  merchantDailyMax: "Merchant daily max",
  merchantMonthlyMax: "Merchant monthly max",
  merchantMin: "Merchant minimum",
  multiAccountWarnDevice: "Warn same device",
  multiAccountBlockDeviceSignup: "Block signup same device",
  maxAccountsPerDevice: "Max accounts/device",
  multiAccountIpCheck: "IP check",
  multiAccountWarnIp: "Warn same IP",
  multiAccountBlockIpSignup: "Block signup same IP",
  maxAccountsPerIp: "Max accounts/IP",
  vipSilverPrice: "VIP Silver price", vipGoldPrice: "VIP Gold price",
  vipDiamondPrice: "VIP Diamond price",
  vipSilverDaily: "VIP Silver daily", vipGoldDaily: "VIP Gold daily",
  vipDiamondDaily: "VIP Diamond daily",
  luckyDrawHouseFeePercent: "Lucky Draw house fee %",
  luckyMaxActiveDraws: "Lucky max active draws",
  redEnvelopeHouseFeePercent: "Red Envelope house fee %"
};
function renderCoinControl() {
  const section = $("coin-control");
  if (!section) return;
  if (!isFounder()) { section.classList.add("hidden"); return; }
  section.classList.remove("hidden");
  COIN_CONTROL_FIELDS.forEach(key => {
    const el = $("cc-" + key);
    if (!el || document.activeElement === el) return;
    if (el.type === "checkbox") el.checked = !!coinControl[key];
    else el.value = coinControl[key];
  });
  const circulation = coinBizAgg ? coinBizAgg.totals.circulation : 0;
  const status = coinControlCirculationStatus(circulation, coinControl);
  const statusEl = $("coin-control-status");
  if (statusEl) {
    statusEl.className = "coin-control-status " + status.level;
    statusEl.innerHTML = status.target
      ? `${status.level === "exceeded" ? "🚨" :
          status.level === "warning" ? "⚠️" : "🟢"} Circulation ` +
        `<b>🪙 ${fmtCredits(circulation)}</b> / target ` +
        `<b>🪙 ${fmtCredits(status.target)}</b> ` +
        `(${Math.round(status.percent)}%)`
      : `🌍 Circulation <b>🪙 ${fmtCredits(circulation)}</b> · no target set` +
        (coinControl.pauseBonuses ? " · ⏸️ bonuses paused" : "") +
        (coinControl.pauseSpin ? " · ⏸️ spin paused" : "");
  }
  const auditEl = $("coin-control-audit");
  if (auditEl) auditEl.innerHTML = coinControlAudit.length
    ? coinControlAudit.slice(0, 10).map(a =>
        `<div class="admin-record"><b>${esc(a.adminName || "Owner")}</b> · ` +
        `${esc(a.detail || "Coin Control updated")}` +
        `<div class="card-sub">${a.ts ? coinBizNepalTime(a.ts) : ""}</div></div>`
      ).join("")
    : `<p class="empty-note">No Coin Control changes yet.</p>`;
  renderMultiAccountWarnings();
  const save = $("coin-control-save");
  if (save && !save.dataset.bound) {
    save.dataset.bound = "1";
    save.addEventListener("click", () => saveCoinControl(false));
  }
  const reset = $("coin-control-reset");
  if (reset && !reset.dataset.bound) {
    reset.dataset.bound = "1";
    reset.addEventListener("click", () => saveCoinControl(true));
  }
}
async function saveCoinControl(resetDefaults) {
  if (!isFounder()) return adminError("Owner access only 👑");
  const raw = {};
  COIN_CONTROL_FIELDS.forEach(key => {
    const el = $("cc-" + key);
    raw[key] = resetDefaults ? COIN_CONTROL_DEFAULTS[key]
      : el && el.type === "checkbox" ? el.checked
      : el ? Number(el.value) : COIN_CONTROL_DEFAULTS[key];
  });
  raw.luckyDrawHouseFeePercent = coinControl.luckyDrawHouseFeePercent;
  const next = normalizeCoinControl(raw);
  const diff = coinControlDiff(coinControl, next);
  const msg = $("coin-control-msg");
  if (!diff.length) {
    if (msg) msg.textContent = "No changes to save.";
    return;
  }
  const detail = diff.map(d =>
    (COIN_CONTROL_LABELS[d.key] || d.key) + ": " + d.before +
    " → " + d.after).join(" · ");
  const auditKey = db.ref("adminLogs").push().key;
  const audit = { action: "coin_control_update", adminUid: myUid,
    adminName: me ? me.username : "", targetUid: "",
    targetName: "Coin Control", amount: 0, detail, ts: now(),
    before: coinControl, after: next };
  try {
    await db.ref().update({
      "appSettings/coinControl": { ...next, updatedAt: now(),
        updatedBy: myUid, updatedByName: me ? me.username : "" },
      ["adminLogs/" + auditKey]: audit,
      ["appSettings/coinControlAudit/" + auditKey]: audit
    });
    coinControlAudit = [{ id: auditKey, ...audit }, ...coinControlAudit];
    applyCoinControl(next);
    if (msg) msg.textContent = "✅ Saved · " + detail;
    toast("🎛️ Coin Control saved");
  } catch (e) {
    if (msg) msg.textContent = "⚠️ Could not save Coin Control. Check connection.";
    adminError("Could not save Coin Control. Please try again.");
  }
}
async function loadCoinControlAudit() {
  if (!isFounder()) return;
  try {
    const snap = await db.ref("appSettings/coinControlAudit")
      .orderByChild("ts").limitToLast(20).once("value");
    const rows = [];
    snap.forEach(child => rows.push({ id: child.key, ...child.val() }));
    coinControlAudit = rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (e) { coinControlAudit = coinControlAudit || []; }
  renderCoinControl();
}
let ownerRevenuePeriod = "today";
let ownerRevenueEntries = [];
let ownerRevenueRef = null;
let ownerRevenueDeleteId = "";
function renderOwnerRevenue() {
  const section = $("owner-revenue");
  if (!section) return;
  if (!isFounder()) { section.classList.add("hidden"); return; }
  section.classList.remove("hidden");
  document.querySelectorAll("[data-revenue-period]").forEach(btn => {
    btn.classList.toggle("active",
      btn.dataset.revenuePeriod === ownerRevenuePeriod);
    if (!btn.dataset.bound) {
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        ownerRevenuePeriod = btn.dataset.revenuePeriod;
        renderOwnerRevenue();
      });
    }
  });
  const dateInput = $("rev-date");
  if (dateInput && !dateInput.value)
    dateInput.value = nepalDateStr(now());
  const agg = aggregateOwnerRevenue(ownerRevenueEntries,
    ownerRevenuePeriod, now());
  $("owner-revenue-summary").innerHTML =
    `<div class="coin-biz-grid">` +
    coinBizCard("💵 Cash received (NPR)", agg.cash,
      agg.count + " entries", "alerts").replace("🪙", "Rs") +
    coinBizCard("🪙 Coins sold / given", agg.coins, "", "circulation") +
    coinBizCard("📈 Profit estimate (NPR)", agg.profit,
      "cash − coin cost Rs " + fmtCredits(agg.cost), "alerts")
      .replace("🪙", "Rs") +
    coinBizCard("🧮 Avg rate", Math.round(agg.avgNprPer1000Coins),
      "NPR per 1,000 coins · " +
      (agg.coinsPerNpr ? Math.round(agg.coinsPerNpr) : 0) +
      " coins/NPR", "circulation").replace("🪙", "Rs") +
    `</div>`;
  // Summary cards are display-only here; revenue stays in this section.
  $("owner-revenue-summary").querySelectorAll("[data-coinbiz-detail]")
    .forEach(el => {
      el.removeAttribute("data-coinbiz-detail");
      el.classList.add("coin-biz-card-static");
    });
  $("owner-revenue-list").innerHTML = agg.rows.length
    ? agg.rows.map(e =>
        `<div class="admin-record owner-revenue-row">` +
        `<span><b>Rs ${fmtCredits(e.amountNpr)}</b> · ${esc(e.fromName || "—")}` +
        `<div class="card-sub">🪙 ${fmtCredits(e.coins)} coins · ` +
        `${esc(e.date || "")}${e.costNpr ? " · cost Rs " +
          fmtCredits(e.costNpr) + " · profit Rs " +
          fmtCredits(e.amountNpr - e.costNpr) : ""}` +
        `${e.note ? " · " + esc(e.note) : ""}</div></span>` +
        `<button type="button" class="btn-soft danger-soft" ` +
        `data-revenue-delete="${esc(e.id)}">` +
        `${ownerRevenueDeleteId === e.id ? "Tap again to delete" : "Delete"}` +
        `</button></div>`).join("")
    : `<p class="empty-note">No cash entries in this period.</p>`;
  $("owner-revenue-list").querySelectorAll("[data-revenue-delete]")
    .forEach(btn => btn.addEventListener("click", () =>
      deleteOwnerRevenue(btn.dataset.revenueDelete)));
  const add = $("owner-revenue-add");
  if (add && !add.dataset.bound) {
    add.dataset.bound = "1";
    add.addEventListener("click", addOwnerRevenue);
  }
}
async function loadOwnerRevenue() {
  if (!isFounder()) return;
  if (!ownerRevenueRef) {
    ownerRevenueRef = db.ref("ownerOnly/revenueEntries");
    ownerRevenueRef.on("value", snap => {
      if (!isFounder()) return;
      const rows = [];
      snap.forEach(child => rows.push({ id: child.key, ...child.val() }));
      ownerRevenueEntries = rows;
      renderOwnerRevenue();
    });
  }
  renderOwnerRevenue();
}
async function addOwnerRevenue() {
  if (!isFounder()) return adminError("Owner access only 👑");
  const amountNpr = Math.floor(Number($("rev-amount").value));
  const coins = Math.floor(Number($("rev-coins").value));
  const costNpr = Math.max(0, Math.floor(Number($("rev-cost").value) || 0));
  const fromName = $("rev-from").value.trim().slice(0, 60);
  const note = $("rev-note").value.trim().slice(0, 160);
  const date = $("rev-date").value || nepalDateStr(now());
  const msg = $("owner-revenue-msg");
  if (!Number.isFinite(amountNpr) || amountNpr <= 0 || !fromName ||
      !Number.isFinite(coins) || coins < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    if (msg) msg.textContent =
      "⚠️ Enter NPR amount, from seller/user, coins given and date.";
    return;
  }
  const entry = { amountNpr, fromName, coins, costNpr, note, date,
    ts: now(), createdBy: myUid,
    createdByName: me ? me.username : "" };
  try {
    const ref = await db.ref("ownerOnly/revenueEntries").push(entry);
    ownerRevenueEntries = [{ id: ref.key, ...entry },
      ...ownerRevenueEntries.filter(e => e.id !== ref.key)];
    ["rev-amount", "rev-from", "rev-coins", "rev-cost", "rev-note"]
      .forEach(id => { $(id).value = ""; });
    if (msg) msg.textContent = "✅ Cash entry added.";
    renderOwnerRevenue();
  } catch (e) {
    if (msg) msg.textContent = "⚠️ Could not add cash entry. Check connection.";
  }
}
async function deleteOwnerRevenue(id) {
  if (!isFounder() || !id) return;
  if (ownerRevenueDeleteId !== id) {
    ownerRevenueDeleteId = id;
    renderOwnerRevenue();
    return;
  }
  ownerRevenueDeleteId = "";
  try {
    await db.ref("ownerOnly/revenueEntries/" + id).remove();
    ownerRevenueEntries = ownerRevenueEntries.filter(e => e.id !== id);
    const msg = $("owner-revenue-msg");
    if (msg) msg.textContent = "🗑 Cash entry deleted.";
  } catch (e) {
    const msg = $("owner-revenue-msg");
    if (msg) msg.textContent = "⚠️ Could not delete cash entry.";
  }
  renderOwnerRevenue();
}

// Live house-fee + balance updates while the Owner Panel is open, so
// "House fees earned" never sits stale after a game settles.
function ensureCoinBizLive() {
  if (coinBizLiveStarted || !isFounder()) return;
  coinBizLiveStarted = true;
  db.ref("houseFees").on("value", (snap) => {
    if (!isFounder()) return;
    const fees = [];
    snap.forEach(child => fees.push({ id: child.key, ...child.val() }));
    coinBizFees = fees;
    const total = fees.reduce((s, f) => s + (Number(f.fee) || 0), 0);
    if ($("admin-stat-fees")) {
      $("admin-stat-fees").textContent = "🪙 " + fmtShortCoins(total);
      $("admin-stat-fees-sub").textContent = fmtCredits(total) + " coins";
    }
    if (!$("admin-modal").classList.contains("hidden"))
      renderCoinBusiness();
  });
  db.ref("users").on("value", (snap) => {
    if (!isFounder() || $("admin-modal").classList.contains("hidden"))
      return;
    adminUsers = snap.exists() ? snap.val() : {};
    const users = Object.values(adminUsers).filter(u => u && u.username);
    const circulation = users.reduce((s, u) =>
      s + (Number(u.credits) || 0), 0);
    $("admin-stat-coins").textContent = "🪙 " + fmtShortCoins(circulation);
    $("admin-stat-coins-sub").textContent =
      fmtCredits(circulation) + " coins";
    renderCoinBusiness();
  });
}

/* ---------------- Owner Panel / Staff edit ----------------
   Owner mode: founder only, ALL powers. Staff mode reuses only
   the Edit user section (rename ID, Level/XP, country, pending
   email) with owner-only blocks hidden and every coin/role/
   Verified action still founder-guarded. Client-side guard only
   until RTDB rules are hardened server-side. */
function adminError(msg) {
  const el = $("admin-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
  if (msg) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    // Mirror to toast: the error line sits at the top of a long
    // panel, so a tap deep in the list can look like it did nothing.
    toast(msg);
  }
}
function setAdminBusy(busy) {
  adminBusy = busy;
  document.querySelectorAll("#admin-modal button:not(.modal-close)")
    .forEach(btn => { btn.disabled = busy; });
  if (!busy) renderAdminSelected();
}
function applyAdminModalMode() {
  const staffMode = adminEditMode === "staff" && !isFounder();
  const modal = $("admin-modal");
  modal.dataset.mode = staffMode ? "staff" : "owner";
  $("admin-modal-title").textContent = staffMode
    ? "🛡️ Staff · Edit user" : "👑 Owner Panel";
  $("admin-modal-sub").textContent = staffMode
    ? "Rename ID, set Level/XP, country and pending email. Coin reload/minting, roles and Verified V go through the Owner."
    : "All powers: members, coins, roles, rooms, reports and announcements.";
  $("admin-edit-scope").textContent = staffMode
    ? "(Owner/Staff)" : "(Owner only)";
  const actor = $("admin-email-actor");
  if (actor) actor.textContent = staffMode ? "Staff" : "Owner";
  $("admin-refresh-btn").textContent = staffMode
    ? "↻ Refresh users" : "↻ Refresh data";
}
async function openAdminPanel() {
  if (!requireFounder()) return;
  adminEditMode = "owner";
  applyAdminModalMode();
  adminBusy = false; // never let a stuck busy flag deaden the panel
  adminError("");
  $("admin-modal").classList.remove("hidden");
  saveViewState();
  ensureCoinBizLive();
  ensureMultiAccountWarningsLive();
  renderCoinControl();
  renderMultiAccountWarnings();
  renderOwnerRevenue();
  await expireOldApplications();
  await loadAdminData();
}
async function loadStaffEditData() {
  if (!requireUserEditor() || adminBusy) return;
  setAdminBusy(true);
  adminError("");
  try {
    const snap = await db.ref("users").once("value");
    adminUsers = snap.exists() ? snap.val() : {};
    if (adminSelectedUid && !adminUsers[adminSelectedUid])
      adminSelectedUid = null;
    renderAdminUsers();
    renderAdminSelected();
  } catch (e) {
    adminError("Could not load users. Check your connection.");
  } finally {
    setAdminBusy(false);
  }
}
async function openStaffEditUser(uid) {
  if (!requireUserEditor()) return;
  adminEditMode = isFounder() ? "owner" : "staff";
  applyAdminModalMode();
  adminBusy = false;
  adminError("");
  if (uid) adminSelectedUid = uid;
  $("staff-modal").classList.add("hidden");
  $("admin-modal").classList.remove("hidden");
  if (isFounder()) await loadAdminData();
  else await loadStaffEditData();
}
async function loadAdminData() {
  if (!requireFounder() || adminBusy) return;
  setAdminBusy(true);
  adminError("");
  try {
    const [usersSnap, feesSnap, logsSnap, reqSnap, appSnap, reports] =
      await Promise.all([
        db.ref("users").once("value"),
        db.ref("houseFees").once("value"),
        db.ref("adminLogs").orderByChild("ts").limitToLast(20).once("value"),
        db.ref("stockRequests").orderByChild("ts").limitToLast(50).once("value"),
        db.ref("merchantApplications").orderByChild("ts").limitToLast(50).once("value"),
        loadOpenReports()
      ]);
    if (!requireFounder()) return;
    adminUsers = usersSnap.exists() ? usersSnap.val() : {};
    const users = Object.values(adminUsers).filter(u => u && u.username);
    const fees = [];
    feesSnap.forEach(child => fees.push({ id: child.key, ...child.val() }));
    fees.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const logs = [];
    logsSnap.forEach(child => logs.push({ id: child.key, ...child.val() }));
    logs.sort((a, b) => (b.ts || 0) - (a.ts || 0));

    $("admin-stat-users").textContent = users.length;
    $("admin-stat-online").textContent = users.filter(u => u.online).length;
    const circulation = users.reduce((sum, u) =>
      sum + (Number(u.credits) || 0), 0);
    const feesTotal = fees.reduce((sum, f) => sum + (Number(f.fee) || 0), 0);
    $("admin-stat-coins").textContent = "🪙 " + fmtShortCoins(circulation);
    $("admin-stat-coins-sub").textContent = fmtCredits(circulation) + " coins";
    $("admin-stat-fees").textContent = "🪙 " + fmtShortCoins(feesTotal);
    $("admin-stat-fees-sub").textContent = fmtCredits(feesTotal) + " coins";
    coinBizFees = fees;
    renderCoinBusiness();
    renderCoinControl();
    ensureMultiAccountWarningsLive();
    renderMultiAccountWarnings();
    loadCoinControlAudit();
    loadOwnerRevenue();
    // Self-heal the Owner profile total from the ledger (legacy fees
    // recorded before houseFeesTotal existed).
    if (me && (Number(me.houseFeesTotal) || 0) !== feesTotal) {
      me.houseFeesTotal = feesTotal;
      db.ref("users/" + myUid + "/houseFeesTotal").set(feesTotal)
        .catch(() => {});
    }
    $("admin-stat-rooms").textContent =
      allRoomIds().reduce((sum, id) => sum + (roomCounts[id] || 0), 0);

    const allStockRequests = [];
    reqSnap.forEach(child =>
      allStockRequests.push({ id: child.key, ...child.val() }));
    const allApplications = [];
    appSnap.forEach(child =>
      allApplications.push({ id: child.key, ...child.val() }));
    adminMerchantApplications = allApplications
      .filter(a => isLivePending(a))
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));
    renderRecentDecisions("admin-recent-decisions",
      allApplications, allStockRequests);
    if (adminSelectedUid && !adminUsers[adminSelectedUid]) adminSelectedUid = null;
    // Renewal check for every seller (fire-and-forget; the cycle
    // claim keeps it idempotent vs the seller's own sweep).
    Object.keys(adminUsers).forEach(uid => {
      if (isSellerRole(adminUsers[uid].role))
        checkSellerRenewal(uid, adminUsers[uid]).catch(() => {});
    });
    renderAdminUsers();
    renderAdminSelected();
    ownerReports = reports;
    renderAdminRooms();
    renderMerchantApplications();
    renderReports("owner-reports-list", ownerReports, "owner");
    renderAdminFees(fees.slice(0, 20));
    renderAdminLogs(logs);
  } catch (e) {
    adminError("Could not load Owner Panel data. Check your connection and refresh.");
  } finally {
    setAdminBusy(false);
  }
}
function renderAdminUsers() {
  if (!requireUserEditor()) return;
  const q = $("admin-search").value.trim().toLowerCase();
  const staffRank = (u) => roleRank(u.role) ||
    (u.role === "merchant" ? 1 : 0);
  const all = Object.keys(adminUsers)
    .map(uid => ({ uid, ...adminUsers[uid] }))
    .filter(u => u.username);
  const staffMode = adminEditMode === "staff" && !isFounder();
  // Owner default: self + Staff/Admin/Head Mentor; search = all.
  // Staff: search only, and only users Staff may edit.
  const shown = staffMode
    ? (q ? all.filter(u => canEditTarget(u) &&
        u.username.toLowerCase().includes(q)) : [])
    : q
    ? all.filter(u => u.username.toLowerCase().includes(q))
    : all.filter(u => u.uid === myUid || u.role === "staff" ||
        u.role === "admin" || u.role === "head_mentor");
  const users = shown.sort((a, b) =>
      (staffRank(b) - staffRank(a)) ||
      ((b.online ? 1 : 0) - (a.online ? 1 : 0)) ||
      ((b.xp || 0) - (a.xp || 0)) ||
      a.username.localeCompare(b.username));
  const adminHmtCount = all.filter(u => u.role === "staff" ||
    u.role === "admin" || u.role === "head_mentor").length;
  $("admin-users-heading").textContent = staffMode
    ? "✏️ Edit a user"
    : q
    ? "🔍 Search results (" + users.length + ")"
    : "🛡️ Staff, ⭐ Admin & 🎓 Head Mentor (" + adminHmtCount + ")";
  $("admin-users-sub").textContent = staffMode
    ? "Search a username to edit ID, Level/XP, country or email. Owner and Staff cannot be edited by Staff."
    : q
    ? "Searching all users. Clear the search to see Staff, Admin & Head Mentor only."
    : "Showing Staff, Admin & Head Mentor only. Search to find any user.";
  const rows = users.map(u => `
    <button type="button" class="admin-user-row${u.uid === adminSelectedUid ? " selected" : ""}" data-admin-user="${esc(u.uid)}">
      ${avatarHTML(u)}
      <span class="card-info">
        <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${verifiedBadge(u)}${u.banned ? '<span class="banned-tag">🚫 Banned</span>' : ""}${u.uid === myUid ? " (you)" : ""}</span>
        <span class="card-sub">Level ${levelFromXP(u.xp)} · ${presenceLabel(u)} · ${esc(u.country || "")}</span>
        ${isSellerRole(u.role) ? `<span class="card-sub">🔄 ${cyclePointsOf(u.cycle)} pts · ${tierForPoints(cyclePointsOf(u.cycle)).icon} ${tierForPoints(cyclePointsOf(u.cycle)).label} · ${u.cycle && u.cycle.start ? cycleDaysLeft(u.cycle.start, now()) + "d left" : "cycle not started"}</span>` : ""}
      </span>
      ${staffMode ? "" : `<span class="admin-user-balance">${creditsLabel(u.credits)}<span>credits</span></span>`}
    </button>`).join("");
  const emptyNote = staffMode
    ? (q ? (users.length ? "" : `<p class="empty-note">No editable users found.</p>`)
      : `<p class="empty-note">Search a username above to edit that user.</p>`)
    : q
    ? (users.length ? "" : `<p class="empty-note">No users found.</p>`)
    : (adminHmtCount ? ""
      : `<p class="empty-note">No Staff / Admin / Head Mentor yet. Search to find any user.</p>`);
  $("admin-users-list").innerHTML = rows + emptyNote;
  document.querySelectorAll("[data-admin-user]").forEach(el =>
    el.addEventListener("click", () => selectAdminUser(el.dataset.adminUser)));
}
function selectAdminUser(uid) {
  if (!requireUserEditor() || adminBusy) return;
  const picked = adminUsers[uid] ? { uid, ...adminUsers[uid] } : null;
  if (picked && !canEditTarget(picked))
    return adminError("Staff cannot edit the Owner or another Staff member.");
  adminSelectedUid = uid;
  adminError("");
  renderAdminUsers();
  renderAdminSelected();
  $("admin-selected").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function adminTarget() {
  return adminSelectedUid && adminUsers[adminSelectedUid]
    ? { uid: adminSelectedUid, ...adminUsers[adminSelectedUid] }
    : null;
}
function renderAdminSelected() {
  const panel = $("admin-selected");
  const target = adminTarget();
  if (!target) {
    panel.classList.add("hidden");
    return;
  }
  panel.classList.remove("hidden");
  $("admin-selected-avatar").innerHTML = avatarHTML(target);
  $("admin-selected-name").innerHTML =
    vipNameHTML(target.username, target) + roleBadge(target.role) + verifiedBadge(target) + vipBadge(target) +
    (target.banned ? '<span class="banned-tag">🚫 Banned</span>' : "");
  const staffMode = adminEditMode === "staff" && !isFounder();
  $("admin-selected-meta").textContent =
    `Level ${levelFromXP(target.xp)} · ` +
    (staffMode ? "" : creditsLabel(target.credits) + " credits · ") +
    `${presenceLabel(target)} · ${target.country || ""}` +
    (target.role ? " · " + roleName(target.role) : "");
  const protectedTarget = target.uid === myUid || target.role === "founder";
  document.querySelectorAll("[data-admin-role]").forEach(btn => {
    const r = btn.dataset.adminRole || null;
    btn.disabled = adminBusy || protectedTarget ||
      (target.role || null) === r;
    btn.classList.toggle("selected", (target.role || null) === r);
  });
  const banBtn = $("admin-ban-btn");
  banBtn.textContent = target.banned ? "✅ Unban user" : "🚫 Ban user";
  banBtn.disabled = adminBusy || protectedTarget;
  $("admin-add-coins-btn").disabled = adminBusy || !isFounder();
  $("admin-remove-coins-btn").disabled = adminBusy || !isFounder();
  // Edit-user fields (v19z): refill only when the selected user
  // changes, so re-renders never wipe what the Owner is typing.
  const renameInput = $("admin-rename-input");
  if (renameInput.dataset.uid !== target.uid) {
    renameInput.dataset.uid = target.uid;
    renameInput.value = target.username || "";
    $("admin-level-input").value = levelFromXP(target.xp);
    $("admin-xp-input").value = Number(target.xp) || 0;
    $("admin-country-select").value =
      COUNTRIES.some(c => c[0] === target.country)
        ? target.country : "Other";
    $("admin-email-input").value =
      target.pendingEmail || target.email || "";
    const sellerLimits = normalizeSellerLimits(
      target.sellerTransferLimits);
    $("admin-seller-per-transfer").value = sellerLimits.perTransferMax;
    $("admin-seller-daily").value = sellerLimits.dailyMax;
    $("admin-seller-monthly").value = sellerLimits.monthlyMax;
    $("admin-seller-min").value = sellerLimits.min;
  }
  ["admin-seller-per-transfer", "admin-seller-daily",
   "admin-seller-monthly", "admin-seller-min",
   "admin-seller-limits-save", "admin-seller-limits-clear"]
    .forEach(id => { if ($(id)) $(id).disabled = adminBusy || !isFounder(); });
  ["admin-rename-btn", "admin-set-level-btn", "admin-set-xp-btn",
   "admin-set-country-btn", "admin-set-email-btn",
   "admin-cancel-email-btn"]
    .forEach(id => { $(id).disabled = adminBusy; });
  $("admin-cancel-email-btn").classList
    .toggle("hidden", !target.pendingEmail);
  $("admin-email-note").textContent =
    "Current login email: " + (target.email || "—") +
    (target.pendingEmail
      ? " · ⏳ Pending new email: " + target.pendingEmail +
        " (waiting for user password confirmation in Settings)"
      : "");
  const verifiedBtn = $("admin-verified-btn");
  const hasV = target.verified === true ||
    (target.role === "founder" && target.emailVerified);
  verifiedBtn.textContent = "✅ Verified V: " + (hasV ? "On" : "Off") +
    (target.role === "founder" ? " (Owner)" : "");
  verifiedBtn.disabled = adminBusy || !isFounder() || target.role === "founder";
  verifiedBtn.classList.toggle("selected", hasV);
  const targetVip = vipOf(target);
  if ($("admin-vip-status")) $("admin-vip-status").textContent = targetVip
    ? "VIP: " + targetVip.icon + " Star " + targetVip.label + " · " +
      targetVip.daysLeft + " day(s) left · until " + fmtDate(targetVip.expiresAt)
    : "VIP: none / expired";
  ["admin-vip-tier", "admin-vip-grant-btn", "admin-vip-revoke-btn"]
    .forEach(id => { if ($(id)) $(id).disabled = adminBusy || !isFounder(); });
  if ($("admin-vip-revoke-btn"))
    $("admin-vip-revoke-btn").disabled = adminBusy || !isFounder() || !targetVip;
}
async function adminSaveSellerLimits(clearOverride) {
  if (!requireFounder() || adminBusy) return;
  const target = adminTarget();
  if (!target) return adminError("Select a user first.");
  const limits = clearOverride ? normalizeSellerLimits(null)
    : normalizeSellerLimits({
        perTransferMax: Number($("admin-seller-per-transfer").value),
        dailyMax: Number($("admin-seller-daily").value),
        monthlyMax: Number($("admin-seller-monthly").value),
        min: Number($("admin-seller-min").value) });
  setAdminBusy(true); adminError("");
  try {
    await db.ref("users/" + target.uid + "/sellerTransferLimits")
      .set(clearOverride ? null : limits);
    if (adminUsers[target.uid])
      adminUsers[target.uid].sellerTransferLimits =
        clearOverride ? null : limits;
    await writeAdminLog("seller_limits_update", target, 0,
      clearOverride ? "Cleared seller transfer limit override"
        : "Per-transfer " + limits.perTransferMax + " · daily " +
          limits.dailyMax + " · monthly " + limits.monthlyMax +
          " · min " + limits.min);
    toast(clearOverride ? "Seller limit override cleared"
      : "🏪 Seller limits saved for " + target.username);
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Could not save seller limits. Please try again.");
  } finally { setAdminBusy(false); }
}
async function writeAdminLog(action, target, amount, detail) {
  const entry = {
    action,
    adminUid: myUid,
    adminName: me ? me.username : "",
    targetUid: target ? target.uid : "",
    targetName: target ? target.username : "",
    amount: amount || 0,
    ts: now()
  };
  if (detail) entry.detail = detail;
  await db.ref("adminLogs").push(entry);
}
// Role setter (Owner Panel / application approval only).
// Founder role can never be granted or removed here.
async function setUserRole(target, role, detailSuffix) {
  const result = await db.ref("users/" + target.uid + "/role")
    .transaction(cur => cur === "founder" ? cur : role);
  if (!result.committed || result.snapshot.val() === "founder")
    throw new Error("protected role");
  // Seller grant/promotion starts a fresh 30-day renewal cycle;
  // removal clears roleSince (coins + old cycle record kept).
  if (isSellerRole(role)) {
    await db.ref("users/" + target.uid).update({
      roleSince: now(), cycle: freshCycle(now())
    }).catch(() => {});
    // Chain tag: only when I am exactly one level above the
    // granted role (HMT->Mentor, Mentor->Merchant, Owner->HMT).
    // Application approval re-tags under the targeted upline.
    if (me && isChainTag(role, me.role)) {
      await db.ref("users/" + target.uid).update({
        uplineUid: myUid, uplineName: me.username,
        uplineRole: me.role || ""
      }).catch(() => {});
      await tagSellerUnderUpline(target.uid, target.username,
        role, myUid, me.username, me.role);
    }
  } else {
    await db.ref("users/" + target.uid + "/roleSince").remove()
      .catch(() => {});
    await db.ref("tags/" + target.uid).remove().catch(() => {});
  }
  await writeAdminLog("set_role", target, 0,
    (target.role ? roleName(target.role) : "no role") +
    " → " + (role ? roleName(role) : "no role") +
    (detailSuffix ? " " + detailSuffix : "")).catch(() => {});
}
// reloadAmount (from the "🔄 Reload my coins" buttons) tops up the
// founder's own account through this same path: transaction, coin
// history and admin log included.
async function adminChangeCoins(direction, reloadAmount) {
  if (!requireFounder() || adminBusy) return;
  const target = reloadAmount
    ? { uid: myUid, ...(adminUsers[myUid] || me) }
    : adminTarget();
  if (!target) return adminError("Select a user first.");
  const amount = reloadAmount
    ? Math.floor(Number(reloadAmount))
    : Math.floor(Number($("admin-coin-amount").value));
  // Owner reload amount is any positive amount, subject to the
  // Owner Coin Control daily creation/reload limit below; the
  // 1,000,000 cap only applies to add/remove on other users.
  if (!Number.isFinite(amount) || amount < 1 ||
      (!reloadAmount && amount > 1000000))
    return adminError(reloadAmount
      ? "Enter a reload amount of at least 1 coin."
      : "Enter a coin amount between 1 and 1,000,000.");
  if (direction < 0 && !window.confirm(
      "Remove " + amount + " coins from " + target.username + "?"))
    return;
  setAdminBusy(true);
  adminError("");
  let creationReserveRef = null;
  try {
    if (direction > 0 && coinControl.dailyCreationLimit > 0) {
      const today = nepalDateStr(now());
      creationReserveRef = db.ref(
        "appSettings/coinControlDaily/" + today);
      const existing = await creationReserveRef.once("value")
        .catch(() => null);
      if (!existing || !existing.exists()) {
        const usedFromHistory = aggregateCoinBusiness(
          adminUsers, coinBizFees, "today", now(), coinControl).totals.created;
        await creationReserveRef.set(usedFromHistory).catch(() => {});
      }
      let check = null;
      const reserve = await creationReserveRef.transaction(cur => {
        check = coinControlCreationCheck(amount, cur, coinControl);
        return check.ok ? check.used + amount : undefined;
      });
      if (!reserve.committed) {
        creationReserveRef = null;
        return adminError("Daily creation/reload limit reached: 🪙 " +
          fmtCredits(check ? check.used : 0) + " / " +
          fmtCredits(coinControl.dailyCreationLimit) +
          " today (Nepal). Remaining 🪙 " +
          fmtCredits(check ? check.remaining : 0) + ".");
      }
    }
    const before = Number(target.credits) || 0;
    const result = await db.ref("users/" + target.uid + "/credits")
      .transaction(cur => {
        const balance = Number(cur) || 0;
        return direction > 0
          ? balance + amount
          : Math.max(0, balance - amount);
      });
    if (!result.committed) throw new Error("transaction aborted");
    const after = Number(result.snapshot.val()) || 0;
    const actual = direction > 0 ? amount : Math.max(0, before - after);
    recordCoinHistory(target.uid, direction > 0 ? actual : -actual,
      direction > 0 ? "admin_add" : "admin_remove",
      reloadAmount ? "🔄 Reloaded coins (Admin)"
        : direction > 0 ? "👑 Admin added coins" : "👑 Admin removed coins",
      { balanceAfter: after });
    await writeAdminLog(
      reloadAmount ? "reload_coins"
        : direction > 0 ? "add_coins" : "remove_coins", target, actual);
    if (target.uid === myUid && me) { me.credits = after; renderMe(); }
    toast(reloadAmount
      ? "🔄 Reloaded +" + fmtCredits(actual) +
        " coins — balance 🪙 " + fmtCredits(after)
      : direction > 0
        ? "➕ Added " + actual + " coins to " + target.username
        : "➖ Removed " + actual + " coins from " + target.username);
    const circ = coinControlCirculationStatus(
      coinBizAgg ? coinBizAgg.totals.circulation + actual : 0,
      coinControl);
    if (direction > 0 && circ.level === "exceeded")
      toast("🚨 Circulation target exceeded: 🪙 " +
        fmtCredits(circ.circulation) + " / " +
        fmtCredits(circ.target), 5000);
    await loadAdminDataAfterAction();
  } catch (e) {
    if (creationReserveRef)
      await creationReserveRef.transaction(cur =>
        Math.max(0, (Number(cur) || 0) - amount)).catch(() => {});
    adminError("Coin change failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
async function loadAdminDataAfterAction() {
  // Loaders refuse to run while adminBusy, so release it first.
  adminBusy = false;
  if (adminEditMode === "staff" && !isFounder())
    await loadStaffEditData();
  else await loadAdminData();
  adminBusy = true; // caller's finally will release it
}
async function adminSetRole(role, btn) {
  if (!requireFounder() || adminBusy) return;
  const target = adminTarget();
  if (!target) return adminError("Select a user first.");
  if (target.uid === myUid || target.role === "founder")
    return adminError("The owner role cannot be changed here.");
  if ((target.role || null) === role) return;
  if (!twoTapConfirm(btn, role
      ? "⚠️ Tap again: make " + target.username + " " + roleName(role) +
        (ROLE_CASH_NPR[role] ? " (free direct assign)" : "")
      : "⚠️ Tap again: remove role from " + target.username)) return;
  toast("Processing…");
  setAdminBusy(true);
  adminError("");
  try {
    await setUserRole(target, role,
      ROLE_CASH_NPR[role] ? "(direct assign by Owner, free)" : "");
    toast(role
      ? roleName(role) + ": " + target.username
      : "Role removed from " + target.username);
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Role change failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
async function setUserBanned(target, ban) {
  await db.ref("users/" + target.uid).update({
    banned: ban,
    online: ban ? false : !!target.online,
    lastSeen: now()
  });
  if (ban) {
    await Promise.all(allRoomIds().map(roomId =>
      db.ref("rooms/" + roomId + "/presence/" + target.uid)
        .remove().catch(() => {})));
  }
  await writeAdminLog(ban ? "ban_user" : "unban_user", target, 0);
}

/* Edit user: Owner + Staff rename ID / Level/XP / country /
   pending email (Staff cannot edit Owner/Staff). Verified V,
   coins, roles and ban stay Owner-only below. */
async function adminRenameUser(btn) {
  if (!requireUserEditor() || adminBusy) return;
  const target = adminTarget();
  if (target && !requireUserEditor(target)) return;
  if (!target) return adminError("Select a user first.");
  const next = $("admin-rename-input").value.trim().toLowerCase();
  const prev = String(target.username || "").toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(next))
    return adminError("Username must be 3–20 characters: letters, numbers or _ only.");
  if (next === prev) return adminError("That is already their username.");
  if (!twoTapConfirm(btn,
      "⚠️ Tap again: rename " + prev + " → " + next +
      " (login ID changes)")) return;
  toast("Processing…");
  setAdminBusy(true);
  adminError("");
  let claimed = false;
  try {
    const email = target.email || "";
    // Claim the new ID first (transaction: only if free or
    // already this user's), so two renames can't collide.
    const claim = await db.ref("usernames/" + next).transaction(cur =>
      !cur ? { uid: target.uid, email,
               ...(target.pendingEmail
                 ? { pendingEmail: target.pendingEmail } : {}) }
        : cur.uid === target.uid ? cur : undefined);
    if (!claim.committed || !claim.snapshot.val() ||
        claim.snapshot.val().uid !== target.uid)
      return adminError("That username is already taken. Try another one.");
    claimed = true;
    // Atomic move: profile name + new mapping, old mapping gone.
    const updates = {};
    updates["users/" + target.uid + "/username"] = next;
    updates["usernames/" + next] = { uid: target.uid, email,
      ...(target.pendingEmail
        ? { pendingEmail: target.pendingEmail } : {}) };
    if (prev && prev !== next) updates["usernames/" + prev] = null;
    await db.ref().update(updates);
    claimed = false; // committed; no rollback from here
    // Refresh display-name snapshots where feasible (best
    // effort): rooms they own, downline uplineName, tags.
    const snapUpdates = {};
    Object.keys(customRooms || {}).forEach(id => {
      if (customRooms[id] && customRooms[id].ownerUid === target.uid)
        snapUpdates["customRooms/" + id + "/ownerName"] = next;
    });
    Object.keys(adminUsers || {}).forEach(uid => {
      if (adminUsers[uid] && adminUsers[uid].uplineUid === target.uid)
        snapUpdates["users/" + uid + "/uplineName"] = next;
    });
    if (Object.keys(snapUpdates).length)
      await db.ref().update(snapUpdates).catch(() => {});
    try {
      const tagsSnap = await db.ref("tags").once("value");
      const tagUpdates = {};
      tagsSnap.forEach(child => {
        const t = child.val() || {};
        if (t.sellerUid === target.uid)
          tagUpdates["tags/" + child.key + "/sellerName"] = next;
        if (child.key === target.uid)
          tagUpdates["tags/" + child.key + "/buyerName"] = next;
      });
      if (Object.keys(tagUpdates).length)
        await db.ref().update(tagUpdates);
    } catch (e) { /* snapshots only */ }
    if (target.uid === myUid && me) { me.username = next; renderMe(); }
    await writeAdminLog("rename_user", target, 0,
      prev + " → " + next).catch(() => {});
    toast("🆔 Renamed " + prev + " → " + next);
    $("admin-rename-input").dataset.uid = ""; // refill on reload
    await loadAdminDataAfterAction();
  } catch (e) {
    if (claimed)
      await db.ref("usernames/" + next).remove().catch(() => {});
    adminError("Rename failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
async function adminSetLevelXP(kind) {
  if (!requireUserEditor() || adminBusy) return;
  const target = adminTarget();
  if (target && !requireUserEditor(target)) return;
  if (!target) return adminError("Select a user first.");
  let xp;
  if (kind === "level") {
    const lvl = Math.floor(Number($("admin-level-input").value));
    if (!Number.isFinite(lvl) || lvl < 1 || lvl > 999)
      return adminError("Enter a level between 1 and 999.");
    xp = xpForLevel(lvl);
  } else {
    xp = Math.floor(Number($("admin-xp-input").value));
    if (!Number.isFinite(xp) || xp < 0 || xp > 100000000)
      return adminError("Enter XP between 0 and 100,000,000.");
  }
  setAdminBusy(true);
  adminError("");
  try {
    await db.ref("users/" + target.uid)
      .update({ xp, level: levelFromXP(xp) });
    if (target.uid === myUid && me) { me.xp = xp; renderMe(); }
    await writeAdminLog("set_level", target, xp,
      "Level " + levelFromXP(xp) + " · " + xp + " XP").catch(() => {});
    toast("⭐ " + target.username + " is now Level " +
      levelFromXP(xp) + " (" + fmtCredits(xp) + " XP)");
    $("admin-rename-input").dataset.uid = ""; // refill fields
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Level/XP change failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
async function adminToggleVerified(btn) {
  if (!requireFounder() || adminBusy) return;
  const target = adminTarget();
  if (!target) return adminError("Select a user first.");
  if (target.role === "founder")
    return adminError("The Owner always keeps the V badge.");
  const next = target.verified !== true;
  if (!twoTapConfirm(btn, next
      ? "⚠️ Tap again: give Verified V to " + target.username
      : "⚠️ Tap again: remove Verified V from " + target.username))
    return;
  toast("Processing…");
  setAdminBusy(true);
  adminError("");
  try {
    await db.ref("users/" + target.uid + "/verified").set(next);
    await writeAdminLog(next ? "verify_user" : "unverify_user",
      target, 0).catch(() => {});
    toast(next ? "✅ Verified V given to " + target.username
      : "Verified V removed from " + target.username);
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Verified change failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}

async function adminGrantVip() {
  if (!requireFounder() || adminBusy) return;
  const target = adminTarget();
  if (!target) return adminError("Select a user first.");
  const tierKey = $("admin-vip-tier").value;
  const tier = VIP_TIERS[tierKey];
  if (!tier) return adminError("Choose a VIP tier.");
  if (!window.confirm("Grant Star " + tier.label + " VIP (" + tier.days +
      " days) to " + target.username + "?")) return;
  setAdminBusy(true); adminError("");
  try {
    const ts = now();
    let granted = null;
    const tx = await db.ref("users/" + target.uid).transaction(cur => {
      if (!cur || typeof cur !== "object") return cur;
      const plan = vipPurchasePlan(cur, tierKey, coinControl, ts);
      const next = { ...cur };
      const oldVip = cur.vip && typeof cur.vip === "object" ? cur.vip : {};
      next.vip = { tier: plan.nextTier, expiresAt: plan.expiresAt,
        startedAt: oldVip.startedAt || ts, updatedAt: ts,
        source: "owner", grantedBy: myUid,
        grantedByName: me ? me.username : "" };
      next.vipPrefs = { rainbowName: true, grandEntrance: true,
        quietEntry: false, ...(cur.vipPrefs || {}) };
      const frame = frameById(cur.equippedFrame);
      if (!cur.equippedFrame || (frame && frame.vipTier))
        next.equippedFrame = VIP_TIERS[plan.nextTier].frameId;
      const bubble = bubbleById(cur.equippedBubble);
      if (!cur.equippedBubble || (bubble && bubble.vipTier))
        next.equippedBubble = VIP_TIERS[plan.nextTier].bubbleId;
      granted = { plan, vip: next.vip };
      return next;
    });
    if (!tx.committed || !granted) throw new Error("grant failed");
    if (adminUsers[target.uid]) adminUsers[target.uid].vip = granted.vip;
    if (target.uid === myUid && me) { me.vip = granted.vip; renderMe(); }
    await writeAdminLog("vip_grant", target, 0,
      "Star " + tier.label + " " + tier.days + "d until " +
      fmtDate(granted.plan.expiresAt)).catch(() => {});
    notifyUser(target.uid, "⭐", "Star VIP granted!",
      "Owner gave you Star " + VIP_TIERS[granted.plan.nextTier].label +
      " VIP until " + fmtDate(granted.plan.expiresAt) + ".",
      "vip").catch(() => {});
    toast("⭐ Star VIP granted to " + target.username);
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("VIP grant failed. Please try again.");
  } finally { setAdminBusy(false); }
}
async function adminRevokeVip(btn) {
  if (!requireFounder() || adminBusy) return;
  const target = adminTarget();
  if (!target) return adminError("Select a user first.");
  if (!vipOf(target)) return adminError("That user has no active VIP.");
  if (!twoTapConfirm(btn, "⚠️ Tap again: revoke VIP from " + target.username))
    return;
  setAdminBusy(true); adminError("");
  try {
    await db.ref("users/" + target.uid + "/vip").remove();
    if (adminUsers[target.uid]) delete adminUsers[target.uid].vip;
    if (target.uid === myUid && me) { delete me.vip; renderMe(); }
    await writeAdminLog("vip_revoke", target, 0, "Star VIP revoked")
      .catch(() => {});
    notifyUser(target.uid, "⭐", "Star VIP ended",
      "Owner revoked your Star VIP.", "vip").catch(() => {});
    toast("⭐ VIP revoked from " + target.username);
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("VIP revoke failed. Please try again.");
  } finally { setAdminBusy(false); }
}
async function adminSetCountry() {
  if (!requireUserEditor() || adminBusy) return;
  const target = adminTarget();
  if (target && !requireUserEditor(target)) return;
  if (!target) return adminError("Select a user first.");
  const country = $("admin-country-select").value;
  if (!COUNTRIES.some(c => c[0] === country))
    return adminError("Choose a country.");
  if (country === target.country)
    return adminError("That is already their country.");
  setAdminBusy(true);
  adminError("");
  try {
    await db.ref("users/" + target.uid + "/country").set(country);
    if (target.uid === myUid && me) { me.country = country; renderMe(); }
    await writeAdminLog("set_country", target, 0,
      (target.country || "—") + " → " + country).catch(() => {});
    notifyUser(target.uid, "🌍", "Country updated",
      "The " + editorActorLabel() + " changed your country to " + country + ".",
      "account").catch(() => {});
    toast("🌍 " + target.username + " country: " + country);
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Country change failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
/* Owner sets a pending email only (see
   completePendingEmailChange): the login email in Auth + DB
   mapping changes after the user confirms with their
   password, so the old email keeps working until then. */
async function adminSetPendingEmail(btn) {
  if (!requireUserEditor() || adminBusy) return;
  const target = adminTarget();
  if (target && !requireUserEditor(target)) return;
  if (!target) return adminError("Select a user first.");
  const email = $("admin-email-input").value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return adminError("Please enter a valid email address.");
  if (email === String(target.email || "").toLowerCase())
    return adminError("That is already their login email.");
  if (email === String(target.pendingEmail || "").toLowerCase())
    return adminError("That email is already pending for this user.");
  const clash = Object.keys(adminUsers || {}).some(uid =>
    uid !== target.uid && adminUsers[uid] &&
    (String(adminUsers[uid].email || "").toLowerCase() === email ||
     String(adminUsers[uid].pendingEmail || "").toLowerCase() === email));
  if (clash)
    return adminError("That email is already used by another HeyChum user.");
  if (!twoTapConfirm(btn,
      "⚠️ Tap again: set pending email for " + target.username))
    return;
  toast("Processing…");
  setAdminBusy(true);
  adminError("");
  try {
    const updates = {};
    updates["users/" + target.uid + "/pendingEmail"] = email;
    updates["users/" + target.uid + "/pendingEmailSetAt"] = now();
    updates["users/" + target.uid + "/pendingEmailSetBy"] = myUid;
    if (target.username)
      updates["usernames/" + target.username + "/pendingEmail"] = email;
    await db.ref().update(updates);
    if (target.uid === myUid && me) me.pendingEmail = email;
    await writeAdminLog("set_pending_email", target, 0,
      "pending email set by " + editorActorLabel()).catch(() => {});
    notifyUser(target.uid, "📧", "Email change approved",
      "The " + editorActorLabel() + " approved a new email for you. Open Settings and confirm with your password to finish.",
      "account").catch(() => {});
    toast("📧 Pending email set for " + target.username +
      " — user confirms in Settings");
    $("admin-rename-input").dataset.uid = ""; // refill fields
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Email change failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
async function adminCancelPendingEmail(btn) {
  if (!requireUserEditor() || adminBusy) return;
  const target = adminTarget();
  if (target && !requireUserEditor(target)) return;
  if (!target || !target.pendingEmail) return;
  if (!twoTapConfirm(btn,
      "⚠️ Tap again: cancel pending email for " + target.username))
    return;
  toast("Processing…");
  setAdminBusy(true);
  adminError("");
  try {
    const updates = {};
    updates["users/" + target.uid + "/pendingEmail"] = null;
    updates["users/" + target.uid + "/pendingEmailSetAt"] = null;
    updates["users/" + target.uid + "/pendingEmailSetBy"] = null;
    if (target.username)
      updates["usernames/" + target.username + "/pendingEmail"] = null;
    await db.ref().update(updates);
    if (target.uid === myUid && me) delete me.pendingEmail;
    await writeAdminLog("cancel_pending_email", target, 0)
      .catch(() => {});
    toast("Pending email cancelled for " + target.username);
    $("admin-rename-input").dataset.uid = ""; // refill fields
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Cancel failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
async function adminToggleBan(btn) {
  if (!requireFounder() || adminBusy) return;
  const target = adminTarget();
  if (!target) return adminError("Select a user first.");
  if (target.uid === myUid || target.role === "founder")
    return adminError("The founder account cannot be banned.");
  const ban = !target.banned;
  if (!twoTapConfirm(btn, ban
      ? "⚠️ Tap again to ban " + target.username
      : "⚠️ Tap again to unban " + target.username)) return;
  toast("Processing…");
  setAdminBusy(true);
  adminError("");
  try {
    await setUserBanned(target, ban);
    toast(ban ? "🚫 Banned " + target.username : "✅ Unbanned " + target.username);
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Ban change failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
async function sendBroadcastAnnouncement(text) {
  const ts = now();
  await Promise.all(allRoomIds().map(roomId =>
    db.ref("rooms/" + roomId + "/messages").push({
      system: true, announcement: true, ts,
      text: "📢 Announcement: " + text
    })));
  await writeAdminLog("broadcast", { uid: "", username: "All rooms" }, 0);
  // Best-effort notification to online users (capped at 500).
  try {
    const snap = await db.ref("users").limitToLast(500).once("value");
    const targets = [];
    snap.forEach(child => {
      const u = child.val();
      if (u && u.online && child.key !== myUid) targets.push(child.key);
    });
    await Promise.all(targets.slice(0, 500).map(uid =>
      notifyUser(uid, "📢", "Announcement", text.slice(0, 160), "broadcast")));
  } catch (e) { /* announcement itself already sent */ }
}
async function adminBroadcast() {
  if (!requireFounder() || adminBusy) return;
  const input = $("admin-broadcast-input");
  const text = input.value.trim();
  if (!text) return adminError("Write an announcement first.");
  if (!window.confirm("Send this announcement to all " + allRoomIds().length + " rooms?"))
    return;
  setAdminBusy(true);
  adminError("");
  try {
    await sendBroadcastAnnouncement(text);
    input.value = "";
    toast("📢 Announcement sent to all rooms");
    await loadAdminDataAfterAction();
  } catch (e) {
    adminError("Broadcast failed. Please try again.");
  } finally {
    setAdminBusy(false);
  }
}
// Room search match for the Owner/Staff/Admin panel Rooms sections:
// room name or owner username, case-insensitive.
function roomMatchesSearch(room, q) {
  return !q ||
    (room.name || "").toLowerCase().includes(q) ||
    (room.ownerName || "").toLowerCase().includes(q);
}
// Owner Panel rooms: official rooms only by default; searching
// finds ALL custom rooms (name/owner) so any user room can be
// renamed/deleted (owners themselves cannot rename/delete).
function renderAdminRooms() {
  const list = $("admin-rooms-list");
  if (!list || !requireFounder()) return;
  const searchEl = $("admin-rooms-search");
  const q = searchEl ? searchEl.value.trim().toLowerCase() : "";
  const rooms = Object.keys(customRooms)
    .map(id => normalizeCustomRoom(id, customRooms[id]))
    .sort((a, b) =>
      ((b.official ? 1 : 0) - (a.official ? 1 : 0)) ||
      ((b.createdAt || 0) - (a.createdAt || 0)));
  const official = rooms.filter(room => room.official);
  const shown = q
    ? rooms.filter(room => roomMatchesSearch(room, q))
    : official;
  $("admin-rooms-heading").textContent = q
    ? "🔍 Search results (" + shown.length + ")"
    : "🏠 Official Rooms (" + official.length + ")";
  $("admin-rooms-sub").textContent = q
    ? "Searching all rooms. Clear the search to see official rooms only."
    : "Showing official rooms only. Search to find any room to rename/delete.";
  list.innerHTML = shown.length ? shown.map(room => `
    <div class="admin-room-row">
      <span class="room-icon" style="background:${esc(room.color)}">${esc(room.icon)}</span>
      <span class="card-info">
        <span class="card-name">${esc(room.name)}${room.official ? '<span class="official-badge">👑 OFFICIAL</span>' : ""}</span>
        <span class="card-sub">by ${esc(room.ownerName || "unknown")} · ${roomCounts[room.id] || 0} online${room.desc ? " · " + esc(room.desc) : ""}</span>
      </span>
      <span class="admin-room-actions">
        <button type="button" class="btn-soft" data-admin-enter-room="${esc(room.id)}">Enter</button>
        <button type="button" class="btn-soft" data-admin-topic-room="${esc(room.id)}">📌 Topic</button>
        <button type="button" class="btn-soft" data-admin-rename-room="${esc(room.id)}">✏️ Rename</button>
        <button type="button" class="btn-soft danger-soft" data-admin-delete-room="${esc(room.id)}">🗑 Delete</button>
      </span>
    </div>`).join("")
    : `<p class="empty-note">${q ? "No rooms match." : "No official rooms yet."}</p>`;
  list.querySelectorAll("[data-admin-enter-room]").forEach(btn =>
    btn.addEventListener("click", () => {
      const room = rooms.find(r => r.id === btn.dataset.adminEnterRoom);
      if (!room || adminBusy) return;
      $("admin-modal").classList.add("hidden");
      openRoom(room);
    }));
  list.querySelectorAll("[data-admin-topic-room]").forEach(btn =>
    btn.addEventListener("click", async () => {
      const room = rooms.find(r => r.id === btn.dataset.adminTopicRoom);
      if (!room || adminBusy) return;
      if (await setRoomTopicById(room)) loadAdminData();
    }));
  list.querySelectorAll("[data-admin-rename-room]").forEach(btn =>
    btn.addEventListener("click", async () => {
      if (adminBusy) return;
      if (await staffRenameRoom(btn.dataset.adminRenameRoom)) {
        renderAdminRooms();
        loadAdminData();
      }
    }));
  list.querySelectorAll("[data-admin-delete-room]").forEach(btn =>
    btn.addEventListener("click", async () => {
      if (adminBusy) return;
      if (await staffDeleteRoom(btn.dataset.adminDeleteRoom, btn)) {
        renderAdminRooms();
        loadAdminData();
      }
    }));
}
function renderAdminFees(fees) {
  $("admin-fees-list").innerHTML = fees.length ? fees.map(f => `
    <div class="admin-record">
      <b>🪙 ${fmtCredits(f.fee)}</b> · ${esc(f.type || "house fee")}
      ${f.username ? " · from " + esc(f.username) : ""}
      ${f.pot ? " · pot 🪙 " + fmtCredits(f.pot) : ""}
      <div class="card-sub">${f.ts ? fmtDate(f.ts) + " · " + fmtTime(f.ts) : ""}${f.roomId ? " · " + esc(f.roomId) : ""}</div>
    </div>`).join("")
    : `<p class="empty-note">No house fees yet.</p>`;
}
function adminActionLabel(action) {
  return {
    add_coins: "➕ Added coins",
    reload_coins: "🔄 Reloaded coins",
    remove_coins: "➖ Removed coins",
    make_admin: "⭐ Made admin",
    remove_admin: "⭐ Removed admin",
    set_role: "🎖️ Role change",
    add_stock: "🏪 Added coins (legacy)",
    approve_stock: "✅ Approved coin request",
    reject_stock: "✕ Rejected coin request",
    ban_user: "🚫 Banned user",
    unban_user: "✅ Unbanned user",
    broadcast: "📢 Broadcast",
    rename_room: "✏️ Renamed room",
    delete_room: "🗑 Deleted room",
    set_topic: "📌 Set room topic",
    kick_user: "👢 Kicked user",
    mute_user: "🔇 Muted user",
    resolve_report: "✅ Solved user problem",
    approve_merchant: "🏪 Approved merchant application",
    reject_merchant: "✕ Rejected merchant application",
    approve_role: "🎖️ Approved role application (coins given)",
    reject_role: "✕ Rejected role application",
    decline_role: "❌ Declined role application (role changed)",
    rename_user: "🆔 Renamed user ID",
    set_level: "⭐ Set Level/XP",
    verify_user: "✅ Gave Verified V",
    unverify_user: "Removed Verified V",
    set_country: "🌍 Changed country",
    set_pending_email: "📧 Set pending email",
    cancel_pending_email: "📧 Cancelled pending email",
    coin_control_update: "🎛️ Coin Control updated",
    seller_limits_update: "🏪 Seller limits updated"
  }[action] || esc(action || "Admin action");
}
function renderAdminLogs(logs) {
  $("admin-logs-list").innerHTML = logs.length ? logs.map(log => `
    <div class="admin-record">
      <b>${adminActionLabel(log.action)}</b>
      ${log.targetName ? " · " + esc(log.targetName) : ""}
      ${log.amount ? " · 🪙 " + esc(log.amount) : ""}
      ${log.detail ? " · " + esc(log.detail) : ""}
      <div class="card-sub">${log.adminName ? "by " + esc(log.adminName) + " · " : ""}${log.ts ? fmtDate(log.ts) + " · " + fmtTime(log.ts) : ""}</div>
    </div>`).join("")
    : `<p class="empty-note">No admin/staff actions yet.</p>`;
}




/* ------------- Role applications / promotion ladder -------------
   merchantApplications/{pushId} {uid, username, type, fromRole,
   targetUid, targetName, targetRole, message, cashNpr,
   stockCredits, status: pending|approved|rejected|cancelled|expired, ts}.
   Pending with no action for 24h auto-expires (see
   expireOldApplications); same rule for stockRequests.
   Applicant chooses their upline (target); only target/Owner
   decides; approval tags users/{uid}.uplineUid/uplineName. Legacy records without type are merchant
   applications. Entry: normal user → 🏪 Merchant directly or
   → 🧭 Mentor directly through HMT; Merchant → Mentor;
   Mentor → 🎓 Head Mentor/HMT. Cash is paid to the upline
   OUTSIDE the app;
   on approval the coin amount is deducted from the approver's
   balance and added to the applicant's coins — the
   applicant needs no balance, and approver-insufficient leaves
   the application PENDING (never auto-declined). Routing:
   Merchant applications → Mentor/HMT/Owner, Mentor → HMT/Owner,
   HMT is contact-only (Admin/Staff/Owner, no in-app apply);
   whoever approves pays. One pending
   application per user across all types. Owner direct-assign
   remains free. */
/* ---- 24h expiry: pending role applications + coin requests ----
   No action within 24 hours -> automatically declined/expired and
   removed from both applicant/seller and approver pages. No server,
   so any signed-in client sweeps: on app enter, Become/Merchant/
   Owner panel open, and hourly while the app is open. The status
   claim is transactional (pending -> expired), so only one client
   wins and sends the notifications. UI lists additionally hide
   pending records older than 24h immediately, even before a sweep
   has written the expired status. */
const APPLICATION_EXPIRY_MS = 24 * 60 * 60 * 1000;
function isExpiredPending(rec) {
  return !!(rec && rec.status === "pending" && rec.ts &&
    now() - rec.ts >= APPLICATION_EXPIRY_MS);
}
function isLivePending(rec) {
  return !!(rec && rec.status === "pending" && !isExpiredPending(rec));
}
function expiryTimeLeftLabel(rec) {
  if (!rec || !rec.ts) return "";
  const left = rec.ts + APPLICATION_EXPIRY_MS - now();
  if (left <= 0) return "⏰ expired";
  const h = Math.floor(left / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  return "⏰ expires in " + h + "h " + m + "m if no action";
}
function pendingTimeLeftLabel(rec) {
  if (!rec || !rec.ts) return "time left unknown";
  const left = rec.ts + APPLICATION_EXPIRY_MS - now();
  if (left <= 0) return "expired";
  const h = Math.floor(left / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  return h + "h " + m + "m left";
}
// Big clear pending card text: a user with a pending application
// (e.g. kushma's Mentor application) must see at a glance why
// every Apply button is disabled.
function pendingApplicationText(pending) {
  const pType = applicationTypeRole(pending);
  const applied = pending.ts
    ? fmtDate(pending.ts) + " " + fmtTime(pending.ts)
    : "time unknown";
  return "⏳ Your " + roleName(pType) +
    " application is pending (applied " + applied + ", " +
    pendingTimeLeftLabel(pending) +
    ") — you cannot apply again until it is approved, declined, " +
    "expired or you cancel." +
    (pending.targetName
      ? " Applied to " + pending.targetName + "."
      : " " + roleApproversLabel(pType) + " is reviewing it.") +
    " On approval you receive " + roleCoinsLabel(pType) +
    " and are tagged under your upline. They will contact you; " +
    "you will get a private chat when it is decided. " +
    "Tap ✕ Cancel below to cancel and apply again.";
}
function uplineEmptyText(type) {
  if (type === "merchant")
    return "No Mentor yet — check again later";
  if (type === "mentor")
    return "No Head Mentor yet — check again later";
  return "No " + roleUplineName(type) +
    " available yet. Please check again later.";
}
// Inline error right under the tapped Apply button's row, so a
// failure is visible where the user tapped (plus toast + the
// page-level error line).
function showApplyErrorNear(btn, msg) {
  if (!btn || !btn.closest) return;
  const row = btn.closest(".upline-row");
  if (!row || !row.parentNode) return;
  row.parentNode.querySelectorAll(".upline-apply-error")
    .forEach(el => el.remove());
  const el = document.createElement("p");
  el.className = "form-error upline-apply-error";
  el.textContent = msg;
  row.after(el);
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}
async function expireOneRecord(path, rec, onExpired) {
  const claim = await claimPendingStatus(
    path + "/" + rec.id + "/status", "expired");
  if (!claim.committed) return false;
  await db.ref(path + "/" + rec.id).update({
    decidedAt: now(), expireReason: "no_action_24h",
    expiredBy: myUid || ""
  }).catch(() => {});
  try { onExpired(); } catch (e) { /* notify is best-effort */ }
  return true;
}
async function expireOldApplications() {
  if (!me || !myUid || expirySweepRunning) return 0;
  expirySweepRunning = true;
  let expired = 0;
  try {
    const [appSnap, reqSnap] = await Promise.all([
      db.ref("merchantApplications").orderByChild("ts")
        .limitToLast(500).once("value"),
      db.ref("stockRequests").orderByChild("ts")
        .limitToLast(500).once("value")
    ]);
    const jobs = [];
    appSnap.forEach(child => {
      const a = { id: child.key, ...child.val() };
      if (!isExpiredPending(a)) return;
      jobs.push(expireOneRecord("merchantApplications", a, () => {
        // Both sides notified. notifyEither, not notifyUser:
        // whoever's client runs the sweep may BE the applicant
        // or target, and notifyUser would skip them.
        const type = applicationTypeRole(a);
        notifyEither(a.uid, "⏰", "Application expired",
          "Your " + roleName(type) + " application expired after " +
          "24 hours with no action. You can apply again.",
          "role_expired");
        if (a.targetUid && a.targetUid !== a.uid)
          notifyEither(a.targetUid, "⏰", "Application expired",
            (a.username || "A user") + "'s " + roleName(type) +
            " application to you expired after 24 hours with no action.",
            "role_expired");
      }).then(done => { if (done) expired++; }));
    });
    reqSnap.forEach(child => {
      const r = { id: child.key, ...child.val() };
      if (!isExpiredPending(r)) return;
      jobs.push(expireOneRecord("stockRequests", r, () => {
        notifyUser(r.merchantUid, "⏰", "Coin request expired",
          "Your 🪙 " + fmtCredits(r.amount) + " coin request " +
          "expired after 24 hours with no action.",
          "stock_expired");
      }).then(done => { if (done) expired++; }));
    });
    await Promise.all(jobs);
  } catch (e) { /* best-effort sweep; next trigger retries */ }
  expirySweepRunning = false;
  return expired;
}
function becomeMerchantError(msg) {
  const el = $("become-merchant-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
  // The error line sits above the upline lists, far from the
  // tapped Apply button — scroll it into view so a failed tap
  // never looks like a dead button.
  if (msg) el.scrollIntoView({ behavior: "smooth", block: "center" });
}
async function loadMyMerchantApplications() {
  const snap = await db.ref("merchantApplications")
    .orderByChild("uid").equalTo(myUid).once("value");
  const apps = [];
  snap.forEach(child => apps.push({ id: child.key, ...child.val() }));
  return apps.sort((a, b) => (b.ts || 0) - (a.ts || 0));
}
// Shared submit for every ladder step. Returns true when sent.
// target (optional) = {uid, username, role} chosen upline: only
// that upline (or the Owner) can then decide the application.
async function submitRoleApplication(type, message, target) {
  if (type === "head_mentor")
    throw new Error("HMT is by contact only — Admin, Staff or Owner");
  if (!canApplyForRole(type, me.role || null))
    throw new Error("not eligible for " + type);
  // Re-check fresh so a second pending application (any type)
  // cannot slip in.
  const apps = await loadMyMerchantApplications();
  if (apps.some(a => isLivePending(a))) return false;
  await db.ref("merchantApplications").push({
    uid: myUid, username: me.username, type,
    fromRole: me.role || null,
    ...(target && target.uid ? {
      targetUid: target.uid,
      targetName: target.username || "",
      targetRole: target.role || ""
    } : {}),
    message: String(message || "").trim().slice(0, 300),
    cashNpr: ROLE_CASH_NPR[type],
    stockCredits: roleEntryCoins(type),
    status: "pending", ts: now()
  });
  const info = ROLE_INFO[type] || { icon: "🎖️", short: "", label: type };
  if (target && target.uid) {
    // Notify BOTH sides. Chosen HMT/MT: notification + PM, so
    // the application is impossible to miss. Applicant: own
    // notification + a HeyChum system PM in the same thread
    // confirming where it went and the 24h decision window.
    // Best-effort — the application itself is already saved.
    const appliedMsg = "📩 " + me.username + " applied to become " +
      info.icon + " " + info.short + " under you — open Merchant " +
      "Panel to approve/decline";
    const sentMsg = "📩 Your " + info.icon + " " + info.label +
      " application was sent to " +
      approverLabel(target.role, target.username || "your upline") +
      ". They will approve or decline within 24 hours.";
    notifyUser(target.uid, "📩", "New role application",
      appliedMsg, "role_application");
    notifySelf("📩", "Application sent", sentMsg,
      "role_application", target.uid, target.username || "");
    (async () => {
      await sendDirectPM(target.uid, appliedMsg).catch(() => {});
      await db.ref("pm/" + pmKey(myUid, target.uid) + "/messages")
        .push({ uid: "system", username: "HeyChum", avatar: "⭐",
          color: "#ff2e7e", role: "", system: true,
          text: sentMsg, ts: now() }).catch(() => {});
      // Applicant's thread preview shows the confirmation; the
      // target's preview keeps the "applied under you" message.
      await db.ref("pmThreads/" + myUid + "/" + target.uid)
        .update({ last: sentMsg, ts: now() }).catch(() => {});
    })();
    if (target.role !== "founder") notifyOwner("📩",
      "Role application",
      me.username + " applied to " + (target.username || "upline") +
      " for " + roleName(type) +
      " — you can also decide it in the Owner Panel",
      "role_application");
  } else {
    // Legacy untargeted application: approvers notified as
    // before, applicant still gets a sent confirmation.
    notifyRoleApprovers(type);
    notifySelf("📩", "Application sent",
      "📩 Your " + info.icon + " " + info.label +
      " application was sent. An approver will approve or " +
      "decline within 24 hours.", "role_application");
  }
  return true;
}
// Applicant cancels own pending application so they can choose a
// different upline. Transactional claim pending -> cancelled.
// Accepts the application record (preferred, for notifications)
// or a bare id. Both sides notified: applicant confirmation +
// target upline notification/PM.
async function cancelMyRoleApplication(appOrId) {
  const app = (appOrId && typeof appOrId === "object")
    ? appOrId : { id: appOrId };
  const claim = await claimPendingStatus(
    "merchantApplications/" + app.id + "/status", "cancelled");
  if (!claim.committed) return false;
  await db.ref("merchantApplications/" + app.id).update({
    cancelledAt: now()
  }).catch(() => {});
  const type = applicationTypeRole(app);
  const info = ROLE_INFO[type] || { icon: "🎖️", label: type };
  notifySelf("✕", "Application cancelled",
    "You cancelled your " + info.icon + " " + info.label +
    " application" + (app.targetName
      ? " to " + approverLabel(app.targetRole, app.targetName)
      : "") + ". You can apply again anytime.",
    "role_cancelled", app.targetUid || "", app.targetName || "");
  if (app.targetUid && app.targetUid !== myUid) {
    const cancelMsg = "✕ " + me.username + " cancelled their " +
      info.icon + " " + info.label + " application to you.";
    notifyUser(app.targetUid, "✕", "Application cancelled",
      cancelMsg, "role_cancelled");
    sendDirectPM(app.targetUid, cancelMsg).catch(() => {});
  }
  return true;
}
/* ---- Choose-upline chooser (HeyChum list with Apply) ---- */
let uplineCandidatesCache = null; // {ts, users:[{uid,...}]}
async function loadUplineCandidates(type) {
  if (!uplineCandidatesCache ||
      now() - uplineCandidatesCache.ts > 60000) {
    const snap = await db.ref("users").once("value");
    const users = snap.exists() ? snap.val() : {};
    uplineCandidatesCache = { ts: now(), users: Object.keys(users)
      .map(uid => ({ uid, ...users[uid] })).filter(u => u.username) };
  }
  const roles = UPLINE_CHOICE_ROLES[type] || [];
  return uplineCandidatesCache.users
    .filter(u => u.uid !== myUid && roles.includes(u.role) &&
      // Belt-and-braces: never list the Owner/chum in ANY
      // choose list, whatever the role table says.
      u.role !== "founder")
    .sort((a, b) => (roleRank(a.role) - roleRank(b.role)) ||
      ((b.online ? 1 : 0) - (a.online ? 1 : 0)) ||
      ((b.xp || 0) - (a.xp || 0)) ||
      a.username.localeCompare(b.username));
}
function uplineChoiceRowHTML(u, type, pending) {
  return `
    <div class="admin-room-row upline-row">
      ${avatarHTML(u)}
      <span class="card-info">
        <span class="card-name"><span class="${roomIdClass(u.role, u.uid, u.emailVerified, cyclePointsOf(u.cycle))}">${esc(u.username)}</span>${roleBadge(u.role)}</span>
        <span class="card-sub">Lv. ${levelFromXP(u.xp)} · ${presenceLabel(u)}${u.country ? " · " + esc(u.country) : ""}</span>
      </span>
      <button type="button" class="upline-apply-btn"
        data-apply-upline="${esc(u.uid)}" data-apply-type="${type}"
        data-apply-name="${esc(u.username)}" data-apply-role="${esc(u.role || "")}"
        ${pending ? `disabled title="You already have a pending application — cancel it above to apply again"` : ""}>${pending ? "⏳ Pending" : "Apply"}</button>
    </div>`;
}
async function renderUplineChooser(listId, type, pending, onApply) {
  const list = $(listId);
  if (!list) return;
  list.innerHTML = `<p class="empty-note">Loading uplines…</p>`;
  let candidates = [];
  try {
    candidates = await loadUplineCandidates(type);
  } catch (e) {
    list.innerHTML = `<p class="empty-note">Could not load uplines. Check your connection and reopen.</p>`;
    return;
  }
  if (!$(listId)) return;
  const pendingNote = pending
    ? `<p class="upline-pending-note">⏳ Apply is paused — your ${esc(roleName(applicationTypeRole(pending)))} application is pending. Cancel it above if you want to apply again.</p>`
    : "";
  list.innerHTML = pendingNote + (candidates.length
    ? candidates.map(u => uplineChoiceRowHTML(u, type, pending)).join("")
    : `<p class="empty-note">${esc(uplineEmptyText(type))}</p>`);
  list.querySelectorAll("[data-apply-upline]").forEach(btn =>
    btn.addEventListener("click", () => onApply(type, {
      uid: btn.dataset.applyUpline,
      username: btn.dataset.applyName,
      role: btn.dataset.applyRole
    }, btn)));
}
// Normal (blue/U) users: choose-upline apply — 🏪 Merchant via a
// chosen Mentor (MT) only, or 🧭 Mentor via a chosen HMT only.
// The Owner is never a choice here (Owner Panel assign/decide
// is unchanged).
// Credit amount shown; NPR cash amount never shown.
async function openBecomeMerchant() {
  if (!me || !isNormalUser() || !ensureNotBanned()) return;
  becomeMerchantError("");
  $("become-merchant-modal").classList.remove("hidden");
  saveViewState();
  const statusEl = $("become-merchant-status");
  const cancelBtn = $("become-cancel-btn");
  statusEl.classList.remove("hidden");
  statusEl.classList.remove("pending-application-card");
  statusEl.textContent = "⏳ Checking your application status…";
  cancelBtn.classList.add("hidden");
  cancelBtn.disabled = false;
  cancelBtn.textContent = "✕ Cancel my pending application";
  let pending = null;
  try {
    await expireOldApplications();
    const apps = await loadMyMerchantApplications();
    if (!isNormalUser()) return;
    const latest = apps.find(a => isLivePending(a)) || apps[0];
    if (latest && isLivePending(latest)) {
      pending = latest;
      statusEl.classList.add("pending-application-card");
      statusEl.textContent = pendingApplicationText(latest);
      statusEl.scrollIntoView({ behavior: "smooth", block: "center" });
      cancelBtn.classList.remove("hidden");
      cancelBtn.onclick = async () => {
        if (becomeMerchantBusy) { toast("⏳ Please wait…"); return; }
        becomeMerchantBusy = true;
        cancelBtn.disabled = true;
        cancelBtn.textContent = "⏳ Cancelling…";
        try {
          const done = await cancelMyRoleApplication(latest);
          toast(done
            ? "✕ Application cancelled — you can apply again below"
            : "Application was already decided — refreshing", 4000);
          uplineCandidatesCache = null;
          becomeMerchantBusy = false;
          await openBecomeMerchant(); // lists re-enable
        } catch (e) {
          becomeMerchantError("❌ Could not cancel. Check your connection and tap Cancel again.");
          toast("❌ Could not cancel application", 4000);
          cancelBtn.disabled = false;
          cancelBtn.textContent = "✕ Cancel my pending application";
        } finally {
          becomeMerchantBusy = false;
        }
      };
    } else {
      statusEl.textContent = (latest && (latest.status === "expired" ||
            isExpiredPending(latest))
        ? "⏰ Your last application expired after 24 hours with " +
          "no action. Choose an upline and apply again below."
        : latest && latest.status === "rejected"
        ? "✕ Your last application was not approved. " +
          "Choose an upline and apply again below."
        : latest && latest.status === "cancelled"
        ? "✕ Application cancelled. Choose an upline below."
        : "Choose your upline below and tap Apply. Your upline " +
          "will contact you and explain how it works.");
    }
  } catch (e) {
    statusEl.textContent = "Choose your upline below and tap Apply. " +
      "Your upline will contact you and explain how it works.";
    becomeMerchantError("Could not check your application status. You can still apply below.");
  }
  renderUplineChooser("become-merchant-uplines", "merchant",
    pending, submitMerchantApplication);
  renderUplineChooser("become-mentor-uplines", "mentor",
    pending, submitMerchantApplication);
}
// Single tap applies immediately. (This used to be two-tap
// confirm; users read the first tap doing nothing visible as
// "Apply button cannot be clicked".) Busy state + status card +
// toast make the tap's effect obvious; every guard speaks up
// instead of returning silently.
async function submitMerchantApplication(type, target, btn) {
  if (becomeMerchantBusy) { toast("⏳ Please wait…"); return; }
  if (!me || !isNormalUser()) {
    toast("❌ Only normal users can apply here");
    return;
  }
  if (!ensureNotBanned()) return;
  if ((type !== "merchant" && type !== "mentor") ||
      !target || !target.uid) {
    becomeMerchantError("❌ Could not read that upline. Close and reopen this page, then tap Apply again.");
    showApplyErrorNear(btn, "❌ Could not send application. Close and reopen this page, then tap Apply again.");
    toast("❌ Could not send application");
    return;
  }
  const message = "";
  becomeMerchantBusy = true;
  document.querySelectorAll("#become-merchant-modal .upline-apply-btn")
    .forEach(b => { b.disabled = true; });
  if (btn) btn.textContent = "⏳ Applying…";
  becomeMerchantError("");
  const statusEl = $("become-merchant-status");
  statusEl.classList.remove("hidden");
  statusEl.textContent = "⏳ Sending your " + roleName(type) +
    " application to " + (target.username || "your upline") + "…";
  statusEl.scrollIntoView({ behavior: "smooth", block: "center" });
  toast("⏳ Sending application to " +
    (target.username || "your upline") + "…");
  try {
    const sent = await submitRoleApplication(type, message, target);
    if (!sent) {
      toast("⏳ You already have a pending application — see the card at the top", 5000);
      becomeMerchantBusy = false;
      await openBecomeMerchant(); // pending card at top explains
      return;
    }
    toast("✅ " + roleName(type) + " application sent to " +
      (target.username || "your upline") +
      " — they have been notified!", 4500);
    becomeMerchantBusy = false;
    await openBecomeMerchant(); // status card flips to ⏳ Pending
  } catch (e) {
    // Do NOT reopen here: openBecomeMerchant clears the error
    // line, which hid this failure. Re-enable and show it.
    becomeMerchantError("❌ Could not send your application. Check your connection and tap Apply again.");
    showApplyErrorNear(btn, "❌ Could not send your application. Check your connection and tap Apply again.");
    toast("❌ Could not send application — tap Apply again", 4000);
    statusEl.textContent = "Choose your upline below and tap Apply. " +
      "Your upline will contact you and explain how it works.";
    document.querySelectorAll(
      "#become-merchant-modal .upline-apply-btn")
      .forEach(b => { b.disabled = false; });
    if (btn) btn.textContent = "Apply";
  } finally {
    becomeMerchantBusy = false;
  }
}
// Merchant Panel promotion block (Merchant → Mentor → HMT).
// Credit amount shown; NPR cash amount never shown.
function renderMerchantPromotion(myApps) {
  const info = $("merchant-promotion-info");
  const statusEl = $("merchant-promotion-status");
  const form = $("merchant-promotion-form");
  const cancelBtn = $("merchant-promotion-cancel-btn");
  if (!info || !statusEl || !form) return;
  const type = nextPromotionRole();
  const pending = (myApps || []).find(a => isLivePending(a));
  const latestApp = (myApps || [])[0];
  const lastExpired = !pending && latestApp &&
    (latestApp.status === "expired" || isExpiredPending(latestApp));
  statusEl.classList.toggle("hidden", !pending && !lastExpired);
  if (lastExpired)
    statusEl.textContent = "⏰ Your last application expired after " +
      "24 hours with no action. You can apply again below.";
  if (cancelBtn) {
    cancelBtn.classList.toggle("hidden", !pending);
    cancelBtn.disabled = false;
    cancelBtn.textContent = "✕ Cancel my pending application";
    cancelBtn.onclick = pending ? async () => {
      if (merchantBusy) { toast("Please wait…"); return; }
      cancelBtn.textContent = "⏳ Cancelling…";
      setMerchantBusy(true);
      try {
        const done = await cancelMyRoleApplication(pending);
        toast(done
          ? "✕ Application cancelled — you can apply again below"
          : "Application was already decided — refreshing", 4000);
        merchantBusy = false;
        await loadMerchantData();
      } catch (e) {
        merchantError("Could not cancel. Check your connection and try again.");
        toast("❌ Could not cancel application");
      } finally {
        setMerchantBusy(false);
      }
    } : null;
  }
  statusEl.classList.toggle("pending-application-card", !!pending);
  if (pending) statusEl.textContent = pendingApplicationText(pending);
  if (!type || type === "merchant") {
    // Head Mentor is the top seller role.
    info.textContent = "🎓 You are Head Mentor (HMT) — top " +
      "seller role. Keep selling and guiding your Mentors and " +
      "Merchants from the Merchant Panel!";
    form.classList.add("hidden");
    return;
  }
  form.classList.remove("hidden");
  if (type === "head_mentor") {
    // Mentor -> HMT: info only, no choose list, no apply button,
    // Owner/chum never shown.
    info.innerHTML = "🎓 <b>To become Head Mentor, contact Admin, " +
      "Staff or Owner.</b><br>Head Mentor (HMT) is the top seller " +
      "role and is given by direct contact only — there is no " +
      "apply button here. On approval you receive " +
      roleCoinsLabel("head_mentor") + " in coins, supply Mentors " +
      "and Merchants, guide your sellers, and earn profit at the " +
      "top level. HMT ID shows black in chatrooms.";
    form.classList.add("hidden");
    return;
  }
  if (type === "mentor") {
    info.innerHTML = "🧭 <b>Apply for Mentor — choose a Head Mentor</b> — " +
      "Mentors are higher seller users (not staff) with a red ID " +
      "in chatrooms. How it works: choose a Head Mentor below and " +
      "apply → they contact you → payment is arranged outside the " +
      "app → on approval you receive " + roleCoinsLabel("mentor") +
      " from them, are tagged under them, sell credits to users " +
      "and Merchants, guide your Merchants, and earn profit at " +
      "your level. No credit balance needed to apply.";
  }
  renderUplineChooser("merchant-promotion-uplines", type, pending,
    submitPromotionApplication);
}
// Single tap applies immediately (same fix as the Become page:
// two-tap read as a dead Apply button).
async function submitPromotionApplication(type, target, btn) {
  if (!me || !ensureNotBanned()) return;
  if (merchantBusy) { toast("⏳ Please wait…"); return; }
  type = type || nextPromotionRole();
  if (type === "head_mentor") {
    merchantError("🎓 To become Head Mentor, contact Admin, Staff or Owner.");
    return;
  }
  if (!type || type === "merchant" || !target || !target.uid) {
    merchantError("❌ Could not read that upline. Reopen the Merchant Panel and tap Apply again.");
    showApplyErrorNear(btn, "❌ Could not send application. Reopen the Merchant Panel and tap Apply again.");
    return;
  }
  merchantError("");
  setMerchantBusy(true); // disables every panel button incl. Apply
  if (btn) btn.textContent = "⏳ Applying…";
  const statusEl = $("merchant-promotion-status");
  if (statusEl) {
    statusEl.classList.remove("hidden");
    statusEl.textContent = "⏳ Sending your " + roleName(type) +
      " application to " + (target.username || "your upline") + "…";
  }
  toast("⏳ Sending application to " +
    (target.username || "your upline") + "…");
  try {
    const sent = await submitRoleApplication(
      type, "", target);
    if (!sent) {
      toast("⏳ You already have a pending application — see the pending card", 5000);
      merchantBusy = false;
      await loadMerchantData(); // status card shows the pending one
      return;
    }
    toast("✅ " + roleName(type) + " application sent to " +
      (target.username || "your upline") +
      " — they have been notified!", 4500);
    merchantBusy = false;
    await loadMerchantData(); // status card flips to ⏳ Pending
  } catch (e) {
    merchantError("❌ Could not send your application. Check your connection and tap Apply again.");
    showApplyErrorNear(btn, "❌ Could not send your application. Check your connection and tap Apply again.");
    if (btn) btn.textContent = "Apply";
    if (statusEl) statusEl.classList.add("hidden");
  } finally {
    setMerchantBusy(false);
  }
}
function roleApplicationCardHTML(a, approveAttr, rejectAttr, sourceLabel, haveAmount) {
  const type = applicationTypeRole(a);
  const amount = roleEntryCoins(type);
  const short = haveAmount != null && haveAmount < amount;
  return `
    <div class="report-row">
      <div class="report-head">
        <span class="card-name">${esc(a.username || "user")} → ${roleName(type)}</span>
        <span class="report-category">⏳ pending</span>
      </div>
      <div class="card-sub">${a.ts ? fmtDate(a.ts) + " · " + fmtTime(a.ts) : ""} · from ${a.fromRole ? roleName(a.fromRole) : "normal user"}${a.targetName ? " · applied to " + esc(a.targetName) : ""} · ${expiryTimeLeftLabel(a)}</div>
      <div class="card-sub">Approve gives: <b>${roleCoinsLabel(type)}</b> deducted from ${sourceLabel} → applicant's coins (cash paid to you outside the app)${haveAmount != null ? " · you have 🪙 " + fmtCredits(haveAmount) : ""}${short ? " ⚠️ not enough — top up first, application stays pending" : ""}</div>
      ${a.message ? `<p class="report-message">${esc(a.message)}</p>` : ""}
      <div class="report-actions">
        <button type="button" class="btn-soft" ${approveAttr}="${esc(a.id)}">✅ Approve — give 🪙 ${fmtCredits(amount)} coins &amp; make ${ROLE_INFO[type].label}</button>
        <button type="button" class="btn-soft danger-soft" ${rejectAttr}="${esc(a.id)}">✕ Reject</button>
      </div>
    </div>`;
}
function renderMerchantApplications() {
  const list = $("admin-merchant-applications-list");
  if (!list || !requireFounder()) return;
  list.innerHTML = adminMerchantApplications.length
    ? adminMerchantApplications.map(a => {
      const applicant = adminUsers[a.uid] || {};
      const html = roleApplicationCardHTML(a,
        "data-merchant-app-approve", "data-merchant-app-reject",
        "YOUR credits", Number(me.credits) || 0);
      // Owner also sees the applicant's current role.
      return html.replace("· from ",
        "· now " + (applicant.role ? roleName(applicant.role)
          : "normal user") + " · from ");
    }).join("")
    : `<p class="empty-note">No pending role applications.</p>`;
  list.querySelectorAll("[data-merchant-app-approve]").forEach(btn =>
    btn.addEventListener("click", () =>
      decideMerchantApplication(btn.dataset.merchantAppApprove, true, btn)));
  list.querySelectorAll("[data-merchant-app-reject]").forEach(btn =>
    btn.addEventListener("click", () =>
      decideMerchantApplication(btn.dataset.merchantAppReject, false, btn)));
}
// Merchant Panel queue for Mentor/HMT approvers (Merchant
// applications for Mentor+HMT, Mentor applications for HMT).
function renderMerchantRoleApplications() {
  const wrap = $("merchant-role-apps-wrap");
  const list = $("merchant-role-apps-list");
  if (!wrap || !list) return;
  const show = isMentor() || isHeadMentor();
  wrap.classList.toggle("hidden", !show);
  if (!show) return;
  list.innerHTML = merchantRoleApplications.length
    ? merchantRoleApplications.map(a =>
        roleApplicationCardHTML(a, "data-role-app-approve",
          "data-role-app-reject", "YOUR coins",
          Number(me.credits) || 0)).join("")
    : `<p class="empty-note">No role applications from your downline.</p>`;
  list.querySelectorAll("[data-role-app-approve]").forEach(btn =>
    btn.addEventListener("click", () =>
      decideDownlineRoleApplication(btn.dataset.roleAppApprove, true, btn)));
  list.querySelectorAll("[data-role-app-reject]").forEach(btn =>
    btn.addEventListener("click", () =>
      decideDownlineRoleApplication(btn.dataset.roleAppReject, false, btn)));
}
// Transactional credit adjust. With requireSufficient, aborts
// (committed=false) when the balance cannot cover a debit.
async function adjustUserCredits(uid, delta, requireSufficient) {
  // Prime the local cache: an unprimed transaction update fn sees
  // null first and a requireSufficient abort would fire on the
  // stale 0 instead of the real balance.
  await db.ref("users/" + uid + "/credits").once("value")
    .catch(() => null);
  const result = await db.ref("users/" + uid + "/credits")
    .transaction(cur => {
      const balance = Number(cur) || 0;
      if (requireSufficient && balance + delta < 0) return undefined;
      return balance + delta;
    });
  return {
    committed: result.committed,
    after: Number(result.snapshot.val()) || 0
  };
}
function removeMerchantApplicationLocally(applicationId) {
  adminMerchantApplications =
    adminMerchantApplications.filter(a => a.id !== applicationId);
  renderMerchantApplications();
}
function removeDownlineRoleApplicationLocally(applicationId) {
  merchantRoleApplications =
    merchantRoleApplications.filter(a => a.id !== applicationId);
  renderMerchantRoleApplications();
}
// Core decision, shared by Owner Panel and Merchant Panel.
// Cash was paid outside the app; on approval the coin amount is
// deducted from the APPROVER (Owner: personal credits, Mentor/
// HMT: own credits) into the applicant's merchantStock.
// Approver-insufficient leaves the application PENDING. Returns
// {removed, error, toast} for the calling panel to display.
async function decideRoleApplicationCore(app, approve) {
  if (isExpiredPending(app)) {
    expireOldApplications();
    return { removed: true,
      error: "⏰ This application expired after 24 hours with no " +
        "action and has been removed. The applicant can apply again." };
  }
  const type = applicationTypeRole(app);
  const amount = roleEntryCoins(type);
  const applicantName = app.username || "user";
  if (!canApproveRoleFor(type, me.role))
    return { removed: false, error: "You cannot approve " +
      roleName(type) + " applications — " +
      roleApproversLabel(type) + " decides these." };
  if (!applicationTargetedToMe(app))
    return { removed: false, error: applicantName +
      " applied to " + (app.targetName || "another upline") +
      " — only they (or the Owner) can decide this application." };
  if (app.uid === myUid)
    return { removed: false,
      error: "You cannot decide your own application." };
  // Fresh applicant profile for ladder eligibility. The applicant
  // needs NO balance — cash is paid outside the app.
  let applicant = {};
  try {
    const snap = await db.ref("users/" + app.uid).once("value");
    applicant = snap.exists() ? snap.val() : {};
  } catch (e) {
    return { removed: false,
      error: "Could not load the applicant. Refresh and try again." };
  }
  if (approve && !canApplyForRole(type, applicant.role || null)) {
    // Stale application (role changed since applying, e.g. already
    // promoted): decline + remove it instead of leaving it stuck.
    const claim = await claimPendingStatus(
      "merchantApplications/" + app.id + "/status", "rejected");
    if (!claim.committed)
      return claim.current === "pending"
        ? { removed: false, error: "Could not decide the " +
            "application. Please tap again." }
        : { removed: true, error: "Application was already " +
            (claim.current || "decided") +
            ". It has been removed from the list." };
    await db.ref("merchantApplications/" + app.id).update({
      decidedBy: myUid, decidedByName: me.username,
      decidedByRole: me.role || "", decidedAt: now(),
      declineReason: "role_changed"
    }).catch(() => {});
    await writeAdminLog("decline_role",
      { uid: app.uid, username: applicantName }, 0,
      roleName(type) + " · role changed").catch(() => {});
    const marking = roleDecisionMarking(applicantName, type, false,
      amount, me.role, me.username);
    notifyUser(app.uid, "❌", "Application declined",
      marking + " — your role changed, so it no longer applies. " +
      "No credits were deducted.", "role_decision");
    sendDirectPM(app.uid, marking +
      "\nYour role changed, so this application no longer " +
      "applies. No credits were deducted.").catch(() => {});
    notifySelf("❌", "You declined application", marking,
      "role_decision", app.uid, applicantName);
    return { removed: true, marking, error: marking + " — " +
      applicantName +
      " is now " +
      (applicant.role ? roleName(applicant.role) : "a normal user") +
      ", so this " + roleName(type) +
      " application no longer applies. It has been removed." };
  }
  let claimed = false, deducted = null, credited = null,
    roleGranted = false, tagger = null;
  const refundApprover = async () => {
    if (!deducted || !deducted.committed) return;
    await adjustUserCredits(myUid, amount, false).catch(() => {});
    deducted = null;
  };
  try {
    // Claim first so a double-tap / second approver cannot decide
    // twice. claimPendingStatus primes + re-reads, so a stale
    // local cache can no longer fake an "already decided".
    const claim = await claimPendingStatus(
      "merchantApplications/" + app.id + "/status",
      approve ? "approved" : "rejected");
    if (!claim.committed)
      return claim.current === "pending"
        ? { removed: false, error: "Could not decide the " +
            "application. Please tap again." }
        : { removed: true, error: "Application was already " +
            (claim.current || "decided") +
            ". It has been removed from the list." };
    claimed = true;
    if (approve) {
      // Coins only: merge any legacy stock first, then deduct
      // the amount from the approver's single coin balance.
      await mergeStockIntoCoins(myUid, me).catch(() => {});
      deducted = await adjustUserCredits(myUid, -amount, true);
      if (!deducted.committed) {
        // Not enough: application STAYS pending until coins are topped up.
        await db.ref("merchantApplications/" + app.id + "/status")
          .set("pending").catch(() => {});
        claimed = false;
        return { removed: false, error:
          "Not enough coins — need 🪙 " + fmtCredits(amount) +
          ", you have 🪙 " + fmtCredits(deducted.after) +
          (isFounder()
            ? ". Reload your coins first (🔄 Reload buttons above)."
            : ". Top up your coins first.") +
          " Application stays pending." };
      }
      credited = await adjustUserCredits(app.uid, amount, false);
      if (!credited.committed) throw new Error("coin credit failed");
      await setUserRole(
        { uid: app.uid, username: applicantName,
          role: applicant.role || null },
        type, "(application, 🪙 " + fmtCredits(amount) +
          " coins given by " + me.username + ")");
      roleGranted = true;
      // Chain tag: applicant under their upline — the targeted
      // HMT/Mentor when the Owner decides for them, else the
      // approver (Mentor under HMT, Merchant under Mentor,
      // HMT under Owner). Off-chain approvers create no tag.
      if (app.targetUid && isChainTag(type, app.targetRole))
        tagger = { uid: app.targetUid,
          name: app.targetName || "", role: app.targetRole };
      else if (isChainTag(type, me.role))
        tagger = { uid: myUid, name: me.username, role: me.role };
      await db.ref("users/" + app.uid).update({
        uplineUid: tagger ? tagger.uid : myUid,
        uplineName: tagger ? tagger.name : me.username,
        uplineRole: tagger ? tagger.role : (me.role || "")
      }).catch(() => {});
      if (tagger)
        await tagSellerUnderUpline(app.uid, applicantName, type,
          tagger.uid, tagger.name, tagger.role);
      if (me) { me.credits = deducted.after; renderMe(); }
      recordCoinHistory(app.uid, amount, "role_fee",
        "🎖️ " + roleName(type) + " role: +" + fmtCredits(amount) +
        " coins from " + me.username + " (cash paid outside app)",
        { balanceAfter: credited.after });
      recordCoinHistory(myUid, -amount, "role_fee",
        "🎖️ " + roleName(type) + " role: -" + fmtCredits(amount) +
        " coins given to " +
        applicantName + " (cash received outside app)",
        { balanceAfter: deducted.after });
    }
    // Record-keeping is best-effort once coins/role have moved.
    await db.ref("merchantApplications/" + app.id).update({
      decidedBy: myUid, decidedByName: me.username,
      decidedByRole: me.role || "", decidedAt: now(),
      ...(approve ? { stockGivenCredits: amount,
        cashNpr: ROLE_CASH_NPR[type] } : {})
    }).catch(() => {});
    await writeAdminLog(
      approve ? "approve_role" : "reject_role",
      { uid: app.uid, username: applicantName },
      approve ? amount : 0,
      roleName(type) + (approve
        ? " · coins given " + roleCoinsLabel(type) : "")).catch(() => {});
    const marking = roleDecisionMarking(applicantName, type, approve,
      amount, me.role, me.username);
    await sendDirectPM(app.uid, approve
      ? marking + "\n🎉 Congratulations! " + roleCoinsLabel(type) +
        " was added to your Merchant Panel. You are tagged under " +
        (tagger ? tagger.name : me.username) + "." +
        (type === "merchant"
          ? " Open ☰ Menu → Merchant Panel " +
            "and start selling coins to users."
          : type === "mentor"
            ? " Open ☰ Menu → Merchant Panel to sell credits and " +
              "supply your Merchants. Your ID is now red in chatrooms."
            : " You are now Head Mentor (HMT), top seller role. " +
              "Open ☰ Menu → Merchant Panel to sell and guide your " +
              "sellers. Your ID is now black in chatrooms.")
      : marking + "\nNo credits were deducted. Stay active " +
        "in HeyChum and you can apply again later.")
      .catch(() => {});
    notifyUser(app.uid, approve ? "✅" : "❌",
      approve ? "Application approved" : "Application declined",
      marking, "role_decision");
    // Decider side too: a lasting confirmation record, not
    // just the toast/marking shown in the panel.
    notifySelf(approve ? "✅" : "❌",
      approve ? "You approved application"
        : "You declined application",
      marking, "role_decision", app.uid, applicantName);
    return { removed: true, marking, toast: marking };
  } catch (e) {
    if (roleGranted) {
      // Coins given + role granted: never roll back into a free role.
      return { removed: true, error: roleName(type) + " granted to " +
        applicantName + " and coins given, but a final step " +
        "failed. Refresh the panel." };
    }
    // Roll back coins + claim so nothing is half-applied.
    if (credited && credited.committed)
      await adjustUserCredits(app.uid, -amount, false).catch(() => {});
    await refundApprover();
    if (claimed)
      await db.ref("merchantApplications/" + app.id + "/status")
        .set("pending").catch(() => {});
    return { removed: false,
      error: "Could not decide the application. Refresh and try again." };
  }
}
async function decideMerchantApplication(applicationId, approve, btn) {
  if (!requireFounder()) return;
  if (adminBusy) { toast("Please wait…"); return; }
  const app = adminMerchantApplications.find(a => a.id === applicationId);
  if (!app) { toast("Application already decided — refreshing"); loadAdminData(); return; }
  const type = applicationTypeRole(app);
  if (!twoTapConfirm(btn, approve
      ? "⚠️ Tap again: give 🪙 " +
        fmtCredits(roleEntryCoins(type)) +
        " coins from your balance"
      : "⚠️ Tap again to reject")) return;
  const lockKey = "app:" + applicationId;
  if (decisionInFlight.has(lockKey)) { toast("Processing…"); return; }
  decisionInFlight.add(lockKey);
  toast("Processing…");
  setAdminBusy(true);
  adminError("");
  try {
    const result = await decideRoleApplicationCore(app, approve);
    if (result.removed) removeMerchantApplicationLocally(applicationId);
    await loadAdminDataAfterAction();
    if (result.error) adminError(result.error);
    if (result.toast) toast(result.toast, 6000);
  } catch (e) {
    adminError("Could not decide the application. Refresh and try again.");
  } finally {
    decisionInFlight.delete(lockKey);
    setAdminBusy(false);
  }
}
async function decideDownlineRoleApplication(applicationId, approve, btn) {
  if (!(isMentor() || isHeadMentor())) {
    toast("Only Mentor / Head Mentor can decide applications");
    return;
  }
  if (merchantBusy) { toast("Please wait…"); return; }
  const app = merchantRoleApplications.find(a => a.id === applicationId);
  if (!app) { toast("Application already decided — refreshing"); loadMerchantData(); return; }
  const type = applicationTypeRole(app);
  if (!twoTapConfirm(btn, approve
      ? "⚠️ Tap again: give 🪙 " +
        fmtCredits(roleEntryCoins(type)) +
        " coins from your balance"
      : "⚠️ Tap again to reject")) return;
  const lockKey = "app:" + applicationId;
  if (decisionInFlight.has(lockKey)) { toast("Processing…"); return; }
  decisionInFlight.add(lockKey);
  toast("Processing…");
  merchantError("");
  setMerchantBusy(true);
  let sellerReserve = null;
  try {
    const result = await decideRoleApplicationCore(app, approve);
    if (result.removed)
      removeDownlineRoleApplicationLocally(applicationId);
    merchantBusy = false;
    await loadMerchantData();
    if (result.error) { merchantError(result.error); toast(result.error); }
    if (result.toast) toast(result.toast, 6000);
  } catch (e) {
    merchantError("Could not decide the application. Refresh and try again.");
  } finally {
    decisionInFlight.delete(lockKey);
    setMerchantBusy(false);
  }
}

/* ---------------- Help / user problems ----------------
   Any user can report a problem to reports/{pushId}. Staff only
   (Owner in the Owner Panel, Admin in the Staff Panel) see the
   open queue and resolve it with a reply note sent by PM. */
function helpError(msg) {
  const el = $("help-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function openHelp(prefill) {
  if (!me || !ensureNotBanned()) return;
  helpError("");
  if (prefill) {
    $("help-category").value = prefill.category || "User";
    $("help-message").value = prefill.message || "";
  }
  $("help-modal").classList.remove("hidden");
  saveViewState();
  if (!restoringView) $("help-message").focus();
}
async function submitHelpReport() {
  if (!me || helpBusy || !ensureNotBanned()) return;
  const category = $("help-category").value;
  const message = $("help-message").value.trim();
  if (!["Coins", "Room", "User", "Other"].includes(category))
    return helpError("Choose a category.");
  if (message.length < 5)
    return helpError("Please explain your problem (at least 5 characters).");
  helpBusy = true;
  $("help-submit-btn").disabled = true;
  helpError("");
  try {
    await db.ref("reports").push({
      uid: myUid, username: me.username, category,
      message: message.slice(0, 500), status: "open", ts: now()
    });
    notifyOwner("🆘", "New user problem",
      me.username + " (" + category + "): " + message.slice(0, 120),
      "problem_report");
    $("help-message").value = "";
    $("help-modal").classList.add("hidden");
    toast("🆘 Problem sent to the Owner/Staff/Admin staff. They will reply by private chat.");
  } catch (e) {
    helpError("Could not send your problem. Check your connection and try again.");
  } finally {
    helpBusy = false;
    $("help-submit-btn").disabled = false;
  }
}
async function loadOpenReports() {
  const snap = await db.ref("reports").orderByChild("ts")
    .limitToLast(100).once("value");
  const reports = [];
  snap.forEach(child => reports.push({ id: child.key, ...child.val() }));
  return reports.filter(r => r.status === "open")
    .sort((a, b) => (a.ts || 0) - (b.ts || 0));
}
function renderReports(listId, reports, context) {
  const list = $(listId);
  if (!list) return;
  list.innerHTML = reports.length ? reports.map(r => `
    <div class="report-row">
      <div class="report-head">
        <span class="card-name">${esc(r.username || "user")}</span>
        <span class="report-category">${esc(r.category || "Other")}</span>
      </div>
      <div class="card-sub">${r.ts ? fmtDate(r.ts) + " · " + fmtTime(r.ts) : ""}</div>
      <p class="report-message">${esc(r.message || "")}</p>
      <input class="field report-note" type="text" maxlength="300"
        data-report-note="${esc(r.id)}"
        placeholder="Reply note to user (e.g. Coins added, please check)">
      <div class="report-actions">
        <button type="button" class="btn-soft" data-report-pm="${esc(r.id)}">💬 PM user</button>
        <button type="button" class="btn-soft" data-resolve-report="${esc(r.id)}">✅ Resolve</button>
      </div>
    </div>`).join("")
    : `<p class="empty-note">No open user problems. 🎉</p>`;
  list.querySelectorAll("[data-report-pm]").forEach(btn =>
    btn.addEventListener("click", () => {
      const report = reports.find(r => r.id === btn.dataset.reportPm);
      if (!report || !report.uid) return;
      $("admin-modal").classList.add("hidden");
      $("staff-modal").classList.add("hidden");
      openPM(report.uid);
    }));
  list.querySelectorAll("[data-resolve-report]").forEach(btn =>
    btn.addEventListener("click", () => {
      const report = reports.find(r => r.id === btn.dataset.resolveReport);
      const noteInput = list.querySelector(
        '[data-report-note="' + btn.dataset.resolveReport + '"]');
      resolveReport(report, noteInput ? noteInput.value : "", context, btn);
    }));
}
async function sendDirectPM(uid, text) {
  const snap = await db.ref("users/" + uid).once("value");
  const target = snap.exists() ? snap.val() : {};
  await db.ref("pm/" + pmKey(myUid, uid) + "/messages").push({
    uid: myUid, username: me.username, avatar: me.avatar,
    color: me.color, role: me.role || "", emailVerified: !!me.emailVerified, text, ts: now()
  });
  await db.ref("pmThreads/" + myUid + "/" + uid).set({
    username: target.username || "user", avatar: target.avatar || "😀",
    color: target.color || "#2a3460", role: target.role || "",
    last: "You: " + text, ts: now()
  });
  await db.ref("pmThreads/" + uid + "/" + myUid).set({
    username: me.username, avatar: me.avatar, color: me.color,
    role: me.role || "", emailVerified: !!me.emailVerified, last: text, ts: now()
  });
}
async function resolveReport(report, note, context, btn) {
  if (!canResolveReports() || !report) return;
  if (context === "owner" ? adminBusy : staffBusy) {
    toast("Please wait…"); return;
  }
  const cleanNote = String(note || "").trim().slice(0, 300) ||
    "Your problem has been solved. Please check now.";
  if (!twoTapConfirm(btn,
      "⚠️ Tap again to resolve & PM " + (report.username || "user")))
    return;
  toast("Processing…");
  const setBusy = context === "owner" ? setAdminBusy : setStaffBusy;
  const showError = context === "owner" ? adminError : staffError;
  setBusy(true);
  showError("");
  try {
    // Claim first so Owner/Staff/Admin cannot resolve/PM twice.
    const claim = await claimStatus(
      "reports/" + report.id + "/status", "open", "resolved");
    if (!claim.committed) throw new Error("already resolved");
    await db.ref("reports/" + report.id).update({
      resolvedBy: myUid, resolvedByName: me.username,
      resolvedByRole: me.role || "", resolvedAt: now(),
      resolutionNote: cleanNote
    });
    await sendDirectPM(report.uid,
      "✅ Your problem was solved by " + me.username + ": " + cleanNote);
    notifyUser(report.uid, "✅", "Problem solved",
      me.username + ": " + cleanNote, "problem_solved");
    await writeAdminLog("resolve_report",
      { uid: report.uid, username: report.username || "user" }, 0,
      report.category || "Other");
    toast("✅ Problem solved — reply sent to " +
      (report.username || "user"));
    if (context === "owner") {
      ownerReports = ownerReports.filter(r => r.id !== report.id);
      renderReports("owner-reports-list", ownerReports, "owner");
    } else {
      staffReports = staffReports.filter(r => r.id !== report.id);
      renderReports("staff-reports-list", staffReports, "staff");
    }
    if (context === "owner") {
      adminBusy = false;
      await loadAdminData();
    } else {
      staffBusy = false;
      await loadStaffData();
    }
  } catch (e) {
    showError("Could not resolve this problem. Refresh and try again.");
  } finally {
    setBusy(false);
  }
}

/* ---------------- Admin Panel (Owner/Staff/Admin) --------
   Room-focused: Official Rooms, enter/topic/rename/delete,
   broadcast/announcements, ban/unban by hierarchy
   Owner > Staff > Admin. No coin minting, roles, or user
   ID/level/country/email edits here. Client-enforced. */
function adminPanelError(msg) {
  const el = $("admin-panel-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
  if (msg) el.scrollIntoView({ behavior: "smooth", block: "center" });
}
function setAdminPanelBusy(busy) {
  adminPanelBusy = busy;
  document.querySelectorAll("#admin-panel-modal button:not(.modal-close)")
    .forEach(btn => { btn.disabled = busy; });
}
async function openAdminRoomPanel() {
  if (!canUseAdminPanel()) return;
  adminPanelError("");
  $("admin-panel-modal").classList.remove("hidden");
  saveViewState();
  await loadAdminPanelData();
}
async function loadAdminPanelData() {
  if (!canUseAdminPanel() || adminPanelBusy) return;
  setAdminPanelBusy(true);
  adminPanelError("");
  try {
    const [usersSnap, logsSnap] = await Promise.all([
      db.ref("users").once("value"),
      db.ref("adminLogs").orderByChild("ts").limitToLast(100).once("value")
    ]);
    if (!canUseAdminPanel()) return;
    adminPanelUsers = usersSnap.exists() ? usersSnap.val() : {};
    const users = Object.values(adminPanelUsers).filter(u => u && u.username);
    $("admin-panel-stat-rooms").textContent = allRoomIds().length;
    $("admin-panel-stat-online").textContent =
      allRoomIds().reduce((sum, id) => sum + (roomCounts[id] || 0), 0);
    $("admin-panel-stat-users").textContent = users.length;
    renderAdminPanelRooms();
    renderAdminPanelUsers();
    const roomActions = ["rename_room", "delete_room", "set_topic",
      "broadcast", "kick_user", "mute_user"];
    const logs = [];
    logsSnap.forEach(child => logs.push({ id: child.key, ...child.val() }));
    const roomLogs = logs.filter(log => roomActions.includes(log.action))
      .sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 20);
    $("admin-panel-logs-list").innerHTML = roomLogs.length
      ? roomLogs.map(log => `
      <div class="admin-record">
        <b>${adminActionLabel(log.action)}</b>
        ${log.targetName ? " · " + esc(log.targetName) : ""}
        ${log.detail ? " · " + esc(log.detail) : ""}
        <div class="card-sub">${log.adminName ? "by " + esc(log.adminName) + " · " : ""}${log.ts ? fmtDate(log.ts) + " · " + fmtTime(log.ts) : ""}</div>
      </div>`).join("")
      : `<p class="empty-note">No room actions yet.</p>`;
  } catch (e) {
    adminPanelError("Could not load Admin Panel data. Check your connection.");
  } finally {
    setAdminPanelBusy(false);
  }
}
function adminPanelRoomRow(room) {
  return `
    <div class="admin-room-row">
      <span class="room-icon" style="background:${esc(room.color)}">${esc(room.icon)}</span>
      <span class="card-info">
        <span class="card-name">${esc(room.name)}${room.official || !room.custom ? '<span class="official-badge">👑 OFFICIAL</span>' : ""}</span>
        <span class="card-sub">${room.custom ? "by " + esc(room.ownerName || "unknown") : "HeyChum room"} · ${roomCounts[room.id] || 0} online${room.desc ? " · " + esc(room.desc) : ""}</span>
      </span>
      <span class="admin-room-actions">
        <button type="button" class="btn-soft" data-admin-panel-enter="${esc(room.id)}">Enter</button>
        <button type="button" class="btn-soft" data-admin-panel-topic="${esc(room.id)}">📌 Topic</button>
        ${room.custom ? `<button type="button" class="btn-soft" data-admin-panel-rename="${esc(room.id)}">✏️ Rename</button>
        <button type="button" class="btn-soft danger-soft" data-admin-panel-delete="${esc(room.id)}">🗑 Delete</button>` : ""}
      </span>
    </div>`;
}
function renderAdminPanelRooms() {
  if (!canUseAdminPanel()) return;
  const list = $("admin-panel-rooms-list");
  if (!list) return;
  const searchEl = $("admin-panel-rooms-search");
  const q = searchEl ? searchEl.value.trim().toLowerCase() : "";
  const rooms = allRooms();
  // Default: official rooms only (default HeyChum rooms count as
  // official, as before). Searching finds ALL rooms — every
  // custom room by name/owner, defaults by name — so any user
  // room can be renamed/deleted via search.
  const official = rooms.filter(room => !room.custom || room.official);
  const shown = q
    ? rooms.filter(room => roomMatchesSearch(room, q))
    : official;
  $("admin-panel-rooms-heading").textContent = q
    ? "🔍 Search results (" + shown.length + ")"
    : "🏠 Official Rooms (" + official.length + ")";
  $("admin-panel-rooms-sub").textContent = q
    ? "Searching all rooms. Clear the search to see official rooms only."
    : "Showing official rooms only. Search to find any room to rename/delete.";
  list.innerHTML = shown.length
    ? shown.map(adminPanelRoomRow).join("")
    : `<p class="empty-note">${q ? "No rooms match." : "No official rooms yet."}</p>`;
  const byId = (id) => rooms.find(room => room.id === id);
  list.querySelectorAll("[data-admin-panel-enter]").forEach(btn =>
    btn.addEventListener("click", () => {
      const room = byId(btn.dataset.adminPanelEnter);
      if (!room) return;
      $("admin-panel-modal").classList.add("hidden");
      openRoom(room);
    }));
  list.querySelectorAll("[data-admin-panel-topic]").forEach(btn =>
    btn.addEventListener("click", async () => {
      if (adminPanelBusy) return;
      if (await setRoomTopicById(byId(btn.dataset.adminPanelTopic))) {
        adminPanelBusy = false;
        await loadAdminPanelData();
      }
    }));
  list.querySelectorAll("[data-admin-panel-rename]").forEach(btn =>
    btn.addEventListener("click", async () => {
      if (adminPanelBusy) return;
      if (await staffRenameRoom(btn.dataset.adminPanelRename)) {
        renderAdminPanelRooms();
        adminPanelBusy = false;
        await loadAdminPanelData();
      }
    }));
  list.querySelectorAll("[data-admin-panel-delete]").forEach(btn =>
    btn.addEventListener("click", async () => {
      if (adminPanelBusy) return;
      if (await staffDeleteRoom(btn.dataset.adminPanelDelete, btn)) {
        renderAdminPanelRooms();
        adminPanelBusy = false;
        await loadAdminPanelData();
      }
    }));
}
function renderAdminPanelUsers() {
  if (!canUseAdminPanel()) return;
  const q = $("admin-panel-search").value.trim().toLowerCase();
  const users = Object.keys(adminPanelUsers)
    .map(uid => ({ uid, ...adminPanelUsers[uid] }))
    .filter(u => u.username)
    .filter(u => !q || u.username.toLowerCase().includes(q))
    .sort((a, b) => ((b.online ? 1 : 0) - (a.online ? 1 : 0)) ||
      a.username.localeCompare(b.username))
    .slice(0, 60);
  $("admin-panel-users-list").innerHTML = users.length ? users.map(u => {
    // Hierarchy Owner > Staff > Admin > everyone else.
    const canBan = u.uid !== myUid &&
      modRank(me.role) > modRank(u.role);
    return `
    <div class="admin-room-row">
      ${avatarHTML(u)}
      <span class="card-info">
        <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${u.banned ? '<span class="banned-tag">🚫 Banned</span>' : ""}</span>
        <span class="card-sub">${presenceLabel(u)} · Level ${levelFromXP(u.xp)}</span>
      </span>
      <span class="admin-room-actions">${canBan
        ? `<button type="button" class="btn-soft${u.banned ? "" : " danger-soft"}" data-admin-panel-ban="${esc(u.uid)}">${u.banned ? "✅ Unban" : "🚫 Ban"}</button>`
        : ""}</span>
    </div>`;
  }).join("") : `<p class="empty-note">No users found.</p>`;
  $("admin-panel-users-list")
    .querySelectorAll("[data-admin-panel-ban]").forEach(btn =>
      btn.addEventListener("click", () =>
        adminPanelToggleBan(btn.dataset.adminPanelBan, btn)));
}
async function adminPanelToggleBan(uid, btn) {
  if (!canUseAdminPanel() || adminPanelBusy) return;
  const target = { uid, ...(adminPanelUsers[uid] || {}) };
  if (!target.username || uid === myUid ||
      modRank(me.role) <= modRank(target.role)) return;
  const ban = !target.banned;
  if (!twoTapConfirm(btn, ban
      ? "⚠️ Tap again to ban " + target.username
      : "⚠️ Tap again to unban " + target.username)) return;
  toast("Processing…");
  setAdminPanelBusy(true);
  adminPanelError("");
  try {
    await setUserBanned(target, ban);
    toast(ban ? "🚫 Banned " + target.username
      : "✅ Unbanned " + target.username);
    adminPanelBusy = false;
    await loadAdminPanelData();
  } catch (e) {
    adminPanelError("Ban change failed. Try again.");
  } finally {
    setAdminPanelBusy(false);
  }
}
async function adminPanelBroadcast() {
  if (!canUseAdminPanel() || adminPanelBusy) return;
  const input = $("admin-panel-broadcast-input");
  const text = input.value.trim();
  if (!text) return adminPanelError("Write an announcement first.");
  if (!window.confirm("Send this announcement to all " +
      allRoomIds().length + " rooms?")) return;
  setAdminPanelBusy(true);
  adminPanelError("");
  try {
    await sendBroadcastAnnouncement(text);
    input.value = "";
    toast("📢 Announcement sent to all rooms");
    adminPanelBusy = false;
    await loadAdminPanelData();
  } catch (e) {
    adminPanelError("Broadcast failed. Please try again.");
  } finally {
    setAdminPanelBusy(false);
  }
}

/* ---------------- Staff Panel (Owner + Staff role) --------
   Problems queue, supervision log, team list, PM + Edit user
   (ID/Level/country/email). Sellers/Admin never see this panel.
   Coin reload/minting and roles stay Owner-only. */
function staffError(msg) {
  const el = $("staff-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function setStaffBusy(busy) {
  staffBusy = busy;
  document.querySelectorAll("#staff-modal button:not(.modal-close)")
    .forEach(btn => { btn.disabled = busy; });
}
async function openStaffPanel() {
  if (!canUseStaffPanel()) return;
  staffError("");
  $("staff-role-line").innerHTML =
    "You are " + roleBadge(me.role) +
    (isFounder()
      ? " — Owner: full control in the Owner Panel, plus Staff and Admin panels."
      : " — Official Staff: solve problems, edit user ID/Level/country/email, help by PM. Coin reload goes through the Owner.");
  $("staff-modal").classList.remove("hidden");
  saveViewState();
  await loadStaffData();
}
async function loadStaffData() {
  if (!canUseStaffPanel() || staffBusy) return;
  setStaffBusy(true);
  staffError("");
  try {
    const [usersSnap, logsSnap, reports] = await Promise.all([
      db.ref("users").once("value"),
      db.ref("adminLogs").orderByChild("ts").limitToLast(30).once("value"),
      loadOpenReports()
    ]);
    staffUsers = usersSnap.exists() ? usersSnap.val() : {};
    const users = Object.values(staffUsers).filter(u => u && u.username);
    $("staff-stat-online").textContent = users.filter(u => u.online).length;
    $("staff-stat-rooms").textContent =
      allRoomIds().reduce((sum, id) => sum + (roomCounts[id] || 0), 0);
    $("staff-stat-total-rooms").textContent = allRoomIds().length;
    staffReports = reports;
    renderReports("staff-reports-list", staffReports, "staff");
    renderStaffDisputes();
    renderStaffList();
    renderStaffUsers();
    const logs = [];
    logsSnap.forEach(child => logs.push({ id: child.key, ...child.val() }));
    logs.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    $("staff-logs-list").innerHTML = logs.length ? logs.map(log => `
      <div class="admin-record">
        <b>${adminActionLabel(log.action)}</b>
        ${log.targetName ? " · " + esc(log.targetName) : ""}
        ${log.amount ? " · 🪙 " + esc(log.amount) : ""}
        ${log.detail ? " · " + esc(log.detail) : ""}
        <div class="card-sub">${log.adminName ? "by " + esc(log.adminName) + " · " : ""}${log.ts ? fmtDate(log.ts) + " · " + fmtTime(log.ts) : ""}</div>
      </div>`).join("")
      : `<p class="empty-note">No Owner/Staff/Admin actions yet.</p>`;
  } catch (e) {
    staffError("Could not load staff data. Check your connection.");
  } finally {
    setStaffBusy(false);
  }
}
function renderStaffList() {
  const order = ["founder", "staff", "admin"]; // Owner > Staff > Admin
  const users = Object.keys(staffUsers)
    .map(uid => ({ uid, ...staffUsers[uid] }))
    .filter(u => u.username && ROLE_INFO[u.role]);
  $("staff-list").innerHTML = order.map(role => {
    const group = users.filter(u => u.role === role)
      .sort((a, b) => a.username.localeCompare(b.username));
    if (!group.length) return "";
    return `<div class="staff-group">${roleName(role)} (${group.length})</div>` +
      group.map(u => `
      <div class="admin-room-row">
        ${avatarHTML(u)}
        <span class="card-info">
          <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${u.uid === myUid ? " (you)" : ""}</span>
          <span class="card-sub">${presenceLabel(u)} · Level ${levelFromXP(u.xp)}</span>
        </span>
      </div>`).join("");
  }).join("") || `<p class="empty-note">No staff yet.</p>`;
}
function renderStaffUsers() {
  const q = $("staff-search").value.trim().toLowerCase();
  const users = Object.keys(staffUsers)
    .map(uid => ({ uid, ...staffUsers[uid] }))
    .filter(u => u.username)
    .filter(u => !q || u.username.toLowerCase().includes(q))
    .sort((a, b) => ((b.online ? 1 : 0) - (a.online ? 1 : 0)) ||
      a.username.localeCompare(b.username))
    .slice(0, 60);
  $("staff-users-list").innerHTML = users.length ? users.map(u => {
    const action = u.uid === myUid ? ""
      : `${canEditTarget(u) ? `<button type="button" class="btn-soft" data-staff-edit="${esc(u.uid)}">✏️ Edit</button>` : ""}<button type="button" class="btn-soft" data-staff-pm="${esc(u.uid)}">💬 PM</button>`;
    return `
    <div class="admin-room-row">
      ${avatarHTML(u)}
      <span class="card-info">
        <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${u.banned ? '<span class="banned-tag">🚫 Banned</span>' : ""}</span>
        <span class="card-sub">${presenceLabel(u)} · Level ${levelFromXP(u.xp)}</span>
      </span>
      <span class="admin-room-actions">${action}</span>
    </div>`;
  }).join("") : `<p class="empty-note">No users found.</p>`;
  $("staff-users-list").querySelectorAll("[data-staff-edit]").forEach(btn =>
    btn.addEventListener("click", () =>
      openStaffEditUser(btn.dataset.staffEdit)));
  $("staff-users-list").querySelectorAll("[data-staff-pm]").forEach(btn =>
    btn.addEventListener("click", () => {
      const uid = btn.dataset.staffPm;
      if (staffUsers[uid]) allUsers[uid] = staffUsers[uid];
      $("staff-modal").classList.add("hidden");
      openPM(uid);
    }));
}
/* ---------------- Merchant Panel (coin retail) ------------------
   Head Mentor, Mentor and Merchant are all sellers in a wholesale
   chain, COINS ONLY (no stock): selling and approving deduct the
   seller's single credit balance. Rates are private (own
   calculator hints only, never panel price text). Legacy
   merchantStock is merged into credits once (mergeStockIntoCoins). */
const fmtNpr = (credits, rate) => rate
  ? (Math.round((credits / rate) * 100) / 100).toLocaleString("en-US")
  : "0";
/* Merchant Panel tabs (coins only, no stock): 🪙 Coins
   (balance/calculator/sell/sales/history/MPIN) · 🎯 Renewal &
   Tags. Role applications + recent decisions stay above tabs. */
let merchantTab = "coins";
function showMerchantTab(tab) {
  merchantTab = ["coins", "renewal", "orders"].includes(tab) ? tab : "coins";
  document.querySelectorAll("[data-merchant-tab]").forEach(btn =>
    btn.classList.toggle("active",
      btn.dataset.merchantTab === merchantTab));
  ["coins", "renewal", "orders"].forEach(t =>
    $("merchant-panel-" + t).classList.toggle("hidden",
      t !== merchantTab));
  if (merchantTab === "orders" && typeof renderMerchantOrders === "function")
    renderMerchantOrders();
}
/* Sell calculator: NPR <-> credits at the seller's own sell
   rate (HMT 350 · MT 200 · M 150 credits per 1 NPR). Private
   calc for the seller only. */
const calcCreditsFromNpr = (npr, rate) =>
  rate > 0 && Number(npr) > 0 ? Math.round(Number(npr) * rate) : 0;
const calcNprFromCredits = (credits, rate) =>
  rate > 0 && Number(credits) > 0
    ? Math.round((Number(credits) / rate) * 100) / 100 : 0;
function updateSellCalculatorResult() {
  const el = $("merchant-calc-result");
  if (!el || !me || !isSeller()) return;
  const rate = sellRateForRole(me.role);
  const credits = Math.floor(Number($("merchant-calc-credits").value)) || 0;
  const npr = Number($("merchant-calc-npr").value) || 0;
  el.textContent = rate
    ? "🧮 Your rate: 1 NPR = " + rate + " credits" +
      (credits > 0
        ? " · 🪙 " + fmtCredits(credits) + " credits = Rs " +
          calcNprFromCredits(credits, rate).toLocaleString("en-US")
        : npr > 0
          ? " · Rs " + npr.toLocaleString("en-US") + " = 🪙 " +
            fmtCredits(calcCreditsFromNpr(npr, rate)) + " credits"
          : " — type an amount above.")
    : "";
}
function syncSellCalculator(from) {
  if (!me || !isSeller()) return;
  const rate = sellRateForRole(me.role);
  if (from === "npr") {
    const npr = Number($("merchant-calc-npr").value);
    $("merchant-calc-credits").value =
      npr > 0 ? calcCreditsFromNpr(npr, rate) : "";
  } else {
    const credits = Math.floor(Number($("merchant-calc-credits").value));
    $("merchant-calc-npr").value =
      credits > 0 ? calcNprFromCredits(credits, rate) : "";
  }
  updateSellCalculatorResult();
}
function useCalculatorInSellForm() {
  const credits = Math.floor(Number($("merchant-calc-credits").value)) || 0;
  if (credits < 1) {
    merchantError("Type an NPR or credits amount in the calculator first.");
    return;
  }
  $("merchant-sell-amount").value = Math.min(credits, 100000);
  updateMerchantCalcs();
  toast("🧮 Sell amount set to 🪙 " +
    fmtCredits(Math.min(credits, 100000)) +
    (credits > 100000 ? " (max per sale)" : "") +
    " — enter the buyer username.");
  $("merchant-buyer-input").focus();
}
/* Coins flow DOWN the chain only: a seller cannot sell
   coins to their upline or to a higher-rank seller (Merchant →
   Mentor/HMT, Mentor → HMT blocked; Owner/Staff/Admin are above all).
   Normal users and downline/equal sellers are fine. */
const SELLER_RANK = { merchant: 1, mentor: 2, head_mentor: 3 };
function sellBlockReason(myRole, myUplineUid, buyer) {
  if (!buyer) return "";
  if (myUplineUid && buyer.uid === myUplineUid)
    return "🚫 You cannot sell coins to your upline. Coins flow " +
      "down only — sell to normal users or your downline.";
  if (["founder", "staff", "admin"].includes(buyer.role) ||
      (SELLER_RANK[buyer.role] || 0) > (SELLER_RANK[myRole] || 0))
    return "🚫 Coins cannot be transferred to a higher seller (" +
      roleName(buyer.role) + "). Sell to normal users or your " +
      "downline only.";
  return "";
}
// Private calculator hints inside the seller's own forms only.
function updateMerchantCalcs() {
  if (!me || !isSeller()) return;
  const sellAmt = Math.floor(Number($("merchant-sell-amount").value)) || 0;
  const sellRate = sellRateForRole(me.role);
  $("merchant-sell-calc").textContent = sellAmt > 0 && sellRate
    ? "🧮 Your calc: 🪙 " + fmtCredits(sellAmt) + " at your rate " +
      sellRate + " credits/NPR = " + fmtNpr(sellAmt, sellRate) + " NPR"
    : "";
  updateSellCalculatorResult();
}
async function notifyApprovers(canApprove, icon, title, body, type) {
  // Best effort: notify every approver incl. Owner (capped).
  try {
    const snap = await db.ref("users").limitToLast(500).once("value");
    const targets = [];
    snap.forEach(child => {
      const u = child.val();
      if (u && child.key !== myUid && canApprove(u.role))
        targets.push(child.key);
    });
    await Promise.all(targets.slice(0, 50).map(uid =>
      notifyUser(uid, icon, title, body, type)));
  } catch (e) { /* request itself already saved */ }
}
function notifyRoleApprovers(type) {
  return notifyApprovers(
    role => canApproveRoleFor(type, role),
    "🎖️", "Role application",
    me.username + " applied for " + roleName(type) +
    " — approving gives " + roleCoinsLabel(type) + " from you",
    "role_application");
}
function merchantError(msg) {
  // Mirror to toast: the error line sits at the top of the panel,
  // far from the tapped button, so failures looked like dead taps.
  const el = $("merchant-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
  if (msg) {
    toast(msg);
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}
function setMerchantBusy(busy) {
  merchantBusy = busy;
  document.querySelectorAll("#merchant-modal button:not(.modal-close)")
    .forEach(btn => { btn.disabled = busy; });
}
async function openMerchantPanel() {
  if (!canUseSellerPanel()) return;
  merchantBusy = false; // never let a stuck busy flag deaden the panel
  merchantError("");
  $("merchant-modal").classList.remove("hidden");
  saveViewState();
  await expireOldApplications();
  await settleTrailPending(myUid).catch(() => {});
  await checkMyRenewal();
  if (!canUseSellerPanel()) return; // role removed by renewal sweep
  await loadMerchantData();
}
// 🔄 Renewal Cycle card + Tasks + 🏷️ Tags & Trail (seller view).
// HeyChum pink/navy design: 4 stat cards + Tagged/By user/
// Payouts tabs. Trail is 5%, pending per Nepal day, paid
// after 00:00 Nepal time (settleTrailPending).
let merchantTrailTab = "tagged";
let merchantTrailTags = [];
let merchantTrailPayouts = [];
let merchantTrailPending = {};
let merchantTrailCycleStart = 0;
// Compact coin amount for trail rows: 616k, 7.26m.
function fmtShortCredits(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (v >= 1000000) return (v / 1000000).toFixed(2).replace(/\.?0+$/, "") + "m";
  if (v >= 10000) return (v / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return fmtCredits(v);
}
// Spending detail sheet for one tagged user (Tagged tab tap).
function openTrailSpending(idx) {
  const t = (merchantTrailTags || [])[idx];
  const body = $("trail-spending-body");
  if (!t || !body) return;
  const live = tagIsActive(t, now());
  const kind = t.kind === "chain" ? "Downline"
    : t.buyerRole ? roleName(t.buyerRole) : "Blue user";
  const todayNepal = nepalDateStr(now());
  const pendingByUser = (merchantTrailPending &&
    merchantTrailPending[todayNepal] &&
    merchantTrailPending[todayNepal].byUser) || {};
  const pending = Math.max(0, Math.floor(Number(
    pendingByUser[t.buyerUid] &&
    pendingByUser[t.buyerUid].amount) || 0));
  const initial = esc(String(t.buyerName || "u").trim()
    .charAt(0).toUpperCase() || "U");
  body.innerHTML = `
    <div class="trail-sheet-head">
      <span class="trail-avatar big">${initial}</span>
      <div>
        <div class="trail-sheet-name">${esc(t.buyerName || "user")} <span class="trail-kind">${esc(kind)}</span></div>
        <div class="card-sub">Tagged ${t.taggedAt ? fmtDate(t.taggedAt) : "—"} · ${live ? "Expires " : "Expired "}${t.expiresAt ? fmtDate(t.expiresAt) : "—"}</div>
      </div>
    </div>
    <div class="trail-spend-grid">
      <div><b>🪙 ${fmtCredits(t.spendingGift)}</b><span>🎁 Gift spend</span></div>
      <div><b>🪙 ${fmtCredits(t.spendingGame)}</b><span>🎮 Game spend</span></div>
      <div><b>🪙 ${fmtCredits(t.spending)}</b><span>Total spend</span></div>
      <div class="trail-spend-trail"><b>+🪙 ${fmtCredits(trailEarnedOf(t))}</b><span>Trail earned (5%)</span></div>
    </div>
    <p class="trail-sheet-note">${pending
      ? "⏳ Pending today: 🪙 " + fmtCredits(pending) +
        " — paid once after 00:00 Nepal time."
      : "Trail from this user accrues 5% pending each day, paid once after 00:00 Nepal time."}</p>`;
  $("trail-spending-modal").classList.remove("hidden");
}
function renderTrailTags() {
  document.querySelectorAll("[data-trail-tab]").forEach(btn =>
    btn.classList.toggle("active",
      btn.dataset.trailTab === merchantTrailTab));
  const list = $("merchant-tags-list");
  if (!list) return;
  const tags = merchantTrailTags || [];
  const commissionOf = (t) => trailEarnedOf(t);
  const todayNepal = nepalDateStr(now());
  const pendingByUser = (merchantTrailPending &&
    merchantTrailPending[todayNepal] &&
    merchantTrailPending[todayNepal].byUser) || {};
  const pendingOf = (t) => Math.max(0, Math.floor(Number(
    pendingByUser[t.buyerUid] &&
    pendingByUser[t.buyerUid].amount) || 0));
  const initial = (name) =>
    esc(String(name || "u").trim().charAt(0).toUpperCase() || "U");
  if (merchantTrailTab === "payouts") {
    const entries = [...(merchantTrailPayouts || [])]
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
    if (entries.length) {
      list.innerHTML = entries.slice(0, 50).map(e => `
        <div class="trail-card payout">
          <span class="trail-avatar">💸</span>
          <span class="card-info">
            <span class="card-name">${/daily payout/i.test(e.label || "") ? "Trail daily payout (5%)" : "Trail commission (2% legacy)"}</span>
            <span class="card-sub">${esc(e.label || "Trail commission")}${e.ts ? " · " + fmtDate(e.ts) + " " + fmtTime(e.ts) : ""}</span>
          </span>
          <span class="trail-amount">+🪙 ${fmtCredits(e.amount)}</span>
        </div>`).join("");
      return;
    }
      // No payout ledger entries yet: show per-user earned trail.
    const earners = tags.filter(t => commissionOf(t) > 0)
      .sort((a, b) => commissionOf(b) - commissionOf(a));
    list.innerHTML = earners.length ? earners.map(t => `
      <div class="trail-card payout">
        <span class="trail-avatar">${initial(t.buyerName)}</span>
        <span class="card-info">
          <span class="card-name">${esc(t.buyerName || "user")}</span>
          <span class="card-sub">Spent 🪙 ${fmtCredits(t.spending)} · Gift 🪙 ${fmtCredits(t.spendingGift)} · Game 🪙 ${fmtCredits(t.spendingGame)}</span>
        </span>
        <span class="trail-amount">+🪙 ${fmtCredits(commissionOf(t))}</span>
      </div>`).join("")
      : `<p class="empty-note">No trail payouts yet — tagged users' gift + game spending accrues 5% pending, paid after 00:00 Nepal time.</p>`;
    return;
  }
  const kindOf = (t) => t.kind === "chain" ? "Downline"
    : t.buyerRole ? roleName(t.buyerRole) : "Blue user";
  const emptyNote = `<p class="empty-note">No tagged users yet — your downline sellers are tagged under you, and blue users who buy coins from a Merchant are tagged under that Merchant, for 30 days. Their gift + game spending accrues 5% trail commission, paid after 00:00 Nepal time.</p>`;
  if (!tags.length) { list.innerHTML = emptyNote; return; }
  if (merchantTrailTab === "byuser") {
    // By user: amounts list, biggest trail earner first.
    const sorted = [...tags].sort((a, b) =>
      commissionOf(b) - commissionOf(a) ||
      (Number(b.spending) || 0) - (Number(a.spending) || 0));
    list.innerHTML =
      `<p class="trail-list-count">Trail earned by user · all-time</p>` +
      sorted.slice(0, 50).map(t => `
      <div class="trail-card trail-byuser-row">
        <span class="trail-avatar">${initial(t.buyerName)}</span>
        <span class="card-info">
          <span class="card-name">${esc(t.buyerName || "user")} <span class="trail-kind">${esc(kindOf(t))}</span></span>
          <span class="card-sub">Gift 🪙 ${fmtCredits(t.spendingGift)} · Game 🪙 ${fmtCredits(t.spendingGame)}${pendingOf(t) ? " · ⏳ Pending today 🪙 " + fmtCredits(pendingOf(t)) : ""}</span>
        </span>
        <span class="trail-amount-stack">
          <span class="trail-amount">+${fmtShortCredits(commissionOf(t))}</span>
          <span class="trail-amount-sub">${fmtShortCredits(t.spending)} spent all-time</span>
        </span>
      </div>`).join("");
    return;
  }
  // Tagged: simple who + dates list; tap a row for spending detail.
  const sorted = tags.map((t, idx) => ({ t, idx }))
    .sort((a, b) => (b.t.expiresAt || 0) - (a.t.expiresAt || 0));
  const activeCount = tags.filter(t => tagIsActive(t, now())).length;
  list.innerHTML =
    `<p class="trail-list-count">${activeCount} tagged user${activeCount === 1 ? "" : "s"}</p>` +
    sorted.slice(0, 50).map(({ t, idx }) => {
      const live = tagIsActive(t, now());
      return `
      <button type="button" class="trail-card trail-tagged-row${live ? "" : " tag-expired"}" data-trail-spending="${idx}">
        <span class="trail-avatar">${initial(t.buyerName)}</span>
        <span class="card-info">
          <span class="card-name">${esc(t.buyerName || "user")} <span class="trail-kind">${esc(kindOf(t))}</span></span>
        </span>
        <span class="trail-dates">
          <span>Tagged ${t.taggedAt ? fmtDate(t.taggedAt) : "—"}</span>
          <b>${live ? "Expires " : "Expired "}${t.expiresAt ? fmtDate(t.expiresAt) : "—"}</b>
          <span class="trail-tap-hint">Tap for spending ›</span>
        </span>
      </button>`;
    }).join("");
  list.querySelectorAll("[data-trail-spending]").forEach(row =>
    row.addEventListener("click", () =>
      openTrailSpending(Number(row.dataset.trailSpending))));
}
function renderRenewalPanel(profile, tags, trailPayouts, trailPending) {
  const cycle = (profile && profile.cycle) || freshCycle(now());
  const tasks = cycle.tasks || {};
  const pts = renewalTaskPoints(tasks);
  const tier = tierForPoints(pts.total);
  const next = nextTierForPoints(pts.total);
  const daysLeft = cycleDaysLeft(cycle.start, now());
  const barPct = next
    ? Math.min(100, Math.round(
        ((pts.total - tier.min) / (next.min - tier.min)) * 100))
    : 100;
  const keepPct = Math.min(100,
    Math.round((pts.total / RENEWAL_MIN_POINTS) * 100));
  $("merchant-renewal-card").innerHTML = `
    <div class="renewal-head">
      <span class="renewal-title">🔄 Renewal Cycle</span>
      <span class="tier-badge tier-${tier.key}">${tier.icon} ${tier.label}</span>
    </div>
    <div class="renewal-points">${fmtCredits(pts.total)} <span>pts this cycle</span></div>
    <div class="renewal-bar"><div class="renewal-fill" style="width:${barPct}%"></div></div>
    <div class="renewal-sub">${next
      ? fmtCredits(next.min - pts.total) + " pts to " + next.icon +
        " " + next.label
      : "🔴 Top tier reached"}</div>
    <div class="renewal-grid">
      <div><b>${daysLeft} day${daysLeft === 1 ? "" : "s"}</b><span>left in cycle</span></div>
      <div><b>${pts.total >= RENEWAL_MIN_POINTS ? "✅ Safe" : "⚠️ " + keepPct + "%"}</b><span>min ${RENEWAL_MIN_POINTS} pts to keep role</span></div>
      <div><b>${tier.icon} ${tier.label}</b><span>tier now</span></div>
      <div><b>${next ? next.icon + " " + next.label : "🔴 Red"}</b><span>next tier</span></div>
    </div>
    <p class="renewal-note">Earn at least <b>${RENEWAL_MIN_POINTS} points</b> every 30 days to keep your seller role. Below that, the role is removed at cycle end (coins kept).</p>`;
  const taskRows = [
    { icon: "🎁", label: "Send gifts in chatrooms",
      progress: "🪙 " + fmtCredits(giftsSentValueOf(tasks)) +
        " / 100,000 sent · 100 pts for 100,000",
      pts: pts.giftSent, cap: 100, pct: pts.giftSent },
    { icon: "💝", label: "Receive gifts in chatrooms",
      progress: "🪙 " + fmtCredits(tasks.giftReceivedValue) +
        " / 100,000 received · 100 pts for 100,000",
      pts: pts.giftReceived, cap: 100, pct: pts.giftReceived },
    { icon: "🎮", label: "Play games in chatrooms",
      progress: fmtCredits(gamesCountOf(tasks)) +
        " / 3,500 games played · 200 pts for 3,500 games",
      pts: pts.games, cap: 200, pct: pts.games / 2 },
    { icon: "👑", label: "Send premium gifts",
      progress: fmtCredits(tasks.premiumSentCount) +
        " / 10 premium gifts · 200 pts for 10 premium gifts",
      pts: pts.premium, cap: 200, pct: pts.premium / 2 },
    { icon: "🎁", label: "Invite friends (email verified)",
      progress: fmtCredits(tasks.invitesVerified) +
        " / 5 friends joined · 100 pts for 5 friends",
      pts: pts.invites, cap: 100, pct: pts.invites },
    { icon: "🏷️", label: "Trail commission earned",
      progress: "🪙 " + fmtCredits(tasks.trailCommission) +
        " trail received · +20 pts per 100,000, unlimited",
      pts: pts.trail, cap: null, pct: Math.min(100,
        ((Number(tasks.trailCommission) || 0) % 100000) / 1000) }
  ];
  $("merchant-tasks-list").innerHTML = taskRows.map(t => `
    <div class="task-row">
      <div class="task-top">
        <span class="task-label">${t.icon} ${t.label}</span>
        <span class="task-pts">${t.pts} pts${t.cap
          ? ' <span class="task-cap">of ' + t.cap + "</span>" : ""}
          ${t.cap && t.pts >= t.cap
            ? '<span class="task-maxed">Maxed</span>' : ""}</span>
      </div>
      <div class="task-progress">${t.progress}</div>
      <div class="renewal-bar small"><div class="renewal-fill${t.cap && t.pts >= t.cap ? " maxed" : ""}" style="width:${Math.min(100, t.pct)}%"></div></div>
    </div>`).join("");
  const active = tags.filter(t => tagIsActive(t, now()));
  merchantTrailTags = tags || [];
  merchantTrailPayouts = trailPayouts || [];
  merchantTrailPending = trailPending ||
    (profile && profile.trailPending) || {};
  const trailPlan = trailPendingPlan(merchantTrailPending,
    nepalDateStr(now()));
  const pendingEl = $("merchant-trail-pending");
  if (pendingEl) pendingEl.innerHTML =
    "⏳ Pending today: 🪙 " + fmtCredits(trailPlan.pendingToday) +
    "<small>5% trail · paid once after 00:00 Nepal time" +
    (trailPlan.pendingTotal > trailPlan.pendingToday
      ? " · 🪙 " + fmtCredits(trailPlan.pendingTotal -
          trailPlan.pendingToday) + " earlier pending" : "") +
    "</small>";
  merchantTrailCycleStart = Number(cycle.start) || 0;
  const payoutsCycle = merchantTrailPayouts.filter(e =>
    (Number(e.ts) || 0) >= merchantTrailCycleStart).length;
  $("merchant-trail-stats").innerHTML = `
    <div class="trail-stat"><b>🪙 ${fmtCredits(cycle.trailCycle)}</b><span>Trail this cycle</span></div>
    <div class="trail-stat"><b>🪙 ${fmtCredits(profile && profile.trailAllTime)}</b><span>Trail all-time</span></div>
    <div class="trail-stat"><b>${fmtCredits(payoutsCycle)}</b><span>Payouts this cycle</span></div>
    <div class="trail-stat"><b>${active.length}</b><span>Active tags</span></div>`;
  renderTrailTags();
}
async function loadMerchantData() {
  if (merchantBusy) return;
  setMerchantBusy(true);
  // Coins only: merge legacy stock before showing balances.
  await mergeStockIntoCoins(myUid, me).catch(() => {});
  merchantError("");
  try {
    if (isFounder() && !isSeller()) {
      $("merchant-own").classList.add("hidden");
      $("merchant-founder").classList.remove("hidden");
      const [usersSnap, reqSnap, appSnap] = await Promise.all([
        db.ref("users").once("value"),
        db.ref("stockRequests").orderByChild("ts").limitToLast(50)
          .once("value"),
        db.ref("merchantApplications").orderByChild("ts")
          .limitToLast(50).once("value")
      ]);
      const users = usersSnap.exists() ? usersSnap.val() : {};
      const merchants = Object.keys(users)
        .map(uid => ({ uid, ...users[uid] }))
        .filter(u => u.username && isSellerRole(u.role))
        .sort((a, b) => (Number(b.credits) || 0) -
          (Number(a.credits) || 0));
      let pendingApps = 0;
      appSnap.forEach(child => {
        if (isLivePending(child.val())) pendingApps++;
      });
      $("merchant-founder-note").textContent = pendingApps
        ? "⏳ " + pendingApps +
          " role application(s) waiting — approve them in the Owner Panel."
        : "Approve role applications in the Owner Panel.";
      const founderApps = [], founderReqs = [];
      appSnap.forEach(child =>
        founderApps.push({ id: child.key, ...child.val() }));
      reqSnap.forEach(child =>
        founderReqs.push({ id: child.key, ...child.val() }));
      renderRecentDecisions("merchant-recent-decisions",
        founderApps, founderReqs);
      $("merchant-list").innerHTML = merchants.length
        ? merchants.map(u => `
        <div class="admin-room-row">
          ${avatarHTML(u)}
          <span class="card-info">
            <span class="card-name">${esc(u.username)}${roleBadge(u.role)}</span>
            <span class="card-sub">🔄 ${cyclePointsOf(u.cycle)} pts · ${tierForPoints(cyclePointsOf(u.cycle)).icon} ${tierForPoints(cyclePointsOf(u.cycle)).label} · ${u.cycle && u.cycle.start ? cycleDaysLeft(u.cycle.start, now()) + "d left" : "cycle not started"}</span>
          </span>
          <span class="admin-user-balance">${creditsLabel(u.credits)}<span>coins</span></span>
        </div>`).join("")
        : `<p class="empty-note">No merchants yet. Assign Head Mentor, Mentor or Merchant in the Owner Panel.</p>`;
      return;
    }
    $("merchant-founder").classList.add("hidden");
    $("merchant-own").classList.remove("hidden");
    const [meSnap, salesSnap, reqSnap, myApps, downSnap, roleAppSnap,
      tagsSnap, trailSnap] = await Promise.all([
      db.ref("users/" + myUid).once("value"),
      db.ref("sales").orderByChild("merchantUid").equalTo(myUid)
        .once("value"),
      db.ref("stockRequests").orderByChild("merchantUid").equalTo(myUid)
        .once("value"),
      loadMyMerchantApplications().catch(() => []),
      (isMentor() || isHeadMentor())
        ? db.ref("stockRequests").orderByChild("ts").limitToLast(50)
            .once("value")
        : Promise.resolve(null),
      (isMentor() || isHeadMentor())
        ? db.ref("merchantApplications").orderByChild("ts")
            .limitToLast(50).once("value")
        : Promise.resolve(null),
      db.ref("tags").orderByChild("sellerUid").equalTo(myUid)
        .once("value").catch(() => null),
      db.ref("users/" + myUid + "/coinHistory")
        .orderByChild("type").equalTo("trail")
        .once("value").catch(() => null)
    ]);
    const allDownlineReqs = [];
    if (downSnap) downSnap.forEach(child => {
      allDownlineReqs.push({ id: child.key, ...child.val() });
    });
    merchantRoleApplications = [];
    const allRoleApps = [];
    if (roleAppSnap) roleAppSnap.forEach(child => {
      const a = { id: child.key, ...child.val() };
      allRoleApps.push(a);
      if (isLivePending(a) && a.uid !== myUid &&
          canDecideRoleApplication(a))
        merchantRoleApplications.push(a);
    });
    merchantRoleApplications.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    // Recent decisions: ones I decided / was targeted by, plus my
    // own application + legacy coin-request outcomes.
    const myDecisionApps = allRoleApps.filter(a =>
      a.decidedBy === myUid || a.targetUid === myUid);
    const myDecisionReqs = allDownlineReqs.filter(r =>
      r.decidedBy === myUid);
    renderRecentDecisions("merchant-recent-decisions",
      [...myDecisionApps, ...(myApps || [])],
      myDecisionReqs);
    const fresh = meSnap.exists() ? meSnap.val() : {};
    if (me) {
      me.credits = Number(fresh.credits) || 0;
      me.stockMerged = !!fresh.stockMerged;
      me.uplineUid = fresh.uplineUid || "";
      me.uplineName = fresh.uplineName || "";
      me.uplineRole = fresh.uplineRole || "";
      me.cycle = fresh.cycle || me.cycle;
      me.roleSince = fresh.roleSince || me.roleSince;
      me.trailAllTime = Number(fresh.trailAllTime) || 0;
    }
    let myTags = [];
    if (tagsSnap) tagsSnap.forEach(child =>
      myTags.push({ buyerUid: child.key, ...child.val() }));
    const sales = [];
    salesSnap.forEach(child => sales.push({ id: child.key, ...child.val() }));
    sales.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    // Repair any sale whose tag never landed (last 30 days).
    myTags = await backfillMyTags(sales, myTags).catch(() => myTags);
    const trailPayouts = [];
    if (trailSnap) trailSnap.forEach(child =>
      trailPayouts.push({ id: child.key, ...child.val() }));
    renderRenewalPanel(fresh, myTags, trailPayouts, fresh.trailPending);
    renderMerchantPromotion(myApps);
    renderMerchantRoleApplications();
    setMerchantBusy(true); // sync disabled on freshly rendered buttons
    updateMerchantCalcs();
    $("merchant-my-credits").textContent =
      "🪙 " + fmtCredits(fresh.credits);
    $("merchant-total-sold").textContent =
      "🪙 " + fmtCredits(
        sales.reduce((sum, x) => sum + (Number(x.amount) || 0), 0));
    $("merchant-sales-list").innerHTML = sales.length
      ? sales.slice(0, 50).map(x => `
      <div class="admin-record">
        <b>🪙 ${Number(x.amount) || 0}</b> → ${esc(x.buyerName || "user")}
        <div class="card-sub">${x.ts ? fmtDate(x.ts) + " · " + fmtTime(x.ts) : ""}</div>
      </div>`).join("")
      : `<p class="empty-note">No sales yet. Sell coins to users!</p>`;
    const reqs = [];
    reqSnap.forEach(child => reqs.push({ id: child.key, ...child.val() }));
    reqs.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    renderRecentDecisions("merchant-recent-decisions",
      [...myDecisionApps, ...(myApps || [])],
      [...myDecisionReqs, ...reqs]);
  } catch (e) {
    merchantError("Could not load Merchant Panel data. Check your connection.");
  } finally {
    setMerchantBusy(false);
  }
}

/* Seller credit transfer limits (v20g): reserve today/month
   Nepal usage in users/{uid}/sellerTransferUsage before a sale
   or seller transfer; roll back if the coin move fails. Limits
   0 = off, so default behaviour is unchanged. */
async function reserveSellerTransfer(amount) {
  if (!me || !SELLER_LIMIT_ROLES[me.role]) return { ok: true };
  const baseLimits = effectiveSellerLimits(me.role,
    me.sellerTransferLimits, coinControl);
  const vipMult = vipTransferMultiplier(me);
  const limits = { ...baseLimits,
    perTransferMax: baseLimits.perTransferMax * vipMult,
    dailyMax: baseLimits.dailyMax * vipMult,
    monthlyMax: baseLimits.monthlyMax * vipMult };
  if (!Object.values(limits).some(v => Number(v) > 0))
    return { ok: true, limits };
  const today = nepalDateStr(now());
  const month = today.slice(0, 7);
  const ref = db.ref("users/" + myUid + "/sellerTransferUsage");
  const existing = await ref.once("value").catch(() => null);
  if (!existing || !existing.exists()) {
    let daily = 0, monthly = 0;
    Object.values(me.coinHistory || {}).forEach(e => {
      if (!e || !["merchant_sale", "transfer_out"].includes(e.type) ||
          (Number(e.amount) || 0) >= 0 || !e.ts) return;
      const date = nepalDateStr(e.ts);
      if (date === today) daily += Math.abs(Number(e.amount) || 0);
      if (date.slice(0, 7) === month)
        monthly += Math.abs(Number(e.amount) || 0);
    });
    await ref.set({ daily: { date: today, total: daily },
      monthly: { month, total: monthly } }).catch(() => {});
  }
  let check = null;
  const result = await ref.transaction(cur => {
    const usage = cur && typeof cur === "object" ? cur : {};
    const usedDaily = usage.daily && usage.daily.date === today
      ? Number(usage.daily.total) || 0 : 0;
    const usedMonthly = usage.monthly && usage.monthly.month === month
      ? Number(usage.monthly.total) || 0 : 0;
    check = sellerLimitCheck(amount, usedDaily, usedMonthly, limits);
    if (!check.ok) return undefined;
    return { daily: { date: today, total: usedDaily + amount },
      monthly: { month, total: usedMonthly + amount },
      updatedAt: now() };
  });
  if (!result.committed)
    return { ok: false, limits, check,
      error: sellerLimitMessage(check) };
  return { ok: true, limits, check, ref, amount,
    rollback: async () => {
      await ref.transaction(cur => {
        if (!cur || typeof cur !== "object") return cur;
        const next = { ...cur };
        if (next.daily && next.daily.date === today)
          next.daily = { date: today, total: Math.max(0,
            (Number(next.daily.total) || 0) - amount) };
        if (next.monthly && next.monthly.month === month)
          next.monthly = { month, total: Math.max(0,
            (Number(next.monthly.total) || 0) - amount) };
        return next;
      }).catch(() => {});
    } };
}
async function merchantSell() {
  if (!isSeller() || merchantBusy || !ensureNotBanned()) return;
  const buyerName = $("merchant-buyer-input").value.trim().toLowerCase();
  const amount = Math.floor(Number($("merchant-sell-amount").value));
  if (!buyerName) return merchantError("Enter the buyer's username.");
  const sellCap = 100000 * vipTransferMultiplier(me);
  if (!Number.isFinite(amount) || amount < 1 || amount > sellCap)
    return merchantError("Enter an amount between 1 and " +
      fmtCredits(sellCap) + " coins" +
      (vipMultNote(me) ? " (VIP 2×)" : "") + ".");
  if (buyerName === (me.username || "").toLowerCase())
    return merchantError("You cannot sell coins to yourself.");
  merchantError("");
  setMerchantBusy(true);
  try {
    const nameSnap = await db.ref("usernames/" + buyerName).once("value");
    if (!nameSnap.exists() || !nameSnap.val().uid)
      return merchantError("User \"" + buyerName + "\" not found.");
    const buyerUid = nameSnap.val().uid;
    const buyerSnap = await db.ref("users/" + buyerUid).once("value");
    if (!buyerSnap.exists()) return merchantError("Buyer profile not found.");
    const buyer = { uid: buyerUid, ...buyerSnap.val() };
    if (buyer.banned) return merchantError("That user is banned.");
    const block = sellBlockReason(me.role, me.uplineUid, buyer);
    if (block) return merchantError(block);
    if (!window.confirm("Sell 🪙 " + amount + " coins to " +
        buyer.username + " from your coin balance?")) return;
    if (!(await requireMpin("sell 🪙 " + fmtCredits(amount) +
        " coins to " + buyer.username))) return;
    sellerReserve = await reserveSellerTransfer(amount);
    if (!sellerReserve.ok) return merchantError(sellerReserve.error);
    // Coins only: merge legacy stock, deduct seller credits
    // first (abort if not enough), then credit buyer.
    await mergeStockIntoCoins(myUid, me).catch(() => {});
    const deducted = await adjustUserCredits(myUid, -amount, true);
    if (!deducted.committed) {
      if (sellerReserve && sellerReserve.rollback)
        await sellerReserve.rollback();
      return merchantError("Not enough coins. You have 🪙 " +
        fmtCredits(deducted.after) + " coins.");
    }
    const coinsAfter = deducted.after;
    let buyerAfter;
    try {
      const creditResult = await db.ref("users/" + buyerUid + "/credits")
        .transaction(cur => (Number(cur) || 0) + amount);
      buyerAfter = Number(creditResult.snapshot.val()) || 0;
    } catch (e) {
      await adjustUserCredits(myUid, amount, false).catch(() => {});
      throw e;
    }
    if (me) { me.credits = coinsAfter; renderMe(); }
    await db.ref("sales").push({
      merchantUid: myUid, merchantName: me.username,
      sellerUid: myUid, sellerName: me.username, sellerRole: me.role || "",
      buyerUid, buyerName: buyer.username, amount, ts: now()
    });
    recordCoinHistory(myUid, -amount, "merchant_sale",
      "🏪 Sold coins to " + buyer.username,
      { balanceAfter: coinsAfter });
    recordCoinHistory(buyerUid, amount, "merchant_buy",
      "🏪 Bought coins from merchant " + me.username,
      { balanceAfter: buyerAfter });
    const tagged = await tagBuyerUnderSeller(buyerUid,
      buyer.username, myUid, me.username, buyer.role || "",
      me.role || "");
    if (!tagged)
      toast("⚠️ Sale done, but tagging " + buyer.username +
        " failed — it will repair when you reopen the panel.");
    notifyUser(buyerUid, "🏪", "Coins received",
      "Merchant " + me.username + " sold you 🪙 " + amount + " coins",
      "merchant_buy");
    // PM notification to buyer (best effort).
    try {
      const text = "🏪 I sold you 🪙 " + amount +
        " coins. Thank you for buying from merchant " + me.username + "!";
      await db.ref("pm/" + pmKey(myUid, buyerUid) + "/messages").push({
        uid: myUid, username: me.username, avatar: me.avatar,
        color: me.color, role: me.role || "", emailVerified: !!me.emailVerified, text, ts: now()
      });
      await db.ref("pmThreads/" + myUid + "/" + buyerUid).set({
        username: buyer.username, avatar: buyer.avatar || "😀",
        color: buyer.color || "#2a3460", role: buyer.role || "",
        last: "You: " + text, ts: now()
      });
      await db.ref("pmThreads/" + buyerUid + "/" + myUid).set({
        username: me.username, avatar: me.avatar, color: me.color,
        role: me.role || "", emailVerified: !!me.emailVerified, last: text, ts: now()
      });
    } catch (e) { /* sale itself already succeeded */ }
    $("merchant-buyer-input").value = "";
    toast("🏪 Sold 🪙 " + amount + " to " + buyer.username +
      " — coins left 🪙 " + fmtCredits(coinsAfter));
    merchantBusy = false;
    await loadMerchantData();
  } catch (e) {
    if (sellerReserve && sellerReserve.rollback)
      await sellerReserve.rollback();
    merchantError("Sale failed. Please try again.");
  } finally {
    setMerchantBusy(false);
  }
}
/* ---------------- 🏪 Merchant Network + Coin Orders (v20j) ----
   Seller directory (HMT/Mentor/Merchant) + escrow coin orders.
   Buyer creates order -> seller accepts (coins reserved in
   escrow from seller balance, seller limits reserved) -> buyer
   pays OUTSIDE the app and marks paid -> seller confirms with
   MPIN and escrow coins move to buyer (tag + trail chain as a
   normal sale). Cancel/timeout/dispute-refund returns escrow
   to the seller; dispute-release pays the buyer. Owner/Staff
   resolve disputes. Coin amounts only — no cash prices here. */
let sellersCache = [];
let coinOrdersCache = [];
let selectedSellerUid = "";
let orderAmountPrefill = 0;
let sellersFilter = { q: "", role: "all", onlineOnly: false,
  favOnly: false };
let coinOrderBusy = false;

function openSellers(sellerUid, returnView) {
  if (sellerUid) selectedSellerUid = sellerUid;
  if (returnView) sellersReturnView = returnView;
  showView("sellers");
  window.scrollTo(0, 0);
}
function closeSellers() {
  const back = VIEWS.includes(sellersReturnView) &&
      sellersReturnView !== "sellers" ? sellersReturnView : "menu";
  if (back === "buy-coins") openBuyCoins(true);
  else if (back === "user-profile" && modalUser) showView("user-profile");
  else showView(back);
}
const coinOrderStatusLabel = (o) => ({
  requested: "⏳ Waiting seller", accepted: "🛡️ Escrow reserved · pay seller",
  paid: "💸 Buyer marked paid", settling: "⏳ Processing…",
  completed: "✅ Completed", rejected: "❌ Rejected",
  cancelled: "↩️ Cancelled", expired: "⌛ Expired",
  disputed: "⚠️ Disputed", resolved_release: "✅ Released by Staff",
  resolved_refund: "↩️ Refunded by Staff" })[o.status] || o.status;
async function loadCoinOrders() {
  const snap = await db.ref("coinOrders").orderByChild("createdAt")
    .limitToLast(300).once("value");
  const items = [];
  if (snap.exists()) snap.forEach(c =>
    items.push({ id: c.key, ...(c.val() || {}) }));
  coinOrdersCache = items.sort((a, b) =>
    (b.createdAt || 0) - (a.createdAt || 0));
  // Timeout sweep: requested orders expire for anyone; accepted
  // (escrow) orders expire via a party or Owner/Staff client.
  for (const o of coinOrdersCache) {
    const check = coinOrderTransition(o, "expire", myUid,
      me && me.role, now());
    if (!check.ok) continue;
    if (o.status === "accepted" && o.buyerUid !== myUid &&
        o.sellerUid !== myUid && !canResolveReports()) continue;
    await settleCoinOrder(o.id, "expire").catch(() => {});
  }
  return coinOrdersCache;
}
async function loadSellersData() {
  const [usersSnap] = await Promise.all([
    db.ref("users").limitToLast(500).once("value"),
    loadCoinOrders().catch(() => [])
  ]);
  const users = [];
  if (usersSnap.exists()) usersSnap.forEach(c =>
    users.push({ uid: c.key, ...(c.val() || {}) }));
  sellersCache = users.filter(u => u.username && isSellerRole(u.role) &&
    !u.banned);
  return sellersCache;
}
function sellerSalesCount(u) {
  const stats = sellerRatingOf(u);
  if (stats.salesCount) return stats.salesCount;
  return coinOrdersCache.filter(o => o.sellerUid === u.uid &&
    ["completed", "resolved_release"].includes(o.status)).length;
}
function sellerAvailability(u) {
  const profile = normalizeSellerProfile(u.sellerProfile);
  if (!profile.openForOrders) return { label: "🔴 Closed", open: false };
  if ((Number(u.credits) || 0) < 10000)
    return { label: "🟡 Low coins", open: true };
  return { label: "🟢 Available", open: true };
}
function sellerCardHTML(u) {
  const profile = normalizeSellerProfile(u.sellerProfile);
  const rating = sellerRatingOf(u);
  const avail = sellerAvailability(u);
  const fav = !!(me && me.favSellers && me.favSellers[u.uid]);
  const selected = selectedSellerUid === u.uid;
  return `<article class="seller-card${selected ? " selected" : ""}">
    <div class="seller-card-head">${avatarHTML(u)}
      <span class="card-info">
        <span class="card-name">${esc(u.username)}${roleBadge(u.role)}${verifiedBadge(u)}${sellerTrusted(u) ? ' <span class="seller-trusted">🛡️ Trusted</span>' : ""}</span>
        <span class="card-sub">${roleName(u.role)} · ${esc(u.country || "—")} · ${presenceLabel(u)}</span>
        <span class="card-sub">${rating.count ? "⭐ " + rating.avg.toFixed(1) + " (" + rating.count + ")" : "⭐ No ratings yet"} · 🧾 ${fmtCredits(sellerSalesCount(u))} sales · ${avail.label}</span>
      </span>
      <button type="button" class="seller-fav-btn${fav ? " fav" : ""}" data-fav-seller="${esc(u.uid)}" aria-label="Favourite seller">${fav ? "⭐" : "☆"}</button>
    </div>
    <p class="seller-methods">${profile.paymentMethods.length
      ? profile.paymentMethods.map(m =>
          `<span class="seller-method-chip">${esc(m)}</span>`).join("")
      : `<span class="seller-method-chip">💬 Ask seller in PM</span>`}</p>
    ${profile.promoText || profile.promoBonusPercent ? `<p class="seller-promo">🎁 ${esc(profile.promoText || "Promo")}${profile.promoBonusPercent ? " · +" + profile.promoBonusPercent + "% bonus coins" : ""}</p>` : ""}
    <div class="seller-card-actions">
      <button type="button" class="btn-primary" data-order-seller="${esc(u.uid)}" ${!avail.open || u.uid === myUid ? "disabled" : ""}>${u.uid === myUid ? "Your shop" : "🛒 Order coins"}</button>
      <button type="button" class="btn-soft" data-seller-pm="${esc(u.uid)}" ${u.uid === myUid ? "disabled" : ""}>💬 PM</button>
      <button type="button" class="btn-soft" data-seller-profile="${esc(u.uid)}">👤 Profile</button>
    </div>
  </article>`;
}
function coinOrderActionsHTML(o) {
  const btns = [];
  const dis = coinOrderBusy ? "disabled" : "";
  const act = (action, label, cls) =>
    `<button type="button" class="${cls || "btn-soft"}" data-order-action="${action}:${esc(o.id)}" ${dis}>${label}</button>`;
  const check = a => coinOrderTransition(o, a, myUid, me && me.role,
    now()).ok;
  if (check("accept")) btns.push(act("accept", "✅ Accept + reserve escrow", "btn-primary"));
  if (check("reject")) btns.push(act("reject", "❌ Reject"));
  if (check("paid")) btns.push(act("paid", "💸 I paid outside app", "btn-primary"));
  if (check("confirm")) btns.push(act("confirm", "🔐 Confirm + release coins", "btn-primary"));
  if (check("cancel")) btns.push(act("cancel", "↩️ Cancel order"));
  if (check("dispute")) btns.push(act("dispute", "⚠️ Dispute"));
  if (canResolveReports() && o.status === "disputed") {
    btns.push(act("resolve_release", "✅ Release to buyer", "btn-primary"));
    btns.push(act("resolve_refund", "↩️ Refund seller"));
  }
  let extra = "";
  if (o.status === "disputed" && canResolveReports())
    extra = `<input class="field order-note-input" data-order-note="${esc(o.id)}" maxlength="160" placeholder="Resolution note (shown to both)">`;
  if (check("rate"))
    extra += `<div class="order-rate-row"><span>Rate seller:</span>${[1, 2, 3, 4, 5].map(n =>
      `<button type="button" class="order-star-btn" data-order-rate="${esc(o.id)}:${n}" ${dis} aria-label="${n} stars">⭐${n}</button>`).join("")}</div>`;
  if (o.rating) extra += `<p class="card-sub">⭐ Buyer rated ${Number(o.rating.stars) || 0}/5</p>`;
  return (btns.length ? `<div class="order-actions">${btns.join("")}</div>` : "") + extra;
}
function coinOrderCardHTML(o) {
  const mine = o.buyerUid === myUid ? "Buying from " + esc(o.sellerName)
    : o.sellerUid === myUid ? "Selling to " + esc(o.buyerName)
    : esc(o.buyerName) + " → " + esc(o.sellerName);
  return `<article class="coin-order-card status-${esc(o.status)}">
    <div class="coin-order-head"><b>🧾 ${mine}</b>
      <span class="coin-order-status">${coinOrderStatusLabel(o)}</span></div>
    <p class="card-sub">🪙 <b>${fmtCredits(o.amount)}</b> coins${o.bonusCoins ? " + 🎁 " + fmtCredits(o.bonusCoins) + " bonus = <b>" + fmtCredits(o.totalCoins) + "</b>" : ""} · ${esc(o.paymentMethod || "Pay outside app")} · ${fmtDate(o.createdAt)} ${fmtTime(o.createdAt)}</p>
    ${o.note ? `<p class="card-sub">📝 ${esc(o.note)}</p>` : ""}
    ${["accepted", "paid", "disputed"].includes(o.status) ? `<p class="order-escrow-note">🛡️ 🪙 ${fmtCredits(o.totalCoins)} reserved in escrow — coins move only on confirm / Staff release.</p>` : ""}
    ${o.dispute ? `<p class="card-sub">⚠️ Dispute by ${esc(o.dispute.byName || "")}: ${esc(o.dispute.reason || "")}</p>` : ""}
    ${o.resolutionNote ? `<p class="card-sub">🛡️ Staff note: ${esc(o.resolutionNote)}</p>` : ""}
    ${coinOrderActionsHTML(o)}
  </article>`;
}
function bindCoinOrderButtons(root) {
  if (!root) return;
  root.querySelectorAll("[data-order-action]").forEach(btn =>
    btn.addEventListener("click", () => {
      const [action, id] = btn.dataset.orderAction.split(":");
      const noteEl = root.querySelector(`[data-order-note="${id}"]`);
      transitionCoinOrder(id, action, btn,
        noteEl ? noteEl.value.trim() : "");
    }));
  root.querySelectorAll("[data-order-rate]").forEach(btn =>
    btn.addEventListener("click", () => {
      const [id, stars] = btn.dataset.orderRate.split(":");
      rateCoinOrder(id, Number(stars));
    }));
}
async function renderSellers() {
  const body = $("sellers-body");
  if (!body || !me) return;
  if (!body.dataset.loaded)
    body.innerHTML = `<p class="empty-note">Loading sellers… 🏪</p>`;
  try {
    await loadSellersData();
  } catch (e) {
    body.innerHTML = `<p class="empty-note">Could not load sellers. Try again.</p>`;
    return;
  }
  body.dataset.loaded = "1";
  const favs = (me && me.favSellers) || {};
  const q = sellersFilter.q.toLowerCase();
  let sellers = sellersCache.filter(u =>
    (sellersFilter.role === "all" || u.role === sellersFilter.role) &&
    (!sellersFilter.onlineOnly || presenceOf(u) !== "offline") &&
    (!sellersFilter.favOnly || favs[u.uid]) &&
    (!q || u.username.toLowerCase().includes(q) ||
      String(u.country || "").toLowerCase().includes(q)));
  sellers = sellerDirectorySort(sellers, favs);
  const selected = sellersCache.find(u => u.uid === selectedSellerUid);
  const myOrders = coinOrdersCache.filter(o =>
    o.buyerUid === myUid || o.sellerUid === myUid).slice(0, 20);
  const lastDone = coinOrdersCache.find(o => o.buyerUid === myUid &&
    ["completed", "resolved_release"].includes(o.status));
  const disputes = canResolveReports()
    ? coinOrdersCache.filter(o => o.status === "disputed") : [];
  const selProfile = selected
    ? normalizeSellerProfile(selected.sellerProfile) : null;
  body.innerHTML = `
    <div class="sellers-hero">
      <div class="vip-flags" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="sellers-hero-icon">🏪🛡️</div>
      <h2>Buy Coins from Sellers</h2>
      <p>Order → seller reserves coins in escrow → pay outside app → seller confirms, coins release.</p>
      <div class="vip-balance">🪙 ${fmtCredits(me.credits || 0)} coins</div>
    </div>
    ${lastDone ? `<div class="seller-repeat-card"><span>🔁 Repeat buy: 🪙 ${fmtCredits(lastDone.amount)} from <b>${esc(lastDone.sellerName)}</b></span>
      <button type="button" class="btn-primary" id="seller-repeat-btn">Order again</button></div>` : ""}
    <input id="seller-search" class="field" type="search" placeholder="🔍 Search seller or country" value="${esc(sellersFilter.q)}">
    <div class="seller-filter-row">
      ${[["all", "All"], ["head_mentor", "🎓 HMT"], ["mentor", "🧭 Mentor"], ["merchant", "🏪 Merchant"]].map(([v, l]) =>
        `<button type="button" class="store-filter-chip${sellersFilter.role === v ? " active" : ""}" data-seller-role="${v}">${l}</button>`).join("")}
      <button type="button" class="store-filter-chip${sellersFilter.onlineOnly ? " active" : ""}" id="seller-online-toggle">🟢 Online</button>
      <button type="button" class="store-filter-chip${sellersFilter.favOnly ? " active" : ""}" id="seller-fav-toggle">⭐ Favourites</button>
    </div>
    ${selected && selected.uid !== myUid ? `<div class="hc-create-box seller-order-box" id="seller-order-box">
      <h3>🛒 Order from ${esc(selected.username)} ${roleBadge(selected.role)}</h3>
      <p class="auth-sub">Pay the seller outside HeyChum (${selProfile.paymentMethods.length ? esc(selProfile.paymentMethods.join(" / ")) : "ask in PM"}). Coins are escrow-reserved when the seller accepts.</p>
      <div class="seller-amount-chips">${[10000, 50000, 100000, 500000].map(a =>
        `<button type="button" data-order-amount-chip="${a}">🪙 ${fmtCredits(a)}</button>`).join("")}</div>
      <label class="field-label" for="order-amount">Coin amount</label>
      <input id="order-amount" class="field" type="number" min="100" max="1000000" step="1" inputmode="numeric" value="${orderAmountPrefill || 50000}">
      <p class="card-sub" id="order-bonus-note"></p>
      <label class="field-label" for="order-payment">Payment method</label>
      <select id="order-payment" class="field">${(selProfile.paymentMethods.length ? selProfile.paymentMethods : ["Ask seller in PM"]).map(m =>
        `<option>${esc(m)}</option>`).join("")}</select>
      <label class="field-label" for="order-note">Note (optional)</label>
      <input id="order-note" class="field" maxlength="120" placeholder="e.g. I will pay by eSewa today">
      <p id="order-error" class="form-error hidden"></p>
      <button type="button" id="order-create-btn" class="btn-primary" ${coinOrderBusy ? "disabled" : ""}>🧾 Create coin order</button>
    </div>` : ""}
    <h3 class="section-title">🏪 Sellers (${sellers.length})</h3>
    <div class="seller-list">${sellers.length
      ? sellers.map(sellerCardHTML).join("")
      : `<p class="empty-note">No sellers found. Try another search.</p>`}</div>
    ${disputes.length ? `<h3 class="section-title">⚠️ Disputes to solve (${disputes.length})</h3>
      <div class="coin-order-list">${disputes.map(coinOrderCardHTML).join("")}</div>` : ""}
    <h3 class="section-title">🧾 My coin orders</h3>
    <div class="coin-order-list">${myOrders.length
      ? myOrders.map(coinOrderCardHTML).join("")
      : `<p class="empty-note">No orders yet. Pick a seller above 🛒</p>`}</div>`;
  const search = $("seller-search");
  search.addEventListener("input", () => {
    sellersFilter.q = search.value;
    clearTimeout(search._t);
    search._t = setTimeout(() => {
      renderSellers().then(() => {
        const el = $("seller-search");
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      });
    }, 350);
  });
  body.querySelectorAll("[data-seller-role]").forEach(btn =>
    btn.addEventListener("click", () => {
      sellersFilter.role = btn.dataset.sellerRole; renderSellers();
    }));
  $("seller-online-toggle").addEventListener("click", () => {
    sellersFilter.onlineOnly = !sellersFilter.onlineOnly; renderSellers();
  });
  $("seller-fav-toggle").addEventListener("click", () => {
    sellersFilter.favOnly = !sellersFilter.favOnly; renderSellers();
  });
  body.querySelectorAll("[data-fav-seller]").forEach(btn =>
    btn.addEventListener("click", () =>
      toggleFavSeller(btn.dataset.favSeller)));
  body.querySelectorAll("[data-order-seller]").forEach(btn =>
    btn.addEventListener("click", () => {
      selectedSellerUid = btn.dataset.orderSeller;
      orderAmountPrefill = 0;
      renderSellers().then(() => {
        const box = $("seller-order-box");
        if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }));
  body.querySelectorAll("[data-seller-pm]").forEach(btn =>
    btn.addEventListener("click", () => openPM(btn.dataset.sellerPm)));
  body.querySelectorAll("[data-seller-profile]").forEach(btn =>
    btn.addEventListener("click", () =>
      openUserModal(btn.dataset.sellerProfile,
        { view: "sellers", roomId: null, pmUid: null })));
  const repeat = $("seller-repeat-btn");
  if (repeat && lastDone) repeat.addEventListener("click", () => {
    selectedSellerUid = lastDone.sellerUid;
    orderAmountPrefill = Number(lastDone.amount) || 0;
    renderSellers().then(() => {
      const box = $("seller-order-box");
      if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  const amountEl = $("order-amount");
  if (amountEl && selected) {
    const updateBonus = () => {
      const plan = coinOrderPlan(amountEl.value, selected.sellerProfile);
      $("order-bonus-note").textContent = plan.ok
        ? (plan.bonusCoins
            ? "🎁 Bonus +" + fmtCredits(plan.bonusCoins) +
              " = you receive 🪙 " + fmtCredits(plan.totalCoins)
            : "You receive 🪙 " + fmtCredits(plan.totalCoins))
        : "Amount must be 🪙 100 – 1,000,000.";
    };
    amountEl.addEventListener("input", updateBonus); updateBonus();
    body.querySelectorAll("[data-order-amount-chip]").forEach(chip =>
      chip.addEventListener("click", () => {
        amountEl.value = chip.dataset.orderAmountChip; updateBonus();
      }));
    $("order-create-btn").addEventListener("click", createCoinOrder);
  }
  bindCoinOrderButtons(body);
}
async function toggleFavSeller(uid) {
  if (!uid || uid === myUid) return;
  const favs = { ...((me && me.favSellers) || {}) };
  const on = !favs[uid];
  if (on) favs[uid] = true; else delete favs[uid];
  if (me) me.favSellers = favs;
  try {
    await db.ref("users/" + myUid + "/favSellers/" + uid)
      .set(on ? true : null);
    toast(on ? "⭐ Seller added to favourites" : "☆ Removed from favourites");
  } catch (e) { toast("Could not save favourite."); }
  if (currentViewName === "sellers") renderSellers();
}
async function pmOrderUser(uid, text) {
  if (!uid || uid === myUid) return;
  try {
    const snap = await db.ref("users/" + uid).once("value");
    const u = snap.exists() ? snap.val() : {};
    await db.ref("pm/" + pmKey(myUid, uid) + "/messages").push({
      uid: myUid, username: me.username, avatar: me.avatar,
      color: me.color, role: me.role || "",
      emailVerified: !!me.emailVerified, text, ts: now() });
    await db.ref("pmThreads/" + myUid + "/" + uid).set({
      username: u.username || "", avatar: u.avatar || "😀",
      color: u.color || "#2a3460", role: u.role || "",
      last: "You: " + text, ts: now() });
    await db.ref("pmThreads/" + uid + "/" + myUid).set({
      username: me.username, avatar: me.avatar, color: me.color,
      role: me.role || "", emailVerified: !!me.emailVerified,
      last: text, ts: now() });
  } catch (e) { /* notification still sent */ }
}
async function notifyOrderParties(order, icon, title, body) {
  const text = icon + " " + title + " — " + body;
  [order.buyerUid, order.sellerUid].forEach(uid =>
    notifyEither(uid, icon, title, body, "coin_order"));
  if (order.buyerUid !== myUid) await pmOrderUser(order.buyerUid, text);
  if (order.sellerUid !== myUid) await pmOrderUser(order.sellerUid, text);
}
async function createCoinOrder() {
  if (!me || coinOrderBusy || !ensureNotBanned()) return;
  const err = $("order-error");
  const fail = msg => { if (err) {
    err.textContent = msg; err.classList.remove("hidden"); } toast(msg); };
  const seller = sellersCache.find(u => u.uid === selectedSellerUid);
  if (!seller) return fail("Pick a seller first.");
  if (seller.uid === myUid) return fail("You cannot order from yourself.");
  const plan = coinOrderPlan($("order-amount").value, seller.sellerProfile);
  if (!plan.ok) return fail("Amount must be 🪙 100 – 1,000,000 coins.");
  if (!plan.profile.openForOrders)
    return fail("This seller is closed for orders right now.");
  const block = sellBlockReason(seller.role, seller.uplineUid,
    { uid: myUid, role: me.role || "" });
  if (block) return fail(block);
  const active = coinOrdersCache.filter(o =>
    o.buyerUid === myUid && o.sellerUid === seller.uid &&
    ["requested", "accepted", "paid", "disputed"].includes(o.status));
  if (active.length >= 3)
    return fail("You already have 3 active orders with this seller.");
  coinOrderBusy = true;
  try {
    const ref = db.ref("coinOrders").push();
    const order = { buyerUid: myUid, buyerName: me.username,
      buyerRole: me.role || "", sellerUid: seller.uid,
      sellerName: seller.username, sellerRole: seller.role,
      amount: plan.amount, bonusCoins: plan.bonusCoins,
      totalCoins: plan.totalCoins,
      promoBonusPercent: plan.profile.promoBonusPercent,
      paymentMethod: $("order-payment").value,
      note: $("order-note").value.trim().slice(0, 120),
      status: "requested", createdAt: now(),
      expiresAt: now() + COIN_ORDER_TIMEOUT_MS };
    await ref.set(order);
    toast("🧾 Order sent to " + seller.username +
      " — seller will accept and reserve escrow.");
    await notifyOrderParties({ ...order, id: ref.key }, "🧾",
      "New coin order",
      me.username + " ordered 🪙 " + fmtCredits(plan.totalCoins) +
      " coins from " + seller.username + ".");
    selectedSellerUid = "";
    orderAmountPrefill = 0;
  } catch (e) {
    fail("Could not create order. Check connection.");
  } finally {
    coinOrderBusy = false;
    if (currentViewName === "sellers") renderSellers();
  }
}
/* Escrow primitives. Guard map escrowOrders/{orderId} makes
   reserve/release/refund idempotent across retries/clients. */
async function escrowReserve(order) {
  let balanceAfter = null;
  const result = await db.ref("users/" + order.sellerUid)
    .transaction(cur => {
      if (!cur || typeof cur !== "object") return cur;
      const guards = cur.escrowOrders || {};
      if (guards[order.id]) {
        balanceAfter = Number(cur.credits) || 0; return cur;
      }
      const credits = Number(cur.credits) || 0;
      if (credits < order.totalCoins) return undefined;
      balanceAfter = credits - order.totalCoins;
      return { ...cur, credits: balanceAfter,
        escrowCoins: (Number(cur.escrowCoins) || 0) + order.totalCoins,
        escrowOrders: { ...guards, [order.id]: order.totalCoins } };
    });
  return { ok: result.committed, balanceAfter };
}
async function escrowTake(order) {
  // Remove escrow guard; returns true only for the client that
  // actually took it (prevents double release/refund).
  let took = false;
  await db.ref("users/" + order.sellerUid).transaction(cur => {
    if (!cur || typeof cur !== "object") return cur;
    const guards = { ...(cur.escrowOrders || {}) };
    if (!guards[order.id]) { took = false; return cur; }
    delete guards[order.id];
    took = true;
    return { ...cur, escrowOrders: guards,
      escrowCoins: Math.max(0,
        (Number(cur.escrowCoins) || 0) - order.totalCoins) };
  });
  return took;
}
async function escrowRefundToSeller(order) {
  const took = await escrowTake(order);
  if (!took) return false;
  const result = await adjustUserCredits(order.sellerUid,
    order.totalCoins, false);
  recordCoinHistory(order.sellerUid, order.totalCoins, "refund",
    "↩️ Escrow refunded (coin order with " + order.buyerName + ")",
    { balanceAfter: result.after });
  if (order.sellerUid === myUid && me) {
    me.credits = result.after; renderMe();
  }
  await rollbackOrderSellerLimits(order);
  return true;
}
async function rollbackOrderSellerLimits(order) {
  if (!order.limitDate) return;
  const ref = db.ref("users/" + order.sellerUid + "/sellerTransferUsage");
  await ref.transaction(cur => {
    if (!cur || typeof cur !== "object") return cur;
    const next = { ...cur };
    if (next.daily && next.daily.date === order.limitDate)
      next.daily = { date: order.limitDate, total: Math.max(0,
        (Number(next.daily.total) || 0) - order.totalCoins) };
    if (next.monthly && next.monthly.month === order.limitMonth)
      next.monthly = { month: order.limitMonth, total: Math.max(0,
        (Number(next.monthly.total) || 0) - order.totalCoins) };
    return next;
  }).catch(() => {});
}
async function escrowReleaseToBuyer(order, resolverName) {
  const took = await escrowTake(order);
  if (!took) return false;
  let buyerAfter;
  try {
    const credit = await db.ref("users/" + order.buyerUid + "/credits")
      .transaction(cur => (Number(cur) || 0) + order.totalCoins);
    buyerAfter = Number(credit.snapshot.val()) || 0;
  } catch (e) {
    // Put escrow back so the order can be retried.
    await db.ref("users/" + order.sellerUid).transaction(cur => {
      if (!cur || typeof cur !== "object") return cur;
      return { ...cur,
        escrowCoins: (Number(cur.escrowCoins) || 0) + order.totalCoins,
        escrowOrders: { ...(cur.escrowOrders || {}),
          [order.id]: order.totalCoins } };
    }).catch(() => {});
    throw e;
  }
  await db.ref("sales").push({
    merchantUid: order.sellerUid, merchantName: order.sellerName,
    sellerUid: order.sellerUid, sellerName: order.sellerName,
    sellerRole: order.sellerRole || "", buyerUid: order.buyerUid,
    buyerName: order.buyerName, amount: order.totalCoins,
    orderId: order.id, ts: now() }).catch(() => {});
  recordCoinHistory(order.sellerUid, -order.totalCoins, "merchant_sale",
    "🏪 Sold coins to " + order.buyerName + " (escrow order)");
  recordCoinHistory(order.buyerUid, order.totalCoins, "merchant_buy",
    "🏪 Bought coins from merchant " + order.sellerName +
    " (escrow order)", { balanceAfter: buyerAfter });
  await tagBuyerUnderSeller(order.buyerUid, order.buyerName,
    order.sellerUid, order.sellerName, order.buyerRole || "",
    order.sellerRole || "");
  // Seller stats (sales count / coins sold) for directory.
  await db.ref("users/" + order.sellerUid + "/sellerStats")
    .transaction(cur => {
      const s = cur && typeof cur === "object" ? cur : {};
      return { ...s,
        salesCount: (Number(s.salesCount) || 0) + 1,
        coinsSold: (Number(s.coinsSold) || 0) + order.totalCoins };
    }).catch(() => {});
  if (order.buyerUid === myUid && me) {
    me.credits = buyerAfter; renderMe();
  }
  return true;
}
async function claimCoinOrder(orderId, fromStatuses, settleAction) {
  let claimed = null;
  const result = await db.ref("coinOrders/" + orderId)
    .transaction(cur => {
      if (!cur || typeof cur !== "object") return cur;
      const staleSettling = cur.status === "settling" &&
        cur.settleFrom && fromStatuses.includes(cur.settleFrom) &&
        (Number(cur.settlingAt) || 0) < now() - 120000;
      if (!fromStatuses.includes(cur.status) && !staleSettling)
        return undefined;
      claimed = { id: orderId, ...cur,
        settleFrom: staleSettling ? cur.settleFrom : cur.status };
      return { ...cur, status: "settling",
        settleFrom: claimed.settleFrom, settleAction,
        settlingAt: now(), settlingBy: myUid };
    });
  return result.committed ? claimed : null;
}
async function settleCoinOrder(orderId, action, note) {
  // Timeout path used by sweep + transitionCoinOrder.
  const snap = await db.ref("coinOrders/" + orderId).once("value");
  if (!snap.exists()) return false;
  const order = { id: orderId, ...snap.val() };
  const check = coinOrderTransition(order, action, myUid,
    me && me.role, now());
  if (!check.ok) return false;
  const claimed = await claimCoinOrder(orderId, [order.status], action);
  if (!claimed) return false;
  try {
    if (check.escrow === "refund") await escrowRefundToSeller(claimed);
    if (check.escrow === "release")
      await escrowReleaseToBuyer(claimed, me.username);
    const patch = { status: check.status, settleFrom: null,
      settleAction: null, settlingAt: null };
    if (check.status === "completed") patch.completedAt = now();
    if (["resolved_release", "resolved_refund"].includes(check.status)) {
      patch.resolvedAt = now(); patch.resolvedBy = myUid;
      patch.resolvedByName = me.username;
      patch.resolutionNote = String(note || "").slice(0, 160);
      if (check.status === "resolved_release")
        patch.completedAt = now();
    }
    await db.ref("coinOrders/" + orderId).update(patch);
    return { ...claimed, ...patch };
  } catch (e) {
    await db.ref("coinOrders/" + orderId).update({
      status: claimed.settleFrom, settleFrom: null,
      settleAction: null, settlingAt: null }).catch(() => {});
    throw e;
  }
}
async function transitionCoinOrder(orderId, action, btn, note) {
  if (!me || coinOrderBusy || !ensureNotBanned()) return;
  const cached = coinOrdersCache.find(o => o.id === orderId);
  if (action === "confirm" && cached &&
      !(await requireMpin("release 🪙 " +
        fmtCredits(cached.totalCoins) + " escrow coins to " +
        cached.buyerName))) return;
  if (action === "dispute") {
    const reason = window.prompt(
      "Dispute reason (Owner/Staff will solve):", "");
    if (reason == null) return;
    note = reason.trim().slice(0, 200);
    if (!note) return toast("⚠️ Write a dispute reason.");
  }
  if (["cancel", "reject"].includes(action) && btn &&
      !twoTapConfirm(btn, "⚠️ Tap again to " + action)) return;
  coinOrderBusy = true;
  try {
    const snap = await db.ref("coinOrders/" + orderId).once("value");
    if (!snap.exists()) return toast("🧾 Order not found.");
    const order = { id: orderId, ...snap.val() };
    const check = coinOrderTransition(order, action, myUid, me.role,
      now());
    if (!check.ok)
      return toast("🧾 This order cannot do that now (" +
        coinOrderStatusLabel(order) + ").");
    let finalOrder = null;
    if (action === "accept") {
      const claimed = await claimCoinOrder(orderId, ["requested"],
        action);
      if (!claimed) return toast("🧾 Order already changed.");
      let reserve = null;
      try {
        await mergeStockIntoCoins(myUid, me).catch(() => {});
        reserve = await reserveSellerTransfer(order.totalCoins);
        if (!reserve.ok) throw new Error(reserve.error);
        const escrow = await escrowReserve(order);
        if (!escrow.ok) throw new Error(
          "Not enough coins to reserve escrow 🪙 " +
          fmtCredits(order.totalCoins) + ". Top up first.");
        if (me) { me.credits = escrow.balanceAfter; renderMe(); }
        const today = nepalDateStr(now());
        const patch = { status: "accepted", acceptedAt: now(),
          expiresAt: now() + COIN_ORDER_TIMEOUT_MS,
          escrowReserved: true, limitDate: today,
          limitMonth: today.slice(0, 7), settleFrom: null,
          settleAction: null, settlingAt: null };
        await db.ref("coinOrders/" + orderId).update(patch);
        recordCoinHistory(myUid, -order.totalCoins, "escrow_reserve",
          "🛡️ Escrow reserved for " + order.buyerName + " order",
          { balanceAfter: escrow.balanceAfter });
        finalOrder = { ...order, ...patch };
      } catch (e) {
        if (reserve && reserve.rollback) await reserve.rollback();
        await db.ref("coinOrders/" + orderId).update({
          status: "requested", settleFrom: null,
          settleAction: null, settlingAt: null }).catch(() => {});
        throw e;
      }
    } else if (["paid", "reject"].includes(action) ||
        (action === "cancel" && order.status === "requested")) {
      const patch = { status: check.status };
      if (action === "paid") patch.paidAt = now();
      const result = await db.ref("coinOrders/" + orderId)
        .transaction(cur => {
          if (!cur || cur.status !== order.status) return undefined;
          return { ...cur, ...patch };
        });
      if (!result.committed) return toast("🧾 Order already changed.");
      finalOrder = { ...order, ...patch };
    } else if (action === "dispute") {
      const patch = { status: "disputed",
        dispute: { byUid: myUid, byName: me.username,
          reason: note, ts: now() } };
      const result = await db.ref("coinOrders/" + orderId)
        .transaction(cur => {
          if (!cur || !["accepted", "paid"].includes(cur.status))
            return undefined;
          return { ...cur, ...patch };
        });
      if (!result.committed) return toast("🧾 Order already changed.");
      finalOrder = { ...order, ...patch };
      notifyApprovers(role => ["founder", "staff"].includes(role),
        "⚠️", "Coin order dispute",
        me.username + " disputed a 🪙 " +
        fmtCredits(order.totalCoins) + " order (" +
        order.buyerName + " / " + order.sellerName + ").",
        "coin_order").catch(() => {});
    } else {
      finalOrder = await settleCoinOrder(orderId, action, note);
      if (!finalOrder) return toast("🧾 Order already changed.");
    }
    const labels = { accept: ["🛡️", "Order accepted",
        "Escrow reserved. Buyer: pay " + order.sellerName +
        " outside the app, then mark paid."],
      reject: ["❌", "Order rejected", order.sellerName +
        " rejected the coin order."],
      cancel: ["↩️", "Order cancelled",
        "Escrow (if reserved) returned to the seller."],
      paid: ["💸", "Buyer marked paid", order.buyerName +
        " says payment is done — seller please confirm."],
      confirm: ["✅", "Coins released", "🪙 " +
        fmtCredits(order.totalCoins) + " coins released to " +
        order.buyerName + "."],
      dispute: ["⚠️", "Order disputed",
        "Owner/Staff will solve. Escrow stays locked."],
      resolve_release: ["✅", "Dispute solved: released",
        "🪙 " + fmtCredits(order.totalCoins) +
        " coins released to " + order.buyerName + "."],
      resolve_refund: ["↩️", "Dispute solved: refunded",
        "Escrow returned to " + order.sellerName + "."] };
    const [icon, title, bodyText] = labels[action] ||
      ["🧾", "Coin order", coinOrderStatusLabel(finalOrder)];
    toast(icon + " " + title);
    await notifyOrderParties(finalOrder, icon, title, bodyText);
    if (["resolve_release", "resolve_refund"].includes(action))
      writeAdminLog("coin_order_" + action,
        { uid: order.buyerUid, username: order.buyerName },
        order.totalCoins, note || "").catch(() => {});
  } catch (e) {
    toast("🧾 " + (e && e.message ? e.message :
      "Order action failed. Try again."));
  } finally {
    coinOrderBusy = false;
    if (currentViewName === "sellers") renderSellers();
    if (!$("merchant-modal").classList.contains("hidden") &&
        merchantTab === "orders") renderMerchantOrders();
    if (!$("staff-modal").classList.contains("hidden"))
      renderStaffDisputes();
  }
}
async function rateCoinOrder(orderId, stars) {
  if (!me || coinOrderBusy || stars < 1 || stars > 5) return;
  coinOrderBusy = true;
  try {
    const snap = await db.ref("coinOrders/" + orderId).once("value");
    if (!snap.exists()) return;
    const order = { id: orderId, ...snap.val() };
    const check = coinOrderTransition(order, "rate", myUid, me.role,
      now());
    if (!check.ok) return toast("⭐ Rating not allowed now.");
    const result = await db.ref("coinOrders/" + orderId)
      .transaction(cur => {
        if (!cur || cur.rating || cur.buyerUid !== myUid ||
            !["completed", "resolved_release"].includes(cur.status))
          return undefined;
        return { ...cur, rating: { stars, ts: now(), byUid: myUid } };
      });
    if (!result.committed) return toast("⭐ Already rated.");
    await db.ref("users/" + order.sellerUid + "/sellerStats")
      .transaction(cur => {
        const s = cur && typeof cur === "object" ? cur : {};
        return { ...s,
          ratingSum: (Number(s.ratingSum) || 0) + stars,
          ratingCount: (Number(s.ratingCount) || 0) + 1 };
      });
    toast("⭐ Thanks! Rated " + order.sellerName + " " + stars + "/5");
    notifyUser(order.sellerUid, "⭐", "New seller rating",
      me.username + " rated you " + stars + "/5 for a coin order.",
      "coin_order");
  } catch (e) {
    toast("⭐ Could not save rating.");
  } finally {
    coinOrderBusy = false;
    if (currentViewName === "sellers") renderSellers();
    if (!$("merchant-modal").classList.contains("hidden") &&
        merchantTab === "orders") renderMerchantOrders();
  }
}
/* Seller dashboard inside Merchant Panel → 🧾 Orders tab. */
async function renderMerchantOrders() {
  const body = $("merchant-orders-body");
  if (!body || !me || !isSeller()) return;
  body.innerHTML = `<p class="empty-note">Loading orders… 🧾</p>`;
  try { await loadCoinOrders(); } catch (e) { /* show cached */ }
  const profile = normalizeSellerProfile(me.sellerProfile);
  const rating = sellerRatingOf(me);
  const summary = coinOrderSalesSummary(coinOrdersCache, myUid, now());
  const mySellerOrders = coinOrdersCache.filter(o =>
    o.sellerUid === myUid).slice(0, 30);
  const pendingTotal = mySellerOrders
    .filter(o => ["requested"].includes(o.status))
    .reduce((s, o) => s + (Number(o.totalCoins) || 0), 0);
  const lowBalance = (Number(me.credits) || 0) < 100000 ||
    (Number(me.credits) || 0) < pendingTotal;
  body.innerHTML = `
    <div class="admin-stats seller-dash-stats">
      <div class="admin-stat"><b>${summary.pending}</b><span>Pending orders</span></div>
      <div class="admin-stat"><b>🪙 ${fmtCredits(summary.todayCoins)}</b><span>Sold today (${summary.todayCount})</span></div>
      <div class="admin-stat"><b>🪙 ${fmtCredits(summary.monthCoins)}</b><span>Sold this month (${summary.monthCount})</span></div>
      <div class="admin-stat"><b>${rating.count ? "⭐ " + rating.avg.toFixed(1) : "⭐ —"}</b><span>Rating (${rating.count}) · ${fmtCredits(sellerSalesCount(me))} sales</span></div>
    </div>
    ${lowBalance ? `<p class="seller-low-warning">⚠️ Low coin balance (🪙 ${fmtCredits(me.credits || 0)}). Top up so you can accept escrow orders${pendingTotal ? " — waiting orders need 🪙 " + fmtCredits(pendingTotal) : ""}.</p>` : ""}
    <h4 class="admin-heading">🏪 My shop settings</h4>
    <p class="auth-sub">Buyers see these in the seller directory. Coin amounts only — never write cash prices.</p>
    <label class="field-label">Payment methods</label>
    <div class="seller-method-checks">${PAYMENT_METHODS.map(m =>
      `<label><input type="checkbox" data-pay-method="${esc(m)}" ${profile.paymentMethods.includes(m) ? "checked" : ""}> ${esc(m)}</label>`).join("")}</div>
    <label class="field-label" for="seller-promo-text">Promo offer text</label>
    <input id="seller-promo-text" class="field" maxlength="120" placeholder="e.g. Weekend offer!" value="${esc(profile.promoText)}">
    <label class="field-label" for="seller-promo-bonus">Promo bonus coins % (0–100)</label>
    <input id="seller-promo-bonus" class="field" type="number" min="0" max="100" step="1" inputmode="numeric" value="${profile.promoBonusPercent}">
    <label class="settings-row"><span>🟢 Open for orders<small>Off = directory shows Closed</small></span>
      <input type="checkbox" id="seller-open-toggle" class="settings-toggle" ${profile.openForOrders ? "checked" : ""}></label>
    <p id="seller-profile-error" class="form-error hidden"></p>
    <button type="button" id="seller-profile-save-btn" class="btn-primary">💾 Save shop settings</button>
    <h4 class="admin-heading">🧾 My coin orders</h4>
    <div class="coin-order-list">${mySellerOrders.length
      ? mySellerOrders.map(coinOrderCardHTML).join("")
      : `<p class="empty-note">No orders yet. Buyers find you from 🪙 Buy Coins → Buy from a seller.</p>`}</div>`;
  $("seller-profile-save-btn").addEventListener("click", saveSellerProfile);
  bindCoinOrderButtons(body);
}
async function saveSellerProfile() {
  if (!me || !isSeller()) return;
  const methods = [...document.querySelectorAll("[data-pay-method]:checked")]
    .map(el => el.dataset.payMethod);
  const profile = normalizeSellerProfile({
    paymentMethods: methods,
    promoText: $("seller-promo-text").value,
    promoBonusPercent: $("seller-promo-bonus").value,
    openForOrders: $("seller-open-toggle").checked,
    updatedAt: now() });
  try {
    await db.ref("users/" + myUid + "/sellerProfile").set(profile);
    me.sellerProfile = profile;
    toast("🏪 Shop settings saved ✓");
    renderMerchantOrders();
  } catch (e) {
    const err = $("seller-profile-error");
    if (err) { err.textContent = "Could not save. Check connection.";
      err.classList.remove("hidden"); }
  }
}
/* Owner/Staff dispute queue inside Staff Panel. */
async function renderStaffDisputes() {
  const list = $("staff-disputes-list");
  if (!list || !canResolveReports()) return;
  try { await loadCoinOrders(); } catch (e) { /* cached */ }
  const disputes = coinOrdersCache.filter(o => o.status === "disputed");
  list.innerHTML = disputes.length
    ? disputes.map(coinOrderCardHTML).join("")
    : `<p class="empty-note">No coin order disputes 🎉</p>`;
  bindCoinOrderButtons(list);
}

/* ---------------- MPIN security ----------------
   Coin transfers (sell coins, send credits) require an MPIN. First time the user creates a
   4-6 digit MPIN + security question/answer. ONLY SHA-256
   hash+salt is stored (users/{uid}/mpin) — never the plain PIN
   or answer. Correct entry unlocks transfers for 5 minutes.
   5 wrong tries lock entry for 5 minutes (client-side).
   Forgot: answer the security question, set a new MPIN.
   After creating, a mailto button lets the user save the PIN +
   question + answer to their own email (no mail server here). */
const MPIN_QUESTIONS = [
  "What is your mother's name?",
  "What is your father's name?",
  "In which city were you born?",
  "What was your first school's name?",
  "What is your favourite food?",
  "What is your childhood nickname?",
  "What is your best friend's name?",
  "What was your first mobile number's last 4 digits?"
];
const MPIN_UNLOCK_MS = 5 * 60 * 1000;
const MPIN_MAX_FAILS = 5;
let mpinUnlockedUntil = 0;
let mpinFails = 0;
let mpinLockUntil = 0;
let mpinFlow = null; // {resolve, mode, record, action, saved, purpose}
const mpinValidFormat = (pin) => /^\d{4,6}$/.test(String(pin || ""));
const normalizeMpinAnswer = (a) =>
  String(a || "").trim().toLowerCase().replace(/\s+/g, " ");
function makeSalt() {
  const bytes = new Uint8Array(16);
  if (window.crypto && crypto.getRandomValues)
    crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++)
    bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(text) {
  if (window.crypto && crypto.subtle && crypto.subtle.digest) {
    const buf = await crypto.subtle.digest("SHA-256",
      new TextEncoder().encode(text));
    return [...new Uint8Array(buf)]
      .map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback (non-secure context): salted FNV-1a, still never plain.
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0");
}
const hashSecret = (secret, salt) => sha256Hex(salt + ":" + secret);
async function verifySecret(secret, salt, hash) {
  if (!salt || !hash) return false;
  return (await hashSecret(secret, salt)) === hash;
}
async function buildMpinRecord(pin, question, answer) {
  const salt = makeSalt(), answerSalt = makeSalt();
  return {
    hash: await hashSecret(pin, salt), salt,
    question,
    answerHash: await hashSecret(normalizeMpinAnswer(answer),
      answerSalt),
    answerSalt, createdAt: now()
  };
}
async function loadMpinRecord() {
  try {
    const snap = await db.ref("users/" + myUid + "/mpin").once("value");
    return snap.exists() ? snap.val() : null;
  } catch (e) { return null; }
}
function mpinError(msg) {
  const el = $("mpin-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function mpinShow(mode) {
  if (!mpinFlow) return;
  mpinFlow.mode = mode;
  mpinError("");
  $("mpin-create-fields").classList.toggle("hidden", mode !== "create");
  $("mpin-enter-fields").classList.toggle("hidden", mode !== "enter");
  $("mpin-forgot-fields").classList.toggle("hidden", mode !== "forgot");
  $("mpin-email-fields").classList.toggle("hidden", mode !== "email");
  const titles = {
    create: mpinFlow.record ? "🔐 Set new MPIN" : "🔐 Create your MPIN",
    enter: "🔐 Enter MPIN",
    forgot: "🔐 Forgot MPIN",
    email: "🔐 MPIN saved"
  };
  $("mpin-title").textContent = titles[mode] || "🔐 MPIN";
  $("mpin-sub").textContent =
    mode === "create"
      ? "Coin transfers need an MPIN. Create a 4–6 digit MPIN " +
        "and a security question" +
        (mpinFlow.action ? " to " + mpinFlow.action + "." : ".")
      : mode === "enter"
        ? "Enter your MPIN" +
          (mpinFlow.action ? " to " + mpinFlow.action : "") +
          ". Unlocks transfers for 5 minutes."
        : mode === "forgot"
          ? "Answer your security question, then set a new MPIN."
          : "";
  $("mpin-submit-btn").textContent =
    mode === "create" ? "🔐 Save MPIN"
    : mode === "enter" ? "🔓 Unlock"
    : mode === "forgot" ? "Check answer"
    : mpinFlow.action ? "Continue transfer" : "Done";
  $("mpin-cancel-btn").textContent =
    mode === "email" ? "Close" : "Cancel";
  if (mode === "create") {
    const sel = $("mpin-question");
    if (!sel.options.length)
      sel.innerHTML = MPIN_QUESTIONS.map(q =>
        `<option value="${esc(q)}">${esc(q)}</option>`).join("");
    $("mpin-new").value = "";
    $("mpin-confirm").value = "";
    $("mpin-answer").value = "";
    setTimeout(() => $("mpin-new").focus(), 60);
  }
  if (mode === "enter") {
    $("mpin-entry").value = "";
    setTimeout(() => $("mpin-entry").focus(), 60);
  }
  if (mode === "forgot") {
    $("mpin-forgot-question").textContent =
      mpinFlow.record ? mpinFlow.record.question : "";
    $("mpin-forgot-answer").value = "";
    setTimeout(() => $("mpin-forgot-answer").focus(), 60);
  }
}
function openMpinModal(flow, mode) {
  mpinFlow = flow;
  $("mpin-modal").classList.remove("hidden");
  mpinShow(mode);
}
function closeMpin(ok) {
  $("mpin-modal").classList.add("hidden");
  const flow = mpinFlow;
  mpinFlow = null;
  if (flow && flow.resolve)
    flow.resolve(!!ok || !!flow.saved);
}
/* Gate a coin transfer behind the MPIN. Resolves true when the
   user may proceed (already unlocked, correct PIN, or just
   created one), false when cancelled/locked. */
async function requireMpin(action) {
  if (!me || !myUid) return false;
  if (now() < mpinUnlockedUntil) return true;
  if (mpinFlow) return false; // a PIN prompt is already open
  const record = await loadMpinRecord();
  return new Promise(resolve => {
    openMpinModal({ resolve, record, action, saved: false,
      purpose: "transfer" }, record ? "enter" : "create");
  });
}
/* Menu/Profile → MPIN Security: create, or verify then change. */
async function openMpinSecurity() {
  if (!me || !myUid || mpinFlow) return;
  const record = await loadMpinRecord();
  openMpinModal({ resolve: null, record, action: "",
    saved: false, purpose: "security" },
    record ? "enter" : "create");
  if (record)
    $("mpin-sub").textContent =
      "Enter your current MPIN to change it, or tap Forgot MPIN.";
}
function mpinShowForgot() {
  if (!mpinFlow || !mpinFlow.record) return;
  mpinShow("forgot");
}
async function mpinSubmit() {
  if (!mpinFlow) return;
  const flow = mpinFlow;
  mpinError("");
  if (flow.mode === "email") { closeMpin(true); return; }
  if (flow.mode === "enter") {
    if (now() < mpinLockUntil)
      return mpinError("🔒 Too many wrong tries. Try again in " +
        Math.ceil((mpinLockUntil - now()) / 60000) + " minute(s).");
    const pin = $("mpin-entry").value.trim();
    if (!mpinValidFormat(pin))
      return mpinError("Enter your 4–6 digit MPIN.");
    const ok = await verifySecret(pin, flow.record.salt,
      flow.record.hash);
    if (!ok) {
      mpinFails++;
      if (mpinFails >= MPIN_MAX_FAILS) {
        mpinLockUntil = now() + MPIN_UNLOCK_MS;
        mpinFails = 0;
        return mpinError("🔒 5 wrong tries — MPIN locked for " +
          "5 minutes.");
      }
      return mpinError("❌ Wrong MPIN. " +
        (MPIN_MAX_FAILS - mpinFails) + " tries left.");
    }
    mpinFails = 0;
    mpinUnlockedUntil = now() + MPIN_UNLOCK_MS;
    if (flow.purpose === "security") { mpinShow("create"); return; }
    closeMpin(true);
    return;
  }
  if (flow.mode === "forgot") {
    const answer = $("mpin-forgot-answer").value;
    if (!normalizeMpinAnswer(answer))
      return mpinError("Type your security answer.");
    const ok = await verifySecret(normalizeMpinAnswer(answer),
      flow.record.answerSalt, flow.record.answerHash);
    if (!ok) return mpinError("❌ Wrong answer. Try again.");
    toast("✅ Answer correct — set a new MPIN.");
    mpinShow("create");
    return;
  }
  if (flow.mode === "create") {
    const pin = $("mpin-new").value.trim();
    const confirm = $("mpin-confirm").value.trim();
    const question = $("mpin-question").value;
    const answer = $("mpin-answer").value;
    if (!mpinValidFormat(pin))
      return mpinError("MPIN must be 4–6 digits (numbers only).");
    if (pin !== confirm)
      return mpinError("MPIN and Confirm MPIN do not match.");
    if (!question || normalizeMpinAnswer(answer).length < 2)
      return mpinError("Choose a security question and type " +
        "your answer (at least 2 characters).");
    $("mpin-submit-btn").disabled = true;
    try {
      const record = await buildMpinRecord(pin, question, answer);
      await db.ref("users/" + myUid + "/mpin").set(record);
      flow.record = record;
      flow.saved = true;
      mpinFails = 0;
      mpinUnlockedUntil = now() + MPIN_UNLOCK_MS;
      // Offer saving PIN + question + answer to the user's own
      // email via their mail app (HeyChum has no mail server).
      const email = (me && me.email) ||
        (auth.currentUser && auth.currentUser.email) || "";
      const body = "HeyChum MPIN backup for " + me.username + "\n\n" +
        "MPIN: " + pin + "\n" +
        "Security question: " + question + "\n" +
        "Answer: " + answer.trim() + "\n\n" +
        "Keep this email safe. Never share your MPIN with anyone.";
      $("mpin-email-btn").href = "mailto:" +
        encodeURIComponent(email) +
        "?subject=" + encodeURIComponent("My HeyChum MPIN") +
        "&body=" + encodeURIComponent(body);
      toast("🔐 MPIN saved — transfers unlocked for 5 minutes.");
      mpinShow("email");
    } catch (e) {
      mpinError("Could not save MPIN. Check your connection.");
    } finally {
      $("mpin-submit-btn").disabled = false;
    }
  }
}

/* ---------------- Transfer Coins sheet ----------------
   HeyChum's own pink/navy bottom sheet (Coins page Transfer;
   user profile / PM Coins prefill it).
   Fields: Amount, Username, Confirm Username, Remarks
   (Optional), MPIN, Cancel / Transfer. Coins flow down only:
   upline / higher-rank seller / Owner-Staff-Admin targets are blocked
   (founder may send to anyone). MPIN is verified in-sheet;
   users with no MPIN get the create-MPIN flow first. */
let transferBusy = false;
let tcMpinRecord = undefined; // undefined=unknown, null=none
const tcNormName = (s) =>
  String(s || "").trim().toLowerCase().replace(/^@+/, "");
function tcError(msg) {
  const el = $("tc-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function tcSetBusy(busy) {
  transferBusy = busy;
  $("tc-submit-btn").disabled = busy;
  $("tc-cancel-btn").disabled = busy;
  $("tc-submit-btn").textContent = busy ? "Transferring…" : "Transfer";
}
function closeTransferCoins() {
  if (transferBusy) return;
  $("tc-mpin").value = "";
  tcError("");
  $("transfer-coins-modal").classList.add("hidden");
}
async function refreshTcMpinState() {
  tcMpinRecord = await loadMpinRecord();
  const has = !!tcMpinRecord;
  const unlocked = now() < mpinUnlockedUntil;
  $("tc-mpin").disabled = !has;
  $("tc-mpin").placeholder = !has ? "Create MPIN first"
    : unlocked ? "MPIN (unlocked ✓)" : "MPIN";
  $("tc-mpin-create-btn").classList.toggle("hidden", has);
  const note = $("tc-mpin-note");
  note.textContent = !has
    ? "🔐 You don't have an MPIN yet. Create one first, then transfer."
    : unlocked
      ? "🔓 MPIN unlocked for a few minutes — you can leave it blank."
      : "";
  note.classList.toggle("hidden", has && !unlocked);
}
function openTransferCoins(prefill) {
  if (!me || !ensureNotBanned()) return;
  prefill = prefill || {};
  $("tc-amount").value = prefill.amount || "";
  $("tc-username").value = prefill.username || "";
  $("tc-confirm-username").value = prefill.username || "";
  $("tc-remarks").value = "";
  $("tc-mpin").value = "";
  tcError("");
  tcSetBusy(false);
  updateBalanceDisplays();
  $("transfer-coins-modal").classList.remove("hidden");
  refreshTcMpinState();
  setTimeout(() => $(prefill.username ? "tc-amount" : "tc-username").focus(), 80);
}
// Legacy entry points (user profile, PM Coins tab) prefill the sheet.
function openTransfer() {
  if (!modalUser) return;
  openTransferCoins({ username: modalUser.username, amount: 100 });
}
/* Pure validation, separated so it can be sim-tested.
   input: {amountRaw, username, confirmUsername, myUsername,
   balance}; returns {error} or {amount, username}. */
function validateTransferInput(input) {
  const amount = Math.floor(Number(input.amountRaw));
  if (!Number.isFinite(amount) || amount < 1 ||
      String(input.amountRaw).trim() === "")
    return { error: "Enter an amount of at least 🪙 1 coin." };
  if (amount > (Number(input.balance) || 0))
    return { error: "Not enough coins — you have 🪙 " +
      fmtCredits(input.balance) + ", cannot transfer 🪙 " +
      fmtCredits(amount) + "." };
  const username = tcNormName(input.username);
  if (!username) return { error: "Enter the receiver's username." };
  if (username !== tcNormName(input.confirmUsername))
    return { error: "Username and Confirm Username do not match. " +
      "Type the same username in both fields." };
  if (username === tcNormName(input.myUsername))
    return { error: "You cannot transfer coins to yourself." };
  return { amount, username };
}
/* Block rule: upline / higher-rank seller / Owner-Staff-Admin.
   Founder (Owner) may send to anyone. Wording adapted from the
   seller rule so it reads as a transfer, not a sale. */
function transferBlockReason(myRole, myUplineUid, target) {
  if (!target || myRole === "founder") return "";
  if (myUplineUid && target.uid === myUplineUid)
    return "🚫 You cannot transfer coins to your upline. Coins " +
      "flow down only — transfer to normal users or your downline.";
  if (["founder", "staff", "admin"].includes(target.role) ||
      (SELLER_RANK[target.role] || 0) > (SELLER_RANK[myRole] || 0))
    return "🚫 Coins cannot be transferred to " +
      (["founder", "staff", "admin"].includes(target.role)
        ? "the " + roleName(target.role)
        : "a higher seller (" + roleName(target.role) + ")") +
      ". Transfer to normal users or your downline only.";
  return "";
}
/* Verify the in-sheet MPIN. Returns "" when OK, else an error
   message. Honours the 5-try / 5-minute lock and 5-minute unlock. */
async function verifyTcMpin(pinRaw) {
  if (tcMpinRecord === undefined) await refreshTcMpinState();
  if (!tcMpinRecord)
    return "🔐 Create your MPIN first, then transfer.";
  const pin = String(pinRaw || "").trim();
  if (!pin && now() < mpinUnlockedUntil) return "";
  if (now() < mpinLockUntil)
    return "🔒 Too many wrong MPIN tries. Try again in " +
      Math.ceil((mpinLockUntil - now()) / 60000) + " minute(s).";
  if (!mpinValidFormat(pin))
    return "Enter your 4–6 digit MPIN.";
  const ok = await verifySecret(pin, tcMpinRecord.salt,
    tcMpinRecord.hash);
  if (!ok) {
    mpinFails++;
    if (mpinFails >= MPIN_MAX_FAILS) {
      mpinLockUntil = now() + MPIN_UNLOCK_MS;
      mpinFails = 0;
      return "🔒 5 wrong MPIN tries — locked for 5 minutes.";
    }
    return "❌ Wrong MPIN. " + (MPIN_MAX_FAILS - mpinFails) +
      " tries left.";
  }
  mpinFails = 0;
  mpinUnlockedUntil = now() + MPIN_UNLOCK_MS;
  return "";
}
async function submitTransferCoins() {
  if (transferBusy || !me || !ensureNotBanned()) return;
  tcError("");
  const remarks = $("tc-remarks").value.trim().slice(0, 120);
  const checked = validateTransferInput({
    amountRaw: $("tc-amount").value,
    username: $("tc-username").value,
    confirmUsername: $("tc-confirm-username").value,
    myUsername: me.username,
    balance: me.credits
  });
  if (checked.error) return tcError(checked.error);
  const { amount, username } = checked;
  tcSetBusy(true);
  let sellerReserve = null;
  try {
    // Receiver must exist.
    const nameSnap = await db.ref("usernames/" + username)
      .once("value").catch(() => null);
    if (!nameSnap || !nameSnap.exists() || !nameSnap.val().uid)
      return tcError("❌ User \"" + username + "\" not found. " +
        "Check the username spelling.");
    const targetUid = nameSnap.val().uid;
    if (targetUid === myUid)
      return tcError("You cannot transfer coins to yourself.");
    const targetSnap = await db.ref("users/" + targetUid)
      .once("value").catch(() => null);
    if (!targetSnap || !targetSnap.exists())
      return tcError("❌ User \"" + username + "\" not found.");
    const target = { uid: targetUid, ...targetSnap.val() };
    if (target.banned)
      return tcError("That user is banned and cannot receive coins.");
    const block = transferBlockReason(me.role, me.uplineUid, target);
    if (block) return tcError(block);
    // MPIN: create-flow first when the user has none.
    if (tcMpinRecord === undefined) await refreshTcMpinState();
    if (!tcMpinRecord) {
      tcError("🔐 Create your MPIN first, then tap Transfer again.");
      $("tc-mpin-create-btn").classList.remove("hidden");
      return;
    }
    const mpinErr = await verifyTcMpin($("tc-mpin").value);
    if (mpinErr) { $("tc-mpin").value = ""; return tcError(mpinErr); }
    sellerReserve = await reserveSellerTransfer(amount);
    if (!sellerReserve.ok) return tcError(sellerReserve.error);
    // Deduct first (transaction, abort if balance dropped),
    // then credit receiver; refund me if crediting fails.
    await mergeStockIntoCoins(myUid, me).catch(() => {});
    const deducted = await adjustUserCredits(myUid, -amount, true);
    if (!deducted.committed) {
      if (sellerReserve && sellerReserve.rollback)
        await sellerReserve.rollback();
      return tcError("Not enough coins — you have 🪙 " +
        fmtCredits(deducted.after) + ".");
    }
    let receiverAfter;
    try {
      const credited = await adjustUserCredits(targetUid, amount, false);
      receiverAfter = credited.after;
    } catch (e) {
      await adjustUserCredits(myUid, amount, false).catch(() => {});
      throw e;
    }
    me.credits = deducted.after;
    renderMe();
    updateBalanceDisplays();
    const remarkText = remarks ? " — \"" + remarks + "\"" : "";
    recordCoinHistory(myUid, -amount, "transfer_out",
      "💸 Transferred to " + target.username + remarkText,
      { balanceAfter: deducted.after, remarks });
    recordCoinHistory(targetUid, amount, "transfer_in",
      "💸 Received from " + me.username + remarkText,
      { balanceAfter: receiverAfter, remarks });
    db.ref("transfers").push({
      fromUid: myUid, toUid: targetUid,
      fromName: me.username, toName: target.username,
      amount, remarks, ts: now()
    }).catch(() => {});
    notifyUser(targetUid, "💸", "Coins received",
      me.username + " transferred you 🪙 " + fmtCredits(amount) +
      " coins" + remarkText, "credits");
    // PM to receiver (best effort).
    try {
      const text = "💸 I transferred you 🪙 " + fmtCredits(amount) +
        " coins." + (remarks ? "\n📝 Remarks: " + remarks : "");
      await db.ref("pm/" + pmKey(myUid, targetUid) + "/messages").push({
        uid: myUid, username: me.username, avatar: me.avatar,
        color: me.color, role: me.role || "",
        emailVerified: !!me.emailVerified, text, ts: now()
      });
      await db.ref("pmThreads/" + myUid + "/" + targetUid).set({
        username: target.username, avatar: target.avatar || "😀",
        color: target.color || "#2a3460", role: target.role || "",
        last: "You: " + text, ts: now()
      });
      await db.ref("pmThreads/" + targetUid + "/" + myUid).set({
        username: me.username, avatar: me.avatar, color: me.color,
        role: me.role || "", emailVerified: !!me.emailVerified,
        last: text, ts: now()
      });
    } catch (e) { /* transfer itself already succeeded */ }
    closeTransferCoinsForce();
    toast("✅ Transferred 🪙 " + fmtCredits(amount) + " to " +
      target.username + ". Balance: 🪙 " +
      fmtCredits(deducted.after), 5000);
    if (currentViewName === "coin-history") openCoinHistory();
  } catch (e) {
    if (sellerReserve && sellerReserve.rollback)
      await sellerReserve.rollback();
    tcError("Transfer failed. Check your connection and try again.");
  } finally {
    tcSetBusy(false);
  }
}
function closeTransferCoinsForce() {
  $("tc-mpin").value = "";
  $("transfer-coins-modal").classList.add("hidden");
}

/* ---------------- Daily Spin ---------------- */
// Prizes 10,000-100,000, one free spin daily. Weighted odds:
// 10k 30% · 15k 25% · 20k 18% · 25k 12% · 30k 8% · 50k 4% ·
// 75k 2% · 100k JACKPOT 1%. Segment order matches wheel labels.
const SPIN_SEGMENTS = [
  { amount: 10000, weight: 30, label: "10K" },
  { amount: 15000, weight: 25, label: "15K" },
  { amount: 20000, weight: 18, label: "20K" },
  { amount: 25000, weight: 12, label: "25K" },
  { amount: 30000, weight: 8, label: "30K" },
  { amount: 50000, weight: 4, label: "50K" },
  { amount: 75000, weight: 2, label: "75K" },
  { amount: 100000, weight: 1, label: "100K" }
];
let spinRotation = 0, spinBusy = false, spinBuilt = false;
function buildSpinWheel() {
  if (spinBuilt) return;
  spinBuilt = true;
  $("spin-labels").innerHTML = SPIN_SEGMENTS.map((s, i) =>
    `<span class="spin-label${s.amount === 100000 ? " jackpot-label" : ""}" style="transform:translate(-50%,-50%) rotate(${i * 45}deg) translateY(-102px)">${s.label}</span>`
  ).join("");
}
function pickSpinSegment() {
  const total = SPIN_SEGMENTS.reduce((a, s) => a + s.weight, 0);
  let r = Math.random() * total;
  for (let i = 0; i < SPIN_SEGMENTS.length; i++) {
    r -= SPIN_SEGMENTS[i].weight;
    if (r < 0) return i;
  }
  return 0;
}
function openSpin() {
  buildSpinWheel();
  if (coinControl.pauseSpin) {
    $("spin-result").className = "spin-result";
    $("spin-result").textContent = "⏸️ Daily Spin is paused by Owner.";
    $("spin-counter").textContent = "⏸️ Paused";
    $("spin-btn").disabled = true;
    $("spin-btn").textContent = "Paused";
    $("spin-modal").classList.remove("hidden");
    saveViewState();
    return;
  }
  const used = me.lastSpin === todayStr();
  $("spin-jackpot").classList.add("hidden");
  $("spin-confetti").innerHTML = "";
  $("spin-result").className = "spin-result";
  $("spin-result").textContent = used && me.lastSpinPrize
    ? "🎉 Last win: 🪙 " + fmtCredits(me.lastSpinPrize) + " credits"
    : "";
  $("spin-counter").textContent = used && me.lastSpinPrize
    ? "🪙 " + fmtCredits(me.lastSpinPrize)
    : "🪙 " + fmtCredits(Math.min(10000, coinControl.spinMax)) +
      " – " + fmtCredits(coinControl.spinMax);
  $("spin-btn").disabled = used || spinBusy;
  $("spin-btn").textContent = used ? "Come back tomorrow" : "Spin";
  $("spin-modal").classList.remove("hidden");
  saveViewState();
}
function spinCounterTick(finalAmount, durationMs) {
  // Show amounts ticking above the wheel while it spins, slowing
  // down and landing on the final amount.
  const counter = $("spin-counter");
  const start = Date.now();
  let delay = 55;
  (function tick() {
    const elapsed = Date.now() - start;
    if (elapsed >= durationMs) {
      counter.textContent = "🪙 " + fmtCredits(finalAmount);
      return;
    }
    const seg = SPIN_SEGMENTS[Math.floor(Math.random() * SPIN_SEGMENTS.length)];
    counter.textContent = "🪙 " + fmtCredits(seg.amount);
    counter.classList.remove("tick");
    void counter.offsetWidth;
    counter.classList.add("tick");
    delay = Math.min(420, delay * 1.14);
    setTimeout(tick, delay);
  })();
}
function spinJackpotCelebration() {
  $("spin-jackpot").classList.remove("hidden");
  const box = $("spin-confetti");
  const icons = ["🪙", "🎉", "⭐", "💰", "✨"];
  box.innerHTML = Array.from({ length: 44 }, () => {
    const left = Math.random() * 96;
    const dur = 1.6 + Math.random() * 1.8;
    const delay = Math.random() * 0.9;
    const size = 18 + Math.random() * 20;
    return `<span style="left:${left}%;font-size:${size}px;animation-duration:${dur}s;animation-delay:${delay}s">${icons[Math.floor(Math.random() * icons.length)]}</span>`;
  }).join("");
  setTimeout(() => { box.innerHTML = ""; }, 4600);
}
async function doSpin() {
  if (coinControl.pauseSpin) return toast("⏸️ Daily Spin is paused by Owner.");
  if (spinBusy || me.lastSpin === todayStr()) return;
  spinBusy = true;
  buildSpinWheel();
  $("spin-btn").disabled = true;
  $("spin-btn").textContent = "Spinning…";
  $("spin-result").textContent = "";
  $("spin-jackpot").classList.add("hidden");
  const idx = pickSpinSegment();
  const prize = coinControlSpinPrize(SPIN_SEGMENTS[idx].amount, coinControl);
  // Rotate ~5 full turns, landing the pointer (top) on segment idx.
  const jitter = Math.random() * 28 - 14;
  const targetMod = ((360 - idx * 45 + jitter) % 360 + 360) % 360;
  const curMod = ((spinRotation % 360) + 360) % 360;
  spinRotation += 1800 + ((targetMod - curMod + 360) % 360);
  $("spin-wheel").style.transform = "rotate(" + spinRotation + "deg)";
  spinCounterTick(prize, 3950);
  setTimeout(async () => {
    try {
      const newBal = (me.credits || 0) + prize;
      await db.ref("users/" + myUid).update({
        credits: newBal, lastSpin: todayStr(), lastSpinPrize: prize
      });
      me.credits = newBal;
      me.lastSpin = todayStr();
      me.lastSpinPrize = prize;
      addXP(10);
      recordCoinHistory(myUid, prize, "spin",
        SPIN_SEGMENTS[idx].amount === 100000
          ? "🎰 Daily Spin JACKPOT" : "🎡 Daily Spin prize",
        { balanceAfter: newBal });
      if (typeof renderMe === "function") renderMe();
      const result = $("spin-result");
      if (SPIN_SEGMENTS[idx].amount === 100000) {
        spinJackpotCelebration();
        result.className = "spin-result big";
        result.textContent = "🎰 JACKPOT! You won 🪙 " + fmtCredits(prize) + " credits!";
      } else {
        result.textContent = "🎉 You won 🪙 " + fmtCredits(prize) + " credits!";
      }
    } catch (e) {
      $("spin-result").textContent = "⚠️ Could not credit your prize. Check connection and reopen Daily Spin.";
    } finally {
      spinBusy = false;
      $("spin-btn").disabled = true;
      $("spin-btn").textContent = "Come back tomorrow";
    }
  }, 4100);
}

/* ---------------- Emoji bars ---------------- */
function unlockedEmojiPacks() {
  if (!me || !me.ownedEmojiPacks) return [];
  return storeEmojiPacks().filter(pack => me.ownedEmojiPacks[pack.id]);
}
function buildEmojiBar(barId, inputId) {
  const bar = $(barId);
  if (!bar) return;
  const packHTML = unlockedEmojiPacks().map(pack =>
    `<span class="emoji-pack-title">${esc(pack.icon)} ${esc(pack.name)}</span>` +
    pack.emojis.map(e => `<button type="button">${esc(e)}</button>`).join("")
  ).join("");
  bar.innerHTML = EMOJIS.map(e => `<button type="button">${e}</button>`).join("") +
    packHTML;
  bar.querySelectorAll("button").forEach(btn =>
    btn.addEventListener("click", () => {
      const input = $(inputId);
      const emoji = btn.textContent;
      const start = input.selectionStart == null
        ? input.value.length : input.selectionStart;
      const end = input.selectionEnd == null ? start : input.selectionEnd;
      input.value = input.value.slice(0, start) + emoji + input.value.slice(end);
      const caret = start + emoji.length;
      input.focus();
      try { input.setSelectionRange(caret, caret); } catch (e) { /* noop */ }
    }));
}

function rebuildEmojiBars() {
  buildEmojiBar("room-emoji-bar", "room-input");
  buildEmojiBar("pm-emoji-bar", "pm-input");
}
/* ---------------- HeyChum in-chat bottom bar ---------------- */
function closeChatPanels() {
  ["room-emoji-bar", "pm-emoji-bar", "room-more-sheet", "pm-more-sheet"]
    .forEach(id => { const el = $(id); if (el) el.classList.add("hidden"); });
}
function popChatBar(barId) {
  const bar = $(barId);
  if (!bar) return;
  bar.classList.remove("pop-in");
  void bar.offsetWidth; // restart the slide-up animation
  bar.classList.add("pop-in");
}
function flashChatTab(btn) {
  if (!btn) return;
  btn.classList.add("active");
  clearTimeout(btn._flashTimer);
  btn._flashTimer = setTimeout(() => btn.classList.remove("active"), 500);
}
function toggleEmojiPanel(barId, messagesId) {
  const bar = $(barId);
  const willShow = bar.classList.contains("hidden");
  closeChatPanels();
  if (willShow) {
    bar.classList.remove("hidden");
    scrollBottom($(messagesId));
  }
}
function moreToggle(id) {
  const el = $(id);
  if (el) el.classList.toggle("hidden");
}
function refreshRoomMoreSheet() {
  if (!currentRoom) return;
  const room = currentRoom;
  const users = lastRoomUsers || {};
  const count = Object.keys(users).length;
  const canMod = canModerateRoom(room);
  const fav = isFavRoom(room.id);
  const setText = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  setText("room-more-info-sub",
    "This room is created by " + roomManagerName(room));
  setText("room-more-participants-sub",
    count + (count === 1 ? " in the room" : " in the room"));
  setText("room-more-fav-label",
    fav ? "Remove from favourites" : "Add to favourites");
  setText("room-more-fav-star", fav ? "⭐" : "☆");
  setText("room-more-coins-sub", "Balance " + myCreditsLabel());
  setText("room-more-coin-balance", myCreditsLabel());
  const games = roomGames(room);
  const info = $("room-more-info");
  if (info) info.innerHTML =
    '<div class="more-info-name">' + esc(room.icon + " " + room.name) +
      (room.official ? ' <span class="official-badge">👑 OFFICIAL</span>' : "") +
      "</div>" +
    '<div>👑 This room is created by <b>' + esc(roomManagerName(room)) +
      "</b></div>" +
    (room.desc ? "<div>" + esc(room.desc) + "</div>" : "") +
    "<div>📌 Topic: " + esc(currentRoomTopic || "No topic set") + "</div>" +
    "<div>👋 Welcome: " +
      esc(currentRoomWelcome || "Welcome to " + room.name + "!") + "</div>" +
    "<div>📣 Announcement: " +
      esc(currentRoomAnnouncement || "None") + "</div>" +
    "<div>👥 Online: " + count + "</div>" +
    "<div>🎮 Games: " + (games.length
      ? esc(games.map(k => GAME_DEFS[k].label).join(", "))
      : "Off in this room") + "</div>" +
    (currentRoomLocked ? "<div>🔒 Room is locked</div>" : "") +
    (currentRoomSilenced ? "<div>🔇 Room is silenced</div>" : "");
  const part = $("room-more-participants");
  if (part) {
    part.innerHTML = Object.keys(users).map(uid => {
      const u = users[uid] || {};
      return '<button type="button" class="more-participant" data-user="' +
        esc(uid) + '">' + avatarHTML(u) +
        '<span><b>' + esc(u.username || "user") + "</b><small>Lv " +
        (Number(u.level) || 1) + "</small></span></button>";
    }).join("") || '<div class="card-sub">Nobody here yet</div>';
    bindUserRows(part);
  }
  const mod = $("room-more-mod");
  if (mod) mod.classList.toggle("hidden", !canMod);
  const gamesBtn = $("room-more-games-btn");
  if (gamesBtn)
    gamesBtn.classList.toggle("hidden", !canEditRoomGames(room));
  const welcomeBtn = $("room-more-welcome-btn");
  if (welcomeBtn) {
    welcomeBtn.classList.toggle("hidden", !canMod);
    welcomeBtn.textContent = currentRoomWelcome
      ? "👋 Edit welcome" : "👋 Set welcome";
  }
  const announceBtn = $("room-more-announcement-btn");
  if (announceBtn) {
    announceBtn.classList.toggle("hidden", !canMod);
    announceBtn.textContent = currentRoomAnnouncement
      ? "📣 Announce / Edit announcement" : "📣 Announce";
  }
  const topicBtn = $("room-more-topic-btn");
  if (topicBtn) topicBtn.textContent = currentRoomTopic
    ? "📌 Topic: " + currentRoomTopic + " (tap to change)"
    : "📌 Set topic";
  [["room-more-lock-btn", currentRoomLocked],
   ["room-more-silence-btn", currentRoomSilenced]].forEach(([id, on]) => {
    const btn = $(id);
    if (!btn) return;
    btn.classList.toggle("on", !!on);
    btn.setAttribute("aria-checked", on ? "true" : "false");
  });
  document.querySelectorAll("[data-chat-style]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.chatStyle === hcPrefs.chatStyle));
  document.querySelectorAll("[data-chat-font]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.chatFont === hcPrefs.chatFont));
  document.querySelectorAll("[data-chat-bg]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.chatBg === hcPrefs.chatBg));
  const full = hcPrefs.gameDisplay !== "mini";
  const gameBtn = $("room-more-game-btn");
  if (gameBtn) {
    gameBtn.classList.toggle("on", full);
    gameBtn.setAttribute("aria-checked", full ? "true" : "false");
  }
  setText("room-more-game-sub",
    full ? "Full game panel" : "Mini game panel");
}
function refreshPmMoreSheet() {
  const btn = $("pm-more-friend-btn");
  if (!currentPM) return;
  const isFriend = !!(me && me.friends && me.friends[currentPM.uid]);
  if (isFriend) {
    btn.textContent = "✓ Friends with " + currentPM.username;
    btn.disabled = true;
  } else if (pmFriendRequestSentUid === currentPM.uid) {
    btn.textContent = "🤝 Request sent ✓";
    btn.disabled = true;
  } else {
    btn.textContent = "🤝 Add " + currentPM.username + " as Friend";
    btn.disabled = false;
  }
}
async function sendFriendRequestFromPM() {
  if (!currentPM) return;
  if (await sendFriendRequestTo(currentPM)) {
    pmFriendRequestSentUid = currentPM.uid;
    refreshPmMoreSheet();
  }
}
function roomChatAction(action, btn) {
  flashChatTab(btn);
  if (action === "chat") {
    closeChatPanels();
    scrollBottom($("room-messages"));
    $("room-input").focus();
  } else if (action === "emoji") {
    toggleEmojiPanel("room-emoji-bar", "room-messages");
  } else if (action === "gift") {
    closeChatPanels();
    openGiftPicker(null);
  } else if (action === "games") {
    closeChatPanels();
    openGames();
  } else if (action === "users") {
    closeChatPanels();
    renderRoomUsers();
    $("room-users-panel").classList.toggle("hidden");
  } else if (action === "more") {
    const sheet = $("room-more-sheet");
    const willShow = sheet.classList.contains("hidden");
    closeChatPanels();
    if (willShow) {
      refreshRoomMoreSheet();
      sheet.classList.remove("hidden");
    }
  }
}
function pmChatAction(action, btn) {
  flashChatTab(btn);
  if (!currentPM) return;
  if (action === "chat") {
    closeChatPanels();
    scrollBottom($("pm-messages"));
    $("pm-input").focus();
  } else if (action === "emoji") {
    toggleEmojiPanel("pm-emoji-bar", "pm-messages");
  } else if (action === "gift") {
    closeChatPanels();
    openGiftPicker({ uid: currentPM.uid, username: currentPM.username });
  } else if (action === "coins") {
    closeChatPanels();
    modalUser = { uid: currentPM.uid, username: currentPM.username,
      avatar: currentPM.avatar, color: currentPM.color, role: currentPM.role || "" };
    openTransfer();
  } else if (action === "profile") {
    closeChatPanels();
    openUserModal(currentPM.uid);
  } else if (action === "more") {
    const sheet = $("pm-more-sheet");
    const willShow = sheet.classList.contains("hidden");
    closeChatPanels();
    if (willShow) {
      refreshPmMoreSheet();
      sheet.classList.remove("hidden");
    }
  }
}

/* ---------------- Init & bindings ---------------- */
function init() {
  // Menu + DOB bind FIRST: if anything later in init throws, the
  // ☰ button and signup dropdowns must still work for every role.
  // Header ☰ Menu pill opens the full menu page; ★ HeyChum title
  // goes to Feed home. Bound FIRST, then __hcAppReady disables the
  // inline fallback in index.html so one tap = exactly one handler
  // (no triple-fire / state desync that could close the menu).
  $("menu-btn").addEventListener("click", openMenu);
  $("home-logo-btn").addEventListener("click", goHome);
  $("notifications-btn").addEventListener("click", openNotifications);
  $("me-card").addEventListener("click", openOwnProfile);
  $("menu-back-btn").addEventListener("click", closeMenu);
  $("menu-close-btn").addEventListener("click", closeMenu);
  window.__hcAppReady = true;
  fillDobSelects();
  $("menu-user-card").addEventListener("click", () => menuAction("profile"));
  $("menu-coin-open-btn").addEventListener("click",
    () => menuAction("coin-history"));
  $("menu-buy-coins-btn").addEventListener("click",
    () => menuAction("buy-coins"));
  $("menu-store-btn").addEventListener("click",
    () => menuAction("store"));
  document.querySelectorAll("[data-menu]").forEach(item =>
    item.addEventListener("click", () => menuAction(item.dataset.menu)));
  applyTheme();
  applyChatAppearance();
  document.querySelectorAll("[data-status-set]").forEach(btn =>
    btn.addEventListener("click", () =>
      setPresenceStatus(btn.dataset.statusSet)));
  $("menu-search").addEventListener("input", filterMenuSearch);
  const backToMenu = () => { showView("menu"); window.scrollTo(0, 0); };
  ["contests", "announcements", "settings"].forEach(name => {
    $(name + "-back-btn").addEventListener("click", backToMenu);
    $(name + "-close-btn").addEventListener("click", backToMenu);
  });
  $("contest-create-btn").addEventListener("click", createContest);
  $("contest-banner-btn").addEventListener("click", () =>
    $("contest-banner-input").click());
  $("contest-banner-input").addEventListener("change", (e) => {
    handleContestBannerPhoto(e.target.files && e.target.files[0]);
    e.target.value = "";
  });
  $("contest-banner-remove-btn").addEventListener("click", () =>
    setContestBannerPhoto(""));
  $("announcement-create-btn").addEventListener("click", createAnnouncement);
  document.addEventListener("click", async (e) => {
    const da = e.target.closest("[data-delete-announcement]");
    const ub = e.target.closest("[data-unblock]");
    if (da && isStaff() &&
        twoTapConfirm(da, "⚠️ Tap again to delete")) {
      await db.ref("announcements/" + da.dataset.deleteAnnouncement)
        .remove().catch(() => toast("Could not delete announcement."));
      renderAnnouncements();
    } else if (ub) {
      await db.ref("users/" + myUid + "/blockedUsers/" +
        ub.dataset.unblock).remove().catch(() => {});
      if (me.blockedUsers) delete me.blockedUsers[ub.dataset.unblock];
      renderSettings(); toast("Unblocked ✓");
    }
  });
  const prefToggle = (id, apply) => $(id).addEventListener("change", (e) => {
    apply(e.target.checked); savePrefs();
  });
  prefToggle("settings-notifications", (on) => {
    hcPrefs.notifications = on; updateNotificationBadges();
    toast(on ? "🔔 Notifications on" : "🔕 Notifications off");
  });
  prefToggle("settings-sound", (on) => {
    hcPrefs.sound = on;
    toast(on ? "🔊 Sound on" : "🔇 Sound off");
  });
  prefToggle("settings-theme", (dark) => {
    hcPrefs.theme = dark ? "dark" : "light"; applyTheme();
    toast(dark ? "🌙 Dark theme" : "☀️ Light theme");
  });
  prefToggle("settings-footprints", (on) => {
    hcPrefs.footprints = on;
    toast(on ? "👣 Footprints on" : "👣 Footprints off");
  });
  $("settings-password-btn").addEventListener("click", sendPasswordReset);
  $("settings-mpin-btn").addEventListener("click", openMpinSecurity);
  $("settings-about-btn").addEventListener("click", () =>
    $("about-modal").classList.remove("hidden"));

  loadCoinControl().catch(() => {});
  fillCountries();
  // Invite link https://halojuwa.com/?ref={username}: auto-fill
  // the signup referral field and land on the signup form.
  try {
    const refCode = normalizeReferralCode(
      new URLSearchParams(window.location.search).get("ref"));
    if (refCode) {
      $("su-referral").value = refCode;
      showAuth("signup");
      toast("🎁 Invited by " + refCode + " — sign up and verify " +
        "your email to get +🪙 " + fmtCredits(coinControl.referralBonus) +
        " bonus credits!", 4500);
    }
  } catch (e) { /* no ref param */ }
  buildEmojiBar("room-emoji-bar", "room-input");
  buildEmojiBar("pm-emoji-bar", "pm-input");

  $("show-signup").addEventListener("click", (e) => { e.preventDefault(); showAuth("signup"); });
  $("show-login").addEventListener("click", (e) => { e.preventDefault(); showAuth("login"); });
  $("terms-link").addEventListener("click", (e) => {
    e.preventDefault();
    toast("Be kind, no spam, no abuse. HeyChum is for ages 13+.");
  });
  $("login-btn").addEventListener("click", doLogin);
  $("verify-check-btn").addEventListener("click", checkEmailVerified);
  $("verify-resend-btn").addEventListener("click", resendVerificationEmail);
  $("verify-logout-btn").addEventListener("click", doLogout);
  $("signup-btn").addEventListener("click", doSignup);
  $("login-password").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  $("su-referral").addEventListener("keydown", (e) => { if (e.key === "Enter") doSignup(); });

  document.querySelectorAll("#chat-tab-bar .main-tab[data-tab]").forEach(tab =>
    tab.addEventListener("click", () => showView(tab.dataset.tab)));
  document.querySelectorAll("[data-back]").forEach(btn =>
    btn.addEventListener("click", () => showView(btn.dataset.back)));
  document.querySelectorAll("[data-close]").forEach(btn =>
    btn.addEventListener("click", () => {
      $(btn.dataset.close).classList.add("hidden");
      saveViewState();
    }));
  document.querySelectorAll(".modal").forEach(m =>
    m.addEventListener("click", (e) => {
      if (e.target === m) { m.classList.add("hidden"); saveViewState(); }
    }));
  // Any other code path opening/hiding a restorable panel also saves.
  if (window.MutationObserver) {
    const panelObserver = new MutationObserver(() => saveViewState());
    RESTORABLE_PANELS.forEach(([id]) => {
      const el = $(id);
      if (el) panelObserver.observe(el, { attributes: true, attributeFilter: ["class"] });
    });
  }
  // Last-chance save when tab is hidden/closed (refresh included).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveViewState();
    else if (me && myUid && !loggingOut) {
      checkDailyStreak().catch(() => {}); // reopened on a new day
      settleTrailPending(myUid).catch(() => {});
    }
  });
  window.addEventListener("beforeunload", () => saveViewState());

  $("refer-open-btn").addEventListener("click", openReferral);
  $("referral-copy-btn").addEventListener("click", copyReferralLink);
  $("referral-share-btn").addEventListener("click", shareReferralLink);
  $("create-room-btn").addEventListener("click", openCreateRoom);
  $("room-search").addEventListener("input", renderRoomList);
  $("cr-create-btn").addEventListener("click", createRoom);
  $("cr-name").addEventListener("keydown", (e) => { if (e.key === "Enter") createRoom(); });
  $("room-admin-btn").addEventListener("click", () => {
    if (!currentRoom) return;
    if (!canModerateRoom(currentRoom)) {
      toast("👑 This room is created by " + roomManagerName(currentRoom));
      return;
    }
    renderRoomUsers();
    $("room-users-panel").classList.toggle("hidden");
  });
  $("room-close-btn").addEventListener("click", () => leaveRoom());
  $("room-online-btn").addEventListener("click", () => {
    renderRoomUsers();
    $("room-users-panel").classList.toggle("hidden");
  });
  $("room-fav-btn").addEventListener("click", () => {
    if (currentRoom) toggleFavRoom(currentRoom.id);
  });
  $("room-bar-more-btn").addEventListener("click", () => {
    const sheet = $("room-more-sheet");
    const willShow = sheet.classList.contains("hidden");
    closeChatPanels();
    if (willShow) { refreshRoomMoreSheet(); sheet.classList.remove("hidden"); }
  });
  $("coin-history-open-btn").addEventListener("click", openCoinHistory);
  $("coin-history-back-btn").addEventListener("click", closeCoinHistory);
  $("coin-history-close-btn").addEventListener("click", closeCoinHistory);
  document.querySelectorAll("[data-history-filter]").forEach(chip =>
    chip.addEventListener("click", () => {
      coinHistoryFilter = chip.dataset.historyFilter;
      document.querySelectorAll("[data-history-filter]").forEach(c =>
        c.classList.toggle("active", c === chip));
      renderCoinHistory();
    }));
  $("history-category").addEventListener("change", (e) => {
    coinHistoryCategory = e.target.value;
    renderCoinHistory();
  });
  $("coins-buy-btn").addEventListener("click", () => {
    walletReturnView = "coin-history"; openBuyCoins(true);
  });
  $("coins-transfer-btn").addEventListener("click", () =>
    openTransferCoins());
  $("coins-spin-row").addEventListener("click", openSpin);
  $("buy-coins-back-btn").addEventListener("click",
    () => closeWalletPage("buy-coins"));
  $("buy-coins-close-btn").addEventListener("click",
    () => closeWalletPage("buy-coins"));
  $("buy-coins-peoples-btn").addEventListener("click", () => {
    sellersReturnView = "buy-coins"; showView("sellers");
    window.scrollTo(0, 0);
  });
  $("sellers-back-btn").addEventListener("click", closeSellers);
  $("sellers-close-btn").addEventListener("click", closeSellers);
  $("vip-back-btn").addEventListener("click", closeVip);
  $("vip-close-btn").addEventListener("click", closeVip);
  $("lucky-back-btn").addEventListener("click", closeLuckyDraw);
  $("lucky-close-btn").addEventListener("click", closeLuckyDraw);
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-vip-open]") &&
        currentViewName !== "store") openVip(currentViewName || "menu");
  });
  $("store-back-btn").addEventListener("click",
    () => closeWalletPage("store"));
  $("store-close-btn").addEventListener("click",
    () => closeWalletPage("store"));
  document.querySelectorAll("[data-store-tab]").forEach(t =>
    t.addEventListener("click", () => {
      if (t.dataset.storeTab === "vip") return openVip("store");
      if (t.dataset.storeTab === "lucky") return openLuckyDraw("store");
      storeTab = t.dataset.storeTab;
      renderStore();
    }));
  $("store-add-gift-btn").addEventListener("click", addStoreGift);
  $("store-add-frame-btn").addEventListener("click", addStoreFrame);
  $("store-add-bubble-btn").addEventListener("click", addStoreBubble);
  $("store-add-pack-btn").addEventListener("click", addStoreEmojiPack);
  $("store-buy-coins-btn").addEventListener("click", () => {
    walletReturnView = "store"; openBuyCoins(true);
  });
  $("store-gift-search").addEventListener("input", (e) => {
    storeGiftSearch = e.target.value;
    renderStore();
    const el = $("store-gift-search");
    el.focus();
    try { el.setSelectionRange(el.value.length, el.value.length); }
    catch (err) { /* noop */ }
  });
  document.querySelectorAll("[data-gift-filter]").forEach(chip =>
    chip.addEventListener("click", () => {
      storeGiftFilter = chip.dataset.giftFilter;
      renderStore();
    }));
  $("store-gift-sort-btn").addEventListener("click", () => {
    storeGiftSort = storeGiftSort === "featured" ? "low"
      : storeGiftSort === "low" ? "high" : "featured";
    renderStore();
  });
  $("gift-recipient-search").addEventListener("input", (e) =>
    renderGiftRecipients(e.target.value));
  $("premium-gift-overlay").addEventListener("click", hidePremiumGift);
  $("leaderboard-back-btn").addEventListener("click", closeLeaderboard);
  $("leaderboard-close-btn").addEventListener("click", closeLeaderboard);
  $("spin-open-btn").addEventListener("click", openSpin);
  $("spin-btn").addEventListener("click", doSpin);

  $("room-send-btn").addEventListener("click", sendRoomMessage);
  $("room-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendRoomMessage(); });
  $("room-emoji-btn").addEventListener("click", () => toggleEmojiPanel("room-emoji-bar", "room-messages"));
  $("room-gift-btn").addEventListener("click", () => openGiftPicker(null));
  $("room-envelope-btn").addEventListener("click", () =>
    openRedEnvelope({ kind: "room", roomId: currentRoom && currentRoom.id }));
  $("pm-envelope-btn").addEventListener("click", () =>
    openRedEnvelope({ kind: "pm", uid: currentPM && currentPM.uid }));
  $("red-envelope-send-btn").addEventListener("click", sendRedEnvelope);
  $("room-red-pin-btn").addEventListener("click",
    openRedEnvelopeActiveList);
  $("pm-red-pin-btn").addEventListener("click",
    openRedEnvelopeActiveList);
  $("red-envelope-overlay").addEventListener("click", () =>
    $("red-envelope-overlay").classList.add("hidden"));
  $("room-games-btn").addEventListener("click", openGames);
  document.querySelectorAll("[data-game-tab]").forEach(tab =>
    tab.addEventListener("click", () => { if (!gameBusy) selectGameTab(tab.dataset.gameTab); }));
  document.querySelectorAll("[data-game-help]").forEach(btn =>
    btn.addEventListener("click", () => openGameHelp(btn.dataset.gameHelp)));
  document.querySelectorAll("[data-game-bet]").forEach(chip =>
    chip.addEventListener("click", () => {
      gameState[chip.dataset.gameBet].bet = Number(chip.dataset.amount);
      renderGameSelections();
    }));
  document.querySelectorAll("[data-custom-bet]").forEach(input =>
    input.addEventListener("input", () => {
      const amount = Math.floor(Number(input.value));
      if (validBetAmount(amount))
        gameState[input.dataset.customBet].bet = amount;
      renderGameSelections();
    }));
  document.querySelectorAll("[data-dice-guess]").forEach(chip =>
    chip.addEventListener("click", () => {
      gameState.dice.guess = chip.dataset.diceGuess;
      renderGameSelections();
    }));
  $("lucky-numbers").innerHTML = Array.from({ length: 10 }, (_, i) =>
    `<button type="button" class="bet-chip" data-lucky-number="${i + 1}">${i + 1}</button>`).join("");
  document.querySelectorAll("[data-lucky-number]").forEach(chip =>
    chip.addEventListener("click", () => {
      gameState.lucky.number = Number(chip.dataset.luckyNumber);
      renderGameSelections();
    }));
  $("lowcard-start-btn").addEventListener("click", () => startBotGame("lowcard"));
  $("cricketbot-start-btn").addEventListener("click", () => startBotGame("cricketbot"));
  $("ludo-start-btn").addEventListener("click", () => startBotGame("ludo"));
  $("gurkha-start-btn").addEventListener("click", () => startBotGame("gurkha"));
  $("lowcard-join-btn").addEventListener("click", joinBotGame);
  $("cricketbot-join-btn").addEventListener("click", joinBotGame);
  $("ludo-join-btn").addEventListener("click", joinBotGame);
  $("gurkha-join-btn").addEventListener("click", joinBotGame);
  $("gurkha-attack-btn").addEventListener("click", attackBotGame);
  $("gurkha-bot-btn").addEventListener("click", addBotWarrior);
  $("gurkha-start-now-btn").addEventListener("click", startBattleNow);
  $("patti-bet-btn").addEventListener("click", () =>
    placePattiBet(gameState.patti.option));
  document.querySelectorAll("[data-patti-option]").forEach(tile =>
    tile.addEventListener("click", () => {
      gameState.patti.option = tile.dataset.pattiOption;
      renderGameSelections();
    }));
  $("patti-status").addEventListener("click", (e) => {
    if (e.target.closest("[data-patti-verify]")) verifyPattiDeal();
  });
  $("lowcard-draw-btn").addEventListener("click", drawBotCard);
  $("cricketbot-draw-btn").addEventListener("click", drawBotCard);
  $("dice-play-btn").addEventListener("click", playDice);
  $("cricket-play-btn").addEventListener("click", playCricket);
  $("lucky-play-btn").addEventListener("click", playLucky);
  $("slot-play-btn").addEventListener("click", playSlot);
  $("room-users-btn").addEventListener("click", () => $("room-users-panel").classList.toggle("hidden"));

  $("pm-send-btn").addEventListener("click", sendPM);
  $("pm-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendPM(); });
  $("pm-emoji-btn").addEventListener("click", () => toggleEmojiPanel("pm-emoji-bar", "pm-messages"));
  $("pm-profile-btn").addEventListener("click", () => { if (currentPM) openUserModal(currentPM.uid); });

  document.querySelectorAll("[data-room-action]").forEach(btn =>
    btn.addEventListener("click", () => roomChatAction(btn.dataset.roomAction, btn)));
  document.querySelectorAll("[data-pm-action]").forEach(btn =>
    btn.addEventListener("click", () => pmChatAction(btn.dataset.pmAction, btn)));
  $("room-more-topic-btn").addEventListener("click", () => {
    closeChatPanels();
    if (currentRoom && canModerateRoom(currentRoom)) setRoomTopic();
    else toast(currentRoomTopic ? "📌 " + currentRoomTopic : "📌 No topic set in this room.");
  });
  $("room-more-fav-btn").addEventListener("click", async () => {
    // Keep the sheet open so the label flips in place.
    if (currentRoom) {
      await toggleFavRoom(currentRoom.id);
      refreshRoomMoreSheet();
    }
  });
  $("room-more-info-btn").addEventListener("click", () =>
    moreToggle("room-more-info"));
  $("room-more-participants-btn").addEventListener("click", () =>
    moreToggle("room-more-participants"));
  $("room-more-mod-btn").addEventListener("click", () =>
    moreToggle("room-more-mod-tools"));
  $("room-more-lock-btn").addEventListener("click", () =>
    setRoomLockSilence("locked", !currentRoomLocked));
  $("room-more-silence-btn").addEventListener("click", () =>
    setRoomLockSilence("silenced", !currentRoomSilenced));
  $("room-more-kickban-btn").addEventListener("click", () => {
    closeChatPanels();
    renderRoomUsers();
    $("room-users-panel").classList.remove("hidden");
  });
  $("room-more-coins-btn").addEventListener("click", () =>
    moreToggle("room-more-coins"));
  $("room-more-buy-btn").addEventListener("click", () => {
    closeChatPanels();
    walletReturnView = "room";
    openBuyCoins(true);
  });
  $("room-more-transfer-btn").addEventListener("click", () => {
    closeChatPanels();
    openTransferCoins();
  });
  $("room-more-appearance-btn").addEventListener("click", () =>
    moreToggle("room-more-appearance"));
  document.querySelectorAll("[data-chat-style]").forEach(btn =>
    btn.addEventListener("click", () => {
      hcPrefs.chatStyle = btn.dataset.chatStyle;
      savePrefs(); applyChatAppearance(); refreshRoomMoreSheet();
    }));
  document.querySelectorAll("[data-chat-font]").forEach(btn =>
    btn.addEventListener("click", () => {
      hcPrefs.chatFont = btn.dataset.chatFont;
      savePrefs(); applyChatAppearance(); refreshRoomMoreSheet();
    }));
  document.querySelectorAll("[data-chat-bg]").forEach(btn =>
    btn.addEventListener("click", () => {
      hcPrefs.chatBg = btn.dataset.chatBg;
      savePrefs(); applyChatAppearance(); refreshRoomMoreSheet();
    }));
  $("room-more-bubble-btn").addEventListener("click", () => {
    closeChatPanels();
    storeTab = "bubbles";
    walletReturnView = "room";
    openStore(true);
  });
  $("room-more-game-btn").addEventListener("click", () => {
    hcPrefs.gameDisplay =
      hcPrefs.gameDisplay === "mini" ? "full" : "mini";
    savePrefs(); applyChatAppearance(); refreshRoomMoreSheet();
    toast(hcPrefs.gameDisplay === "mini"
      ? "🎮 Mini game panel" : "🎮 Full game panel");
  });
  $("room-more-games-btn").addEventListener("click", () => {
    closeChatPanels();
    openRoomGames();
  });
  $("room-games-save-btn").addEventListener("click", saveRoomGames);
  $("room-more-welcome-btn").addEventListener("click", () => {
    closeChatPanels(); setRoomEntryText("welcome");
  });
  $("room-more-announcement-btn").addEventListener("click", () => {
    closeChatPanels(); setRoomEntryText("announcement");
  });
  $("room-more-leave-btn").addEventListener("click", () => leaveRoom());
  $("pm-more-friend-btn").addEventListener("click", sendFriendRequestFromPM);
  $("pm-more-close-btn").addEventListener("click", () => {
    const tab = activeChatTab();
    if (tab && tab.kind === "pm") closeChatTab(tab.key);
    else showView("friends");
  });
  // Tap outside closes the emoji panel / More sheet.
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".emoji-bar, .chat-more-sheet, .chat-action-bar, #room-emoji-btn, #pm-emoji-btn, #room-bar-more-btn"))
      closeChatPanels();
  });

  $("peoples-search").addEventListener("input", drawPeoples);
  $("friends-search").addEventListener("input", drawFriendSearch);
  $("peoples-online-only").addEventListener("change", drawPeoples);

  $("feed-post-btn").addEventListener("click", createPost);
  $("comment-send-btn").addEventListener("click", sendComment);
  $("comment-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendComment(); });

  $("up-back-btn").addEventListener("click", closeUserProfile);
  $("up-close-btn").addEventListener("click", closeUserProfile);
  $("up-friend-btn").addEventListener("click", async () => {
    if (!modalUser) return;
    if (incomingFriendRequests[modalUser.uid]) {
      await acceptRequest(modalUser.uid).catch(() => {});
      renderUserProfile();
    } else sendFriendRequest();
  });
  $("up-follow-btn").addEventListener("click", toggleFollow);
  $("up-pm-btn").addEventListener("click", () => { if (modalUser) openPM(modalUser.uid); });
  $("up-gift-btn").addEventListener("click", () => {
    if (modalUser) openGiftPicker({ uid: modalUser.uid, username: modalUser.username });
  });
  $("up-transfer-btn").addEventListener("click", openTransfer);
  $("up-buy-btn").addEventListener("click", () => {
    if (modalUser) openSellers(modalUser.uid, "user-profile");
  });
  $("up-report-btn").addEventListener("click", () => {
    if (modalUser) openHelp({ category: "User",
      message: "Report user @" + modalUser.username + ": " });
  });
  bindProfileTabs("data-my-tab", "my");
  bindProfileTabs("data-up-tab", "up");
  $("profile-edit-btn").addEventListener("click", () =>
    $("profile-edit-box").classList.toggle("hidden"));
  $("tc-submit-btn").addEventListener("click", submitTransferCoins);
  $("tc-cancel-btn").addEventListener("click", closeTransferCoins);
  $("tc-close-btn").addEventListener("click", closeTransferCoins);
  $("transfer-coins-modal").addEventListener("click", (e) => {
    if (e.target === $("transfer-coins-modal")) closeTransferCoins();
  });
  $("tc-mpin-create-btn").addEventListener("click", async () => {
    // Create-MPIN flow on top of the sheet; sheet stays open behind.
    if (await requireMpin("transfer coins")) {
      await refreshTcMpinState();
      toast("🔐 MPIN ready — tap Transfer to send your coins.");
    }
  });
  ["tc-amount", "tc-username", "tc-confirm-username", "tc-remarks", "tc-mpin"]
    .forEach(id => $(id).addEventListener("input", () => tcError("")));
  $("tc-mpin").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitTransferCoins();
  });

  $("profile-save-btn").addEventListener("click", saveProfile);
  $("cover-photo-btn").addEventListener("click", () =>
    $("cover-photo-input").click());
  $("avatar-photo-btn").addEventListener("click", () =>
    $("avatar-photo-input").click());
  $("cover-photo-input").addEventListener("change", (e) => {
    handleProfilePhoto("cover", e.target.files[0]);
    e.target.value = "";
  });
  $("avatar-photo-input").addEventListener("change", (e) => {
    handleProfilePhoto("avatar", e.target.files[0]);
    e.target.value = "";
  });
  $("cover-remove-btn").addEventListener("click", () =>
    removeProfilePhoto("cover"));
  $("avatar-remove-btn").addEventListener("click", () =>
    removeProfilePhoto("avatar"));
  $("admin-refresh-btn").addEventListener("click", () =>
    adminEditMode === "staff" && !isFounder()
      ? loadStaffEditData() : loadAdminData());
  $("admin-search").addEventListener("input", () => {
    if (canEditUsers()) renderAdminUsers();
  });
  $("admin-rooms-search").addEventListener("input", () => {
    if (requireFounder()) renderAdminRooms();
  });
  document.querySelectorAll("[data-admin-amount]").forEach(chip =>
    chip.addEventListener("click", () => {
      if (!requireFounder()) return;
      $("admin-coin-amount").value = chip.dataset.adminAmount;
      adminError("");
    }));
  $("admin-add-coins-btn").addEventListener("click", () => adminChangeCoins(1));
  $("admin-remove-coins-btn").addEventListener("click", () => adminChangeCoins(-1));
  document.querySelectorAll("[data-admin-reload]").forEach(btn =>
    btn.addEventListener("click", () =>
      adminChangeCoins(1, Number(btn.dataset.adminReload))));
  $("admin-reload-custom-btn").addEventListener("click", () => {
    if (!requireFounder()) return;
    const raw = $("admin-reload-amount").value.trim();
    const amount = Math.floor(Number(raw));
    if (!raw || !Number.isFinite(amount) || amount < 1)
      return adminError("Enter a reload amount of at least 1 coin.");
    adminError("");
    adminChangeCoins(1, amount);
  });
  $("admin-reload-amount").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("admin-reload-custom-btn").click();
  });
  document.querySelectorAll("[data-admin-role]").forEach(btn =>
    btn.addEventListener("click", () =>
      adminSetRole(btn.dataset.adminRole || null, btn)));
  $("admin-panel-refresh-btn").addEventListener("click", loadAdminPanelData);
  $("admin-panel-search").addEventListener("input", renderAdminPanelUsers);
  $("admin-panel-rooms-search").addEventListener("input", renderAdminPanelRooms);
  $("admin-panel-broadcast-btn").addEventListener("click", adminPanelBroadcast);
  $("staff-refresh-btn").addEventListener("click", loadStaffData);
  $("staff-search").addEventListener("input", renderStaffUsers);
  $("merchant-refresh-btn").addEventListener("click", loadMerchantData);
  $("merchant-sell-btn").addEventListener("click", merchantSell);
  $("merchant-sell-amount").addEventListener("input", updateMerchantCalcs);
  document.querySelectorAll("[data-merchant-tab]").forEach(btn =>
    btn.addEventListener("click", () =>
      showMerchantTab(btn.dataset.merchantTab)));
  document.querySelectorAll("[data-trail-tab]").forEach(btn =>
    btn.addEventListener("click", () => {
      merchantTrailTab = btn.dataset.trailTab;
      renderTrailTags();
    }));
  const trailInfoBtn = $("merchant-trail-info-btn");
  if (trailInfoBtn) trailInfoBtn.addEventListener("click", () =>
    $("trail-info-modal").classList.remove("hidden"));
  $("merchant-calc-npr").addEventListener("input", () =>
    syncSellCalculator("npr"));
  $("merchant-calc-credits").addEventListener("input", () =>
    syncSellCalculator("credits"));
  document.querySelectorAll("[data-calc-npr]").forEach(chip =>
    chip.addEventListener("click", () => {
      $("merchant-calc-npr").value = chip.dataset.calcNpr;
      syncSellCalculator("npr");
    }));
  $("merchant-calc-use-btn").addEventListener("click",
    useCalculatorInSellForm);
  $("merchant-coin-history-btn").addEventListener("click", () => {
    $("merchant-modal").classList.add("hidden");
    openCoinHistory();
  });
  $("merchant-mpin-btn").addEventListener("click", openMpinSecurity);
  $("mpin-submit-btn").addEventListener("click", mpinSubmit);
  $("mpin-cancel-btn").addEventListener("click", () => closeMpin(false));
  $("mpin-close-btn").addEventListener("click", () => closeMpin(false));
  $("mpin-forgot-btn").addEventListener("click", mpinShowForgot);
  ["mpin-entry", "mpin-confirm", "mpin-forgot-answer"].forEach(id =>
    $(id).addEventListener("keydown", e => {
      if (e.key === "Enter") mpinSubmit();
    }));
  $("merchant-admin-btn").addEventListener("click", () => {
    $("merchant-modal").classList.add("hidden");
    openAdminPanel();
  });
  $("notif-mark-all-btn").addEventListener("click", markAllNotificationsRead);
  $("help-submit-btn").addEventListener("click", submitHelpReport);
  $("admin-ban-btn").addEventListener("click", (e) => adminToggleBan(e.currentTarget));
  $("admin-rename-btn").addEventListener("click", (e) => adminRenameUser(e.currentTarget));
  $("admin-set-level-btn").addEventListener("click", () => adminSetLevelXP("level"));
  $("admin-set-xp-btn").addEventListener("click", () => adminSetLevelXP("xp"));
  $("admin-verified-btn").addEventListener("click", (e) => adminToggleVerified(e.currentTarget));
  $("admin-vip-grant-btn").addEventListener("click", adminGrantVip);
  $("admin-vip-revoke-btn").addEventListener("click", (e) => adminRevokeVip(e.currentTarget));
  $("admin-seller-limits-save").addEventListener("click", () => adminSaveSellerLimits(false));
  $("admin-seller-limits-clear").addEventListener("click", () => adminSaveSellerLimits(true));
  $("admin-set-country-btn").addEventListener("click", adminSetCountry);
  $("admin-set-email-btn").addEventListener("click", (e) => adminSetPendingEmail(e.currentTarget));
  $("admin-cancel-email-btn").addEventListener("click", (e) => adminCancelPendingEmail(e.currentTarget));
  const pendingEmailBtn = $("settings-pending-email-btn");
  if (pendingEmailBtn)
    pendingEmailBtn.addEventListener("click", completePendingEmailChange);
  $("admin-broadcast-btn").addEventListener("click", adminBroadcast);
  $("banned-ok-btn").addEventListener("click", () => {
    $("banned-screen").classList.add("hidden");
    bannedHandling = false;
    showAuth("login");
  });

  // Splash stays up until auth resolves: refresh never shows login
  // to a signed-in user. Remember-me defaults checked -> LOCAL
  // persistence at login; signup uses Firebase's LOCAL default.
  setTimeout(() => {
    if (!authResolved) { hideSplash(); $("auth-screen").classList.remove("hidden"); }
  }, 10000);
  auth.onAuthStateChanged((user) => {
    authResolved = true;
    if (user) {
      enterApp(user).catch(() => {
        hideSplash();
        $("app-screen").classList.add("hidden");
        $("auth-screen").classList.remove("hidden");
        showAuth("login");
      });
    } else leaveApp();
  });
}

document.addEventListener("DOMContentLoaded", init);
