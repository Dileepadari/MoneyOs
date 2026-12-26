/**
 * The bar at the top, the page, and the foot that wrap every signed-in screen.
 *
 * The bar is one line at every width: the page links move behind a Menu button
 * when they would not fit.
 *
 * @module layout
 */
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Inbox, LogOut, Menu, Moon, Plus, Settings as SettingsIcon, Sun, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { AppSwitcher, Assistant } from '@completeos/ui';
import { session, GATEWAY_URL } from '@/lib/session';
import { IconButton } from '@/components/money/parts';
import { LoadGuard } from '@/components/LoadGuard';
import { TransactionDialog } from '@/components/transactions/TransactionDialog';
import { NotificationsBell } from '@/components/layout/NotificationsBell';
import { useCaptured, useProcessDue } from '@/hooks/useMoneyData';
import logoMark from '@/assets/logo-mark.png';
import logoLongWhite from '@/assets/logo-long-white.png';

const PAGES = [
  { to: '/', label: 'Home', end: true },
  { to: '/transactions', label: 'Entries' },
  { to: '/accounts', label: 'Accounts' },
  { to: '/loans', label: 'Dues' },
  { to: '/budgets', label: 'Budgets' },
  { to: '/goals', label: 'Goals' },
  { to: '/reports', label: 'Reports' },
];

export function AppShell() {
  const { signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const processDue = useProcessDue();
  const slips = useCaptured().data?.waiting.length ?? 0;

  // Stands in for a cron job. Fire and forget: a failure must not block render.
  useEffect(() => {
    processDue.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  const links = PAGES.map(({ to, label, end }) => <NavLink key={to} to={to} end={end}>{label}</NavLink>);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mo-bar" onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false); }}>
        <div className="mo-wrap mo-bar-row">
          <Link to="/" className="mo-brand"><img src={logoMark} alt="ADK Dev" />MoneyOS</Link>
          <nav className="mo-links" aria-label="Pages">{links}</nav>
          <IconButton icon={Plus} tone="solid" label="Add an entry" onClick={() => setAdding(true)} />
          {slips > 0 && (
            <Link to="/slips" className="mo-icon" aria-label={`${slips} ${slips === 1 ? 'payment' : 'payments'} to check`} title="Payments to check">
              <Inbox aria-hidden="true" /><span className="mo-count">{slips > 99 ? '99+' : slips}</span>
            </Link>
          )}
          <NotificationsBell />
          <AppSwitcher current="moneyos" hasApp={(app) => session.hasApp(app)} align="end" />
          <Link to="/settings" className="mo-icon mo-wide" aria-label="Settings" title="Settings"><SettingsIcon aria-hidden="true" /></Link>
          <IconButton icon={theme === 'dark' ? Sun : Moon} className="mo-wide" label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'} onClick={toggleTheme} />
          <IconButton icon={LogOut} className="mo-wide" label="Sign out" onClick={signOut} />
          <IconButton icon={menuOpen ? X : Menu} className="mo-narrow" label={menuOpen ? 'Close the menu' : 'Open the menu'} aria-expanded={menuOpen} aria-controls="mo-menu" onClick={() => setMenuOpen(!menuOpen)} />
        </div>
        {menuOpen && (
          <nav id="mo-menu" className="mo-wrap mo-menu" aria-label="Pages">
            {links}
            <NavLink to="/settings"><SettingsIcon aria-hidden="true" />Settings</NavLink>
            <button type="button" onClick={toggleTheme}>{theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}{theme === 'dark' ? 'Switch to light' : 'Switch to dark'}</button>
            <button type="button" onClick={signOut}><LogOut aria-hidden="true" />Sign out</button>
          </nav>
        )}
      </header>

      <main className="min-w-0 flex-1"><LoadGuard><Outlet /></LoadGuard></main>

      <footer className="mo-foot">
        <div className="mo-wrap"><img src={logoLongWhite} alt="ADK Dev, living for dev" /></div>
      </footer>

      {adding && <TransactionDialog open={adding} onOpenChange={setAdding} />}

      <Assistant
        app="moneyos"
        baseUrl={GATEWAY_URL}
        getAccessToken={() => session.getAccessToken()}
        enabled={session.hasApp('moneyos')}
      />
    </div>
  );
}
