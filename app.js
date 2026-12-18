/* ============================================================
   HeyChum v2 — Mig33/MigX-style social chat with real accounts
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
const ROOMS = [
  { id: "global",  name: "Global Lounge", icon: "🌍", color: "#3b2d6b", desc: "Everyone welcome — say hello!" },
  { id: "nepal",   name: "Nepal",         icon: "🇳🇵", color: "#5b2333", desc: "Namaste! Nepali friends here" },
  { id: "japan",   name: "Japan",         icon: "🇯🇵", color: "#5b2a4a", desc: "Life in Japan, work & study" },
  { id: "friends", name: "Make Friends",  icon: "🤝", color: "#1e4634", desc: "New here? Find your people" },
  { id: "music",   name: "Music",         icon: "🎵", color: "#1e3a5f", desc: "Songs, singers & playlists" },
  { id: "games",   name: "Games",         icon: "🎮", color: "#57451a", desc: "Gamers corner — squad up" }
];
const GIFTS = [
  { id: "rose",    emoji: "🌹", name: "Rose",    price: 10 },
  { id: "coffee",  emoji: "☕", name: "Coffee",  price: 15 },
  { id: "heart",   emoji: "❤️", name: "Heart",   price: 20 },
  { id: "cake",    emoji: "🍰", name: "Cake",    price: 30 },
  { id: "crown",   emoji: "👑", name: "Crown",   price: 100 },
  { id: "diamond", emoji: "💎", name: "Diamond", price: 250 }
];
const AVATARS = ["😀","😎","🥰","😇","🤩","😺","🦁","🐼","🦊","🐸","🌸","⭐","🔥","💎","🎧","⚽","🚀","🍀","🦋","🐯"];
const COLORS = ["#ff2e7e","#2563eb","#7c3aed","#059669","#d97706","#dc2626","#0891b2","#db2777"];
const EMOJIS = ["😀","😂","🥰","😍","😎","🤔","😢","😡","👍","👏","🙏","🔥","❤️","💔","🎉","🌹","☕","🍰","👑","💎","⭐","🌙","☀️","🇳🇵","🇯🇵","👋","🤝","💪","🎵","⚽","🚀","😴"];
const COUNTRIES = [
  ["Nepal","🇳🇵"],["Japan","🇯🇵"],["India","🇮🇳"],["Bangladesh","🇧🇩"],["Pakistan","🇵🇰"],
  ["Sri Lanka","🇱🇰"],["Bhutan","🇧🇹"],["Myanmar","🇲🇲"],["Thailand","🇹🇭"],["Vietnam","🇻🇳"],
  ["Philippines","🇵🇭"],["Indonesia","🇮🇩"],["Malaysia","🇲🇾"],["Singapore","🇸🇬"],["China","🇨🇳"],
  ["South Korea","🇰🇷"],["Australia","🇦🇺"],["United States","🇺🇸"],["United Kingdom","🇬🇧"],
  ["Canada","🇨🇦"],["Germany","🇩🇪"],["France","🇫🇷"],["Italy","🇮🇹"],["Spain","🇪🇸"],
  ["UAE","🇦🇪"],["Qatar","🇶🇦"],["Saudi Arabia","🇸🇦"],["Kuwait","🇰🇼"],["Brazil","🇧🇷"],["Other","🌍"]
];
const flagOf = (country) => (COUNTRIES.find(c => c[0] === country) || ["","🌍"])[1];

/* ---------------- State ---------------- */
let me = null;            // my profile object (users/{uid})
let myUid = null;
let currentRoom = null;
let currentPM = null;     // {uid, username, avatar, color, level}
let modalUser = null;     // user shown in profile modal {uid, ...profile}
let giftTarget = null;    // {uid, username} or null = room gift picker chooses
let commentsPostId = null;
let allUsers = {};        // uid -> profile (for peoples/leaderboard)
let listeners = [];       // {ref, event} to detach on view change
let roomCounts = {};      // roomId -> online count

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
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
}
const loading = (on) => $("loading").classList.toggle("hidden", !on);

function listen(ref, event, cb) {
  ref.on(event, cb);
  listeners.push({ ref, event });
}
function detachAll() {
  listeners.forEach(l => l.ref.off(l.event));
  listeners = [];
}
function avatarHTML(user, cls) {
  const color = (user && user.color) || "#2a3460";
  const emoji = (user && user.avatar) || "😀";
  const dot = user && "online" in user
    ? `<span class="online-dot${user.online ? "" : " off"}"></span>` : "";
  return `<div class="avatar ${cls || ""}" style="background:${esc(color)}44">${esc(emoji)}${dot}</div>`;
}
function roleBadge(role, large) {
  if (role === "founder")
    return `<span class="role-badge founder${large ? " large" : ""}">👑 Founder</span>`;
  if (role === "admin")
    return `<span class="role-badge admin${large ? " large" : ""}">⭐ Admin</span>`;
  return "";
}
function scrollBottom(el) { el.scrollTop = el.scrollHeight; }

