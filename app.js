/* ============================================================
   HeyChum — Mig33-style social chat
   ------------------------------------------------------------
   HOW TO GO LIVE (real multi-user chat):
   Paste your Firebase config below, replacing the placeholder.
   Steps are in README.md. Until then the app runs in a fully
   working DEMO mode with simulated users — no setup needed.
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

const DEMO_MODE = !FIREBASE_CONFIG.apiKey || FIREBASE_CONFIG.apiKey.indexOf("PASTE") === 0;

/* ---------------- Static data ---------------- */
const ROOMS = [
  { id: "global",  name: "Global Lounge", icon: "🌍", color: "#ede9fe", desc: "Everyone welcome — say hello!", baseOnline: 128 },
  { id: "nepal",   name: "Nepal",         icon: "🇳🇵", color: "#fee2e2", desc: "Namaste! Nepali friends here", baseOnline: 86 },
  { id: "japan",   name: "Japan",         icon: "🇯🇵", color: "#fce7f3", desc: "Life in Japan, work & study", baseOnline: 64 },
  { id: "friends", name: "Make Friends",  icon: "🤝", color: "#dcfce7", desc: "New here? Find your people", baseOnline: 97 },
  { id: "music",   name: "Music",         icon: "🎵", color: "#dbeafe", desc: "Songs, singers & playlists", baseOnline: 45 },
  { id: "games",   name: "Games",         icon: "🎮", color: "#fef3c7", desc: "Gamers corner — squad up", baseOnline: 58 }
];

const AVATARS = ["😀","😎","🥰","🦁","🐼","🦊","🐯","🌸","⭐","🔥","🎧","⚽"];
const COLORS = ["#8b5cf6","#ec4899","#2563eb","#16a34a","#f59e0b","#dc2626","#0891b2","#db2777"];
const EMOJIS = ["😀","😂","🥰","😍","😎","🤔","😴","🥳","😭","🔥","❤️","💯","👍","👏","🙏","🎉","🌹","☕","🍜","⚽","🎵","⭐","🌙","☀️","🐼","🦁","🍀","💎","👑","🚀","😜","🤗"];

const GIFTS = [
  { id: "rose",    emoji: "🌹", name: "Rose",    price: 10 },
  { id: "coffee",  emoji: "☕", name: "Coffee",  price: 15 },
  { id: "heart",   emoji: "❤️", name: "Heart",   price: 20 },
  { id: "cake",    emoji: "🍰", name: "Cake",    price: 30 },
  { id: "crown",   emoji: "👑", name: "Crown",   price: 100 },
  { id: "diamond", emoji: "💎", name: "Diamond", price: 250 }
];

/* Simulated users for DEMO mode */
const DEMO_USERS = [
  { nick: "Sita_KTM",   avatar: "🌸", color: "#ec4899", level: 14, bio: "From Kathmandu, living in Tokyo 🇯🇵" },
  { nick: "Rajesh99",   avatar: "🦁", color: "#f59e0b", level: 22, bio: "Mig33 old user, back again!" },
  { nick: "YukiChan",   avatar: "🐼", color: "#0891b2", level: 9,  bio: "Learning English, be nice please" },
  { nick: "BikashNP",   avatar: "😎", color: "#2563eb", level: 17, bio: "Student life in Osaka" },
  { nick: "PriyaQueen", avatar: "⭐", color: "#db2777", level: 31, bio: "Gift me a crown 👑" },
  { nick: "Hiro_Tokyo", avatar: "🎧", color: "#16a34a", level: 12, bio: "Music lover, DJ on weekends" },
  { nick: "Anisha",     avatar: "🥰", color: "#8b5cf6", level: 7,  bio: "New here, hi everyone!" },
  { nick: "GamerDip",   avatar: "🔥", color: "#dc2626", level: 19, bio: "PUBG squad leader" },
  { nick: "MayaSmile",  avatar: "😀", color: "#16a34a", level: 11, bio: "Smile, it confuses people 😊" },
  { nick: "KenjiSan",   avatar: "🦊", color: "#2563eb", level: 15, bio: "Salaryman by day, chatter by night" },
  { nick: "SunitaR",    avatar: "🌸", color: "#f59e0b", level: 8,  bio: "Pokhara girl 🌄" },
  { nick: "ArjunPro",   avatar: "⚽", color: "#0891b2", level: 26, bio: "Football is life" }
];

