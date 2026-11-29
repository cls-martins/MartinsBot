/*
Esse arquivo contém a lógica do jogo multiplayer "Casa, Beija ou Mata" (CBM) para grupos.
Gerencia lobby de jogadores inscritos (mínimo 4), turnos contínuos, temas, ranking com reset de 7 dias,
casamento (!aceito / !recuso), vingança (!vingança), decisão automática quando alguém amarela
e encerramento automático após 5 minutos de inatividade.
*/

import fs from "node:fs";
import path from "node:path";
import { TEMP_DIR } from "../config.js";

const DATA_FILE = path.resolve(TEMP_DIR, "cbm_state.json");
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const TURN_TIMEOUT_MS = 45 * 1000;
const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;
export const MIN_PLAYERS = 4;

export const THEMES = {
  padrao: {
    key: "padrao",
    label: "Casa, Beija ou Mata",
    opt1: { id: "casa", name: "CASA", emoji: "💍", stat: "married" },
    opt2: { id: "beija", name: "BEIJA", emoji: "💋", stat: "kissed" },
    opt3: { id: "mata", name: "MATA", emoji: "🔪", stat: "died" },
  },
  pegacao: {
    key: "pegacao",
    label: "Pega, Namora ou Ignora",
    opt1: { id: "casa", name: "NAMORA", emoji: "💍", stat: "married" },
    opt2: { id: "beija", name: "PEGA", emoji: "💋", stat: "kissed" },
    opt3: { id: "mata", name: "IGNORA", emoji: "👻", stat: "died" },
  },
  role: {
    key: "role",
    label: "Viaja, Mora ou Bloqueia",
    opt1: { id: "casa", name: "MORA", emoji: "🏡", stat: "married" },
    opt2: { id: "beija", name: "VIAJA", emoji: "✈️", stat: "kissed" },
    opt3: { id: "mata", name: "BLOQUEIA", emoji: "🚫", stat: "died" },
  },
  amizade: {
    key: "amizade",
    label: "Melhor amigo, Crush ou Inimigo",
    opt1: { id: "casa", name: "MELHOR AMIGO", emoji: "🤝", stat: "married" },
    opt2: { id: "beija", name: "CRUSH", emoji: "😍", stat: "kissed" },
    opt3: { id: "mata", name: "INIMIGO", emoji: "⚔️", stat: "died" },
  },
};

const THEME_LIST = Object.values(THEMES);

// Estado em memória por grupo:
// { status: "lobby" | "playing", players: Map<cleanId, { jid, cleanId, name }>, round: {...} | null }
const sessions = new Map();
const turnTimers = new Map();
const inactivityTimers = new Map();
const inactivityCallbacks = new Map();
let persisted = loadDiskState();

export function cleanJid(jid) {
  if (!jid) return "";
  return String(jid).split(":")[0].split("@")[0].trim();
}

function mentionTag(player) {
  return `@${cleanJid(player.jid)}`;
}

function loadDiskState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      return { groups: parsed.groups || {} };
    }
  } catch (err) {
    console.error("Erro ao carregar cbm_state.json:", err);
  }
  return { groups: {} };
}

function saveDiskState() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(persisted, null, 2), "utf8");
  } catch (err) {
    console.error("Erro ao salvar cbm_state.json:", err);
  }
}

function getGroupRecord(groupJid) {
  if (!persisted.groups[groupJid]) {
    persisted.groups[groupJid] = {
      themeKey: "padrao",
      lastActivity: Date.now(),
      ranking: {},
    };
    saveDiskState();
  }

  const rec = persisted.groups[groupJid];
  const now = Date.now();

  if (rec.lastActivity && now - rec.lastActivity >= SEVEN_DAYS_MS) {
    rec.ranking = {};
    rec.lastActivity = now;
    saveDiskState();
  }

  return rec;
}

function touchGroupActivity(groupJid) {
  const rec = getGroupRecord(groupJid);
  rec.lastActivity = Date.now();
  saveDiskState();
  resetInactivityTimer(groupJid);
}

function getPlayerStat(groupJid, player) {
  const rec = getGroupRecord(groupJid);
  const id = cleanJid(player.jid);
  if (!rec.ranking[id]) {
    rec.ranking[id] = {
      jid: player.jid,
      name: player.name || id,
      married: 0,
      kissed: 0,
      died: 0,
    };
  }
  if (player.name && !/^\d+$/.test(player.name)) {
    rec.ranking[id].name = player.name;
  }
  rec.ranking[id].jid = player.jid;
  return rec.ranking[id];
}

