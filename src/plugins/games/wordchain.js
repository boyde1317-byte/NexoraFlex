/**
 * wordchain.js — Multiplayer word chain game for group chats.
 *
 *   .wordchain stop        — Stop the current game (owner/admin only)
 */
import { resolveDisplayIdentity, resolveManyIdentities, mentionChip } from '../../lib/identity.js';
import { mixedCard, richTableCard } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { grantXp } from '../../economy/leveling.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Word chain game for groups. Start with .wordchain start, join with .wordchain join.",
  noActiveGameScores: "No active game — scores appear once a chain is running. Start with `{prefix}wordchain start`.",
  theGameStillLobby: "The game is still in the lobby — `{prefix}wordchain go` to begin.",
  noWordsPlayedYet: "No words played yet — the table fills as the chain grows.",
  aWordChainGame: "A word chain game is already in progress. Join with `.wordchain join`.",
  aGameWaitingPlayers: "A game is waiting for players. Join with `.wordchain join`.",
  noActiveGameStart: "No active game. Start one with `{prefix}wordchain start`.",
  thisGameHasAlready: "This game has already started. Wait for the next one!",
  youAlreadyJoined: "You already joined!",
  theGameFull: "The game is full!",
  playerJoinedCountMaxplayers: "🔗 Player joined! ({count}/{maxPlayers})\nPlayers: {playerNums}\n\nType `{prefix}wordchain go` when everyone's ready!",
  theGameHasAlready: "The game has already started!",
  needAtLeastMinplayers: "Need at least {minPlayers} players to start. Currently {count}.",
  noActiveGameStop: "No active game to stop.",
  wordChainStoppedAll: "🛑 Word chain stopped. All that brainpower, wasted. 😏",
  itNotTurnCurrent: "It's not your turn! Current turn: {value}",
  wordAcceptedStreaknoteNext: "✅ *{word}* accepted!{streakNote}\n\n👤 Next: {accNextLabel} — word starts with *{value}*",
  titleWordChainScoresCount: "🏆 WORD CHAIN — SCORES ({count} word{plural})",
  footerChainLengthCountCurrent: "Chain length: {count} • Current streak letter: {value}",
  wordChainGameStarted: "🔗 *WORD CHAIN*\n\nGame started! Who's got the vocabulary for this?\n\nPlayers: 1/{maxPlayers}\n\nType `{prefix}wordchain join` to play! ✦",
  footerNexoraWordChain: "NEXORA • Word Chain",
  labelJoinGame: "🔗 Join Game",
  labelStartNow: "🚀 Start Now",
  wordChainGoStarting: "🔗 *WORD CHAIN — GO!*\n\nStarting letter: *{startLetter}*\n\n👤 Current turn: +{playerNum}\n\nType a word starting with *{startLetter}* — use `{prefix}wordchain <word>`\n⏱️ 30s per turn. Don't blank out. ✦",
  footerCountPlayersLastOne: "{count} players • Last one standing wins {winCoins} 🪙",
  labelStopGame: "🛑 Stop Game",
  wordChainGameOver: "🏆 *WORD CHAIN — GAME OVER!*\n\n👤 +{playerNum} is out: {reason}\n\n🎉 *Winner: +{winnerNum}!* 🧠\nWordsmith extraordinaire.\n🪙 +{winCoins} coins\n✨ +{winXp} XP\n\nType `{prefix}wordchain start` to play again!",
  playernumOutReasonCount: "❌ {playerNum} is out: {reason}\n\n{count} players remaining.\n\n👤 Next: {value}{value2}",
  headerPlayer: "Player",
  headerWords: "Words",
  headerLastWord: "Last word",
};

const TURN_TIMEOUT_MS = 30000;
const WIN_COINS = 100;
const WIN_XP    = 50;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 10;

// In-memory game state per group
const games = new Map();

function getGame(jid) {
  return games.get(jid);
}

function setGame(jid, game) {
  games.set(jid, game);
}

function deleteGame(jid) {
  games.delete(jid);
}

function getLastLetter(word) {
  // Skip non-alpha at the end
  for (let i = word.length - 1; i >= 0; i--) {
    if (/[a-zA-Z]/.test(word[i])) return word[i].toLowerCase();
  }
  return null;
}

