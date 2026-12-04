import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { CommandPalette } from './CommandPalette';
import { NetworkPanel, useNetworkCount } from './NetworkPanel';
import { getTheme, setTheme, type Theme } from '../lib/storage';
import { useInstallPrompt, usePwaStatus } from '../lib/pwa';
import { CATEGORIES } from '../tools/registry';
import { categoryPath } from '../lib/paths';

export function Layout() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [netOpen, setNetOpen] = useState(false);
  const [theme, setThemeState] = useState<Theme>(() => getTheme());
  const [menuOpen, setMenuOpen] = useState(false);
  const { offlineReady, needRefresh, update } = usePwaStatus();
  const install = useInstallPrompt();
  const netCount = useNetworkCount();
  const location = useLocation();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0); }, [location.pathname]);

  const toggleTheme = () => {
    const t = theme === 'dark' ? 'light' : 'dark';
    setTheme(t);
    setThemeState(t);
  };
  const closeNet = useCallback(() => setNetOpen(false), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container header-row">
          <Link to="/" className="logo" aria-label="MyTools home">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} width="28" height="28" alt="" />
            <span>MyTools</span>
          </Link>
          <nav className={`main-nav ${menuOpen ? 'open' : ''}`} aria-label="Main">
            <NavLink to="/tools/">All tools</NavLink>
            <NavLink to="/favorites/">Favorites</NavLink>
            <NavLink to="/recent/">Recent</NavLink>
            <NavLink to="/privacy/">Privacy</NavLink>
            <NavLink to="/about/">About</NavLink>
          </nav>
          <div className="header-actions">
            <button className="search-btn" onClick={() => setPaletteOpen(true)} aria-label="Search tools">
              <span aria-hidden>🔍</span> <span className="search-text">Search</span> <kbd>{isMac ? '⌘' : 'Ctrl'} K</kbd>
            </button>
            {install && <button className="btn btn-secondary btn-sm" onClick={install}>Install app</button>}
            <button className="icon-btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title="Toggle dark mode">
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
            <button className="icon-btn menu-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu" aria-expanded={menuOpen}>☰</button>
          </div>
        </div>
        <div className="privacy-bar">
          <div className="container privacy-row">
            <span className="badge badge-privacy" title="All processing happens in your browser. There is no upload endpoint.">
              🔒 Files processed locally — 0 bytes uploaded
            </span>
            <span className={`badge ${offlineReady ? 'badge-ok' : 'badge-muted'}`} title={offlineReady ? 'All tools are cached and work without internet.' : 'Caching tools for offline use…'}>
              {offlineReady ? '✓ Offline ready' : '… Preparing offline mode'}
            </span>
            <button className="badge badge-btn" onClick={() => setNetOpen(true)} title="Show every network request this page has made">
              📡 Network log ({netCount})
            </button>
            {needRefresh && <button className="badge badge-btn" onClick={update}>⟳ Update available — reload</button>}
          </div>
        </div>
      </header>
      <main id="main" className="container main">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <strong>MyTools</strong>
            <p className="muted small">Private, offline file tools. No uploads, no accounts, no tracking. Open source under the MIT license.</p>
            <div className="footer-why small">
              <p><strong>🔒 Zero uploads.</strong> There is no server to upload to. Files are read and converted inside your browser tab, then saved straight to your device.</p>
              <p><strong>✈️ Works offline.</strong> Install MyTools as an app (or just visit once) and every tool keeps working without an internet connection.</p>
              <p><strong>🔍 Verifiable.</strong> Every tool shows the number of network requests made during your conversion, and the network log lists every request the page ever made.</p>
            </div>
          </div>
          <nav aria-label="Categories" className="footer-links">
            {CATEGORIES.map((c) => <Link key={c.slug} to={categoryPath(c.slug)}>{c.name}</Link>)}
          </nav>
          <nav aria-label="Site" className="footer-links">
            <Link to="/about/">About</Link>
            <Link to="/privacy/">Privacy</Link>
            <Link to="/changelog/">Changelog</Link>
            <a href="https://github.com/SahaAditya/MyTools" rel="noopener">Source code</a>
          </nav>
        </div>
      </footer>
      <CommandPalette open={paletteOpen} onClose={closePalette} />
      <NetworkPanel open={netOpen} onClose={closeNet} />
    </>
  );
}