function incrementStat(groupJid, player, statField) {
  const rec = getGroupRecord(groupJid);
  const stat = getPlayerStat(groupJid, player);
  stat[statField] = (stat[statField] || 0) + 1;
  rec.lastActivity = Date.now();
  saveDiskState();
}

export function getThemeForGroup(groupJid) {
  const rec = getGroupRecord(groupJid);
  return THEMES[rec.themeKey] || THEMES.padrao;
}

export function cycleThemeForGroup(groupJid, requestedName = "") {
  const rec = getGroupRecord(groupJid);
  const query = requestedName.toLowerCase().trim();

  if (query) {
    const matched = THEME_LIST.find(
      (t) =>
        t.key === query ||
        t.label.toLowerCase().includes(query) ||
        [t.opt1.name, t.opt2.name, t.opt3.name].some((n) =>
          n.toLowerCase().includes(query)
        )
    );
    if (matched) {
      rec.themeKey = matched.key;
      rec.lastActivity = Date.now();
      saveDiskState();
      return matched;
    }
  }

  const idx = THEME_LIST.findIndex((t) => t.key === rec.themeKey);
  const next = THEME_LIST[(idx + 1) % THEME_LIST.length];
  rec.themeKey = next.key;
  rec.lastActivity = Date.now();
  saveDiskState();
  return next;
}

export function getRankingText(groupJid, prefix) {
  const rec = getGroupRecord(groupJid);
  const entries = Object.values(rec.ranking || {});

  if (!entries.length) {
    return {
      text:
        `🏆 *RANKING CBM*\n\n` +
        `Ninguém jogou ainda nesse grupo (ou o placar zerou após 7 dias sem jogo).\n` +
        `Use *${prefix}cbm abrir* pra montar uma sala!`,
      mentions: [],
    };
  }

  const sorted = [...entries].sort((a, b) => {
    const totalA = (a.married || 0) + (a.kissed || 0) + (a.died || 0);
    const totalB = (b.married || 0) + (b.kissed || 0) + (b.died || 0);
    if (totalB !== totalA) return totalB - totalA;
    return (b.married || 0) - (a.married || 0);
  });

  const top = sorted.slice(0, 10);
  const lines = top.map((p, i) => {
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
    const label = p.jid ? `@${cleanJid(p.jid)}` : `*${p.name}*`;
    return `${medal} ${label} — 💍 ${p.married || 0} | 💋 ${p.kissed || 0} | 🔪 ${p.died || 0}`;
  });

  const daysLeft = Math.max(
    0,
    Math.ceil(
      (SEVEN_DAYS_MS - (Date.now() - (rec.lastActivity || Date.now()))) /
        (24 * 60 * 60 * 1000)
    )
  );

  return {
    text:
      `🏆 *RANKING CBM DO GRUPO*\n\n` +
      `${lines.join("\n")}\n\n` +
      `⏳ _Reseta em até ${daysLeft} dia(s) sem ninguém jogar._`,
    mentions: top.map((p) => p.jid).filter(Boolean),
  };
}

export function getSession(groupJid) {
  return sessions.get(groupJid) || null;
}

export function clearTurnTimer(groupJid) {
  const timer = turnTimers.get(groupJid);
  if (timer) {
    clearTimeout(timer);
    turnTimers.delete(groupJid);
  }
}

export function clearInactivityTimer(groupJid) {
  const timer = inactivityTimers.get(groupJid);
  if (timer) {
    clearTimeout(timer);
    inactivityTimers.delete(groupJid);
  }
}

export function resetInactivityTimer(groupJid, onExpire = null) {
  if (onExpire) {
    inactivityCallbacks.set(groupJid, onExpire);
  }
  const cb = inactivityCallbacks.get(groupJid);
  if (!cb || !sessions.has(groupJid)) return;

  clearInactivityTimer(groupJid);
  const timer = setTimeout(async () => {
    inactivityTimers.delete(groupJid);
    const current = sessions.get(groupJid);
    if (!current) return;
    endGame(groupJid);
    try {
      await cb();
    } catch (err) {
      console.error("Erro no timeout de inatividade do CBM:", err);
    }
  }, INACTIVITY_TIMEOUT_MS);

  inactivityTimers.set(groupJid, timer);
}