const DEMO_LINES = [
  "hello everyone 👋", "hi hi! how is everyone today?", "anyone from Nepal here? 🇳🇵",
  "good evening all 🌙", "I just leveled up!! 🎉", "who wants to be friends?",
  "this room is fun 😂", "namaste 🙏", "what are you all doing?",
  "send me a rose please 🌹", "lol that was funny", "new here, be nice 😊",
  "Japan weather is so cold today 🥶", "who is online now?", "good morning ☀️",
  "I miss old Mig33 days", "level up party!! 🥳", "anyone studying Japanese?",
  "my shift just finished, finally free", "hello from Tokyo!", "hello from Kathmandu!",
  "gift for the room ❤️", "who likes music? 🎵", "nice to meet you all",
  "brb, making tea ☕", "back! did I miss anything?", "haha 😂😂",
  "welcome new friends 🤝", "what's your level?", "almost level 20, let's gooo 🔥"
];

const DEMO_PM_REPLIES = [
  "hey! thanks for messaging 😊", "hi hi! where are you from?",
  "I'm good, how about you?", "nice to meet you!", "haha 😂",
  "are you new on HeyChum?", "let's chat in the room too!",
  "what do you do in Japan?", "cool! tell me more", "😊😊"
];

/* ---------------- State ---------------- */
let me = null;              // {nick, avatar, color, bio, xp, credits}
let currentRoom = null;     // room object or null
let currentPM = null;       // user object or null
let giftTarget = null;      // user object or null (= whole room)
let profileUser = null;
let demoTimer = null;
let roomUsers = {};         // nick -> user (current room)
let pmThreads = {};         // nick -> {user, messages:[], last}
let db = null;              // Firebase database ref root
let firebaseListeners = []; // refs to detach

const $ = (id) => document.getElementById(id);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const now = () => Date.now();

function levelFromXP(xp) { return Math.floor(Math.sqrt(xp / 50)) + 1; }
function xpForLevel(level) { return 50 * (level - 1) * (level - 1); }
function xpProgress(xp) {
  const lvl = levelFromXP(xp);
  const cur = xpForLevel(lvl), next = xpForLevel(lvl + 1);
  return Math.min(100, Math.round(((xp - cur) / (next - cur)) * 100));
}
function timeStr(ts) {
  const d = new Date(ts);
  let h = d.getHours(); const m = ("0" + d.getMinutes()).slice(-2);
  const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return h + ":" + m + " " + ap;
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------------- Persistence ---------------- */
function saveMe() { if (me) localStorage.setItem("heychum_me", JSON.stringify(me)); }
function loadMe() {
  try { return JSON.parse(localStorage.getItem("heychum_me")); } catch (e) { return null; }
}
function savePMs() { localStorage.setItem("heychum_pms", JSON.stringify(pmThreads)); }
function loadPMs() {
  try { pmThreads = JSON.parse(localStorage.getItem("heychum_pms")) || {}; } catch (e) { pmThreads = {}; }
}

/* ---------------- Toast ---------------- */
let toastTimer = null;
function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
}

/* ---------------- Screens ---------------- */
function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}

/* ---------------- Login ---------------- */
let chosenAvatar = AVATARS[0];
let chosenColor = COLORS[0];

function buildPickers() {
  const ap = $("avatar-picker");
  AVATARS.forEach((a) => {
    const b = document.createElement("button");
    b.className = "avatar-opt" + (a === chosenAvatar ? " selected" : "");
    b.textContent = a;
    b.onclick = () => {
      chosenAvatar = a;
      ap.querySelectorAll(".avatar-opt").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
    };
    ap.appendChild(b);
  });
  const cp = $("color-picker");
  COLORS.forEach((c) => {
    const b = document.createElement("button");
    b.className = "color-opt" + (c === chosenColor ? " selected" : "");
    b.style.background = c;
    b.onclick = () => {
      chosenColor = c;
      cp.querySelectorAll(".color-opt").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
    };
    cp.appendChild(b);
  });
}

