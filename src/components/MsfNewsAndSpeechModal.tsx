import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MSF_CORE_FACTS,
  MsfNewsCategory,
  MsfNewsItem,
  OBJECTION_RESPONSES,
  SPEECH_STRUCTURE,
  loadCachedMsfNews,
  saveCachedMsfNews,
} from '../lib/msfNews';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Globe,
  HeartHandshake,
  MessageSquareQuote,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';

export interface MsfNewsAndSpeechModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ModalSubTab = 'NOTICIAS' | 'SPEECH';
type CategoryFilter = 'TODAS' | MsfNewsCategory;

const CATEGORY_FILTERS: CategoryFilter[] = [
  'TODAS',
  'Emergencias',
  'Argentina',
  'Salud & Crisis',
  'Institucional',
];

function formatNewsDate(iso: string | null): string {
  if (!iso) return 'Actualidad MSF';
  try {
    return new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return 'Actualidad MSF';
  }
}

export const MsfNewsAndSpeechModal: React.FC<MsfNewsAndSpeechModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [subTab, setSubTab] = useState<ModalSubTab>('NOTICIAS');
  const [items, setItems] = useState<MsfNewsItem[]>(() => loadCachedMsfNews()?.items ?? []);
  const [fetchedAt, setFetchedAt] = useState<string | null>(
    () => loadCachedMsfNews()?.fetchedAt ?? null
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isFromCacheOnly, setIsFromCacheOnly] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('TODAS');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchNews = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setIsFromCacheOnly(false);

    try {
      const res = await fetch('/api/msf-news', { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { items?: MsfNewsItem[]; fetchedAt?: string };
      const nextItems = Array.isArray(data.items) ? data.items : [];
      const nextFetchedAt = data.fetchedAt || new Date().toISOString();
      setItems(nextItems);
      setFetchedAt(nextFetchedAt);
      saveCachedMsfNews({ items: nextItems, fetchedAt: nextFetchedAt });
    } catch {
      const cached = loadCachedMsfNews();
      if (cached && cached.items.length > 0) {
        setItems(cached.items);
        setFetchedAt(cached.fetchedAt);
        setIsFromCacheOnly(true);
      } else {
        setErrorMsg(
          'No pudimos cargar el feed en este momento. Podés abrir la web oficial de MSF Argentina directamente abajo.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void fetchNews();
  }, [isOpen, fetchNews]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'TODAS' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, categoryFilter]);

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Fallback silencioso si el navegador bloquea clipboard
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="msf-news-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#F7F3EE] w-full sm:max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[90vh] sm:rounded-3xl border border-[#E2DBD0] shadow-2xl flex flex-col overflow-hidden">
        {/* CABECERA DEL PANEL */}
        <div className="bg-white border-b border-[#E2DBD0] px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2DBD0] p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
              <img
                src="/msf-logo.jpg"
                alt="Médicos Sin Fronteras"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="msf-news-modal-title"
                className="text-sm sm:text-base font-black text-neutral-900 tracking-tight truncate"
              >
                Noticias &amp; Speech MSF
              </h2>
              <p className="text-[11px] font-bold text-neutral-500 truncate">
                Actualidad oficial y capacitación rápida para la calle
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Volver a la aplicación"
            className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-[#F7F3EE] hover:bg-neutral-200 text-neutral-800 border border-[#E2DBD0] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Volver</span>
          </button>
        </div>

        {/* SUB-PESTAÑAS INTERNAS */}
        <div className="bg-white border-b border-[#E2DBD0] px-3.5 sm:px-5 py-2 grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('NOTICIAS')}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'NOTICIAS'
                ? 'bg-[#D6001C] text-white shadow-xs'
                : 'bg-[#F7F3EE] text-neutral-700 hover:bg-neutral-200 border border-[#E2DBD0]'
            }`}
          >
            <Newspaper className="w-4 h-4 shrink-0" />
            <span>Noticias MSF</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('SPEECH')}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'SPEECH'
                ? 'bg-[#D6001C] text-white shadow-xs'
                : 'bg-[#F7F3EE] text-neutral-700 hover:bg-neutral-200 border border-[#E2DBD0]'
            }`}
          >
            <MessageSquareQuote className="w-4 h-4 shrink-0" />
            <span>Speech &amp; Objeciones</span>
          </button>
        </div>

        {/* CUERPO CON SCROLL */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          {subTab === 'NOTICIAS' ? (
            <>
              {/* BUSCADOR Y ACTUALIZAR */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar país o tema (ej. Gaza, Sudán, Argentina)..."
                    className="w-full h-11 pl-9 pr-9 text-base sm:text-xs font-bold bg-white border border-[#E2DBD0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#D6001C]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-neutral-400 hover:text-neutral-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => void fetchNews()}
                  aria-label="Actualizar noticias"
                  title="Actualizar noticias de msf.org.ar"
                  className="min-h-[44px] min-w-[44px] px-3 bg-white hover:bg-neutral-100 border border-[#E2DBD0] rounded-xl text-neutral-700 flex items-center justify-center gap-1.5 text-xs font-black cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#D6001C]' : ''}`} />
                  <span className="hidden sm:inline">Actualizar</span>
                </button>
              </div>

              {/* CHIPS DE CATEGORÍA */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CATEGORY_FILTERS.map((cat) => {
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-full text-[11px] font-black whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                        active
                          ? 'bg-neutral-900 text-white border-neutral-900'
                          : 'bg-white text-neutral-700 border-[#E2DBD0] hover:bg-neutral-100'
                      }`}
                    >
                      {cat === 'TODAS' ? 'Todas' : cat}
                    </button>
                  );
                })}
              </div>

              {isFromCacheOnly && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>
                    Mostrando noticias guardadas en tu celular (sin conexión en este momento).
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-white border border-[#E2DBD0] text-xs font-bold text-neutral-700 space-y-2">
                  <p>{errorMsg}</p>
                </div>
              )}

              {/* LISTA DE NOTICIAS */}
              {isLoading && items.length === 0 ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-24 rounded-2xl bg-white border border-[#E2DBD0] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredItems.length > 0 ? (
                <div className="space-y-2.5">
                  {filteredItems.map((item) => (
                    <article
                      key={item.id}
                      className="bg-white rounded-2xl border border-[#E2DBD0] p-3.5 shadow-2xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            item.category === 'Emergencias'
                              ? 'bg-red-50 text-[#D6001C] border-red-200'
                              : item.category === 'Argentina'
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : item.category === 'Salud & Crisis'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-[#F7F3EE] text-neutral-700 border-[#E2DBD0]'
                          }`}
                        >
                          {item.category}
                        </span>
                        <span className="text-[11px] font-bold text-neutral-500">
                          {formatNewsDate(item.publishedAt)}
                        </span>
                      </div>

                      <h3 className="text-sm font-black text-neutral-900 leading-snug">
                        {item.title}
                      </h3>

                      <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                        <span className="text-[11px] font-bold text-neutral-500 truncate">
                          {item.source}
                        </span>
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F7F3EE] hover:bg-[#D6001C] text-neutral-900 hover:text-white border border-[#E2DBD0] hover:border-[#D6001C] text-xs font-black inline-flex items-center gap-1.5 transition-colors shrink-0"
                        >
                          <span>Leer nota oficial</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                !errorMsg && (
                  <div className="p-5 text-center bg-white rounded-2xl border border-[#E2DBD0] text-xs font-bold text-neutral-500">
                    No encontramos noticias con ese filtro. Probá limpiar el buscador o cambiar de
                    categoría.
                  </div>
                )
              )}

              {/* ACCESOS DIRECTOS OFICIALES */}
              <div className="bg-white rounded-2xl border border-[#E2DBD0] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-black uppercase tracking-wider text-neutral-800 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#D6001C]" />
                    <span>Accesos Oficiales MSF Argentina</span>
                  </span>
                  {fetchedAt && (
                    <span className="text-[10px] font-bold text-neutral-400">
                      Actualizado: {formatNewsDate(fetchedAt)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href="https://www.msf.org.ar/actualidad"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F7F3EE] hover:bg-neutral-200 border border-[#E2DBD0] text-xs font-black text-neutral-800 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span>Ver toda la Actualidad</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />
                  </a>
                  <a
                    href="https://www.msf.org.ar/donde-trabajamos"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F7F3EE] hover:bg-neutral-200 border border-[#E2DBD0] text-xs font-black text-neutral-800 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span>Dónde trabajamos hoy</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />
                  </a>
                </div>
              </div>
            </>
          ) : (
            /* SUB-PESTAÑA 2: SPEECH & CAPACITACIÓN F2F */
            <div className="space-y-4">
              {/* DATOS INSTITUCIONALES CLAVE */}
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#D6001C]" />
                  <span>Datos clave para sensibilizar</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {MSF_CORE_FACTS.map((fact) => (
                    <div
                      key={fact.label}
                      className="bg-white rounded-2xl border border-[#E2DBD0] p-3 space-y-1 shadow-2xs"
                    >
                      <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block">
                        {fact.label}
                      </span>
                      <strong className="text-sm font-black text-[#D6001C] block">
                        {fact.value}
                      </strong>
                      <p className="text-[11px] font-medium text-neutral-600 leading-snug">
                        {fact.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* ESTRUCTURA DEL SPEECH EN 3 PASOS */}
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 flex items-center gap-1.5">
                  <HeartHandshake className="w-4 h-4 text-[#D6001C]" />
                  <span>Estructura rápida de Speech en calle</span>
                </h3>
                <div className="space-y-2.5">
                  {SPEECH_STRUCTURE.map((block) => (
                    <div
                      key={block.id}
                      className="bg-white rounded-2xl border border-[#E2DBD0] p-3.5 space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#D6001C]">
                            {block.step}
                          </span>
                          <h4 className="text-xs sm:text-sm font-black text-neutral-900">
                            {block.title}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(block.id, block.example)}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#F7F3EE] hover:bg-neutral-200 border border-[#E2DBD0] text-[11px] font-black text-neutral-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedId === block.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs font-medium text-neutral-600">{block.summary}</p>
                      <blockquote className="p-2.5 rounded-xl bg-[#F7F3EE] border-l-4 border-[#D6001C] text-xs font-bold text-neutral-800 italic">
                        {block.example}
                      </blockquote>
                    </div>
                  ))}
                </div>
              </section>

              {/* MANEJO DE OBJECIONES FRECUENTES */}
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 flex items-center gap-1.5">
                  <MessageSquareQuote className="w-4 h-4 text-[#D6001C]" />
                  <span>Respuestas a objeciones frecuentes</span>
                </h3>
                <div className="space-y-2.5">
                  {OBJECTION_RESPONSES.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-[#E2DBD0] p-3.5 space-y-1.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-black text-neutral-900">{item.objection}</p>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(item.id, `${item.objection}\n→ ${item.response}`)
                          }
                          aria-label="Copiar respuesta"
                          className="min-h-[38px] px-2.5 py-1 rounded-lg bg-[#F7F3EE] hover:bg-neutral-200 border border-[#E2DBD0] text-[10px] font-black text-neutral-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">Ok</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs font-medium text-neutral-700 leading-relaxed">
                        {item.response}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