export function scheduleTurnTimeout(groupJid, onTimeout) {
  clearTurnTimer(groupJid);
  const timer = setTimeout(async () => {
    turnTimers.delete(groupJid);
    const session = sessions.get(groupJid);
    if (!session || session.status !== "playing" || !session.round) return;
    if (session.round.pendingMarriage || session.round.pendingRevenge) return;
    try {
      await onTimeout(session);
    } catch (err) {
      console.error("Erro no timeout do CBM:", err);
    }
  }, TURN_TIMEOUT_MS);
  turnTimers.set(groupJid, timer);
}

export function openLobby(groupJid, creator, prefix) {
  clearTurnTimer(groupJid);

  const players = new Map();
  const id = cleanJid(creator.jid);
  players.set(id, {
    jid: creator.jid,
    cleanId: id,
    name: creator.name || id,
  });

  const session = {
    groupJid,
    status: "lobby",
    players,
    round: null,
    lastDeciderId: null,
  };

  sessions.set(groupJid, session);
  touchGroupActivity(groupJid);
  return formatLobbyText(session, prefix);
}

export function joinLobby(groupJid, player, prefix) {
  let session = sessions.get(groupJid);

  if (!session) {
    return openLobby(groupJid, player, prefix);
  }

  touchGroupActivity(groupJid);

  const id = cleanJid(player.jid);
  if (session.players.has(id)) {
    return {
      text: `${mentionTag(player)}, você já está na lista de jogadores! (${session.players.size}/${MIN_PLAYERS} mínimos)`,
      mentions: [player.jid],
    };
  }

  session.players.set(id, {
    jid: player.jid,
    cleanId: id,
    name: player.name || id,
  });

  if (session.status === "playing") {
    return {
      text: `✅ ${mentionTag(player)} entrou na partida em andamento! (${session.players.size} jogadores na roda)`,
      mentions: [player.jid],
    };
  }

  return formatLobbyText(session, prefix);
}

export function leaveLobby(groupJid, player, prefix) {
  const session = sessions.get(groupJid);
  if (!session) {
    return { text: "Não há nenhuma sala ou partida ativa no momento.", mentions: [] };
  }

  const id = cleanJid(player.jid);
  if (!session.players.has(id)) {
    return {
      text: `${mentionTag(player)}, você nem estava inscrito na partida.`,
      mentions: [player.jid],
    };
  }

  session.players.delete(id);

  if (session.players.size === 0) {
    endGame(groupJid);
    return { text: "Todos saíram. A sala de CBM foi encerrada.", mentions: [] };
  }

  if (session.status === "playing" && session.players.size < MIN_PLAYERS) {
    endGame(groupJid);
    return {
      text: `🚪 ${mentionTag(player)} saiu e ficaram menos de ${MIN_PLAYERS} jogadores. Partida encerrada!`,
      mentions: [player.jid],
    };
  }

  touchGroupActivity(groupJid);

  if (session.status === "lobby") {
    return formatLobbyText(session, prefix);
  }

  return {
    text: `🚪 ${mentionTag(player)} saiu da roda! (${session.players.size} jogadores restantes)`,
    mentions: [player.jid],
  };
}

export function formatLobbyText(session, prefix) {
  const list = Array.from(session.players.values());
  const missing = Math.max(0, MIN_PLAYERS - list.length);
  const roster = list.map((p, i) => `${i + 1}. ${mentionTag(p)}`).join("\n");

  const statusLine =
    missing > 0
      ? `⏳ Faltam *${missing}* jogador(es) para liberar o início (mínimo ${MIN_PLAYERS}).`
      : `✅ Já temos *${list.length}* jogadores! Mande *${prefix}cbm iniciar* para começar!`;

  return {
    text:
      `💋🔪 *SALA DE CASA, BEIJA OU MATA*\n` +
      `_Apenas quem entrar participa dos sorteios!_\n\n` +
      `👥 *Jogadores inscritos (${list.length}):*\n${roster}\n\n` +
      `• Entre com *${prefix}cbm entrar*\n` +
      `• Saia com *${prefix}cbm sair*\n\n` +
      `${statusLine}\n` +
      `⏱️ _A sala fecha automaticamente após 5 min sem resposta._`,
    mentions: list.map((p) => p.jid),
  };
}

