import { useEffect, useState } from 'react';

export type Route =
  | { kind: 'today' }
  | { kind: 'upcoming' }
  | { kind: 'project'; id: string }
  | { kind: 'label'; name: string }
  | { kind: 'search'; query: string }
  | { kind: 'notes' }
  | { kind: 'tables' }
  | { kind: 'table'; id: string }
  | { kind: 'data' };

function parse(hash: string): Route {
  const [kind, ...rest] = hash.replace(/^#\/?/, '').split('/');
  let value = rest.join('/');
  try {
    value = decodeURIComponent(value);
  } catch {
    // a hand-typed address like #/label/100% stays as typed
  }
  if (kind === 'today' || kind === 'upcoming' || kind === 'notes' || kind === 'tables' || kind === 'data') return { kind };
  if (kind === 'table' && value) return { kind, id: value };
  if (kind === 'project' && value) return { kind, id: value };
  if (kind === 'label' && value) return { kind, name: value };
  if (kind === 'search') return { kind, query: value };
  return { kind: 'today' };
}

export function href(route: Route): string {
  switch (route.kind) {
    case 'project': return `#/project/${route.id}`;
    case 'table': return `#/table/${route.id}`;
    case 'label': return `#/label/${encodeURIComponent(route.name)}`;
    case 'search': return `#/search/${encodeURIComponent(route.query)}`;
    default: return `#/${route.kind}`;
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