function enterApp() {
  const nick = $("nick-input").value.trim().replace(/\s+/g, "_");
  if (nick.length < 2) { $("login-error").textContent = "Please choose a nickname (at least 2 characters)."; return; }
  const saved = loadMe();
  if (saved && saved.nick === nick) {
    me = saved;
    me.avatar = chosenAvatar; me.color = chosenColor;
  } else {
    me = { nick: nick, avatar: chosenAvatar, color: chosenColor, bio: "", xp: 0, credits: 500 };
  }
  saveMe();
  loadPMs();
  initBackend();
  renderRooms();
  showScreen("screen-rooms");
  toast("Welcome, " + me.nick + "! 🎉");
}

/* ---------------- Backend (Firebase or Demo) ---------------- */
function initBackend() {
  if (DEMO_MODE) { $("demo-banner").classList.remove("hidden"); return; }
  try {
    firebase.initializeApp(FIREBASE_CONFIG);
    db = firebase.database();
  } catch (e) {
    console.warn("Firebase init failed, falling back to demo mode.", e);
    $("demo-banner").classList.remove("hidden");
  }
}
const LIVE = () => !DEMO_MODE && db !== null;

function detachFirebase() {
  firebaseListeners.forEach((ref) => ref.off());
  firebaseListeners = [];
}

/* ---------------- Rooms screen ---------------- */
function onlineCount(room) {
  if (LIVE()) return room.liveOnline != null ? room.liveOnline : "—";
  return room.baseOnline + Math.floor(Math.random() * 15) - 5;
}

function renderRooms() {
  $("credits-badge").textContent = "🪙 " + me.credits;
  $("me-avatar").textContent = me.avatar;
  $("me-avatar").style.background = me.color + "33";
  $("me-name").textContent = me.nick;
  $("me-name").style.color = me.color;
  $("me-xp-bar").style.width = xpProgress(me.xp) + "%";
  $("me-level").textContent = "Level " + levelFromXP(me.xp) + " · " + me.xp + " XP";

  const today = new Date().toDateString();
  const claimed = localStorage.getItem("heychum_bonus_date") === today;
  const dailyBtn = $("btn-daily");
  dailyBtn.disabled = claimed;
  dailyBtn.textContent = claimed ? "🎁 Claimed ✓" : "🎁 Daily Bonus";

  const list = $("room-list");
  list.innerHTML = "";
  ROOMS.forEach((room) => {
    const card = document.createElement("button");
    card.className = "room-card";
    card.innerHTML =
      '<span class="room-icon" style="background:' + room.color + '">' + room.icon + "</span>" +
      '<span class="room-info"><span class="room-name">' + esc(room.name) + "</span><br>" +
      '<span class="room-desc">' + esc(room.desc) + "</span></span>" +
      '<span class="room-online">' + onlineCount(room) + " online</span>";
    card.onclick = () => joinRoom(room);
    list.appendChild(card);
  });

  renderPMList();
}

function renderPMList() {
  const list = $("pm-list");
  const nicks = Object.keys(pmThreads);
  if (!nicks.length) {
    list.innerHTML = '<p class="empty-note">No private chats yet. Tap a user inside a room to message them.</p>';
    return;
  }
  list.innerHTML = "";
  nicks.sort((a, b) => (pmThreads[b].lastTs || 0) - (pmThreads[a].lastTs || 0)).forEach((nick) => {
    const t = pmThreads[nick];
    const card = document.createElement("button");
    card.className = "pm-card";
    card.innerHTML =
      '<span class="pm-avatar" style="background:' + t.user.color + '33">' + t.user.avatar + "</span>" +
      '<span class="pm-info"><span class="pm-name">' + esc(nick) + "</span><br>" +
      '<span class="pm-last">' + esc(t.last || "") + "</span></span>" +
      '<span class="level-badge">Lv ' + t.user.level + "</span>";
    card.onclick = () => openPM(t.user);
    list.appendChild(card);
  });
}

function claimDaily() {
  const today = new Date().toDateString();
  if (localStorage.getItem("heychum_bonus_date") === today) { toast("Already claimed today. Come back tomorrow! 🌙"); return; }
  localStorage.setItem("heychum_bonus_date", today);
  me.credits += 200;
  saveMe(); renderRooms();
  toast("+200 credits! 🪙 Balance: " + me.credits);
}

