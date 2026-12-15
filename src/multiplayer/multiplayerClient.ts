import { ZoneId } from '../maps/mapDefinitions';
import { ClientIntentMessage, ServerEventMessage } from '../networking/protocol';

export interface OnlinePlayerSummary {
  clientId: string;
  playerId: string;
  name: string;
  classId: string;
  level: number;
  zoneId: string;
  x: number;
  z: number;
  guildId?: string;
}

export interface GuildMemberSummary {
  playerId: string;
  name: string;
  classId: string;
  level: number;
  rank: 'leader' | 'officer' | 'member';
  joinedAt: string;
}

export interface GuildSummary {
  id: string;
  name: string;
  tag: string;
  motto: string;
  leaderId: string;
  treasuryGold: number;
  level: number;
  createdAt: string;
  members: GuildMemberSummary[];
}

export interface MarketListingSummary {
  id: string;
  sellerId: string;
  sellerName: string;
  itemId: string;
  upgradeLevel: number;
  quantity: number;
  priceGold: number;
  createdAt: string;
}

export interface PlayerRankingSummary {
  playerId: string;
  name: string;
  classId: string;
  level: number;
  combatPower: number;
  killsCount: number;
  updatedAt: string;
}

export interface LiveChatMessage {
  id: string;
  channel: 'general' | 'guild' | 'trade';
  guildId?: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
}

export interface MultiplayerConnectionInfo {
  connected: boolean;
  mode: 'local_offline' | 'websocket_live';
  serverLabel: string;
  zoneShard: string;
  onlineCount: number;
  pendingIntentCount: number;
  note: string;
}

export interface MultiplayerLiveSnapshot {
  connected: boolean;
  playerId: string;
  onlinePlayers: OnlinePlayerSummary[];
  guilds: GuildSummary[];
  listings: MarketListingSummary[];
  chatMessages: LiveChatMessage[];
}

export type ServerEventListener = (evt: ServerEventMessage) => void;
export type LiveSnapshotListener = (snapshot: MultiplayerLiveSnapshot) => void;

const PLAYER_ID_STORAGE_KEY = 'aetherion_player_uid_v1';

