import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { buildAetherionWorldCatalog } from './src/data/unrealDataExport';
import { ITEM_CATALOG } from './src/items/itemCatalog';
import { validateCombatIntent } from './src/networking/protocol';

const PORT = Number(process.env.PORT || 3000);
const DATA_FILE_PATH = path.resolve(process.cwd(), '.valdris-server-data.json');
const MAX_CHAT_HISTORY = 60;
const MAX_GUILD_MEMBERS = 30;
const MAX_MARKET_LISTINGS = 120;

export interface GuildMemberRecord {
  playerId: string;
  name: string;
  classId: string;
  level: number;
  rank: 'leader' | 'officer' | 'member';
  joinedAt: string;
}

export interface GuildRecord {
  id: string;
  name: string;
  tag: string;
  motto: string;
  leaderId: string;
  treasuryGold: number;
  level: number;
  createdAt: string;
  members: GuildMemberRecord[];
}

export interface MarketListingRecord {
  id: string;
  sellerId: string;
  sellerName: string;
  itemId: string;
  upgradeLevel: number;
  quantity: number;
  priceGold: number;
  createdAt: string;
}

export interface PlayerRankingRecord {
  playerId: string;
  name: string;
  classId: string;
  level: number;
  combatPower: number;
  killsCount: number;
  updatedAt: string;
}

export interface ServerChatMessage {
  id: string;
  channel: 'general' | 'guild' | 'trade';
  guildId?: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
}

interface OnlinePlayerPresence {
  clientId: string;
  playerId: string;
  name: string;
  classId: string;
  level: number;
  zoneId: string;
  x: number;
  z: number;
  guildId?: string;
  lastSeenMs: number;
}

interface PersistedServerState {
  guilds: GuildRecord[];
  marketListings: MarketListingRecord[];
  rankings: PlayerRankingRecord[];
  recentChat: ServerChatMessage[];
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeId(raw: unknown, maxLen = 64): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
}