/* ---------------- XP ---------------- */
function gainXP(amount) {
  const before = levelFromXP(me.xp);
  me.xp += amount;
  const after = levelFromXP(me.xp);
  saveMe();
  if (after > before) {
    toast("🎉 Level up! You are now Level " + after);
    if (currentRoom) systemMessage("🎉 " + me.nick + " reached Level " + after + "!", false);
  }
}

/* ---------------- Chat rendering ---------------- */
function clearMessages() { $("messages").innerHTML = ""; }
function scrollMessages() {
  const m = $("messages");
  m.scrollTop = m.scrollHeight;
}

function systemMessage(text, isGift) {
  const wrap = document.createElement("div");
  wrap.className = "msg system";
  wrap.innerHTML = '<div class="system-note' + (isGift ? " gift" : "") + '">' + esc(text) + "</div>";
  $("messages").appendChild(wrap);
  scrollMessages();
}

function renderMessage(msg) {
  // msg: {nick, avatar, color, level, text, ts}
  const mine = msg.nick === me.nick;
  const wrap = document.createElement("div");
  wrap.className = "msg" + (mine ? " mine" : "");
  wrap.innerHTML =
    '<button class="msg-avatar" style="background:' + msg.color + '33">' + msg.avatar + "</button>" +
    '<div class="msg-body">' +
      '<div class="msg-meta"><span class="msg-nick" style="color:' + msg.color + '">' + esc(msg.nick) + "</span>" +
      '<span class="level-badge">Lv ' + msg.level + "</span><span>" + timeStr(msg.ts) + "</span></div>" +
      '<div class="msg-bubble">' + esc(msg.text) + "</div>" +
    "</div>";
  const user = { nick: msg.nick, avatar: msg.avatar, color: msg.color, level: msg.level, bio: msg.bio || "" };
  wrap.querySelector(".msg-avatar").onclick = () => openProfile(user);
  wrap.querySelector(".msg-nick").onclick = () => openProfile(user);
  $("messages").appendChild(wrap);
  scrollMessages();
}

function renderUserPanel() {
  const list = $("user-list");
  list.innerHTML = "";
  Object.values(roomUsers).sort((a, b) => b.level - a.level).forEach((u) => {
    const chip = document.createElement("button");
    chip.className = "user-chip";
    chip.innerHTML =
      '<span class="chip-avatar" style="background:' + u.color + '33">' + u.avatar + "</span>" +
      esc(u.nick) + ' <span class="level-badge">Lv ' + u.level + "</span>";
    chip.onclick = () => openProfile(u);
    list.appendChild(chip);
  });
  if (currentRoom) {
    $("chat-subtitle").textContent = Object.keys(roomUsers).length + " chatting now · tap 👥 for users";
  }
}

/* ---------------- Rooms: join / leave ---------------- */
function joinRoom(room) {
  currentRoom = room; currentPM = null;
  $("chat-title").textContent = room.icon + " " + room.name;
  $("btn-users").style.visibility = "visible";
  $("user-panel").classList.add("hidden");
  $("emoji-panel").classList.add("hidden");
  clearMessages();
  showScreen("screen-chat");
  systemMessage("Welcome to " + room.name + "! Be kind and have fun 💬", false);

  if (LIVE()) joinRoomLive(room); else joinRoomDemo(room);
}

function leaveChat() {
  stopDemo();
  detachFirebase();
  if (LIVE() && currentRoom) {
    db.ref("rooms/" + currentRoom.id + "/users/" + me.nick).remove();
  }
  currentRoom = null; currentPM = null; roomUsers = {};
  renderRooms();
  showScreen("screen-rooms");
}

