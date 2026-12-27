import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Menu, X, type LucideIcon } from 'lucide-react';
import { PageNameContext } from '../flow/Flow';
import '../../styles/flow-clean.css';
import '../../styles/panel-shell.css';

/**
 * Casca única dos quatro painéis (mercado, super-admin, indústria e vendas):
 * menu lateral com o nome de cada tela sempre à vista, uma linha só de abas e,
 * no celular, barra no pé com até quatro telas e o menu completo. O super-admin
 * usa a lateral escura para nunca ser confundido com o painel do cliente.
 */

export interface ShellItem {
  to: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  /** Número ao lado do nome (ex.: decisões esperando). */
  badge?: number;
}
export interface ShellGroup { title?: string; items: ShellItem[] }
export interface ShellTab { to: string; label: string; active: boolean }

interface PanelShellProps {
  home: string;
  /** Nome do painel, para leitor de tela e para a etiqueta (o do mercado não tem etiqueta). */
  name: string;
  tag?: string;
  dark?: boolean;
  groups: ShellGroup[];
  /** Telas da barra do celular (até 4); o quinto lugar é o Menu. */
  bar: string[];
  tabs?: ShellTab[];
  /** Título da tela aberta; sem ele, vale o nome do item aceso no menu. */
  pageName?: string;
  user: { name: string; detail?: string | null; to?: string };
  onLogout: () => void;
  /** Botão fixo no pé da lateral (e no topo do celular). */
  ask?: ShellItem;
  /** Faixa de problema que trava o uso, acima de tudo. */
  band?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

const initialsOf = (text: string) => {
  const parts = text.trim().split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
};

const PanelShell: React.FC<PanelShellProps> = ({
  home, name, tag, dark = false, groups, bar, tabs = [], pageName, user, onLogout, ask, band, className = '', children,
}) => {
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const tabsRef = React.useRef<HTMLElement>(null);
  const activeTab = tabs.find((t) => t.active)?.to;

  useEffect(() => { setOpen(false); }, [pathname, search]);
  // No celular as abas rolam para o lado: a aberta fica sempre à vista.
  useEffect(() => {
    const bar = tabsRef.current;
    const on = bar?.querySelector<HTMLElement>('[aria-current]');
    if (bar && on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 16;
  }, [activeTab]);
  useEffect(() => {
    if (!open) return undefined;
    const trigger = menuRef.current;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      trigger?.focus();
    };
  }, [open]);

  const all = groups.flatMap((g) => g.items);
  const barItems = bar.map((to) => all.find((i) => i.to === to)).filter((i): i is ShellItem => !!i);
  const inBar = barItems.some((i) => i.active);
  const logo = `/marca/${dark ? 'logo-inversa' : 'logo-principal'}.webp`;
  const badge = (n?: number) => (n ? <span className="ps-badge">{n > 99 ? '99+' : n}</span> : null);
  const AskIcon = ask?.icon;

  const menu = (
    <nav className="ps-nav" aria-label="Menu principal">
      {groups.map((g, n) => g.items.length > 0 && (
        <div key={g.title ?? n} className="ps-group">
          {g.title && <span className="ps-group-title">{g.title}</span>}
          {g.items.map((i) => {
            const I = i.icon;
            return (
              <Link key={i.to} to={i.to} className="ps-link" aria-current={i.active ? 'page' : undefined}>
                <I aria-hidden="true" /><span>{i.label}</span>{badge(i.badge)}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const who = (
    <div className="ps-user">
      <span className="ps-initials" aria-hidden="true">{initialsOf(user.name)}</span>
      <span className="ps-who">
        {user.to ? <Link to={user.to}>{user.name}</Link> : <b>{user.name}</b>}
        {user.detail && <small>{user.detail}</small>}
      </span>
      <button type="button" className="ps-out" onClick={onLogout} aria-label="Sair" title="Sair"><LogOut aria-hidden="true" /></button>
    </div>
  );

  return (
    <div className={`fx-app fx-clean ps ${dark ? 'ps-dark' : ''} ${className}`}>
      <a className="ps-skip" href="#conteudo">Ir para o conteúdo</a>

      <aside className="ps-side">
        <Link to={home} className="ps-logo" aria-label={`${name}, início`}><img src={logo} alt="MercadoFlow" width={172} height={42} /></Link>
        {tag && <span className="ps-tag">{tag}</span>}
        {menu}
        <div className="ps-foot">
          {ask && AskIcon && <Link to={ask.to} className="ps-ask" aria-current={ask.active ? 'page' : undefined}><AskIcon aria-hidden="true" />{ask.label}</Link>}
          {who}
        </div>
      </aside>

      <header className="ps-top">
        <Link to={home} className="ps-logo" aria-label={`${name}, início`}><img src={logo} alt="MercadoFlow" width={160} height={39} /></Link>
        {tag && <span className="ps-tag">{tag}</span>}
        {ask && AskIcon && <Link to={ask.to} className="ps-ask-round" aria-label={ask.label} aria-current={ask.active ? 'page' : undefined}><AskIcon aria-hidden="true" /></Link>}
      </header>

      <div className="ps-body">
        {band}
        <main className="fx-main" id="conteudo" tabIndex={-1}>
          {tabs.length > 1 && (
            <nav ref={tabsRef} className="ps-tabs" aria-label="Partes desta área">
              {tabs.map((t) => <Link key={t.to} to={t.to} aria-current={t.active ? 'page' : undefined}>{t.label}</Link>)}
            </nav>
          )}
          <PageNameContext.Provider value={pageName ?? all.find((i) => i.active)?.label ?? null}>{children}</PageNameContext.Provider>
        </main>
      </div>

      {open && (
        <div className="ps-sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <header>
            <b>Menu</b>
            <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label="Fechar o menu"><X aria-hidden="true" /></button>
          </header>
          {menu}
          {who}
        </div>
      )}

      <nav className="ps-bar" aria-label="Navegação">
        {barItems.map((i) => {
          const I = i.icon;
          const on = !open && i.active;
          return (
            <Link key={i.to} to={i.to} aria-current={on ? 'page' : undefined}>
              <i aria-hidden="true"><I /></i>{i.label}
            </Link>
          );
        })}
        <button ref={menuRef} type="button" className={open || (!inBar && !ask?.active) ? 'on' : ''} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <i aria-hidden="true"><Menu /></i>Menu
        </button>
      </nav>
    </div>
  );
};

export default PanelShell;