function loadPersistedState(): PersistedServerState {
  const empty: PersistedServerState = {
    guilds: [],
    marketListings: [],
    rankings: [],
    recentChat: [],
  };
  try {
    if (!fs.existsSync(DATA_FILE_PATH)) return empty;
    const raw = fs.readFileSync(DATA_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedServerState>;
    return {
      guilds: Array.isArray(parsed.guilds) ? parsed.guilds : [],
      marketListings: Array.isArray(parsed.marketListings) ? parsed.marketListings : [],
      rankings: Array.isArray(parsed.rankings) ? parsed.rankings : [],
      recentChat: Array.isArray(parsed.recentChat) ? parsed.recentChat.slice(-MAX_CHAT_HISTORY) : [],
    };
  } catch {
    return empty;
  }
}

function savePersistedState(state: PersistedServerState): void {
  try {
    const tmpPath = `${DATA_FILE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, DATA_FILE_PATH);
  } catch {
    // Non-fatal in read-only sandboxes; state remains live in server memory
  }
}

async function startServer() {
  const app = express();
  const serverStartedAt = Date.now();
  const state = loadPersistedState();
  const worldCatalog = buildAetherionWorldCatalog();

  // Active WebSocket connections & real player presence (zero simulated/fake bots)
  const sockets = new Map<string, WebSocket>();
  const presenceByClient = new Map<string, OnlinePlayerPresence>();
  const sessionTokens = new Map<string, string>(); // playerId -> sessionToken

  app.use(express.json({ limit: '128kb' }));

  function broadcastAll(payload: unknown, filter?: (clientId: string) => boolean): void {
    const encoded = JSON.stringify(payload);
    for (const [cid, ws] of sockets.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (filter && !filter(cid)) continue;
      ws.send(encoded);
    }
  }

  function verifyOrRegisterSession(playerId: string, providedToken?: string): boolean {
    if (!playerId) return false;
    const existing = sessionTokens.get(playerId);
    if (!existing) {
      if (providedToken && providedToken.length >= 16) {
        sessionTokens.set(playerId, providedToken);
        return true;
      }
      return true;
    }
    return !providedToken || existing === providedToken;
  }

  // ---- REST API: Health & Engine-Agnostic World Catalog (Unreal Engine 5.9 DataTables) ----

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'aetherion-valdris-server',
      version: worldCatalog.schemaVersion,
      uptimeSec: Math.round((Date.now() - serverStartedAt) / 1000),
      onlinePlayers: presenceByClient.size,
      guildsCount: state.guilds.length,
      marketListingsCount: state.marketListings.length,
      rankingsCount: state.rankings.length,
      websocketPath: '/ws',
    });
  });

  app.get('/api/world/catalog', (_req, res) => {
    res.json(worldCatalog);
  });

  app.get('/api/world/unreal-datatables', (_req, res) => {
    res.json(worldCatalog.unrealDataTables);
  });

  // ---- REST API: Guilds (Real Persistent Server State) ----

  app.get('/api/guilds', (_req, res) => {
    res.json({ guilds: state.guilds });
  });

  app.post('/api/guilds', (req, res) => {
    const playerId = sanitizeId(req.body?.playerId);
    const leaderName = sanitizeText(req.body?.leaderName, 24);
    const classId = sanitizeId(req.body?.classId, 32) || 'knight';
    const level = Math.max(1, Math.min(200, Math.floor(Number(req.body?.level) || 1)));
    const name = sanitizeText(req.body?.name, 28);
    const tag = sanitizeText(req.body?.tag, 5).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const motto = sanitizeText(req.body?.motto, 90) || 'Honor y acero por el Reino de Valdris.';
    const token = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'] : undefined;

    if (!verifyOrRegisterSession(playerId, token)) {
      res.status(403).json({ error: 'Token de sesión inválido.' });
      return;
    }
    if (!playerId || !leaderName) {
      res.status(400).json({ error: 'Identidad de jugador inválida.' });
      return;
    }
    if (name.length < 3) {
      res.status(400).json({ error: 'El nombre del gremio debe tener al menos 3 caracteres.' });
      return;
    }
    if (tag.length < 2 || tag.length > 5) {
      res.status(400).json({ error: 'La etiqueta del gremio debe tener entre 2 y 5 letras/números.' });
      return;
    }
    if (state.guilds.some((g) => g.members.some((m) => m.playerId === playerId))) {
      res.status(409).json({ error: 'Ya perteneces a un gremio. Abandónalo primero.' });
      return;
    }
    if (
      state.guilds.some(
        (g) => g.name.toLowerCase() === name.toLowerCase() || g.tag.toLowerCase() === tag.toLowerCase(),
      )
    ) {
      res.status(409).json({ error: 'Ya existe un gremio con ese nombre o etiqueta.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const guild: GuildRecord = {
      id: `guild_${crypto.randomBytes(6).toString('hex')}`,
      name,
      tag,
      motto,
      leaderId: playerId,
      treasuryGold: 0,
      level: 1,
      createdAt: nowIso,
      members: [
        {
          playerId,
          name: leaderName,
          classId,
          level,
          rank: 'leader',
          joinedAt: nowIso,
        },
      ],
    };

    state.guilds.push(guild);
    savePersistedState(state);
    broadcastAll({ type: 'guilds_updated', guilds: state.guilds });
    res.status(201).json({ guild, guilds: state.guilds });
  });

  app.post('/api/guilds/:id/join', (req, res) => {
    const guildId = sanitizeId(req.params.id);
    const playerId = sanitizeId(req.body?.playerId);
    const playerName = sanitizeText(req.body?.name, 24);
    const classId = sanitizeId(req.body?.classId, 32) || 'knight';
    const level = Math.max(1, Math.min(200, Math.floor(Number(req.body?.level) || 1)));

    const guild = state.guilds.find((g) => g.id === guildId);
    if (!guild) {
      res.status(404).json({ error: 'Gremio no encontrado.' });
      return;
    }
    if (!playerId || !playerName) {
      res.status(400).json({ error: 'Datos de jugador requeridos.' });
      return;
    }
    if (state.guilds.some((g) => g.members.some((m) => m.playerId === playerId))) {
      res.status(409).json({ error: 'Ya perteneces a un gremio.' });
      return;
    }
    if (guild.members.length >= MAX_GUILD_MEMBERS) {
      res.status(409).json({ error: 'El gremio alcanzó su capacidad máxima.' });
      return;
    }

    guild.members.push({
      playerId,
      name: playerName,
      classId,
      level,
      rank: 'member',
      joinedAt: new Date().toISOString(),
    });
    savePersistedState(state);
    broadcastAll({ type: 'guilds_updated', guilds: state.guilds });
    res.json({ guild, guilds: state.guilds });
  });

  app.post('/api/guilds/:id/leave', (req, res) => {
    const guildId = sanitizeId(req.params.id);
    const playerId = sanitizeId(req.body?.playerId);
    const guildIdx = state.guilds.findIndex((g) => g.id === guildId);
    if (guildIdx < 0) {
      res.status(404).json({ error: 'Gremio no encontrado.' });
      return;
    }
    const guild = state.guilds[guildIdx];
    const memberIdx = guild.members.findIndex((m) => m.playerId === playerId);
    if (memberIdx < 0) {
      res.status(404).json({ error: 'No eres miembro de este gremio.' });
      return;
    }
    guild.members.splice(memberIdx, 1);
    if (guild.members.length === 0) {
      state.guilds.splice(guildIdx, 1);
    } else if (guild.leaderId === playerId) {
      guild.members[0].rank = 'leader';
      guild.leaderId = guild.members[0].playerId;
    }
    savePersistedState(state);
    broadcastAll({ type: 'guilds_updated', guilds: state.guilds });
    res.json({ guilds: state.guilds });
  });

  app.post('/api/guilds/:id/donate', (req, res) => {
    const guildId = sanitizeId(req.params.id);
    const playerId = sanitizeId(req.body?.playerId);
    const amount = Math.floor(Number(req.body?.amount) || 0);
    const guild = state.guilds.find((g) => g.id === guildId);
    if (!guild) {
      res.status(404).json({ error: 'Gremio no encontrado.' });
      return;
    }
    if (!guild.members.some((m) => m.playerId === playerId)) {
      res.status(403).json({ error: 'Solo los miembros pueden donar a la tesorería.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 10 || amount > 50000) {
      res.status(400).json({ error: 'La donación debe ser entre 10 y 50.000 de oro.' });
      return;
    }
    guild.treasuryGold += amount;
    guild.level = Math.min(20, 1 + Math.floor(guild.treasuryGold / 500));
    savePersistedState(state);
    broadcastAll({ type: 'guilds_updated', guilds: state.guilds });
    res.json({ guild, guilds: state.guilds });
  });

  // ---- REST API: Player-to-Player Trading / Auction House ----

  app.get('/api/market', (_req, res) => {
    res.json({ listings: state.marketListings });
  });

  app.post('/api/market/list', (req, res) => {
    const sellerId = sanitizeId(req.body?.sellerId);
    const sellerName = sanitizeText(req.body?.sellerName, 24);
    const itemId = sanitizeId(req.body?.itemId, 48);
    const priceGold = Math.floor(Number(req.body?.priceGold) || 0);
    const quantity = Math.floor(Number(req.body?.quantity) || 1);
    const upgradeLevel = Math.max(0, Math.min(15, Math.floor(Number(req.body?.upgradeLevel) || 0)));

    if (!sellerId || !sellerName) {
      res.status(400).json({ error: 'Vendedor inválido.' });
      return;
    }
    if (!ITEM_CATALOG[itemId]) {
      res.status(400).json({ error: 'Objeto no reconocido en el catálogo de Valdris.' });
      return;
    }
    if (!Number.isFinite(priceGold) || priceGold < 1 || priceGold > 999999) {
      res.status(400).json({ error: 'El precio debe estar entre 1 y 999.999 de oro.' });
      return;
    }
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
      res.status(400).json({ error: 'Cantidad inválida.' });
      return;
    }
    if (state.marketListings.length >= MAX_MARKET_LISTINGS) {
      res.status(409).json({ error: 'El mercado de Valdris alcanzó su límite temporal de anuncios.' });
      return;
    }

    const listing: MarketListingRecord = {
      id: `mkt_${crypto.randomBytes(6).toString('hex')}`,
      sellerId,
      sellerName,
      itemId,
      upgradeLevel,
      quantity,
      priceGold,
      createdAt: new Date().toISOString(),
    };

    state.marketListings.unshift(listing);
    savePersistedState(state);
    broadcastAll({ type: 'market_updated', listings: state.marketListings });
    res.status(201).json({ listing, listings: state.marketListings });
  });

  app.post('/api/market/:id/buy', (req, res) => {
    const listingId = sanitizeId(req.params.id);
    const buyerId = sanitizeId(req.body?.buyerId);
    const buyerGold = Math.floor(Number(req.body?.buyerGold) || 0);

    const idx = state.marketListings.findIndex((l) => l.id === listingId);
    if (idx < 0) {
      res.status(404).json({ error: 'El anuncio ya no está disponible.' });
      return;
    }
    const listing = state.marketListings[idx];
    if (listing.sellerId === buyerId) {
      res.status(400).json({ error: 'No puedes comprar tu propio anuncio. Usa Cancelar para retirarlo.' });
      return;
    }
    if (buyerGold < listing.priceGold) {
      res.status(400).json({ error: 'Oro insuficiente para comprar este objeto.' });
      return;
    }

    state.marketListings.splice(idx, 1);
    savePersistedState(state);
    broadcastAll({ type: 'market_updated', listings: state.marketListings });
    res.json({ purchased: listing, listings: state.marketListings });
  });

  app.post('/api/market/:id/cancel', (req, res) => {
    const listingId = sanitizeId(req.params.id);
    const sellerId = sanitizeId(req.body?.sellerId);

    const idx = state.marketListings.findIndex((l) => l.id === listingId);
    if (idx < 0) {
      res.status(404).json({ error: 'Anuncio no encontrado.' });
      return;
    }
    const listing = state.marketListings[idx];
    if (listing.sellerId !== sellerId) {
      res.status(403).json({ error: 'Solo el propietario puede cancelar este anuncio.' });
      return;
    }

    state.marketListings.splice(idx, 1);
    savePersistedState(state);
    broadcastAll({ type: 'market_updated', listings: state.marketListings });
    res.json({ cancelled: listing, listings: state.marketListings });
  });

  // ---- REST API: Real Player Rankings (No Fake Bots) ----

  app.get('/api/rankings', (_req, res) => {
    const sorted = [...state.rankings]
      .sort((a, b) => b.combatPower - a.combatPower || b.level - a.level)
      .slice(0, 30);
    res.json({ rankings: sorted });
  });

  app.post('/api/rankings/sync', (req, res) => {
    const playerId = sanitizeId(req.body?.playerId);
    const name = sanitizeText(req.body?.name, 24);
    const classId = sanitizeId(req.body?.classId, 32) || 'knight';
    const level = Math.max(1, Math.min(200, Math.floor(Number(req.body?.level) || 1)));
    const combatPower = Math.max(1, Math.min(999999, Math.floor(Number(req.body?.combatPower) || 100)));
    const killsCount = Math.max(0, Math.min(999999, Math.floor(Number(req.body?.killsCount) || 0)));

    if (!playerId || !name) {
      res.status(400).json({ error: 'Datos de personaje inválidos.' });
      return;
    }

    const entry: PlayerRankingRecord = {
      playerId,
      name,
      classId,
      level,
      combatPower,
      killsCount,
      updatedAt: new Date().toISOString(),
    };
    const existingIdx = state.rankings.findIndex((r) => r.playerId === playerId);
    if (existingIdx >= 0) {
      state.rankings[existingIdx] = entry;
    } else {
      state.rankings.push(entry);
    }
    savePersistedState(state);
    res.json({ ok: true, entry });
  });

  // ---- Mount Vite Dev Middleware or Static Production Build ----

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  // Handle ONLY /ws upgrades so Vite/other endpoints are untouched
  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`).pathname;
    if (pathname !== '/ws') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const clientId = `cli_${crypto.randomBytes(6).toString('hex')}`;
    const sessionToken = crypto.randomBytes(16).toString('hex');
    sockets.set(clientId, ws);

    ws.send(
      JSON.stringify({
        type: 'welcome',
        clientId,
        sessionToken,
        onlinePlayers: Array.from(presenceByClient.values()),
        recentChat: state.recentChat.filter((m) => m.channel !== 'guild'),
        guilds: state.guilds,
        listings: state.marketListings,
      }),
    );

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      const msgType = typeof msg.type === 'string' ? msg.type : '';

      if (msgType === 'player_join') {
        const playerId = sanitizeId(msg.playerId) || clientId;
        const name = sanitizeText(msg.name, 24) || 'Aventurero';
        const classId = sanitizeId(msg.classId, 32) || 'knight';
        const level = Math.max(1, Math.min(200, Math.floor(Number(msg.level) || 1)));
        const zoneId = sanitizeId(msg.zoneId, 40) || 'valdris_city';
        const x = Number.isFinite(Number(msg.x)) ? Number(msg.x) : 0;
        const z = Number.isFinite(Number(msg.z)) ? Number(msg.z) : 6.2;
        const guild = state.guilds.find((g) => g.members.some((m) => m.playerId === playerId));

        sessionTokens.set(playerId, sessionToken);
        const presence: OnlinePlayerPresence = {
          clientId,
          playerId,
          name,
          classId,
          level,
          zoneId,
          x,
          z,
          guildId: guild?.id,
          lastSeenMs: Date.now(),
        };
        presenceByClient.set(clientId, presence);

        // Send guild-specific recent messages if the player belongs to a guild
        if (guild) {
          const guildHistory = state.recentChat.filter(
            (m) => m.channel === 'guild' && m.guildId === guild.id,
          );
          if (guildHistory.length > 0) {
            ws.send(JSON.stringify({ type: 'chat_history', messages: guildHistory }));
          }
        }

        broadcastAll({ type: 'player_joined', player: presence }, (cid) => cid !== clientId);
        return;
      }

      if (msgType === 'player_move') {
        const presence = presenceByClient.get(clientId);
        if (!presence) return;
        const x = Number(msg.x);
        const z = Number(msg.z);
        const zoneId = sanitizeId(msg.zoneId, 40) || presence.zoneId;
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        presence.x = Math.max(-180, Math.min(180, x));
        presence.z = Math.max(-180, Math.min(240, z));
        presence.zoneId = zoneId;
        presence.lastSeenMs = Date.now();
        broadcastAll(
          {
            type: 'player_moved',
            playerId: presence.playerId,
            x: presence.x,
            z: presence.z,
            zoneId: presence.zoneId,
          },
          (cid) => cid !== clientId && presenceByClient.get(cid)?.zoneId === zoneId,
        );
        return;
      }

      if (msgType === 'chat_send') {
        const presence = presenceByClient.get(clientId);
        const text = sanitizeText(msg.text, 220);
        if (!presence || !text) return;
        const channelRaw = msg.channel;
        const channel: ServerChatMessage['channel'] =
          channelRaw === 'guild' || channelRaw === 'trade' ? channelRaw : 'general';
        const playerGuild = state.guilds.find((g) =>
          g.members.some((m) => m.playerId === presence.playerId),
        );
        if (channel === 'guild' && !playerGuild) {
          ws.send(
            JSON.stringify({
              type: 'server_error',
              message: 'Debes pertenecer a un gremio para escribir en el canal de gremio.',
            }),
          );
          return;
        }
        const chatEntry: ServerChatMessage = {
          id: `msg_${crypto.randomBytes(6).toString('hex')}`,
          channel,
          guildId: channel === 'guild' ? playerGuild?.id : undefined,
          senderId: presence.playerId,
          senderName: presence.name,
          text,
          timestamp: new Date().toISOString(),
        };
        state.recentChat.push(chatEntry);
        if (state.recentChat.length > MAX_CHAT_HISTORY) {
          state.recentChat.splice(0, state.recentChat.length - MAX_CHAT_HISTORY);
        }
        savePersistedState(state);

        if (channel === 'guild' && playerGuild) {
          const memberIds = new Set(playerGuild.members.map((m) => m.playerId));
          broadcastAll({ type: 'chat_message', message: chatEntry }, (cid) => {
            const p = presenceByClient.get(cid);
            return Boolean(p && memberIds.has(p.playerId));
          });
        } else {
          broadcastAll({ type: 'chat_message', message: chatEntry });
        }
        return;
      }

      if (msgType === 'combat_intent') {
        const validation = validateCombatIntent({
          inRange: Boolean(msg.inRange),
          cooldownRemaining: Number(msg.cooldownRemaining) || 0,
          currentMp: Number(msg.currentMp) || 0,
          manaCost: Number(msg.manaCost) || 0,
          targetAlive: Boolean(msg.targetAlive),
          targetInSafeZone: Boolean(msg.targetInSafeZone),
        });
        ws.send(
          JSON.stringify({
            type: 'combat_ack',
            actionId: sanitizeId(msg.actionId, 48),
            valid: validation.valid,
            reason: validation.reason,
          }),
        );
      }
    });

    ws.on('close', () => {
      sockets.delete(clientId);
      const leaving = presenceByClient.get(clientId);
      presenceByClient.delete(clientId);
      if (leaving) {
        broadcastAll({ type: 'player_left', playerId: leaving.playerId });
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Aetherion Server] HTTP + WebSocket listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Aetherion Server] Fatal startup error:', err);
  process.exit(1);
});