/* ----- Demo room ----- */
function joinRoomDemo(room) {
  roomUsers = {};
  roomUsers[me.nick] = { nick: me.nick, avatar: me.avatar, color: me.color, level: levelFromXP(me.xp), bio: me.bio };
  const shuffled = DEMO_USERS.slice().sort(() => Math.random() - 0.5);
  shuffled.slice(0, 7).forEach((u) => { roomUsers[u.nick] = u; });
  renderUserPanel();

  // Seed a little history so the room feels alive
  const others = Object.values(roomUsers).filter((u) => u.nick !== me.nick);
  for (let i = 0; i < 5; i++) {
    const u = pick(others);
    renderMessage({ nick: u.nick, avatar: u.avatar, color: u.color, level: u.level, bio: u.bio, text: pick(DEMO_LINES), ts: now() - (5 - i) * 60000 });
  }
  setTimeout(() => systemMessage("👋 " + pick(others).nick + " says welcome, " + me.nick + "!", false), 1200);

  stopDemo();
  demoTimer = setInterval(() => {
    if (!currentRoom) return;
    const u = pick(Object.values(roomUsers).filter((x) => x.nick !== me.nick));
    if (Math.random() < 0.12) {
      const g = pick(GIFTS);
      const target = pick(Object.values(roomUsers));
      systemMessage(u.avatar + " " + u.nick + " sent " + g.emoji + " " + g.name + " to " + target.nick + "!", true);
    } else {
      renderMessage({ nick: u.nick, avatar: u.avatar, color: u.color, level: u.level, bio: u.bio, text: pick(DEMO_LINES), ts: now() });
    }
  }, 4200);
}
function stopDemo() { if (demoTimer) { clearInterval(demoTimer); demoTimer = null; } }

/* ----- Live (Firebase) room ----- */
function joinRoomLive(room) {
  roomUsers = {};
  const usersRef = db.ref("rooms/" + room.id + "/users");
  const myRef = usersRef.child(me.nick);
  myRef.set({ nick: me.nick, avatar: me.avatar, color: me.color, level: levelFromXP(me.xp), bio: me.bio || "" });
  myRef.onDisconnect().remove();

  usersRef.on("value", (snap) => {
    roomUsers = snap.val() || {};
    renderUserPanel();
  });
  firebaseListeners.push(usersRef);

  const msgsRef = db.ref("rooms/" + room.id + "/messages").limitToLast(60);
  msgsRef.on("child_added", (snap) => {
    const m = snap.val();
    if (m.system) systemMessage(m.text, !!m.gift);
    else renderMessage(m);
  });
  firebaseListeners.push(msgsRef);
}

/* ---------------- Private messages ---------------- */
function openPM(user) {
  if (user.nick === me.nick) { openProfile(user); return; }
  stopDemo(); detachFirebase();
  if (LIVE() && currentRoom) db.ref("rooms/" + currentRoom.id + "/users/" + me.nick).remove();
  currentRoom = null; currentPM = user;
  $("chat-title").textContent = user.avatar + " " + user.nick;
  $("chat-subtitle").textContent = "Level " + user.level + " · private chat";
  $("btn-users").style.visibility = "hidden";
  $("user-panel").classList.add("hidden");
  $("emoji-panel").classList.add("hidden");
  clearMessages();
  showScreen("screen-chat");
  closeModal("modal-profile");

  if (!pmThreads[user.nick]) {
    pmThreads[user.nick] = { user: user, messages: [], last: "", lastTs: 0 };
    savePMs();
  }
  if (LIVE()) openPMLive(user);
  else {
    pmThreads[user.nick].messages.forEach(renderMessage);
    if (!pmThreads[user.nick].messages.length) {
      systemMessage("Say hello to " + user.nick + "! 💌", false);
    }
  }
}

function pmKey(a, b) { return [a, b].sort().join("__"); }
function openPMLive(user) {
  const ref = db.ref("pm/" + pmKey(me.nick, user.nick) + "/messages").limitToLast(80);
  ref.on("child_added", (snap) => {
    const m = snap.val();
    if (m.system) systemMessage(m.text, !!m.gift);
    else renderMessage(m);
    rememberPM(user, m);
  });
  firebaseListeners.push(ref);
}

function rememberPM(user, msg) {
  if (!pmThreads[user.nick]) pmThreads[user.nick] = { user: user, messages: [], last: "", lastTs: 0 };
  const t = pmThreads[user.nick];
  t.user = user;
  if (!LIVE()) t.messages.push(msg);
  t.last = (msg.nick === me.nick ? "You: " : "") + msg.text;
  t.lastTs = msg.ts;
  savePMs();
}