function getOrCreatePlayerUid(): string {
  if (typeof window === 'undefined') return 'plr_ssr';
  try {
    const existing = window.localStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) return existing;
    const generated = `plr_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    window.localStorage.setItem(PLAYER_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `plr_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export interface MultiplayerAdapter {
  readonly playerId: string;
  connect(profile: { name: string; classId: string; level: number; zoneId: ZoneId; x: number; z: number }): void;
  updatePresence(profile: { name: string; classId: string; level: number; zoneId: ZoneId; x: number; z: number }): void;
  disconnect(): void;
  getStatus(zoneId: ZoneId): MultiplayerConnectionInfo;
  getSnapshot(): MultiplayerLiveSnapshot;
  sendIntent(intent: ClientIntentMessage): void;
  sendChat(channel: 'general' | 'guild' | 'trade', text: string): boolean;
  subscribeServerEvents(listener: ServerEventListener): () => void;
  subscribeSnapshot(listener: LiveSnapshotListener): () => void;
  // Real REST API helpers
  fetchGuilds(): Promise<GuildSummary[]>;
  createGuild(payload: { name: string; tag: string; motto: string; leaderName: string; classId: string; level: number }): Promise<{ ok: boolean; error?: string; guilds?: GuildSummary[] }>;
  joinGuild(guildId: string, payload: { name: string; classId: string; level: number }): Promise<{ ok: boolean; error?: string; guilds?: GuildSummary[] }>;
  leaveGuild(guildId: string): Promise<{ ok: boolean; error?: string; guilds?: GuildSummary[] }>;
  donateToGuild(guildId: string, amount: number): Promise<{ ok: boolean; error?: string; guilds?: GuildSummary[] }>;
  fetchMarket(): Promise<MarketListingSummary[]>;
  listMarketItem(payload: { sellerName: string; itemId: string; upgradeLevel: number; quantity: number; priceGold: number }): Promise<{ ok: boolean; error?: string; listing?: MarketListingSummary; listings?: MarketListingSummary[] }>;
  buyMarketItem(listingId: string, buyerGold: number): Promise<{ ok: boolean; error?: string; purchased?: MarketListingSummary; listings?: MarketListingSummary[] }>;
  cancelMarketListing(listingId: string): Promise<{ ok: boolean; error?: string; cancelled?: MarketListingSummary; listings?: MarketListingSummary[] }>;
  fetchRankings(): Promise<PlayerRankingSummary[]>;
  syncRanking(payload: { name: string; classId: string; level: number; combatPower: number; killsCount: number }): Promise<void>;
}

/**
 * Real WebSocket + REST multiplayer client for Aetherion: Crónicas de Valdris.
 * Connects to `/ws` on the same origin (or `VITE_SERVER_URL` when configured for Capacitor Android).
 * Never fakes other players or simulated chat; honestly reports offline mode if unreachable.
 */
class LiveWebSocketMultiplayerClient implements MultiplayerAdapter {
  public readonly playerId: string = getOrCreatePlayerUid();

  private ws: WebSocket | null = null;
  private connected = false;
  private sessionToken = '';
  private intentCount = 0;
  private reconnectTimer: number | null = null;
  private reconnectDelayMs = 1500;
  private intentionalClose = false;
  private lastMoveSentMs = 0;

  private currentProfile: {
    name: string;
    classId: string;
    level: number;
    zoneId: ZoneId;
    x: number;
    z: number;
  } | null = null;

  private onlinePlayers: OnlinePlayerSummary[] = [];
  private guilds: GuildSummary[] = [];
  private listings: MarketListingSummary[] = [];
  private chatMessages: LiveChatMessage[] = [];

  private serverListeners = new Set<ServerEventListener>();
  private snapshotListeners = new Set<LiveSnapshotListener>();

  private getApiBase(): string {
    const envBase = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SERVER_URL;
    if (envBase && /^https?:\/\//i.test(envBase)) {
      return envBase.replace(/\/$/, '');
    }
    return '';
  }

  private getWsUrl(): string | null {
    if (typeof window === 'undefined') return null;
    const apiBase = this.getApiBase();
    if (apiBase) {
      return `${apiBase.replace(/^http/i, 'ws')}/ws`;
    }
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      return null;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }

  public getSnapshot(): MultiplayerLiveSnapshot {
    return {
      connected: this.connected,
      playerId: this.playerId,
      onlinePlayers: this.onlinePlayers,
      guilds: this.guilds,
      listings: this.listings,
      chatMessages: this.chatMessages,
    };
  }

  public connect(profile: {
    name: string;
    classId: string;
    level: number;
    zoneId: ZoneId;
    x: number;
    z: number;
  }): void {
    this.currentProfile = { ...profile };
    this.intentionalClose = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.sendJoinPayload();
      }
      return;
    }

    const wsUrl = this.getWsUrl();
    if (!wsUrl) return;

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.connected = true;
        this.reconnectDelayMs = 1500;
        this.sendJoinPayload();
        this.emitSnapshot();
      };

      socket.onmessage = (event) => {
        this.handleRawSocketMessage(event.data);
      };

      socket.onclose = () => {
        this.connected = false;
        this.ws = null;
        this.emitSnapshot();
        if (!this.intentionalClose && typeof window !== 'undefined') {
          if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
          const delay = this.reconnectDelayMs;
          this.reconnectDelayMs = Math.min(12000, Math.round(this.reconnectDelayMs * 1.6));
          this.reconnectTimer = window.setTimeout(() => {
            if (this.currentProfile) {
              this.connect(this.currentProfile);
            }
          }, delay);
        }
      };

      socket.onerror = () => {
        // onclose handles cleanup and reconnect backoff cleanly
      };
    } catch {
      this.connected = false;
    }
  }

  private sendJoinPayload(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.currentProfile) return;
    this.ws.send(
      JSON.stringify({
        type: 'player_join',
        playerId: this.playerId,
        ...this.currentProfile,
      }),
    );
  }

  public updatePresence(profile: {
    name: string;
    classId: string;
    level: number;
    zoneId: ZoneId;
    x: number;
    z: number;
  }): void {
    const prev = this.currentProfile;
    this.currentProfile = { ...profile };
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const now = performance.now();
    const identityChanged =
      !prev ||
      prev.name !== profile.name ||
      prev.classId !== profile.classId ||
      prev.level !== profile.level;

    if (identityChanged) {
      this.sendJoinPayload();
      return;
    }

    if (now - this.lastMoveSentMs < 240) return;
    const movedEnough =
      !prev ||
      prev.zoneId !== profile.zoneId ||
      Math.hypot(prev.x - profile.x, prev.z - profile.z) > 0.25;
    if (!movedEnough) return;

    this.lastMoveSentMs = now;
    this.ws.send(
      JSON.stringify({
        type: 'player_move',
        x: Number(profile.x.toFixed(2)),
        z: Number(profile.z.toFixed(2)),
        zoneId: profile.zoneId,
      }),
    );
  }

  public disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.emitSnapshot();
  }

  private handleRawSocketMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = data.type;
    if (type === 'welcome') {
      if (typeof data.sessionToken === 'string') this.sessionToken = data.sessionToken;
      if (Array.isArray(data.onlinePlayers)) {
        this.onlinePlayers = data.onlinePlayers as OnlinePlayerSummary[];
      }
      if (Array.isArray(data.guilds)) {
        this.guilds = data.guilds as GuildSummary[];
      }
      if (Array.isArray(data.listings)) {
        this.listings = data.listings as MarketListingSummary[];
      }
      if (Array.isArray(data.recentChat)) {
        this.mergeChatMessages(data.recentChat as LiveChatMessage[]);
      }
      this.emitSnapshot();
      return;
    }

    if (type === 'player_joined' && data.player) {
      const incoming = data.player as OnlinePlayerSummary;
      // Idempotent upsert by playerId
      const idx = this.onlinePlayers.findIndex((p) => p.playerId === incoming.playerId);
      if (idx >= 0) {
        this.onlinePlayers = this.onlinePlayers.map((p, i) => (i === idx ? incoming : p));
      } else {
        this.onlinePlayers = [...this.onlinePlayers, incoming];
      }
      this.emitSnapshot();
      return;
    }

    if (type === 'player_moved' && typeof data.playerId === 'string') {
      this.onlinePlayers = this.onlinePlayers.map((p) =>
        p.playerId === data.playerId
          ? { ...p, x: Number(data.x) || p.x, z: Number(data.z) || p.z, zoneId: String(data.zoneId || p.zoneId) }
          : p,
      );
      this.emitSnapshot();
      return;
    }

    if (type === 'player_left' && typeof data.playerId === 'string') {
      this.onlinePlayers = this.onlinePlayers.filter((p) => p.playerId !== data.playerId);
      this.emitSnapshot();
      return;
    }

    if (type === 'guilds_updated' && Array.isArray(data.guilds)) {
      this.guilds = data.guilds as GuildSummary[];
      this.emitSnapshot();
      return;
    }

    if (type === 'market_updated' && Array.isArray(data.listings)) {
      this.listings = data.listings as MarketListingSummary[];
      this.emitSnapshot();
      return;
    }

    if (type === 'chat_message' && data.message) {
      this.mergeChatMessages([data.message as LiveChatMessage]);
      this.emitSnapshot();
      return;
    }

    if (type === 'chat_history' && Array.isArray(data.messages)) {
      this.mergeChatMessages(data.messages as LiveChatMessage[]);
      this.emitSnapshot();
    }
  }

  private mergeChatMessages(incoming: LiveChatMessage[]): void {
    const existingIds = new Set(this.chatMessages.map((m) => m.id));
    const additions = incoming.filter((m) => m && m.id && !existingIds.has(m.id));
    if (additions.length === 0) return;
    this.chatMessages = [...this.chatMessages, ...additions]
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .slice(-60);
  }

  public getStatus(zoneId: ZoneId): MultiplayerConnectionInfo {
    const shardSuffix =
      zoneId === 'valdris_city'
        ? 'Valdris-01'
        : zoneId === 'whispering_forest'
          ? 'Bosque-01'
          : `${zoneId}-01`;

    if (this.connected) {
      const count = Math.max(1, this.onlinePlayers.length);
      return {
        connected: true,
        mode: 'websocket_live',
        serverLabel: `Servidor Activo (${count} en línea)`,
        zoneShard: shardSuffix,
        onlineCount: count,
        pendingIntentCount: this.intentCount,
        note: 'WebSocket real (/ws) conectado: gremios, mercado, chat y presencia sincronizados con el servidor.',
      };
    }

    return {
      connected: false,
      mode: 'local_offline',
      serverLabel: 'Modo Local (Reconectando)',
      zoneShard: `${shardSuffix}-Local`,
      onlineCount: 1,
      pendingIntentCount: this.intentCount,
      note: 'Sin conexión activa al servidor WebSocket. La exploración y el combate siguen operando localmente.',
    };
  }

  public sendIntent(intent: ClientIntentMessage): void {
    this.intentCount += 1;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && intent.type === 'move_intent') {
      this.ws.send(
        JSON.stringify({
          type: 'player_move',
          x: intent.targetX,
          z: intent.targetZ,
          zoneId: intent.zoneId ?? this.currentProfile?.zoneId ?? 'valdris_city',
        }),
      );
    }
  }

  public sendChat(channel: 'general' | 'guild' | 'trade', text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type: 'chat_send', channel, text: trimmed }));
    return true;
  }

  public subscribeServerEvents(listener: ServerEventListener): () => void {
    this.serverListeners.add(listener);
    return () => {
      this.serverListeners.delete(listener);
    };
  }

  public subscribeSnapshot(listener: LiveSnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  private async apiRequest<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; data?: T; error?: string }> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(this.sessionToken ? { 'x-session-token': this.sessionToken } : {}),
      };
      const res = await fetch(`${this.getApiBase()}${path}`, {
        ...init,
        headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return { ok: false, error: typeof json.error === 'string' ? json.error : 'Error de servidor.' };
      }
      return { ok: true, data: json as T };
    } catch {
      return { ok: false, error: 'Servidor no disponible en este momento.' };
    }
  }

  public async fetchGuilds(): Promise<GuildSummary[]> {
    const res = await this.apiRequest<{ guilds: GuildSummary[] }>('/api/guilds');
    if (res.ok && res.data?.guilds) {
      this.guilds = res.data.guilds;
      this.emitSnapshot();
    }
    return this.guilds;
  }

  public async createGuild(payload: {
    name: string;
    tag: string;
    motto: string;
    leaderName: string;
    classId: string;
    level: number;
  }) {
    const res = await this.apiRequest<{ guild: GuildSummary; guilds: GuildSummary[] }>('/api/guilds', {
      method: 'POST',
      body: JSON.stringify({ ...payload, playerId: this.playerId }),
    });
    if (res.ok && res.data?.guilds) {
      this.guilds = res.data.guilds;
      this.emitSnapshot();
      return { ok: true, guilds: res.data.guilds };
    }
    return { ok: false, error: res.error };
  }

  public async joinGuild(guildId: string, payload: { name: string; classId: string; level: number }) {
    const res = await this.apiRequest<{ guilds: GuildSummary[] }>(`/api/guilds/${encodeURIComponent(guildId)}/join`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, playerId: this.playerId }),
    });
    if (res.ok && res.data?.guilds) {
      this.guilds = res.data.guilds;
      this.emitSnapshot();
      return { ok: true, guilds: res.data.guilds };
    }
    return { ok: false, error: res.error };
  }

  public async leaveGuild(guildId: string) {
    const res = await this.apiRequest<{ guilds: GuildSummary[] }>(`/api/guilds/${encodeURIComponent(guildId)}/leave`, {
      method: 'POST',
      body: JSON.stringify({ playerId: this.playerId }),
    });
    if (res.ok && res.data?.guilds) {
      this.guilds = res.data.guilds;
      this.emitSnapshot();
      return { ok: true, guilds: res.data.guilds };
    }
    return { ok: false, error: res.error };
  }

  public async donateToGuild(guildId: string, amount: number) {
    const res = await this.apiRequest<{ guilds: GuildSummary[] }>(`/api/guilds/${encodeURIComponent(guildId)}/donate`, {
      method: 'POST',
      body: JSON.stringify({ playerId: this.playerId, amount }),
    });
    if (res.ok && res.data?.guilds) {
      this.guilds = res.data.guilds;
      this.emitSnapshot();
      return { ok: true, guilds: res.data.guilds };
    }
    return { ok: false, error: res.error };
  }

  public async fetchMarket(): Promise<MarketListingSummary[]> {
    const res = await this.apiRequest<{ listings: MarketListingSummary[] }>('/api/market');
    if (res.ok && res.data?.listings) {
      this.listings = res.data.listings;
      this.emitSnapshot();
    }
    return this.listings;
  }

  public async listMarketItem(payload: {
    sellerName: string;
    itemId: string;
    upgradeLevel: number;
    quantity: number;
    priceGold: number;
  }) {
    const res = await this.apiRequest<{ listing: MarketListingSummary; listings: MarketListingSummary[] }>(
      '/api/market/list',
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, sellerId: this.playerId }),
      },
    );
    if (res.ok && res.data?.listings) {
      this.listings = res.data.listings;
      this.emitSnapshot();
      return { ok: true, listing: res.data.listing, listings: res.data.listings };
    }
    return { ok: false, error: res.error };
  }

  public async buyMarketItem(listingId: string, buyerGold: number) {
    const res = await this.apiRequest<{ purchased: MarketListingSummary; listings: MarketListingSummary[] }>(
      `/api/market/${encodeURIComponent(listingId)}/buy`,
      {
        method: 'POST',
        body: JSON.stringify({ buyerId: this.playerId, buyerGold }),
      },
    );
    if (res.ok && res.data?.listings) {
      this.listings = res.data.listings;
      this.emitSnapshot();
      return { ok: true, purchased: res.data.purchased, listings: res.data.listings };
    }
    return { ok: false, error: res.error };
  }

  public async cancelMarketListing(listingId: string) {
    const res = await this.apiRequest<{ cancelled: MarketListingSummary; listings: MarketListingSummary[] }>(
      `/api/market/${encodeURIComponent(listingId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ sellerId: this.playerId }),
      },
    );
    if (res.ok && res.data?.listings) {
      this.listings = res.data.listings;
      this.emitSnapshot();
      return { ok: true, cancelled: res.data.cancelled, listings: res.data.listings };
    }
    return { ok: false, error: res.error };
  }

  public async fetchRankings(): Promise<PlayerRankingSummary[]> {
    const res = await this.apiRequest<{ rankings: PlayerRankingSummary[] }>('/api/rankings');
    return res.ok && res.data?.rankings ? res.data.rankings : [];
  }

  public async syncRanking(payload: {
    name: string;
    classId: string;
    level: number;
    combatPower: number;
    killsCount: number;
  }): Promise<void> {
    await this.apiRequest('/api/rankings/sync', {
      method: 'POST',
      body: JSON.stringify({ ...payload, playerId: this.playerId }),
    });
  }
}

export const multiplayerClient: MultiplayerAdapter = new LiveWebSocketMultiplayerClient();