export function startNextRound(groupJid, prefix, forcedTargetJid = null, forcedDeciderJid = null) {
  const session = sessions.get(groupJid);
  if (!session) {
    throw new Error(`Abra uma sala primeiro com *${prefix}cbm abrir* e chame a galera com *${prefix}cbm entrar*!`);
  }

  const pool = Array.from(session.players.values());
  if (pool.length < MIN_PLAYERS) {
    throw new Error(
      `Precisa de pelo menos *${MIN_PLAYERS} jogadores inscritos* para iniciar! (Atual: ${pool.length}/${MIN_PLAYERS} — use *${prefix}cbm entrar*)`
    );
  }

  touchGroupActivity(groupJid);
  session.status = "playing";
  const theme = getThemeForGroup(groupJid);

  let decider = null;
  if (forcedDeciderJid) {
    decider = pool.find((p) => p.cleanId === cleanJid(forcedDeciderJid)) || null;
  }
  if (!decider) {
    const candidates =
      pool.length > 1 && session.lastDeciderId
        ? pool.filter((p) => p.cleanId !== session.lastDeciderId)
        : pool;
    decider = candidates[Math.floor(Math.random() * candidates.length)];
  }

  session.lastDeciderId = decider.cleanId;

  const remaining = pool.filter((p) => p.cleanId !== decider.cleanId);
  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
  }

  let targets = remaining.slice(0, 2);

  if (forcedTargetJid) {
    const forcedPlayer = remaining.find((p) => p.cleanId === cleanJid(forcedTargetJid));
    if (forcedPlayer && !targets.some((t) => t.cleanId === forcedPlayer.cleanId)) {
      targets[1] = forcedPlayer;
    }
  }

  const round = {
    themeKey: theme.key,
    decider,
    targets,
    pendingMarriage: null,
    pendingRevenge: null,
    createdAt: Date.now(),
  };

  session.round = round;
  return round;
}

export function formatRoundPrompt(round, prefix, headerNote = "") {
  const theme = THEMES[round.themeKey] || THEMES.padrao;
  const [a, b] = round.targets;

  const prefixBlock = headerNote ? `${headerNote}\n\n` : "";

  return {
    text:
      `${prefixBlock}🎲 *${theme.label.toUpperCase()} — NOVA RODADA*\n\n` +
      `👉 *Vez de:* ${mentionTag(round.decider)}\n` +
      `🎯 *Alvos da rodada:*\n` +
      `• ${mentionTag(a)}\n` +
      `• ${mentionTag(b)}\n\n` +
      `Escolha uma opção:\n` +
      `${theme.opt1.emoji} *${prefix}${theme.opt1.name.toLowerCase()} @alvo* — ${theme.opt1.name}\n` +
      `${theme.opt2.emoji} *${prefix}${theme.opt2.name.toLowerCase()} @alvo* — ${theme.opt2.name}\n` +
      `${theme.opt3.emoji} *${prefix}${theme.opt3.name.toLowerCase()} @alvo* — ${theme.opt3.name}\n\n` +
      `⏱️ _Você tem 45s antes de amarelar 🐔 (a partida encerra após 5 min sem resposta)._`,
    mentions: [round.decider.jid, a.jid, b.jid],
  };
}

export function resolveTarget(round, mentionJid, rawArgsText) {
  const cleanMention = cleanJid(mentionJid);
  if (cleanMention) {
    const hit = round.targets.find((t) => t.cleanId === cleanMention);
    if (hit) return hit;
  }

  const text = (rawArgsText || "").toLowerCase().trim();
  if (text) {
    const hitByName = round.targets.find(
      (t) =>
        t.name.toLowerCase().includes(text) ||
        text.includes(t.name.toLowerCase()) ||
        text.includes(t.cleanId.toLowerCase())
    );
    if (hitByName) return hitByName;
  }

  return null;
}