/* ---------------- Sending ---------------- */
function myMsg(text) {
  return { nick: me.nick, avatar: me.avatar, color: me.color, level: levelFromXP(me.xp), bio: me.bio || "", text: text, ts: now() };
}

function sendMessage() {
  const input = $("msg-input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  $("emoji-panel").classList.add("hidden");
  const msg = myMsg(text);
  gainXP(5);

  if (currentRoom) {
    if (LIVE()) db.ref("rooms/" + currentRoom.id + "/messages").push(msg);
    else {
      renderMessage(msg);
      maybeDemoReply();
    }
  } else if (currentPM) {
    if (LIVE()) {
      db.ref("pm/" + pmKey(me.nick, currentPM.nick) + "/messages").push(msg);
    } else {
      renderMessage(msg);
      rememberPM(currentPM, msg);
      const partner = currentPM;
      setTimeout(() => {
        if (!currentPM || currentPM.nick !== partner.nick) return;
        const reply = { nick: partner.nick, avatar: partner.avatar, color: partner.color, level: partner.level, bio: partner.bio || "", text: pick(DEMO_PM_REPLIES), ts: now() };
        renderMessage(reply);
        rememberPM(partner, reply);
      }, 1400 + Math.random() * 1600);
    }
  }
}

function maybeDemoReply() {
  if (Math.random() > 0.55) return;
  const others = Object.values(roomUsers).filter((u) => u.nick !== me.nick);
  if (!others.length) return;
  const u = pick(others);
  setTimeout(() => {
    if (!currentRoom) return;
    renderMessage({ nick: u.nick, avatar: u.avatar, color: u.color, level: u.level, bio: u.bio, text: pick(DEMO_LINES), ts: now() });
  }, 1500 + Math.random() * 2000);
}

/* ---------------- Gifts ---------------- */
function openGiftModal(target) {
  giftTarget = target || null;
  $("gift-to").textContent = giftTarget
    ? "To: " + giftTarget.avatar + " " + giftTarget.nick
    : (currentPM ? "To: " + currentPM.avatar + " " + currentPM.nick : "To: everyone in " + (currentRoom ? currentRoom.name : "the room"));
  $("gift-balance").textContent = "🪙 " + me.credits;
  $("gift-error").textContent = "";
  const grid = $("gift-grid");
  grid.innerHTML = "";
  GIFTS.forEach((g) => {
    const b = document.createElement("button");
    b.className = "gift-item";
    b.innerHTML = '<span class="gift-emoji">' + g.emoji + '</span><span class="gift-name">' + g.name + '</span><span class="gift-price">🪙 ' + g.price + "</span>";
    b.onclick = () => sendGift(g);
    grid.appendChild(b);
  });
  $("modal-gift").classList.remove("hidden");
}

function sendGift(gift) {
  if (me.credits < gift.price) {
    $("gift-error").textContent = "Not enough credits! Claim your daily bonus 🎁";
    return;
  }
  me.credits -= gift.price;
  saveMe();
  gainXP(10);
  closeModal("modal-gift");

  const targetName = giftTarget ? giftTarget.nick : (currentPM ? currentPM.nick : "the room");
  const text = me.avatar + " " + me.nick + " sent " + gift.emoji + " " + gift.name + " to " + targetName + "!";

  if (currentRoom) {
    if (LIVE()) db.ref("rooms/" + currentRoom.id + "/messages").push({ system: true, gift: true, text: text, ts: now() });
    else {
      systemMessage(text, true);
      const others = Object.values(roomUsers).filter((u) => u.nick !== me.nick);
      if (others.length && Math.random() < 0.8) {
        const u = giftTarget && roomUsers[giftTarget.nick] ? giftTarget : pick(others);
        setTimeout(() => {
          if (!currentRoom) return;
          renderMessage({ nick: u.nick, avatar: u.avatar, color: u.color, level: u.level, bio: u.bio, text: "thank you for the " + gift.emoji + " !! 🥰", ts: now() });
        }, 1300);
      }
    }
  } else if (currentPM) {
    if (LIVE()) db.ref("pm/" + pmKey(me.nick, currentPM.nick) + "/messages").push({ system: true, gift: true, text: text, ts: now() });
    else {
      systemMessage(text, true);
      const partner = currentPM;
      setTimeout(() => {
        if (!currentPM || currentPM.nick !== partner.nick) return;
        const reply = { nick: partner.nick, avatar: partner.avatar, color: partner.color, level: partner.level, bio: partner.bio || "", text: "wow, thank you for the " + gift.emoji + " " + gift.name + "! 🥰", ts: now() };
        renderMessage(reply);
        rememberPM(partner, reply);
      }, 1300);
    }
  }
  toast(gift.emoji + " " + gift.name + " sent! Balance: 🪙 " + me.credits);
}

/* ---------------- Profile ---------------- */
function openProfile(user) {
  profileUser = user;
  const isMe = user.nick === me.nick;
  $("profile-avatar").textContent = isMe ? me.avatar : user.avatar;
  $("profile-avatar").style.background = (isMe ? me.color : user.color) + "33";
  $("profile-name").textContent = user.nick;
  $("profile-name").style.color = isMe ? me.color : user.color;
  $("profile-level").textContent = "⭐ Level " + (isMe ? levelFromXP(me.xp) : user.level) + (isMe ? " · 🪙 " + me.credits + " credits" : "");
  $("profile-bio").textContent = (isMe ? me.bio : user.bio) || "No bio yet.";
  $("profile-edit").classList.toggle("hidden", !isMe);
  $("profile-actions").classList.toggle("hidden", isMe);
  if (isMe) $("bio-input").value = me.bio || "";
  $("modal-profile").classList.remove("hidden");
}

function saveBio() {
  me.bio = $("bio-input").value.trim();
  saveMe();
  $("profile-bio").textContent = me.bio || "No bio yet.";
  toast("Bio saved ✓");
}

function closeModal(id) { $(id).classList.add("hidden"); }

/* ---------------- Emoji picker ---------------- */
function buildEmojiPanel() {
  const panel = $("emoji-panel");
  EMOJIS.forEach((e) => {
    const b = document.createElement("button");
    b.textContent = e;
    b.onclick = () => { $("msg-input").value += e; $("msg-input").focus(); };
    panel.appendChild(b);
  });
}

/* ---------------- Wire up ---------------- */
document.addEventListener("DOMContentLoaded", () => {
  buildPickers();
  buildEmojiPanel();

  const saved = loadMe();
  if (saved) {
    $("nick-input").value = saved.nick;
    chosenAvatar = saved.avatar || chosenAvatar;
    chosenColor = saved.color || chosenColor;
    buildPickersRefresh();
  }

  $("btn-enter").onclick = enterApp;
  $("nick-input").addEventListener("keydown", (e) => { if (e.key === "Enter") enterApp(); });
  $("btn-daily").onclick = claimDaily;
  $("btn-my-profile").onclick = () => openProfile({ nick: me.nick });
  $("btn-back").onclick = leaveChat;
  $("btn-users").onclick = () => $("user-panel").classList.toggle("hidden");
  $("btn-send").onclick = sendMessage;
  $("msg-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendMessage(); });
  $("btn-emoji").onclick = () => $("emoji-panel").classList.toggle("hidden");
  $("btn-gift").onclick = () => openGiftModal(currentPM || null);
  $("btn-save-bio").onclick = saveBio;
  $("btn-profile-pm").onclick = () => { if (profileUser) openPM(profileUser); };
  $("btn-profile-gift").onclick = () => { closeModal("modal-profile"); openGiftModal(profileUser); };

  document.querySelectorAll("[data-close]").forEach((b) => {
    b.onclick = () => closeModal(b.getAttribute("data-close"));
  });
  document.querySelectorAll(".modal").forEach((m) => {
    m.addEventListener("click", (e) => { if (e.target === m) m.classList.add("hidden"); });
  });

  // Keep room online counts feeling alive in demo mode
  setInterval(() => {
    if (DEMO_MODE && $("screen-rooms").classList.contains("active") && me) renderRooms();
  }, 30000);
});

function buildPickersRefresh() {
  $("avatar-picker").innerHTML = "";
  $("color-picker").innerHTML = "";
  buildPickers();
}
