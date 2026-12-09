// Minimal hash router. The API mirrors the parts of react-router-dom the app
// uses, so it can be swapped for the library by changing the import paths.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const RouterCtx = createContext(null);
const ParamsCtx = createContext({});

const read = () => {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathname, search = ''] = raw.split('?');
  return { pathname, search };
};

export function HashRouter({ children }) {
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const navigate = useCallback((to) => {
    if (typeof to === 'number') window.history.go(to);
    else window.location.hash = to;
  }, []);
  const value = useMemo(() => ({ ...loc, navigate }), [loc, navigate]);
  return <RouterCtx.Provider value={value}>{children}</RouterCtx.Provider>;
}

export const useLocation = () => useContext(RouterCtx);
export const useNavigate = () => useContext(RouterCtx).navigate;
export const useParams = () => useContext(ParamsCtx);

export function useSearchParams() {
  const { search, pathname, navigate } = useContext(RouterCtx);
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const set = (obj) => {
    const q = new URLSearchParams(obj).toString();
    navigate(q ? `${pathname}?${q}` : pathname);
  };
  return [params, set];
}

export function Link({ to, children, ...rest }) {
  return <a href={`#${to}`} {...rest}>{children}</a>;
}

const match = (pattern, path) => {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
};

export function Routes({ routes, fallback }) {
  const { pathname } = useLocation();
  for (const route of routes) {
    const params = match(route.path, pathname);
    if (params) {
      return <ParamsCtx.Provider value={params}>{route.render(params)}</ParamsCtx.Provider>;
    }
  }
  return fallback;
}