export function applyChoice(session, actionKey, target, countAsActivity = true) {
  const round = session.round;
  if (countAsActivity) {
    touchGroupActivity(session.groupJid);
  }
  const theme = THEMES[round.themeKey] || THEMES.padrao;

  const optMap = {
    casa: theme.opt1,
    beija: theme.opt2,
    mata: theme.opt3,
  };

  const chosenOpt = optMap[actionKey];
  if (!chosenOpt) throw new Error("Escolha inválida.");

  const updates = [];

  if (actionKey === "beija") {
    incrementStat(session.groupJid, round.decider, "kissed");
    updates.push(`💋 ${mentionTag(round.decider)} beijou ${mentionTag(target)}!`);
  }

  if (actionKey === "mata") {
    incrementStat(session.groupJid, target, "died");
    round.pendingRevenge = {
      victim: target,
      killer: round.decider,
    };
    updates.push(
      `🔪 ${mentionTag(target)} foi de base nas mãos de ${mentionTag(round.decider)}!`
    );
  }

  if (actionKey === "casa") {
    round.pendingMarriage = {
      suitor: round.decider,
      partner: target,
    };
    updates.push(
      `💍 Pedido feito! ${mentionTag(round.decider)} pediu ${mentionTag(target)} em casamento!`
    );
  }

  return { updates, chosenOpt };
}

export function buildFollowUpPrompt(round, prefix) {
  const parts = [];
  const mentions = [];

  if (round.pendingMarriage) {
    const m = round.pendingMarriage;
    parts.push(
      `💍 *PEDIDO NO AR:* ${mentionTag(m.partner)}, ${mentionTag(m.suitor)} quer casar com você! Responda *${prefix}aceito* ou *${prefix}recuso*.`
    );
    mentions.push(m.partner.jid, m.suitor.jid);
  }

  if (round.pendingRevenge) {
    const r = round.pendingRevenge;
    parts.push(
      `🔪 *VINGANÇA LIBERADA:* ${mentionTag(r.victim)}, caiu no MATA? Mande *${prefix}vingança* pra puxar uma rodada nova com ${mentionTag(r.killer)} no meio!`
    );
    mentions.push(r.victim.jid, r.killer.jid);
  }

  return {
    text: parts.join("\n\n"),
    mentions,
  };
}

export function advanceTurnOrPrompt(session, actionLines, baseMentions, prefix, countAsActivity = true) {
  const round = session.round;
  const followUp = buildFollowUpPrompt(round, prefix);

  if (followUp.text) {
    return {
      text: [...actionLines, "", followUp.text].join("\n"),
      mentions: Array.from(new Set([...baseMentions, ...followUp.mentions])),
      startedNextRound: false,
    };
  }

  const nextRound = startNextRoundWithoutActivityTouch(session.groupJid, prefix);
  if (countAsActivity) {
    touchGroupActivity(session.groupJid);
  }
  const nextPrompt = formatRoundPrompt(nextRound, prefix);

  return {
    text: [...actionLines, "", "━━━━━━━━━━━━━━", "", nextPrompt.text].join("\n"),
    mentions: Array.from(new Set([...baseMentions, ...nextPrompt.mentions])),
    startedNextRound: true,
  };
}

function startNextRoundWithoutActivityTouch(groupJid, prefix, forcedTargetJid = null, forcedDeciderJid = null) {
  const session = sessions.get(groupJid);
  if (!session) {
    throw new Error(`Abra uma sala primeiro com *${prefix}cbm abrir* e chame a galera com *${prefix}cbm entrar*!`);
  }

  const pool = Array.from(session.players.values());
  if (pool.length < MIN_PLAYERS) {
    throw new Error(
      `Precisa de pelo menos *${MIN_PLAYERS} jogadores inscritos* para iniciar! (Atual: ${pool.length}/${MIN_PLAYERS} — use *${prefix}cbm entrar*)`
    );
  }

  session.status = "playing";
  const theme = getThemeForGroup(groupJid);

  let decider = null;
  if (forcedDeciderJid) {
    decider = pool.find((p) => p.cleanId === cleanJid(forcedDeciderJid)) || null;
  }
  if (!decider) {
    const candidates =
      pool.length > 1 && session.lastDeciderId
        ? pool.filter((p) => p.cleanId !== session.lastDeciderId)
        : pool;
    decider = candidates[Math.floor(Math.random() * candidates.length)];
  }

  session.lastDeciderId = decider.cleanId;

  const remaining = pool.filter((p) => p.cleanId !== decider.cleanId);
  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
  }

  let targets = remaining.slice(0, 2);

  if (forcedTargetJid) {
    const forcedPlayer = remaining.find((p) => p.cleanId === cleanJid(forcedTargetJid));
    if (forcedPlayer && !targets.some((t) => t.cleanId === forcedPlayer.cleanId)) {
      targets[1] = forcedPlayer;
    }
  }

  const round = {
    themeKey: theme.key,
    decider,
    targets,
    pendingMarriage: null,
    pendingRevenge: null,
    createdAt: Date.now(),
  };

  session.round = round;
  return round;
}

