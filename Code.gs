const DB_KEY_PREFIX = "QUIZ_ROOM_";
const TEACHER_USER = "teacher1";
const TEACHER_PASS = "qwerty123";

const QUIZZES = {
  roblox: [
    {q:"Как называется игровая валюта Roblox?", a:["Coins","Robux","V-Bucks","Gems"], c:1},
    {q:"Как называется программа для создания игр в Roblox?", a:["Roblox Studio","Roblox Maker","Game Builder","Studio Play"], c:0},
    {q:"Как называется персонаж игрока в Roblox?", a:["Hero","Avatar","Bot","Skinner"], c:1},
    {q:"Что означает obby в Roblox?", a:["Гонки","Полоса препятствий","Магазин","Чат"], c:1},
    {q:"Можно ли создавать собственные игры в Roblox Studio?", a:["Да","Нет","Только на телефоне","Только с подпиской"], c:0}
  ],
  kodu: [
    {q:"Для чего предназначен Kodu Game Lab?", a:["Для монтажа видео","Для создания игр","Для рисования таблиц","Для общения"], c:1},
    {q:"Как обычно управляют персонажами в Kodu?", a:["Правилами WHEN и DO","Только текстовым кодом","Голосом","Формулами Excel"], c:0},
    {q:"Что такое объект в игре?", a:["Элемент игрового мира","Пароль","Музыка","Сохранение"], c:0},
    {q:"Что помогает задать поведение персонажа?", a:["Правило","Цвет фона","Название файла","Громкость"], c:0},
    {q:"Можно ли создать игру без написания длинного текста кода?", a:["Да, с помощью визуальных правил","Нет","Только на телефоне","Только онлайн"], c:0}
  ]
};

function doGet(e) {
  const p = (e && e.parameter) || {};
  const callback = String(p.callback || "callback").replace(/[^\w.$]/g, "");
  let result;
  try {
    result = handle_(p);
  } catch (err) {
    result = {ok:false, error:String(err.message || err)};
  }
  const output = ContentService
    .createTextOutput(callback + "(" + JSON.stringify(result) + ");")
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
  return output;
}

function handle_(p) {
  const action = String(p.action || "");
  if (action === "create") {
    if (p.user !== TEACHER_USER || p.pass !== TEACHER_PASS) {
      return {ok:false, error:"Неверный логин или пароль учителя."};
    }
    const quiz = p.quiz === "kodu" ? "kodu" : "roblox";
    const code = makeCode_();
    const room = {
      code: code, quiz: quiz, status: "waiting",
      createdAt: Date.now(), players: []
    };
    saveRoom_(room);
    return {ok:true, code:code, room:publicRoom_(room)};
  }
  if (action === "join") {
    const room = getRoom_(p.code);
    if (!room) return {ok:false, error:"Комната не найдена. Проверь код."};
    if (room.status !== "waiting") return {ok:false, error:"Игра уже началась. Попроси учителя создать новую комнату."};
    const name = String(p.name || "").trim().slice(0, 18);
    if (!name) return {ok:false, error:"Введи имя."};
    const id = Utilities.getUuid();
    const avatar = {
      skin: safeColor_(p.skin, "#f2bd91"),
      shirt: safeColor_(p.shirt, "#8b5cf6"),
      hair: safeColor_(p.hair, "#3b2418")
    };
    const player = {id:id, name:name, avatar:avatar, score:0, step:0, done:false};
    room.players.push(player);
    saveRoom_(room);
    return {ok:true, player:player, room:publicRoom_(room)};
  }
  if (action === "start") {
    const room = getRoom_(p.code);
    if (!room) return {ok:false, error:"Комната не найдена."};
    if (p.user !== TEACHER_USER || p.pass !== TEACHER_PASS) return {ok:false, error:"Нет доступа учителя."};
    room.status = "active";
    saveRoom_(room);
    return {ok:true, room:publicRoom_(room)};
  }
  if (action === "state") {
    const room = getRoom_(p.code);
    if (!room) return {ok:false, error:"Комната не найдена."};
    const player = room.players.find(x => x.id === p.playerId) || null;
    return {ok:true, room:publicRoom_(room), player:player};
  }
  if (action === "answer") {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const room = getRoom_(p.code);
      if (!room) return {ok:false, error:"Комната не найдена."};
      if (room.status !== "active") return {ok:false, error:"Учитель ещё не начал игру."};
      const player = room.players.find(x => x.id === p.playerId);
      if (!player) return {ok:false, error:"Игрок не найден. Подключись к комнате заново."};
      const questions = QUIZZES[room.quiz];
      const index = Number(p.index);
      const choice = Number(p.choice);
      if (index !== player.step || index < 0 || index >= questions.length) {
        return {ok:false, error:"Этот вопрос уже отвечен или номер вопроса неверный."};
      }
      const correct = choice === questions[index].c;
      if (correct) player.score += 100;
      player.step += 1;
      player.done = player.step >= questions.length;
      saveRoom_(room);
      return {ok:true, correct:correct, explanation:correct ? "Верно! +100 очков" : "Пока неверно. Продолжаем!", player:player, room:publicRoom_(room)};
    } finally {
      lock.releaseLock();
    }
  }
  return {ok:false, error:"Неизвестная команда."};
}

function makeCode_() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i=0; i<5; i++) code += chars[Math.floor(Math.random()*chars.length)];
  return code;
}
function safeColor_(value, fallback) {
  const v = String(value || "");
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
}
function saveRoom_(room) {
  PropertiesService.getScriptProperties().setProperty(DB_KEY_PREFIX + room.code, JSON.stringify(room));
}
function getRoom_(code) {
  const key = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!key) return null;
  const raw = PropertiesService.getScriptProperties().getProperty(DB_KEY_PREFIX + key);
  return raw ? JSON.parse(raw) : null;
}
function publicRoom_(room) {
  return {
    code: room.code, quiz: room.quiz, status: room.status,
    createdAt: room.createdAt,
    players: room.players.map(p => ({
      id:p.id, name:p.name, avatar:p.avatar, score:p.score,
      step:p.step, done:p.done
    })).sort((a,b) => b.score-a.score || b.step-a.step)
  };
}
