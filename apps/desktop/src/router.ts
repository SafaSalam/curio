import { useEffect, useState } from 'react';

export type Route =
  | { name: 'today' }
  | { name: 'read'; slug: string }
  | { name: 'library'; tab: 'saved' | 'completed' | 'history' }
  | { name: 'constellation' }
  | { name: 'settings' }
  | { name: 'welcome' };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const [pathname, query = ''] = path.split('?') as [string, string?];
  const parts = pathname.split('/').filter(Boolean);
  switch (parts[0]) {
    case 'read':
      return parts[1] ? { name: 'read', slug: decodeURIComponent(parts[1]) } : { name: 'today' };
    case 'library': {
      const tab = new URLSearchParams(query).get('tab');
      return { name: 'library', tab: tab === 'completed' || tab === 'history' ? tab : 'saved' };
    }
    case 'constellation':
      return { name: 'constellation' };
    case 'settings':
      return { name: 'settings' };
    case 'welcome':
      return { name: 'welcome' };
    default:
      return { name: 'today' };
  }
}

export function navigate(to: string) {
  window.location.hash = to.startsWith('#') ? to : `#${to}`;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