export function decideForChicken(session, prefix) {
  clearTurnTimer(session.groupJid);

  const round = session.round;
  const actions = ["casa", "beija", "mata"];
  const randomAction = actions[Math.floor(Math.random() * actions.length)];
  const randomTarget =
    round.targets[Math.floor(Math.random() * round.targets.length)];

  // Não reseta o timer de 5 min se foi o bot amarelando sozinho por falta de resposta humana
  const { updates } = applyChoice(session, randomAction, randomTarget, false);
  const lines = [
    `🐔 *AMAREELOU?!* ${mentionTag(round.decider)} fugiu da decisão e o bot mandou no lugar!`,
    ...updates,
  ];

  return advanceTurnOrPrompt(
    session,
    lines,
    [round.decider.jid, randomTarget.jid],
    prefix,
    false
  );
}

export function answerMarriage(session, actorJid, accepted, prefix) {
  const round = session?.round;
  if (!round?.pendingMarriage) {
    return {
      ok: false,
      text: "Não tem nenhum pedido de casamento pendente agora.",
      mentions: [],
      startedNextRound: false,
    };
  }

  const m = round.pendingMarriage;
  const actorClean = cleanJid(actorJid);

  if (actorClean !== m.partner.cleanId && actorClean !== m.suitor.cleanId) {
    return {
      ok: false,
      text: `Apenas ${mentionTag(m.partner)} pode responder esse pedido!`,
      mentions: [m.partner.jid],
      startedNextRound: false,
    };
  }

  touchGroupActivity(session.groupJid);
  round.pendingMarriage = null;

  let resultLine;
  if (accepted) {
    incrementStat(session.groupJid, m.suitor, "married");
    incrementStat(session.groupJid, m.partner, "married");
    resultLine = `💍 *CASAMENTO FECHADO!* ${mentionTag(m.suitor)} e ${mentionTag(m.partner)} disseram SIM! Felicidades ao casal!`;
  } else {
    resultLine = `💔 *FORA DO ALTAR!* ${mentionTag(m.partner)} recusou o pedido de ${mentionTag(m.suitor)}... sobrou só a aliança na mão!`;
  }

  const next = advanceTurnOrPrompt(
    session,
    [resultLine],
    [m.suitor.jid, m.partner.jid],
    prefix,
    true
  );

  return {
    ok: true,
    ...next,
  };
}

export function triggerRevenge(session, actorJid, prefix) {
  const round = session?.round;
  if (!round?.pendingRevenge) {
    return {
      ok: false,
      text: `Não há nenhuma morte recente aguardando *${prefix}vingança* nesse grupo.`,
      mentions: [],
    };
  }

  const r = round.pendingRevenge;
  if (cleanJid(actorJid) !== r.victim.cleanId) {
    return {
      ok: false,
      text: `Só quem morreu (${mentionTag(r.victim)}) pode puxar *${prefix}vingança*!`,
      mentions: [r.victim.jid],
    };
  }

  clearTurnTimer(session.groupJid);
  touchGroupActivity(session.groupJid);

  const nextRound = startNextRound(
    session.groupJid,
    prefix,
    r.killer.jid,
    r.victim.jid
  );

  const header = `🔥 *MODO VINGANÇA ATIVADO!* ${mentionTag(r.victim)} voltou dos mortos pra se vingar de ${mentionTag(r.killer)}!`;
  const prompt = formatRoundPrompt(nextRound, prefix, header);

  return {
    ok: true,
    nextRound,
    text: prompt.text,
    mentions: Array.from(
      new Set([r.victim.jid, r.killer.jid, ...prompt.mentions])
    ),
  };
}

export function endGame(groupJid) {
  clearTurnTimer(groupJid);
  clearInactivityTimer(groupJid);
  inactivityCallbacks.delete(groupJid);
  sessions.delete(groupJid);
}