export default {
  name: 'wordchain',
  aliases: ['wc', 'chain', 'shiritori'],
  category: 'games',
  description: TEXT.description,
  cooldown: 2000,
  groupOnly: true,
  execute: async ({ m, sock, db, args, prefix, isGroupMsg }) => {
    const p = prefix || '.';
    const subCmd = args[0]?.toLowerCase();

    if (subCmd === 'scores' || subCmd === 'score' || subCmd === 'top') {
      const game = getGame(m.from);
      if (!game) return await m.reply.info(fill(TEXT.noActiveGameScores, { prefix: (p) }));
      if (game.phase !== 'playing') return await m.reply.info(fill(TEXT.theGameStillLobby, { prefix: (p) }));
      const log = game.log || [];
      const rows = game.players.map(jid => ({ jid, n: log.filter(e => e.sender === jid).length }));
      if (!log.length) return await m.reply.info(TEXT.noWordsPlayedYet);
      await m.react('🏆');
      const wcIds = await resolveManyIdentities(sock, game.players, m.from);
      const wcLabel = (jid) => { const id = wcIds.get(jid); return id?.number ? '+' + id.number : (id?.label || 'player'); };
      return await richTableCard(sock, m.from, {
        title: fill(TEXT.titleWordChainScoresCount, { count: (log.length), plural: (log.length !== 1 ? 's' : '') }),
        headers: ['#', TEXT.headerPlayer, TEXT.headerWords, TEXT.headerLastWord],
        rows: rows.sort((a, b) => b.n - a.n).map((r, i) => [
          String(i + 1),
          wcLabel(r.jid),
          String(r.n),
          (log.filter(e => e.sender === r.jid).slice(-1)[0]?.word || '—'),
        ]),
        footer: fill(TEXT.footerChainLengthCountCurrent, { count: (game.words.length), value: ((game.lastWord?.slice(-1) || '?').toUpperCase()) }),
      }, { quoted: m });
    }

    if (subCmd === 'start') {
      const existing = getGame(m.from);
      if (existing && existing.phase === 'playing') {
        return await m.reply.warn(TEXT.aWordChainGame);
      }
      if (existing && existing.phase === 'lobby') {
        return await m.reply.info(TEXT.aGameWaitingPlayers);
      }

      setGame(m.from, {
        phase: 'lobby',
        players: [m.sender],
        currentTurn: 0,
        words: [],
        log: [],
        lastWord: null,
        timeout: null,
        startedAt: Date.now(),
      });

      return await mixedCard(sock, m.from, {
        text: fill(TEXT.wordChainGameStarted, { maxPlayers: (MAX_PLAYERS), prefix: (p) }),
        footer: TEXT.footerNexoraWordChain,
      }, [
        { kind: 'action', label: TEXT.labelJoinGame,  cmd: `${p}wordchain join` },
        { kind: 'action', label: TEXT.labelStartNow,  cmd: `${p}wordchain go` },
      ], { quoted: m });
    }

    if (subCmd === 'join') {
      const game = getGame(m.from);
      if (!game) {
        return await m.reply.info(fill(TEXT.noActiveGameStart, { prefix: (p) }));
      }
      if (game.phase !== 'lobby') {
        return await m.reply.warn(TEXT.thisGameHasAlready);
      }
      if (game.players.includes(m.sender)) {
        return await m.reply.warn(TEXT.youAlreadyJoined);
      }
      if (game.players.length >= MAX_PLAYERS) {
        return await m.reply.error(TEXT.theGameFull);
      }

      game.players.push(m.sender);

      const playerNums = (await Promise.all(game.players.map(j => resolveDisplayIdentity(sock, j, m.from)))).map(id => id.number ? '+' + id.number : id.label).join(', ');
      await m.reply(fill(TEXT.playerJoinedCountMaxplayers, { count: (game.players.length), maxPlayers: (MAX_PLAYERS), playerNums, prefix: (p) }));
    }

    if (subCmd === 'go') {
      const game = getGame(m.from);
      if (!game) {
        return await m.reply.info(fill(TEXT.noActiveGameStart, { prefix: (p) }));
      }
      if (game.phase !== 'lobby') {
        return await m.reply.warn(TEXT.theGameHasAlready);
      }
      if (game.players.length < MIN_PLAYERS) {
        return await m.reply.error(fill(TEXT.needAtLeastMinplayers, { minPlayers: (MIN_PLAYERS), count: (game.players.length) }));
      }

      game.phase = 'playing';
      game.currentTurn = 0;
      game.lastWord = null;
      game.words = [];

      // Pick a random starting letter
      const startLetter = String.fromCharCode(97 + Math.floor(Math.random() * 26));
      const currentPlayer = game.players[0];
      const playerNum = currentPlayer.split('@')[0].split(':')[0];

      // Set turn timeout
      setTurnTimeout(m.from, sock, db, p);

      return await mixedCard(sock, m.from, {
        text: fill(TEXT.wordChainGoStarting, { startLetter: (startLetter.toUpperCase()), playerNum, prefix: (p) }),
        footer: fill(TEXT.footerCountPlayersLastOne, { count: (game.players.length), winCoins: (WIN_COINS) }),
      }, [
        { kind: 'action', label: TEXT.labelStopGame, cmd: `${p}wordchain stop` },
      ], { quoted: m });
    }

    if (subCmd === 'stop') {
      const game = getGame(m.from);
      if (!game) {
        return await m.reply.info(TEXT.noActiveGameStop);
      }
      deleteGame(m.from);
      return await m.reply.success(TEXT.wordChainStoppedAll);
    }

    if (subCmd && subCmd !== 'start' && subCmd !== 'join' && subCmd !== 'go' && subCmd !== 'stop') {
      const game = getGame(m.from);
      if (!game || game.phase !== 'playing') {
        return await m.reply.info(fill(TEXT.noActiveGameStart, { prefix: (p) }));
      }

      const word = args.join(' ').toLowerCase().trim();

      // Check if it's the player's turn
      if (game.players[game.currentTurn] !== m.sender) {
        const currentPlayer = game.players[game.currentTurn];
        const turnId = await resolveDisplayIdentity(sock, currentPlayer, m.from);
        return await m.reply.warn(fill(TEXT.itNotTurnCurrent, { value: (turnId.number ? '+' + turnId.number : turnId.label) }));
      }

      // Check first letter matches
      const requiredLetter = game.lastWord
        ? getLastLetter(game.lastWord)
        : word[0]; // First turn accepts any word

      if (game.lastWord && word[0] !== requiredLetter) {
        eliminatePlayer(m.from, sock, db, p, game, m.sender, `Word must start with *${requiredLetter.toUpperCase()}*`);
        return;
      }

      // Check no repeats
      if (game.words.includes(word)) {
        eliminatePlayer(m.from, sock, db, p, game, m.sender, `*${word}* was already used!`);
        return;
      }

      // Valid word — record it and pass the turn
      game.words.push(word);
      (game.log ||= []).push({ word, sender: m.sender });
      game.lastWord = word;
      game.currentTurn = (game.currentTurn + 1) % game.players.length;

      // Clear old timeout and set new one
      if (game.timeout) clearTimeout(game.timeout);
      setTurnTimeout(m.from, sock, db, p);

      const nextPlayer = game.players[game.currentTurn];
      const nextLetter = getLastLetter(word);
      const wordCount = game.words.length;
      const streakNote = wordCount >= 10 ? ' 🔥 This chain is getting long!' : wordCount >= 5 ? ' ✦ Nice chain!' : '';
      const accNextId = await resolveDisplayIdentity(sock, nextPlayer, m.isGroup ? m.from : null);
      const accNextLabel = accNextId.number ? '+' + accNextId.number : accNextId.label;
      await m.reply(fill(TEXT.wordAcceptedStreaknoteNext, { word, streakNote, accNextLabel, value: (nextLetter?.toUpperCase()) }));
    }
  }
};

