import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWorkDay } from '../context/WorkDayContext';
import {
  LogOut,
  Shield,
  UserCheck,
  ChevronDown,
  Check,
  WifiOff,
  CloudUpload,
  Newspaper,
} from 'lucide-react';

export interface HeaderProps {
  onBeforeSignOut?: () => void;
  onOpenNews?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onBeforeSignOut, onOpenNews }) => {
  const {
    currentMember,
    teamMembers,
    simulateSelectMember,
    isAdmin,
    isSigningOut,
    signOut,
  } = useAuth();
  const { isConnected, pendingOfflinePartners, pendingOfflineHours } = useWorkDay();

  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const totalPending =
    (pendingOfflinePartners?.length || 0) + (pendingOfflineHours?.length || 0);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  return (
    <header className="border-b border-[#E2DBD0]/80">
      <div className="max-w-4xl mx-auto px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
        {/* IZQUIERDA: LOGO OFICIAL MSF + PUNTO DE CONEXIÓN AFUERA DEL RECUADRO */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="min-h-[44px] px-2 sm:px-2.5 rounded-xl bg-white border border-[#E2DBD0] flex items-center justify-center gap-1.5 shadow-2xs shrink-0 select-none"
            title="Médicos Sin Fronteras Argentina"
          >
            <img
              src="/msf-logo.jpg"
              alt="Médicos Sin Fronteras"
              className="w-7 h-7 object-contain shrink-0"
            />
            <span className="hidden min-[520px]:inline font-black text-xs tracking-tight text-neutral-900">
              MSF
            </span>
          </div>

          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-[#F7F3EE] ${
              !isConnected
                ? 'bg-amber-500 animate-pulse'
                : totalPending > 0
                  ? 'bg-amber-400 animate-bounce'
                  : 'bg-emerald-500'
            }`}
            title={
              !isConnected
                ? 'Sin señal — los socios y horas se guardan en cola offline'
                : totalPending > 0
                  ? `${totalPending} registro(s) pendiente(s) de sincronizar`
                  : 'Conectado en línea'
            }
            aria-label={!isConnected ? 'Sin conexión' : 'Conectado en línea'}
          />

          {!isConnected ? (
            <span className="hidden min-[460px]:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 border border-amber-300 text-[10px] font-black text-amber-900">
              <WifiOff className="w-3 h-3 shrink-0" />
              <span>Offline</span>
            </span>
          ) : totalPending > 0 ? (
            <span className="hidden min-[460px]:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-[10px] font-black text-amber-900">
              <CloudUpload className="w-3 h-3 shrink-0" />
              <span>{totalPending} pend.</span>
            </span>
          ) : null}
        </div>

        {/* DERECHA: NOTICIAS & SPEECH, GUÍA/INSTRUCTIVO, USUARIO / SELECTOR ADMIN Y BOTÓN SALIR */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0">
          {onOpenNews && (
            <button
              type="button"
              onClick={onOpenNews}
              title="Noticias oficiales de MSF y guía rápida de Speech"
              aria-label="Noticias MSF y Speech"
              className="min-h-[44px] min-w-[44px] px-2 sm:px-3 bg-white hover:bg-red-50 text-neutral-800 hover:text-[#D6001C] text-[11px] sm:text-xs font-black rounded-xl border border-[#E2DBD0] hover:border-red-200 shadow-2xs flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              <Newspaper className="w-4 h-4 text-[#D6001C] shrink-0" />
              <span className="hidden min-[460px]:inline">Noticias</span>
            </button>
          )}

          {/* LIBRITO DEL INSTRUCTIVO CON ETIQUETA LEGIBLE EN MÓVIL */}
          <a
            href="/instructivo.html"
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir Manual e Instructivo de Uso"
            aria-label="Instructivo de uso"
            className="min-h-[44px] min-w-[44px] px-2 sm:px-3 bg-white hover:bg-neutral-100 text-neutral-800 text-[11px] sm:text-xs font-black rounded-xl border border-[#E2DBD0] shadow-2xs flex items-center justify-center gap-1 transition-colors shrink-0"
          >
            <span className="text-sm leading-none" aria-hidden="true">📘</span>
            <span className="hidden min-[390px]:inline sm:hidden">Guía</span>
            <span className="hidden sm:inline">Instructivo</span>
          </a>

          {/* SI ES ADMIN: SELECTOR DESPLEGABLE LIMPIO */}
          {isAdmin ? (
            <div className="relative min-w-0" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="min-h-[44px] min-w-[44px] px-2 sm:px-3 bg-white hover:bg-neutral-50 rounded-xl border border-[#E2DBD0] shadow-2xs flex items-center gap-1 text-xs font-black text-neutral-900 cursor-pointer transition-colors"
                title="Cambiar captador activo (Exclusivo Administrador)"
              >
                <Shield className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />
                <span className="max-w-[64px] min-[390px]:max-w-[82px] sm:max-w-[160px] truncate">
                  {currentMember?.display_name}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-2xl border border-[#E2DBD0] shadow-xl py-1.5 z-50 max-h-80 overflow-y-auto">
                  <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-neutral-400 border-b border-neutral-100">
                    Cargar en nombre de
                  </div>
                  {teamMembers.map((member) => {
                    const isSelected = member.id === currentMember?.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => {
                          simulateSelectMember(member.id);
                          setMenuOpen(false);
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 text-left text-xs font-bold flex items-center justify-between gap-2 hover:bg-[#F7F3EE] transition-colors cursor-pointer ${
                          isSelected ? 'text-[#D6001C] bg-red-50/50 font-black' : 'text-neutral-800'
                        }`}
                      >
                        <span className="truncate">
                          {member.display_name} {member.role === 'ADMIN' ? '(Admin)' : ''}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* SI ES CAPTADOR: NOMBRE CONECTADO CLARO */
            <div className="min-h-[44px] flex items-center gap-1.5 bg-white px-2.5 sm:px-3 rounded-xl border border-[#E2DBD0] shadow-2xs min-w-0">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="text-xs font-black text-neutral-800 max-w-[74px] min-[390px]:max-w-[96px] sm:max-w-[160px] truncate">
                {currentMember?.display_name}
              </span>
            </div>
          )}

          {/* BOTÓN SALIR */}
          <button
            type="button"
            disabled={isSigningOut}
            onClick={() => {
              onBeforeSignOut?.();
              void signOut();
            }}
            title={`Cerrar sesión (${currentMember?.display_name})`}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 bg-neutral-900 hover:bg-black disabled:opacity-60 text-white text-xs font-black rounded-xl shadow-2xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Salir</span>
          </button>
        </div>
      </div>
    </header>
  );
};
