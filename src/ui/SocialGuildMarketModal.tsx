import React, { useEffect, useMemo, useState } from 'react';
import {
  Coins,
  Compass,
  Crown,
  MessageSquare,
  Send,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { CHARACTER_CLASSES } from '../classes/classDefinitions';
import { calculateCombatPower } from '../combat/combatMath';
import { useGameStore } from '../game/gameStore';
import { ITEM_CATALOG, RARITY_META } from '../items/itemCatalog';
import { RegionId, WORLD_ZONES } from '../maps/mapDefinitions';
import { MONSTER_ARCHETYPES } from '../monsters/monsterDefinitions';
import {
  multiplayerClient,
  MultiplayerLiveSnapshot,
  PlayerRankingSummary,
} from '../multiplayer/multiplayerClient';

type SocialTab = 'guilds' | 'market' | 'chat' | 'dungeons';

interface SocialGuildMarketModalProps {
  onQuickTravel: (zone: RegionId) => void;
}

const DUNGEON_EXPEDITIONS: Array<{
  id: string;
  name: string;
  regionId: RegionId;
  bossType: keyof typeof MONSTER_ARCHETYPES;
  recommendedLevel: string;
  rewardSummary: string;
}> = [
  {
    id: 'dng_iron_peaks',
    name: 'Cumbre del Dragón de Ceniza',
    regionId: 'iron_mountains',
    bossType: 'dragon',
    recommendedLevel: 'Nv. 6 – 9',
    rewardSummary: 'Armadura de Placas de Aether · Cristales de Forja',
  },
  {
    id: 'dng_catacombs',
    name: 'Cámara del Señor de las Catacumbas',
    regionId: 'forgotten_catacombs',
    bossType: 'catacomb_lord',
    recommendedLevel: 'Nv. 8 – 11',
    rewardSummary: 'Armadura de Placas de Aether · Fragmentos Óseos',
  },
  {
    id: 'dng_abyss',
    name: 'Trono Volcánico de Malakor',
    regionId: 'abyssal_lands',
    bossType: 'abyssal_lord',
    recommendedLevel: 'Nv. 10+',
    rewardSummary: 'Hoja del Soberano Carmesí · Esquirlas del Abismo',
  },
];

export const SocialGuildMarketModal: React.FC<SocialGuildMarketModalProps> = ({ onQuickTravel }) => {
  const name = useGameStore((s) => s.name);
  const classId = useGameStore((s) => s.classId);
  const level = useGameStore((s) => s.level);
  const gold = useGameStore((s) => s.gold);
  const derived = useGameStore((s) => s.derived);
  const killsCount = useGameStore((s) => s.killsCount);
  const inventory = useGameStore((s) => s.inventory);
  const equipment = useGameStore((s) => s.equipment);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const pushToast = useGameStore((s) => s.pushToast);
  const spendGold = useGameStore((s) => s.spendGold);
  const removeInventoryItemForTrade = useGameStore((s) => s.removeInventoryItemForTrade);
  const receiveMarketItem = useGameStore((s) => s.receiveMarketItem);
  const restoreCancelledMarketItem = useGameStore((s) => s.restoreCancelledMarketItem);
  const equipItem = useGameStore((s) => s.equipItem);

  const [tab, setTab] = useState<SocialTab>('guilds');
  const [snapshot, setSnapshot] = useState<MultiplayerLiveSnapshot>(() => multiplayerClient.getSnapshot());
  const [rankings, setRankings] = useState<PlayerRankingSummary[]>([]);
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Guild creation form
  const [guildName, setGuildName] = useState('');
  const [guildTag, setGuildTag] = useState('');
  const [guildMotto, setGuildMotto] = useState('');
  const [donateAmt, setDonateAmt] = useState('50');

  // Market listing form
  const [selectedItemUid, setSelectedItemUid] = useState<string>('');
  const [listingPrice, setListingPrice] = useState('120');

  // Chat state
  const [chatChannel, setChatChannel] = useState<'general' | 'trade' | 'guild'>('general');
  const [chatText, setChatText] = useState('');

  const combatPower = calculateCombatPower(derived, level);

  useEffect(() => {
    const unsub = multiplayerClient.subscribeSnapshot((next) => setSnapshot(next));
    void multiplayerClient.fetchGuilds();
    void multiplayerClient.fetchMarket();
    void multiplayerClient
      .syncRanking({ name, classId, level, combatPower, killsCount })
      .then(() => multiplayerClient.fetchRankings())
      .then((rows) => setRankings(rows));
    return unsub;
  }, [name, classId, level, combatPower, killsCount]);

  useEffect(() => {
    if (!selectedItemUid && inventory.length > 0) {
      setSelectedItemUid(inventory[0].uid);
    }
  }, [inventory, selectedItemUid]);

  const myGuild = useMemo(
    () => snapshot.guilds.find((g) => g.members.some((m) => m.playerId === snapshot.playerId)) ?? null,
    [snapshot.guilds, snapshot.playerId],
  );

  const visibleChat = useMemo(
    () => snapshot.chatMessages.filter((m) => m.channel === chatChannel),
    [snapshot.chatMessages, chatChannel],
  );

  const petInInventory = inventory.find((inst) => ITEM_CATALOG[inst.itemId]?.equipSlot === 'pet');

  const handleCreateGuild = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanName = guildName.trim();
    const cleanTag = guildTag.trim().toUpperCase();
    if (cleanName.length < 3 || cleanTag.length < 2) {
      setFeedback({
        tone: 'error',
        text: 'Ingresa un nombre (mín. 3 letras) y una etiqueta de 2 a 5 caracteres.',
      });
      return;
    }
    setBusy(true);
    const res = await multiplayerClient.createGuild({
      name: cleanName,
      tag: cleanTag,
      motto: guildMotto.trim() || 'Honor y acero por el Reino de Valdris.',
      leaderName: name,
      classId,
      level,
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'No se pudo crear el gremio.' });
      return;
    }
    setGuildName('');
    setGuildTag('');
    setGuildMotto('');
    setFeedback({ tone: 'ok', text: `Gremio [${cleanTag}] ${cleanName} fundado con éxito.` });
    pushToast(`¡Has fundado el gremio [${cleanTag}] ${cleanName}!`, 'gold');
  };

  const handleJoinGuild = async (guildId: string) => {
    setFeedback(null);
    setBusy(true);
    const res = await multiplayerClient.joinGuild(guildId, { name, classId, level });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'No se pudo unir al gremio.' });
      return;
    }
    setFeedback({ tone: 'ok', text: 'Te has unido al gremio.' });
    pushToast('Te has unido a un gremio de Valdris.', 'gold');
  };

  const handleLeaveGuild = async () => {
    if (!myGuild) return;
    setFeedback(null);
    setBusy(true);
    const res = await multiplayerClient.leaveGuild(myGuild.id);
    setBusy(false);
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'No se pudo abandonar el gremio.' });
      return;
    }
    setFeedback({ tone: 'ok', text: `Has abandonado ${myGuild.name}.` });
  };

  const handleDonateGuild = async () => {
    if (!myGuild) return;
    setFeedback(null);
    const amt = Math.floor(Number(donateAmt));
    if (!Number.isFinite(amt) || amt < 10) {
      setFeedback({ tone: 'error', text: 'La donación mínima es 10 de oro.' });
      return;
    }
    if (gold < amt) {
      setFeedback({ tone: 'error', text: 'No tienes suficiente oro para esta donación.' });
      return;
    }
    setBusy(true);
    const res = await multiplayerClient.donateToGuild(myGuild.id, amt);
    setBusy(false);
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Error al donar oro.' });
      return;
    }
    spendGold(amt);
    setFeedback({ tone: 'ok', text: `Donaste ${amt} de oro a la tesorería del gremio.` });
  };

  const handleListMarketItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const inst = inventory.find((i) => i.uid === selectedItemUid);
    if (!inst) {
      setFeedback({ tone: 'error', text: 'Selecciona un objeto de tu inventario.' });
      return;
    }
    const price = Math.floor(Number(listingPrice));
    if (!Number.isFinite(price) || price < 1 || price > 999999) {
      setFeedback({ tone: 'error', text: 'Ingresa un precio válido entre 1 y 999.999 de oro.' });
      return;
    }
    setBusy(true);
    const res = await multiplayerClient.listMarketItem({
      sellerName: name,
      itemId: inst.itemId,
      upgradeLevel: inst.upgradeLevel,
      quantity: 1,
      priceGold: price,
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'No se pudo publicar el objeto.' });
      return;
    }
    removeInventoryItemForTrade(inst.uid, 1);
    const def = ITEM_CATALOG[inst.itemId];
    setFeedback({
      tone: 'ok',
      text: `${def?.name ?? inst.itemId} publicado en el Mercado por ${price} Oro.`,
    });
    pushToast(`Publicado en el Mercado: ${def?.name ?? inst.itemId}`, 'gold');
  };

  const handleBuyListing = async (listingId: string) => {
    setFeedback(null);
    setBusy(true);
    const res = await multiplayerClient.buyMarketItem(listingId, gold);
    setBusy(false);
    if (!res.ok || !res.purchased) {
      setFeedback({ tone: 'error', text: res.error ?? 'No se pudo completar la compra.' });
      return;
    }
    const added = receiveMarketItem(
      res.purchased.itemId,
      res.purchased.quantity,
      res.purchased.upgradeLevel,
      res.purchased.priceGold,
    );
    if (added) {
      const def = ITEM_CATALOG[res.purchased.itemId];
      setFeedback({
        tone: 'ok',
        text: `Compraste ${def?.name ?? res.purchased.itemId} por ${res.purchased.priceGold} Oro.`,
      });
    }
  };

  const handleCancelListing = async (listingId: string) => {
    setFeedback(null);
    setBusy(true);
    const res = await multiplayerClient.cancelMarketListing(listingId);
    setBusy(false);
    if (!res.ok || !res.cancelled) {
      setFeedback({ tone: 'error', text: res.error ?? 'No se pudo cancelar el anuncio.' });
      return;
    }
    restoreCancelledMarketItem(
      res.cancelled.itemId,
      res.cancelled.quantity,
      res.cancelled.upgradeLevel,
    );
    const def = ITEM_CATALOG[res.cancelled.itemId];
    setFeedback({
      tone: 'ok',
      text: `Anuncio retirado. ${def?.name ?? res.cancelled.itemId} volvió a tu inventario.`,
    });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const clean = chatText.trim();
    if (!clean) return;
    if (chatChannel === 'guild' && !myGuild) {
      setFeedback({ tone: 'error', text: 'Únete o funda un gremio para usar el chat de gremio.' });
      return;
    }
    const ok = multiplayerClient.sendChat(chatChannel, clean);
    if (!ok) {
      setFeedback({ tone: 'error', text: 'WebSocket desconectado. Reintentando conexión...' });
      return;
    }
    setChatText('');
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-4 pointer-events-auto"
    >
      <div
        role="dialog"
        aria-label="Comunidad, Gremios y Mercado de Valdris"
        className="valdris-panel-ornate w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25 bg-[#0b101b]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-amber-200 truncate">
                Comunidad, Gremios y Mercado
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  {snapshot.connected ? (
                    <Wifi className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <WifiOff className="w-3 h-3 text-rose-400" />
                  )}
                  <span className={snapshot.connected ? 'text-emerald-300' : 'text-rose-300'}>
                    {snapshot.connected
                      ? `Servidor en línea (${Math.max(1, snapshot.onlinePlayers.length)} conectados)`
                      : 'Reconectando al servidor'}
                  </span>
                </span>
                <span>·</span>
                <span className="font-mono-num text-amber-300 flex items-center gap-1">
                  <Coins className="w-3 h-3" />
                  {gold} Oro
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label="Cerrar panel de comunidad"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div role="tablist" className="grid grid-cols-4 border-b border-amber-500/20 bg-[#0d1320]">
          {(
            [
              { id: 'guilds', label: 'Gremios', icon: Shield },
              { id: 'market', label: 'Mercado', icon: ShoppingBag },
              { id: 'chat', label: 'Chat y Red', icon: MessageSquare },
              { id: 'dungeons', label: 'Mazmorras', icon: Skull },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setTab(id);
                setFeedback(null);
              }}
              className={`py-2.5 px-2 flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === id
                  ? 'border-amber-400 text-amber-200 bg-amber-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-3 px-3 py-2 rounded text-xs border ${
              feedback.tone === 'error'
                ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                : 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto valdris-scroll p-4 space-y-4">
          {tab === 'guilds' && (
            <div className="space-y-4">
              {myGuild ? (
                <div className="rounded-md border border-amber-500/40 bg-[#0c1322] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 font-mono-num text-[11px] font-bold text-amber-300">
                          [{myGuild.tag}]
                        </span>
                        <h3 className="font-display text-base font-bold text-amber-100">
                          {myGuild.name}
                        </h3>
                        <span className="text-xs font-mono-num text-sky-300">Nv. {myGuild.level}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{myGuild.motto}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleLeaveGuild}
                      className="px-2.5 py-1.5 rounded border border-rose-500/45 text-rose-300 hover:bg-rose-950/60 text-xs font-semibold cursor-pointer"
                    >
                      Abandonar Gremio
                    </button>
                  </div>

                  {/* Treasury & Donation */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#080d17] border border-slate-800 px-3 py-2">
                    <div className="text-xs text-slate-300">
                      Tesorería del Gremio:{' '}
                      <span className="font-mono-num font-bold text-amber-300">
                        {myGuild.treasuryGold} Oro
                      </span>
                      <span className="text-[11px] text-slate-500 ml-2">
                        (Cada 500 Oro sube 1 Nivel de Gremio)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="guild-donate-input" className="sr-only">
                        Oro a donar
                      </label>
                      <input
                        id="guild-donate-input"
                        type="number"
                        min={10}
                        max={50000}
                        value={donateAmt}
                        onChange={(e) => setDonateAmt(e.target.value)}
                        className="w-20 px-2 py-1 rounded bg-[#0f172a] border border-slate-700 text-xs font-mono-num text-amber-200"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDonateGuild}
                        className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
                      >
                        Donar Oro
                      </button>
                    </div>
                  </div>

                  {/* Roster */}
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                      Miembros ({myGuild.members.length}/30)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {myGuild.members.map((m) => (
                        <div
                          key={m.playerId}
                          className="flex items-center justify-between rounded bg-[#090e19] border border-slate-800 px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {m.rank === 'leader' && (
                              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span className="font-semibold text-slate-100 truncate">{m.name}</span>
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {CHARACTER_CLASSES[m.classId as keyof typeof CHARACTER_CLASSES]?.name ?? m.classId} · Nv.{m.level}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleCreateGuild}
                  className="rounded-md border border-amber-500/30 bg-[#0b111e] p-3.5 space-y-2.5"
                >
                  <div className="font-display text-sm font-bold text-amber-200">
                    Fundar un Nuevo Gremio en el Servidor
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="guild-name-input" className="block text-[11px] text-slate-400 mb-1">
                        Nombre del Gremio
                      </label>
                      <input
                        id="guild-name-input"
                        type="text"
                        maxLength={28}
                        placeholder="Ej. Orden del Alba"
                        value={guildName}
                        onChange={(e) => setGuildName(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded bg-[#070b13] border border-slate-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="guild-tag-input" className="block text-[11px] text-slate-400 mb-1">
                        Etiqueta (2-5)
                      </label>
                      <input
                        id="guild-tag-input"
                        type="text"
                        maxLength={5}
                        placeholder="ALBA"
                        value={guildTag}
                        onChange={(e) => setGuildTag(e.target.value.toUpperCase())}
                        className="w-full px-2.5 py-1.5 rounded bg-[#070b13] border border-slate-700 text-xs font-mono-num uppercase text-amber-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="guild-motto-input" className="block text-[11px] text-slate-400 mb-1">
                      Lema del Gremio
                    </label>
                    <input
                      id="guild-motto-input"
                      type="text"
                      maxLength={90}
                      placeholder="Unidos contra las sombras del Abismo"
                      value={guildMotto}
                      onChange={(e) => setGuildMotto(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-[#070b13] border border-slate-700 text-xs text-slate-200"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
                  >
                    Fundar Gremio
                  </button>
                </form>
              )}

              {/* Server Guild Directory */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-300 uppercase">
                  Gremios Registrados en Valdris ({snapshot.guilds.length})
                </h3>
                {snapshot.guilds.length === 0 ? (
                  <div className="rounded border border-slate-800 bg-[#090e18] p-4 text-center text-xs text-slate-400">
                    Todavía no hay gremios fundados en este servidor. ¡Sé el primero en crear uno!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {snapshot.guilds.map((g) => {
                      const isMember = g.members.some((m) => m.playerId === snapshot.playerId);
                      return (
                        <div
                          key={g.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0a0f1a] px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-num text-[11px] font-bold text-amber-300">
                                [{g.tag}]
                              </span>
                              <span className="text-xs font-bold text-white truncate">{g.name}</span>
                              <span className="text-[11px] text-sky-300 font-mono-num">Nv.{g.level}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {g.members.length} miembro(s) · Tesorería: {g.treasuryGold} Oro
                            </div>
                          </div>
                          {!myGuild && !isMember && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleJoinGuild(g.id)}
                              className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                            >
                              Unirse
                            </button>
                          )}
                          {isMember && (
                            <span className="text-[11px] font-semibold text-emerald-400">Tu Gremio</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'market' && (
            <div className="space-y-4">
              {/* Publish item from real inventory */}
              <form
                onSubmit={handleListMarketItem}
                className="rounded-md border border-amber-500/30 bg-[#0b111e] p-3.5 space-y-2.5"
              >
                <div className="font-display text-sm font-bold text-amber-200">
                  Publicar Objeto en la Casa de Subastas (Jugador a Jugador)
                </div>
                {inventory.length === 0 ? (
                  <p className="text-xs text-slate-400">Tu inventario no tiene objetos disponibles para listar.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                    <div>
                      <label htmlFor="market-item-select" className="block text-[11px] text-slate-400 mb-1">
                        Objeto de tu Inventario
                      </label>
                      <select
                        id="market-item-select"
                        value={selectedItemUid}
                        onChange={(e) => setSelectedItemUid(e.target.value)}
                        className="w-full px-2 py-1.5 rounded bg-[#070b13] border border-slate-700 text-xs text-white"
                      >
                        {inventory.map((inst) => {
                          const def = ITEM_CATALOG[inst.itemId];
                          return (
                            <option key={inst.uid} value={inst.uid}>
                              {def?.name ?? inst.itemId}
                              {inst.upgradeLevel > 0 ? ` +${inst.upgradeLevel}` : ''} (x{inst.quantity})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="market-price-input" className="block text-[11px] text-slate-400 mb-1">
                        Precio en Oro
                      </label>
                      <input
                        id="market-price-input"
                        type="number"
                        min={1}
                        max={999999}
                        value={listingPrice}
                        onChange={(e) => setListingPrice(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded bg-[#070b13] border border-slate-700 text-xs font-mono-num text-amber-200"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="py-2 px-3 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
                    >
                      Publicar Anuncio
                    </button>
                  </div>
                )}
              </form>

              {/* Active Market Listings */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-300 uppercase">
                  Anuncios Activos en el Mercado ({snapshot.listings.length})
                </h3>
                {snapshot.listings.length === 0 ? (
                  <div className="rounded border border-slate-800 bg-[#090e18] p-4 text-center text-xs text-slate-400">
                    No hay objetos en venta en este momento. Publica un objeto desde tu inventario arriba.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {snapshot.listings.map((listing) => {
                      const def = ITEM_CATALOG[listing.itemId];
                      const rarity = def ? RARITY_META[def.rarity] : RARITY_META.common;
                      const isMine = listing.sellerId === snapshot.playerId;
                      return (
                        <div
                          key={listing.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0a0f1a] px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold" style={{ color: rarity.color }}>
                              {def?.name ?? listing.itemId}
                              {listing.upgradeLevel > 0 ? ` +${listing.upgradeLevel}` : ''}
                              {listing.quantity > 1 ? ` x${listing.quantity}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Vendedor: {listing.sellerName} {isMine ? '(Tú)' : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono-num text-xs font-bold text-amber-300 flex items-center gap-1">
                              <Coins className="w-3.5 h-3.5" />
                              {listing.priceGold}
                            </span>
                            {isMine ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleCancelListing(listing.id)}
                                className="px-2.5 py-1.5 rounded border border-rose-500/45 text-rose-300 hover:bg-rose-950/60 text-xs font-semibold cursor-pointer"
                              >
                                Cancelar
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy || gold < listing.priceGold}
                                onClick={() => handleBuyListing(listing.id)}
                                className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
                              >
                                Comprar
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'chat' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Live WebSocket Chat */}
              <div className="md:col-span-2 flex flex-col rounded-md border border-slate-800 bg-[#090e18] overflow-hidden min-h-[280px]">
                <div className="flex items-center gap-1 p-2 border-b border-slate-800 bg-[#0c1220]">
                  {(
                    [
                      { id: 'general', label: 'General' },
                      { id: 'trade', label: 'Comercio' },
                      { id: 'guild', label: 'Gremio' },
                    ] as const
                  ).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setChatChannel(ch.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        chatChannel === ch.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#101827] text-slate-300 hover:text-white'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
                <div className="flex-1 p-3 space-y-1.5 overflow-y-auto max-h-[230px] valdris-scroll text-xs">
                  {visibleChat.length === 0 ? (
                    <div className="text-slate-500 text-center py-8">
                      Sin mensajes recientes en el canal {chatChannel}. Escribe abajo para enviar un mensaje real vía WebSocket.
                    </div>
                  ) : (
                    visibleChat.map((m) => (
                      <div key={m.id} className="leading-snug">
                        <span className="font-semibold text-amber-300">{m.senderName}: </span>
                        <span className="text-slate-200">{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChat} className="flex gap-2 p-2 border-t border-slate-800 bg-[#0b101d]">
                  <label htmlFor="live-chat-input" className="sr-only">
                    Mensaje de chat
                  </label>
                  <input
                    id="live-chat-input"
                    type="text"
                    maxLength={220}
                    placeholder={`Escribir en #${chatChannel}...`}
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded bg-[#070b13] border border-slate-700 text-xs text-white"
                  />
                  <button
                    type="submit"
                    aria-label="Enviar mensaje"
                    className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Enviar</span>
                  </button>
                </form>
              </div>

              {/* Real Online Players Presence */}
              <div className="rounded-md border border-slate-800 bg-[#090e18] p-3 space-y-2">
                <div className="text-xs font-display font-bold text-amber-200">
                  Jugadores Conectados ({Math.max(1, snapshot.onlinePlayers.length)})
                </div>
                <div className="space-y-1.5 text-xs">
                  {snapshot.onlinePlayers.length === 0 ? (
                    <div className="rounded bg-[#0d1424] border border-slate-800 p-2 text-slate-300">
                      <div className="font-semibold text-amber-200">{name} (Tú)</div>
                      <div className="text-[11px] text-slate-400">
                        Nv.{level} · {CHARACTER_CLASSES[classId]?.name}
                      </div>
                    </div>
                  ) : (
                    snapshot.onlinePlayers.map((p) => (
                      <div
                        key={p.clientId}
                        className="rounded bg-[#0d1424] border border-slate-800 px-2.5 py-1.5"
                      >
                        <div className="font-semibold text-slate-100 truncate">
                          {p.name} {p.playerId === snapshot.playerId ? '(Tú)' : ''}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          Nv.{p.level} ·{' '}
                          {WORLD_ZONES[p.zoneId as RegionId]?.shortName ?? p.zoneId}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <p className="text-[10.5px] text-slate-500 pt-1">
                  Presencia real sincronizada por WebSocket. Abre otra pestaña para ver varios jugadores conectados en vivo.
                </p>
              </div>
            </div>
          )}

          {tab === 'dungeons' && (
            <div className="space-y-4">
              {/* Companion Pet Status */}
              <div className="rounded-md border border-sky-500/35 bg-[#0a1324] p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-sky-200">
                      Mascota Compañera 3D:{' '}
                      {equipment.pet
                        ? ITEM_CATALOG[equipment.pet.itemId]?.name ?? 'Equipada'
                        : 'Ninguna equipada'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {equipment.pet
                        ? 'Activa en combate (+8 ATQ, +25 MP, +6% Crítico) orbitando a tu lado en 3D.'
                        : 'Adquiere el Hada Guardiana de Aether con la Mercader Lyra o el Mercado.'}
                    </div>
                  </div>
                </div>
                {!equipment.pet && petInInventory && (
                  <button
                    type="button"
                    onClick={() => equipItem(petInInventory.uid)}
                    className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Invocar Mascota
                  </button>
                )}
              </div>

              {/* Boss Expeditions & Dungeons */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-amber-200 uppercase">
                  Mazmorras y Jefes de 3 Fases
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {DUNGEON_EXPEDITIONS.map((dng) => {
                    const boss = MONSTER_ARCHETYPES[dng.bossType];
                    return (
                      <div
                        key={dng.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0b101c] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Skull className="w-4 h-4 text-rose-400 shrink-0" />
                            <span className="font-display text-xs font-bold text-amber-100">
                              {dng.name}
                            </span>
                            <span className="text-[10.5px] font-mono-num text-rose-300">
                              {dng.recommendedLevel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            Jefe: {boss.name} ({boss.maxHp} HP) · Botín: {dng.rewardSummary}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onQuickTravel(dng.regionId);
                            setActivePanel('none');
                          }}
                          className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Viajar</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Server Real Player Rankings */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-300 uppercase flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  Clasificación de Héroes del Servidor ({rankings.length})
                </h3>
                {rankings.length === 0 ? (
                  <div className="rounded border border-slate-800 bg-[#090e18] p-3 text-xs text-slate-400">
                    Sincronizando clasificación con el servidor...
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {rankings.slice(0, 10).map((r, idx) => (
                      <div
                        key={r.playerId}
                        className="flex items-center justify-between rounded border border-slate-800 bg-[#0a0f1a] px-3 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-num text-amber-300 font-bold w-5">
                            #{idx + 1}
                          </span>
                          <span className="font-semibold text-white truncate">{r.name}</span>
                          <span className="text-[11px] text-slate-400">
                            {CHARACTER_CLASSES[r.classId as keyof typeof CHARACTER_CLASSES]?.name ?? r.classId} · Nv.{r.level}
                          </span>
                        </div>
                        <span className="font-mono-num text-amber-200 font-semibold shrink-0">
                          PC {r.combatPower} · {r.killsCount} bajas
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