function setTurnTimeout(jid, sock, db, prefix) {
  const game = getGame(jid);
  if (!game) return;

  game.timeout = setTimeout(async () => {
    const g = getGame(jid);
    if (!g || g.phase !== 'playing') return;

    const timedOut = g.players[g.currentTurn];
    eliminatePlayer(jid, sock, db, prefix, g, timedOut, '⏰ Time is up!');
  }, TURN_TIMEOUT_MS);
}

async function eliminatePlayer(jid, sock, db, prefix, game, playerJid, reason) {
  const elimId = await resolveDisplayIdentity(sock, playerJid, jid.endsWith('@g.us') ? jid : null);
  const playerNum = elimId.number ? '+' + elimId.number : elimId.label;

  if (game.timeout) clearTimeout(game.timeout);

  game.players = game.players.filter(p => p !== playerJid);

  if (game.players.length <= 1) {
    // Game over — someone won
    const winner = game.players[0];
    deleteGame(jid);

    if (winner) {
      const winnerNum = (await resolveDisplayIdentity(sock, winner, jid.endsWith('@g.us') ? jid : null)).number || 'winner';
      const userData = db.getUser(winner);
      const coins = (userData.coins ?? 0) + WIN_COINS;
      grantXp(db, winner, { xp: WIN_XP, coins: WIN_COINS });

      sock.sendMessage(jid, {
        text: fill(TEXT.wordChainGameOver, { playerNum, reason, winnerNum, winCoins: (WIN_COINS), winXp: (WIN_XP), prefix }),
      });
    }
    return;
  }

  // Fix turn index after removal
  game.currentTurn = game.currentTurn % game.players.length;
  const nextPlayer = game.players[game.currentTurn];
  const nextLetter = game.lastWord ? getLastLetter(game.lastWord) : null;

  const nextId = await resolveDisplayIdentity(sock, nextPlayer, jid.endsWith('@g.us') ? jid : null);
  sock.sendMessage(jid, {
    text: fill(TEXT.playernumOutReasonCount, { playerNum, reason, count: (game.players.length), value: (nextId.number ? '+' + nextId.number : nextId.label), value2: (nextLetter ? ` — word starts with *${nextLetter.toUpperCase()}*` : '') }),
  });

  setTurnTimeout(jid, sock, db, prefix);
}