/* ---------------- Auth screens ---------------- */
function fillCountries() {
  $("su-country").innerHTML = COUNTRIES.map(([name, flag]) =>
    `<option value="${esc(name)}"${name === "Nepal" ? " selected" : ""}>${flag} ${esc(name)}</option>`).join("");
}
function showAuth(which) {
  $("login-card").classList.toggle("hidden", which !== "login");
  $("signup-card").classList.toggle("hidden", which !== "signup");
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

async function doSignup() {
  authError("signup-error", "");
  const username = $("su-username").value.trim().toLowerCase();
  const password = $("su-password").value;
  const email = $("su-email").value.trim();
  const gender = $("su-gender").value;
  const country = $("su-country").value;
  const dob = $("su-dob").value;
  const referral = $("su-referral").value.trim().toLowerCase();

  if (!/^[a-z0-9_]{3,20}$/.test(username))
    return authError("signup-error", "Username must be 3–20 characters: letters, numbers or _ only.");
  if (password.length < 6)
    return authError("signup-error", "Password must be at least 6 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return authError("signup-error", "Please enter a valid email address.");
  if (!dob)
    return authError("signup-error", "Please enter your date of birth.");
  const age = (Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000);
  if (age < 13)
    return authError("signup-error", "You must be at least 13 years old to join HeyChum.");
  if (!$("su-agree").checked)
    return authError("signup-error", "Please agree to the Terms of Service.");

  loading(true);
  try {
    const taken = await db.ref("usernames/" + username).once("value");
    if (taken.exists()) {
      loading(false);
      return authError("signup-error", "That username is already taken. Try another one.");
    }
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    const uid = cred.user.uid;
    const profile = {
      username, email, gender, country, dob, referral: referral || "",
      avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      bio: "", xp: 0, level: 1, credits: 500,
      giftsReceived: 0, friends: {},
      createdAt: now(), lastSeen: now(), online: true,
      lastDailyBonus: "", lastSpin: ""
    };
    await db.ref("users/" + uid).set(profile);
    await db.ref("usernames/" + username).set({ uid, email });
    toast("Welcome to HeyChum, " + username + "! 🎉");
    // onAuthStateChanged takes it from here
  } catch (e) {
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
    const email = snap.val().email;
    const persistence = $("login-remember").checked
      ? firebase.auth.Auth.Persistence.LOCAL
      : firebase.auth.Auth.Persistence.SESSION;
    await auth.setPersistence(persistence);
    await auth.signInWithEmailAndPassword(email, password);
  } catch (e) {
    authError("login-error", friendlyAuthError(e));
  } finally {
    loading(false);
  }
}

async function doLogout() {
  try {
    if (myUid) await db.ref("users/" + myUid).update({ online: false, lastSeen: now() });
  } catch (e) { /* ignore */ }
  detachAll();
  await auth.signOut();
}

/* ---------------- Presence & session ---------------- */
function setupPresence() {
  const myRef = db.ref("users/" + myUid);
  db.ref(".info/connected").on("value", (snap) => {
    if (snap.val() === true) {
      myRef.onDisconnect().update({ online: false, lastSeen: firebase.database.ServerValue.TIMESTAMP });
      myRef.update({ online: true, lastSeen: now() });
      if (currentRoom) joinRoomPresence(currentRoom);
    }
  });
}

async function enterApp(user) {
  myUid = user.uid;
  const snap = await db.ref("users/" + myUid).once("value");
  if (!snap.exists()) {
    // Auth account exists but profile missing (interrupted signup) — create a basic one.
    const base = (user.email || "user").split("@")[0].replace(/[^a-z0-9_]/gi, "").toLowerCase() || "user";
    me = {
      username: base, email: user.email || "", gender: "Other", country: "Nepal", dob: "",
      referral: "", avatar: "😀", color: COLORS[0], bio: "", xp: 0, level: 1, credits: 500,
      giftsReceived: 0, friends: {}, createdAt: now(), lastSeen: now(), online: true,
      lastDailyBonus: "", lastSpin: ""
    };
    await db.ref("users/" + myUid).set(me);
    await db.ref("usernames/" + base).set({ uid: myUid, email: user.email || "" });
  } else {
    me = snap.val();
  }
  me.friends = me.friends || {};
  $("auth-screen").classList.add("hidden");
  $("app-screen").classList.remove("hidden");
  setupPresence();
  // Keep my profile fresh (credits/xp/friends change from many places)
  db.ref("users/" + myUid).on("value", (s) => {
    if (s.exists()) { me = s.val(); me.friends = me.friends || {}; renderMe(); }
  });
  // Friend request badge
  db.ref("friendRequests/" + myUid).on("value", (s) => {
    const n = s.exists() ? Object.keys(s.val()).length : 0;
    const badge = $("friends-badge");
    badge.textContent = n;
    badge.classList.toggle("hidden", n === 0);
  });
  // Room online counts (real presence)
  ROOMS.forEach(room => {
    db.ref("rooms/" + room.id + "/presence").on("value", (s) => {
      roomCounts[room.id] = s.exists() ? Object.keys(s.val()).length : 0;
      const el = $("room-count-" + room.id);
      if (el) el.textContent = roomCounts[room.id] + " online";
      if (currentRoom && currentRoom.id === room.id)
        $("room-online").textContent = roomCounts[room.id] + " online";
    });
  });
  showView("home");
  renderMe();
}

function leaveApp() {
  detachAll();
  me = null; myUid = null; currentRoom = null; currentPM = null;
  $("app-screen").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  showAuth("login");
}

/* ---------------- Navigation ---------------- */
const VIEWS = ["home", "room", "peoples", "feed", "friends", "pm", "profile"];
function showView(name) {
  VIEWS.forEach(v => $("view-" + v).classList.toggle("hidden", v !== name));
  document.querySelectorAll("#tab-bar .tab").forEach(t =>
    t.classList.toggle("active", t.dataset.tab === name));
  $("tab-bar").classList.toggle("hidden", name === "room" || name === "pm");
  if (name !== "room" && currentRoom) leaveRoom();
  if (name !== "pm") currentPM = null;
  detachAll();
  if (name === "home") renderHome();
  if (name === "peoples") renderPeoples();
  if (name === "feed") renderFeed();
  if (name === "friends") renderFriends();
  if (name === "profile") renderProfile();
}

function renderMe() {
  if (!me) return;
  const lvl = levelFromXP(me.xp);
  $("me-avatar").textContent = me.avatar || "😀";
  $("me-avatar").style.background = (me.color || "#2a3460") + "55";
  $("me-username").innerHTML = esc(me.username) + roleBadge(me.role);
  $("me-level").textContent = "Lv " + lvl;
  $("me-credits").textContent = "🪙 " + (me.credits || 0);
  if (typeof updateBalanceDisplays === "function") updateBalanceDisplays();
  $("me-xp-fill").style.width = xpProgress(me.xp) + "%";
  const bonusBtn = $("daily-bonus-btn");
  const claimed = me.lastDailyBonus === todayStr();
  bonusBtn.disabled = claimed;
  bonusBtn.textContent = claimed ? "🎁 Bonus claimed ✓" : "🎁 Daily bonus +200";
  const spinBtn = $("spin-open-btn");
  spinBtn.textContent = me.lastSpin === todayStr() ? "🎡 Spin used ✓" : "🎡 Daily Spin";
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
async function changeCredits(delta) {
  const newBal = Math.max(0, (me.credits || 0) + delta);
  me.credits = newBal; // keep local copy in sync for back-to-back debit/credit
  await db.ref("users/" + myUid).update({ credits: newBal });
  renderMe();
  return newBal;
}

async function claimDailyBonus() {
  if (!me || me.lastDailyBonus === todayStr()) return;
  await db.ref("users/" + myUid).update({
    credits: (me.credits || 0) + 200, lastDailyBonus: todayStr()
  });
  toast("+200 credits! Come back tomorrow 🎁");
}

/* ---------------- Home ---------------- */
function renderHome() {
  renderMe();
  $("room-list").innerHTML = ROOMS.map(room => `
    <button class="room-card" data-room="${room.id}">
      <span class="room-icon" style="background:${room.color}">${room.icon}</span>
      <span class="room-info">
        <span class="room-name">${esc(room.name)}</span>
        <span class="room-desc">${esc(room.desc)}</span>
      </span>
      <span class="room-online" id="room-count-${room.id}">${roomCounts[room.id] || 0} online</span>
    </button>`).join("");
  document.querySelectorAll("[data-room]").forEach(el =>
    el.addEventListener("click", () => openRoom(ROOMS.find(r => r.id === el.dataset.room))));
  // Leaderboard: top 10 by XP
  const ref = db.ref("users").orderByChild("xp").limitToLast(10);
  listen(ref, "value", (snap) => {
    const users = [];
    snap.forEach(child => users.push({ uid: child.key, ...child.val() }));
    users.sort((a, b) => (b.xp || 0) - (a.xp || 0));
    $("leaderboard").innerHTML = users.length ? users.map((u, i) => `
      <button class="card-row" data-user="${u.uid}">
        <span style="font-weight:900;width:26px;text-align:center">${["🥇","🥈","🥉"][i] || (i + 1)}</span>
        ${avatarHTML(u)}
        <span class="card-info">
          <span class="card-name">${esc(u.username)}${roleBadge(u.role)} ${flagOf(u.country)}</span>
          <span class="card-sub">Level ${levelFromXP(u.xp)} · ${u.xp || 0} XP</span>
        </span>
        <span class="room-online">${u.online ? "● online" : ""}</span>
      </button>`).join("")
      : `<p class="empty-note">No members yet — be the first!</p>`;
    bindUserRows($("leaderboard"));
  });
}

/* ---------------- Chatroom ---------------- */
function joinRoomPresence(room) {
  const ref = db.ref("rooms/" + room.id + "/presence/" + myUid);
  ref.onDisconnect().remove();
  ref.set({
    username: me.username, avatar: me.avatar, color: me.color,
    level: levelFromXP(me.xp), role: me.role || "", ts: now()
  });
}
function leaveRoom() {
  if (currentRoom && myUid)
    db.ref("rooms/" + currentRoom.id + "/presence/" + myUid).remove();
  currentRoom = null;
}

function openRoom(room) {
  currentRoom = room;
  VIEWS.forEach(v => $("view-" + v).classList.toggle("hidden", v !== "room"));
  $("tab-bar").classList.add("hidden");
  detachAll();
  $("room-title").textContent = room.icon + " " + room.name;
  $("room-online").textContent = (roomCounts[room.id] || 0) + " online";
  $("room-messages").innerHTML = "";
  $("room-users-panel").classList.add("hidden");
  joinRoomPresence(room);

  const msgsRef = db.ref("rooms/" + room.id + "/messages").limitToLast(80);
  listen(msgsRef, "child_added", (snap) => {
    renderRoomMessage(snap.val());
    scrollBottom($("room-messages"));
  });
  const presRef = db.ref("rooms/" + room.id + "/presence");
  listen(presRef, "value", (snap) => {
    const users = snap.exists() ? snap.val() : {};
    const panel = $("room-users-panel");
    panel.innerHTML = Object.keys(users).map(uid => {
      const u = users[uid];
      return `<button class="user-chip" data-user="${uid}">
        ${avatarHTML(u)} ${esc(u.username)}${roleBadge(u.role)} <span class="level-badge">Lv ${u.level || 1}</span>
      </button>`;
    }).join("") || `<span class="card-sub">Nobody here yet</span>`;
    bindUserRows(panel);
  });
  $("room-input").focus();
}

function renderRoomMessage(m) {
  const box = $("room-messages");
  if (m.system) {
    const div = document.createElement("div");
    div.className = "system-msg" + (m.gift ? " gift" : "") + (m.game ? " game" : "");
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
      <div class="msg-name" style="color:${esc(m.color || "#ff2e7e")}">${esc(m.username)}${roleBadge(m.role)}<span class="level-badge">Lv ${m.level || 1}</span></div>
      <div class="msg-text">${esc(m.text)}</div>
      <div class="msg-time">${fmtTime(m.ts)}</div>
    </div>`;
  bindUserRows(div);
  box.appendChild(div);
}

async function sendRoomMessage() {
  const input = $("room-input");
  const text = input.value.trim();
  if (!text || !currentRoom) return;
  input.value = "";
  await db.ref("rooms/" + currentRoom.id + "/messages").push({
    uid: myUid, username: me.username, avatar: me.avatar, color: me.color,
    level: levelFromXP(me.xp), role: me.role || "", text, ts: now()
  });
  addXP(5, currentRoom.id);
}

/* ---------------- Gifts ---------------- */
function openGiftPicker(target) {
  // target: {uid, username} — in a room with no target, user picks from room presence first
  giftTarget = target || null;
  $("gift-title").textContent = giftTarget
    ? "Send a gift to " + giftTarget.username
    : "Send a gift in " + (currentRoom ? currentRoom.name : "chat");
  $("gift-balance").textContent = "🪙 " + (me.credits || 0);
  $("gift-grid").innerHTML = GIFTS.map(g => `
    <button class="gift-item" data-gift="${g.id}">
      <div class="g-emoji">${g.emoji}</div>
      <div class="g-name">${g.name}</div>
      <div class="g-price">🪙 ${g.price}</div>
    </button>`).join("");
  document.querySelectorAll("[data-gift]").forEach(el =>
    el.addEventListener("click", () => sendGift(GIFTS.find(g => g.id === el.dataset.gift))));
  $("gift-modal").classList.remove("hidden");
}

async function sendGift(gift) {
  if ((me.credits || 0) < gift.price) {
    toast("Not enough credits for " + gift.name + " 🪙");
    return;
  }
  let target = giftTarget;
  if (!target) {
    // Room gift with no chosen person: gift the room (announce only)
    await changeCredits(-gift.price);
    if (currentRoom) {
      await db.ref("rooms/" + currentRoom.id + "/messages").push({
        system: true, gift: true, ts: now(),
        text: `${me.username} sent a ${gift.emoji} ${gift.name} to the room!`
      });
    }
    addXP(10, currentRoom && currentRoom.id);
    $("gift-modal").classList.add("hidden");
    toast(gift.emoji + " " + gift.name + " sent!");
    return;
  }
  await changeCredits(-gift.price);
  await db.ref("users/" + target.uid + "/giftsReceived")
    .transaction(v => (v || 0) + 1);
  const announce = `${me.username} sent ${gift.emoji} ${gift.name} to ${target.username}!`;
  if (currentRoom) {
    await db.ref("rooms/" + currentRoom.id + "/messages").push({
      system: true, gift: true, ts: now(), text: announce
    });
  } else {
    toast(gift.emoji + " " + gift.name + " sent to " + target.username + "!");
  }
  addXP(10, currentRoom && currentRoom.id);
  $("gift-modal").classList.add("hidden");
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
function drawPeoples() {
  const q = $("peoples-search").value.trim().toLowerCase();
  const onlineOnly = $("peoples-online-only").checked;
  const users = Object.keys(allUsers)
    .map(uid => ({ uid, ...allUsers[uid] }))
    .filter(u => u.username)
    .filter(u => !q || u.username.toLowerCase().includes(q))
    .filter(u => !onlineOnly || u.online)
    .sort((a, b) => (b.online - a.online) || ((b.xp || 0) - (a.xp || 0)));
  $("peoples-list").innerHTML = users.length ? users.map(u => `
    <button class="card-row" data-user="${u.uid}">
      ${avatarHTML(u)}
      <span class="card-info">
        <span class="card-name">${esc(u.username)}${roleBadge(u.role)} ${flagOf(u.country)}${u.uid === myUid ? " (you)" : ""}</span>
        <span class="card-sub">Level ${levelFromXP(u.xp)} · ${esc(u.gender || "")} · ${esc(u.country || "")}</span>
      </span>
      <span class="room-online">${u.online ? "● online" : "offline"}</span>
    </button>`).join("")
    : `<p class="empty-note">No people found.</p>`;
  bindUserRows($("peoples-list"));
}

async function openUserModal(uid) {
  if (!uid) return;
  if (uid === myUid) { showView("profile"); return; }
  let u = allUsers[uid];
  if (!u) {
    const snap = await db.ref("users/" + uid).once("value");
    if (!snap.exists()) return toast("User not found.");
    u = snap.val();
  }
  modalUser = { uid, ...u };
  $("um-avatar").outerHTML = avatarHTML(u, "huge").replace('class="avatar', 'id="um-avatar" class="avatar');
  $("um-username").innerHTML = esc(u.username) + roleBadge(u.role, true) + " " + flagOf(u.country);
  $("um-meta").textContent =
    `${u.online ? "🟢 Online" : "⚪ Offline"} · ${u.gender || ""} · ${u.country || ""} · Joined ${fmtDate(u.createdAt || now())}`;
  $("um-bio").textContent = u.bio || "";
  $("um-stats").innerHTML = `
    <span><b>${levelFromXP(u.xp)}</b>Level</span>
    <span><b>${u.xp || 0}</b>XP</span>
    <span><b>${u.giftsReceived || 0}</b>Gifts</span>
    <span><b>${Object.keys(u.friends || {}).length}</b>Friends</span>`;
  const isFriend = !!(me.friends && me.friends[uid]);
  const friendBtn = $("um-friend-btn");
  friendBtn.textContent = isFriend ? "✓ Friends" : "➕ Add Friend";
  friendBtn.disabled = isFriend;
  $("user-modal").classList.remove("hidden");
}

async function sendFriendRequest() {
  if (!modalUser) return;
  await db.ref("friendRequests/" + modalUser.uid + "/" + myUid).set({
    username: me.username, avatar: me.avatar, color: me.color, role: me.role || "", ts: now()
  });
  toast("Friend request sent to " + modalUser.username + " 🤝");
  $("um-friend-btn").textContent = "Request sent ✓";
  $("um-friend-btn").disabled = true;
}

/* ---------------- Friends ---------------- */
function renderFriends() {
  // Requests
  listen(db.ref("friendRequests/" + myUid), "value", (snap) => {
    const reqs = snap.exists() ? snap.val() : {};
    const ids = Object.keys(reqs);
    $("requests-list").innerHTML = ids.length ? ids.map(uid => `
      <div class="card-row">
        ${avatarHTML(reqs[uid])}
        <span class="card-info">
          <span class="card-name">${esc(reqs[uid].username)}${roleBadge(reqs[uid].role)}</span>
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
          <span class="card-name">${esc(u.username)}${roleBadge(u.role)} ${flagOf(u.country)}</span>
          <span class="card-sub">Level ${levelFromXP(u.xp)} · ${u.online ? "online" : "offline"}</span>
        </span>
        <span>💬</span>
      </button>`;
    }).join("") : `<p class="empty-note">No friends yet. Find people in Peoples! 👥</p>`;
    document.querySelectorAll("[data-pm]").forEach(el =>
      el.addEventListener("click", () => openPM(el.dataset.pm)));
  });
  // PM threads
  listen(db.ref("pmThreads/" + myUid), "value", (snap) => {
    const threads = snap.exists() ? snap.val() : {};
    const ids = Object.keys(threads).sort((a, b) => (threads[b].ts || 0) - (threads[a].ts || 0));
    $("pm-threads").innerHTML = ids.length ? ids.map(uid => `
      <button class="card-row" data-pm="${uid}">
        ${avatarHTML(threads[uid])}
        <span class="card-info">
          <span class="card-name">${esc(threads[uid].username)}${roleBadge(threads[uid].role)}</span>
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
  toast("You are now friends! 🤝");
}

/* ---------------- Private chat ---------------- */
async function openPM(uid) {
  let u = allUsers[uid] || (modalUser && modalUser.uid === uid ? modalUser : null);
  if (!u) {
    const snap = await db.ref("users/" + uid).once("value");
    if (!snap.exists()) return toast("User not found.");
    u = snap.val();
  }
  currentPM = { uid, username: u.username, avatar: u.avatar, color: u.color, level: levelFromXP(u.xp), role: u.role || "" };
  $("user-modal").classList.add("hidden");
  VIEWS.forEach(v => $("view-" + v).classList.toggle("hidden", v !== "pm"));
  $("tab-bar").classList.add("hidden");
  if (currentRoom) leaveRoom();
  detachAll();
  $("pm-title").innerHTML = esc(u.username) + roleBadge(u.role);
  $("pm-sub").textContent = u.online ? "🟢 online" : "offline";
  $("pm-messages").innerHTML = "";
  const ref = db.ref("pm/" + pmKey(myUid, uid) + "/messages").limitToLast(80);
  listen(ref, "child_added", (snap) => {
    const m = snap.val();
    const mine = m.uid === myUid;
    const div = document.createElement("div");
    div.className = "msg" + (mine ? " mine" : "");
    div.innerHTML = `
      ${avatarHTML(m)}
      <div class="msg-body">
        <div class="msg-name" style="color:${esc(m.color || "#ff2e7e")}">${esc(m.username || "")}${roleBadge(m.role)}</div>
        <div class="msg-text">${esc(m.text)}</div>
        <div class="msg-time">${fmtTime(m.ts)}</div>
      </div>`;
    $("pm-messages").appendChild(div);
    scrollBottom($("pm-messages"));
  });
  $("pm-input").focus();
}

async function sendPM() {
  const input = $("pm-input");
  const text = input.value.trim();
  if (!text || !currentPM) return;
  input.value = "";
  const msg = { uid: myUid, username: me.username, avatar: me.avatar, color: me.color, role: me.role || "", text, ts: now() };
  await db.ref("pm/" + pmKey(myUid, currentPM.uid) + "/messages").push(msg);
  await db.ref("pmThreads/" + myUid + "/" + currentPM.uid).set({
    username: currentPM.username, avatar: currentPM.avatar, color: currentPM.color, role: currentPM.role || "",
    last: "You: " + text, ts: now()
  });
  await db.ref("pmThreads/" + currentPM.uid + "/" + myUid).set({
    username: me.username, avatar: me.avatar, color: me.color, role: me.role || "", last: text, ts: now()
  });
  addXP(2);
}

/* ---------------- Feed ---------------- */
function renderFeed() {
  const ref = db.ref("posts").orderByChild("ts").limitToLast(50);
  listen(ref, "value", (snap) => {
    const posts = [];
    snap.forEach(child => posts.push({ id: child.key, ...child.val() }));
    posts.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    $("feed-list").innerHTML = posts.length ? posts.map(p => {
      const likes = p.likes || {};
      const liked = !!likes[myUid];
      const commentCount = p.comments ? Object.keys(p.comments).length : 0;
      return `<article class="post-card">
        <div class="post-head">
          <button data-user="${esc(p.uid)}">${avatarHTML(p)}</button>
          <span class="card-info">
            <span class="card-name">${esc(p.username)}${roleBadge(p.role)} <span class="level-badge">Lv ${p.level || 1}</span></span>
            <span class="card-sub">${fmtDate(p.ts)} · ${fmtTime(p.ts)}</span>
          </span>
        </div>
        <p class="post-text">${esc(p.text)}</p>
        <div class="post-actions">
          <button data-like="${p.id}" class="${liked ? "liked" : ""}">${liked ? "❤️" : "🤍"} ${Object.keys(likes).length}</button>
          <button data-comments="${p.id}">💬 ${commentCount} comments</button>
        </div>
      </article>`;
    }).join("") : `<p class="empty-note">No posts yet. Write the first one! ✍️</p>`;
    bindUserRows($("feed-list"));
    document.querySelectorAll("[data-like]").forEach(el =>
      el.addEventListener("click", () => toggleLike(el.dataset.like)));
    document.querySelectorAll("[data-comments]").forEach(el =>
      el.addEventListener("click", () => openComments(el.dataset.comments)));
  });
}

async function createPost() {
  const input = $("feed-input");
  const text = input.value.trim();
  if (!text) return toast("Write something first ✍️");
  input.value = "";
  await db.ref("posts").push({
    uid: myUid, username: me.username, avatar: me.avatar, color: me.color,
    level: levelFromXP(me.xp), role: me.role || "", text, ts: now(), likes: {}, comments: {}
  });
  addXP(10);
  toast("Posted! 📰");
}

async function toggleLike(postId) {
  const ref = db.ref("posts/" + postId + "/likes/" + myUid);
  const snap = await ref.once("value");
  if (snap.exists()) await ref.remove();
  else await ref.set(true);
}

function openComments(postId) {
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
        <div class="msg-name">${esc(c.username)}${roleBadge(c.role)}</div>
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
  const input = $("comment-input");
  const text = input.value.trim();
  if (!text || !commentsPostId) return;
  input.value = "";
  await db.ref("posts/" + commentsPostId + "/comments").push({
    uid: myUid, username: me.username, avatar: me.avatar, color: me.color, role: me.role || "", text, ts: now()
  });
  addXP(3);
}

/* ---------------- Profile ---------------- */
let pickedAvatar = null, pickedColor = null;
function renderProfile() {
  if (!me) return;
  pickedAvatar = me.avatar; pickedColor = me.color;
  $("profile-avatar").outerHTML =
    avatarHTML({ ...me, online: undefined }, "huge").replace('class="avatar', 'id="profile-avatar" class="avatar');
  $("profile-username").textContent = me.username + " " + flagOf(me.country);
  $("profile-badge").innerHTML = roleBadge(me.role, true);
  $("profile-meta").textContent =
    `${me.gender || ""} · ${me.country || ""} · Joined ${fmtDate(me.createdAt || now())}`;
  $("profile-xp-fill").style.width = xpProgress(me.xp) + "%";
  $("profile-stats").innerHTML = `
    <span><b>${levelFromXP(me.xp)}</b>Level</span>
    <span><b>${me.xp || 0}</b>XP</span>
    <span><b>🪙 ${me.credits || 0}</b>Credits</span>
    <span><b>${me.giftsReceived || 0}</b>Gifts</span>
    <span><b>${Object.keys(me.friends || {}).length}</b>Friends</span>`;
  $("profile-bio").value = me.bio || "";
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
}

async function saveProfile() {
  await db.ref("users/" + myUid).update({
    avatar: pickedAvatar || me.avatar,
    color: pickedColor || me.color,
    bio: $("profile-bio").value.trim()
  });
  toast("Profile saved ✓");
  renderProfile();
}

/* ---------------- Room mini-games ---------------- */
let gameBusy = false;
const gameState = {
  dice:    { bet: 25, guess: "high" },
  cricket: { bet: 25 },
  lucky:   { bet: 25, number: 7 }
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function updateBalanceDisplays() {
  const bal = "🪙 " + ((me && me.credits) || 0);
  ["gift-balance", "games-balance", "transfer-balance"].forEach(id => {
    const el = $(id);
    if (el) el.textContent = bal;
  });
}
function gameError(msg) {
  const el = $("games-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function setGameBusy(busy) {
  gameBusy = busy;
  document.querySelectorAll("#games-modal button:not(.modal-close)")
    .forEach(b => { b.disabled = busy; });
}
function renderGameSelections() {
  document.querySelectorAll("[data-game-bet]").forEach(chip =>
    chip.classList.toggle("selected",
      gameState[chip.dataset.gameBet].bet === Number(chip.dataset.amount)));
  document.querySelectorAll("[data-dice-guess]").forEach(chip =>
    chip.classList.toggle("selected", gameState.dice.guess === chip.dataset.diceGuess));
  document.querySelectorAll("[data-lucky-number]").forEach(chip =>
    chip.classList.toggle("selected", gameState.lucky.number === Number(chip.dataset.luckyNumber)));
  updateBalanceDisplays();
}
function selectGameTab(name) {
  document.querySelectorAll("[data-game-tab]").forEach(tab =>
    tab.classList.toggle("active", tab.dataset.gameTab === name));
  ["dice", "cricket", "lucky"].forEach(g =>
    $("game-" + g).classList.toggle("hidden", g !== name));
  gameError("");
}
function openGames() {
  if (!currentRoom) return toast("Join a chat room to play games 🎮");
  $("games-result").textContent = "";
  gameError("");
  renderGameSelections();
  selectGameTab("dice");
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
  const bet = gameState[game].bet;
  if ((me.credits || 0) < bet) {
    gameError("Not enough credits — you need 🪙 " + bet +
      " but have 🪙 " + (me.credits || 0) + ". Claim your daily bonus or spin!");
    return;
  }
  const roomId = currentRoom.id;
  setGameBusy(true);
  gameError("");
  $("games-result").textContent = "";
  try {
    await changeCredits(-bet);
    updateBalanceDisplays();
    await animate();
    const outcome = outcomeFn(bet);
    if (outcome.payout > 0) await changeCredits(outcome.payout);
    updateBalanceDisplays();
    await announceGame(roomId, outcome.announce);
    $("games-result").textContent = outcome.result;
    toast(outcome.result);
    addXP(5, roomId);
  } catch (e) {
    gameError("Something went wrong with the game. Please try again.");
  } finally {
    setGameBusy(false);
    renderGameSelections();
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
      { stage.textContent = "🎰 " + (1 + Math.floor(Math.random() * 10)); }, 90);
    await sleep(950);
    clearInterval(cycler);
    stage.classList.remove("drawing");
  }, (bet) => {
    const drawn = 1 + Math.floor(Math.random() * 10);
    const pick = gameState.lucky.number;
    stage.textContent = "🎰 " + drawn;
    if (drawn === pick) {
      const payout = bet * 8;
      return {
        payout,
        announce: "🎰 " + me.username + " picked " + pick + " — exact match! Won " + payout + " credits!",
        result: "🎰 Exact match " + drawn + "! You won " + payout + " credits! 🎉"
      };
    }
    if (Math.abs(drawn - pick) === 1) return {
      payout: bet,
      announce: "🎰 " + me.username + " picked " + pick + ", drawn " + drawn +
        " — so close! Got their " + bet + " credits back.",
      result: "🎰 Drawn " + drawn + " — off by one, your " + bet + " credits back."
    };
    return {
      payout: 0,
      announce: "🎰 " + me.username + " picked " + pick + ", drawn " + drawn +
        " and lost " + bet + " credits.",
      result: "🎰 Drawn " + drawn + " — lost " + bet + " credits."
    };
  });
}

/* ---------------- Credit transfer ---------------- */
let transferBusy = false;
let transferArmedAmount = null; // amount awaiting second-tap confirmation

function transferError(msg) {
  const el = $("transfer-error");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function disarmTransfer() {
  transferArmedAmount = null;
  const btn = $("transfer-confirm-btn");
  btn.disabled = false;
  btn.textContent = "Send Credits";
}
function openTransfer() {
  if (!modalUser) return;
  $("transfer-title").textContent = "💸 Send Credits to " + modalUser.username;
  $("transfer-amount").value = 100;
  transferError("");
  disarmTransfer();
  updateBalanceDisplays();
  $("transfer-modal").classList.remove("hidden");
}
async function confirmTransfer() {
  if (transferBusy || !modalUser) return;
  const target = modalUser;
  const amount = Math.floor(Number($("transfer-amount").value));
  if (!Number.isFinite(amount) || amount < 10 || amount > 10000)
    return transferError("Enter an amount between 10 and 10,000 credits.");
  if ((me.credits || 0) < amount)
    return transferError("Not enough credits — you have 🪙 " + (me.credits || 0) + ".");
  // Two-step confirm: first tap arms, second tap sends.
  if (transferArmedAmount !== amount) {
    transferArmedAmount = amount;
    transferError("");
    $("transfer-confirm-btn").textContent =
      "Confirm: send 🪙 " + amount + " to " + target.username + "?";
    return;
  }
  transferBusy = true;
  $("transfer-confirm-btn").disabled = true;
  $("transfer-confirm-btn").textContent = "Sending…";
  try {
    await changeCredits(-amount);
    try {
      await db.ref("users/" + target.uid + "/credits")
        .transaction(v => (v || 0) + amount);
    } catch (e) {
      await changeCredits(amount); // refund if crediting them failed
      throw e;
    }
    await db.ref("transfers").push({
      fromUid: myUid, toUid: target.uid,
      fromName: me.username, toName: target.username,
      amount, ts: now()
    });
    // Notify them with a private message (best effort).
    try {
      const text = "💸 I sent you " + amount + " credits!";
      await db.ref("pm/" + pmKey(myUid, target.uid) + "/messages").push({
        uid: myUid, username: me.username, avatar: me.avatar, color: me.color,
        role: me.role || "", text, ts: now()
      });
      await db.ref("pmThreads/" + myUid + "/" + target.uid).set({
        username: target.username, avatar: target.avatar || "😀",
        color: target.color || "#2a3460", role: target.role || "",
        last: "You: " + text, ts: now()
      });
      await db.ref("pmThreads/" + target.uid + "/" + myUid).set({
        username: me.username, avatar: me.avatar, color: me.color,
        role: me.role || "", last: text, ts: now()
      });
    } catch (e) { /* transfer itself already succeeded */ }
    updateBalanceDisplays();
    $("transfer-modal").classList.add("hidden");
    $("user-modal").classList.add("hidden");
    toast("💸 Sent " + amount + " credits to " + target.username + "!");
  } catch (e) {
    transferError("Transfer failed. Please try again.");
  } finally {
    transferBusy = false;
    disarmTransfer();
  }
}

/* ---------------- Daily Spin ---------------- */
const SPIN_PRIZES = [10, 20, 30, 50, 50, 75, 100, 100, 150, 200, 300, 500];
function openSpin() {
  $("spin-result").textContent = "";
  const used = me.lastSpin === todayStr();
  $("spin-btn").disabled = used;
  $("spin-btn").textContent = used ? "Come back tomorrow" : "Spin";
  $("spin-modal").classList.remove("hidden");
}
async function doSpin() {
  if (me.lastSpin === todayStr()) return;
  $("spin-btn").disabled = true;
  const wheel = $("spin-wheel");
  wheel.classList.remove("spinning");
  void wheel.offsetWidth; // restart animation
  wheel.classList.add("spinning");
  const prize = SPIN_PRIZES[Math.floor(Math.random() * SPIN_PRIZES.length)];
  setTimeout(async () => {
    await db.ref("users/" + myUid).update({
      credits: (me.credits || 0) + prize, lastSpin: todayStr()
    });
    $("spin-result").textContent = "🎉 You won " + prize + " credits!";
    $("spin-btn").textContent = "Come back tomorrow";
  }, 1650);
}

/* ---------------- Emoji bars ---------------- */
function buildEmojiBar(barId, inputId) {
  const bar = $(barId);
  bar.innerHTML = EMOJIS.map(e => `<button type="button">${e}</button>`).join("");
  bar.querySelectorAll("button").forEach(btn =>
    btn.addEventListener("click", () => {
      const input = $(inputId);
      input.value += btn.textContent;
      input.focus();
    }));
}

/* ---------------- Init & bindings ---------------- */
function init() {
  fillCountries();
  buildEmojiBar("room-emoji-bar", "room-input");
  buildEmojiBar("pm-emoji-bar", "pm-input");

  $("show-signup").addEventListener("click", (e) => { e.preventDefault(); showAuth("signup"); });
  $("show-login").addEventListener("click", (e) => { e.preventDefault(); showAuth("login"); });
  $("terms-link").addEventListener("click", (e) => {
    e.preventDefault();
    toast("Be kind, no spam, no abuse. HeyChum is for ages 13+.");
  });
  $("login-btn").addEventListener("click", doLogin);
  $("signup-btn").addEventListener("click", doSignup);
  $("login-password").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  $("su-referral").addEventListener("keydown", (e) => { if (e.key === "Enter") doSignup(); });

  document.querySelectorAll("#tab-bar .tab").forEach(tab =>
    tab.addEventListener("click", () => showView(tab.dataset.tab)));
  document.querySelectorAll("[data-back]").forEach(btn =>
    btn.addEventListener("click", () => showView(btn.dataset.back)));
  document.querySelectorAll("[data-close]").forEach(btn =>
    btn.addEventListener("click", () => $(btn.dataset.close).classList.add("hidden")));
  document.querySelectorAll(".modal").forEach(m =>
    m.addEventListener("click", (e) => { if (e.target === m) m.classList.add("hidden"); }));

  $("daily-bonus-btn").addEventListener("click", claimDailyBonus);
  $("spin-open-btn").addEventListener("click", openSpin);
  $("spin-btn").addEventListener("click", doSpin);

  $("room-send-btn").addEventListener("click", sendRoomMessage);
  $("room-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendRoomMessage(); });
  $("room-emoji-btn").addEventListener("click", () => $("room-emoji-bar").classList.toggle("hidden"));
  $("room-gift-btn").addEventListener("click", () => openGiftPicker(null));
  $("room-games-btn").addEventListener("click", openGames);
  document.querySelectorAll("[data-game-tab]").forEach(tab =>
    tab.addEventListener("click", () => { if (!gameBusy) selectGameTab(tab.dataset.gameTab); }));
  document.querySelectorAll("[data-game-bet]").forEach(chip =>
    chip.addEventListener("click", () => {
      gameState[chip.dataset.gameBet].bet = Number(chip.dataset.amount);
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
  $("dice-play-btn").addEventListener("click", playDice);
  $("cricket-play-btn").addEventListener("click", playCricket);
  $("lucky-play-btn").addEventListener("click", playLucky);
  $("room-users-btn").addEventListener("click", () => $("room-users-panel").classList.toggle("hidden"));

  $("pm-send-btn").addEventListener("click", sendPM);
  $("pm-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendPM(); });
  $("pm-emoji-btn").addEventListener("click", () => $("pm-emoji-bar").classList.toggle("hidden"));
  $("pm-profile-btn").addEventListener("click", () => { if (currentPM) openUserModal(currentPM.uid); });

  $("peoples-search").addEventListener("input", drawPeoples);
  $("peoples-online-only").addEventListener("change", drawPeoples);

  $("feed-post-btn").addEventListener("click", createPost);
  $("comment-send-btn").addEventListener("click", sendComment);
  $("comment-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendComment(); });

  $("um-friend-btn").addEventListener("click", sendFriendRequest);
  $("um-pm-btn").addEventListener("click", () => { if (modalUser) openPM(modalUser.uid); });
  $("um-gift-btn").addEventListener("click", () => {
    if (modalUser) openGiftPicker({ uid: modalUser.uid, username: modalUser.username });
  });
  $("um-send-credits-btn").addEventListener("click", openTransfer);
  $("transfer-confirm-btn").addEventListener("click", confirmTransfer);
  $("transfer-amount").addEventListener("input", disarmTransfer);
  document.querySelectorAll("[data-transfer-amount]").forEach(chip =>
    chip.addEventListener("click", () => {
      $("transfer-amount").value = chip.dataset.transferAmount;
      disarmTransfer();
      transferError("");
    }));

  $("profile-save-btn").addEventListener("click", saveProfile);
  $("logout-btn").addEventListener("click", doLogout);

  auth.onAuthStateChanged((user) => {
    if (user) enterApp(user);
    else leaveApp();
  });
}

document.addEventListener("DOMContentLoaded", init);
