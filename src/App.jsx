import { Component, useEffect, useState } from 'react';
import { HashRouter } from './lib/router.jsx';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { Shell, SignIn } from './components/layout/Shell.jsx';
import { Toasts, Button, EmptyState } from './components/common/ui.jsx';
import { AppRoutes } from './routes/index.jsx';
import { useLocation } from './lib/router.jsx';

class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <EmptyState title="Something went wrong on this page" message={String(this.state.error.message || this.state.error)} action={<Button variant="primary" onClick={() => { window.location.hash = '/'; window.location.reload(); }}>Reload dashboard</Button>} />;
  }
}

function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-5 h-12 w-64" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}</div>
      <div className="skeleton mt-4 h-64" />
    </div>
  );
}

function Root() {
  const { user } = useApp();
  const { pathname } = useLocation();
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 180); return () => clearTimeout(t); }, []);
  if (!user) return <SignIn />;
  return <Shell><ErrorBoundary key={pathname}>{ready ? <AppRoutes /> : <Loading />}</ErrorBoundary></Shell>;
}

export default function App() {
  return (
    <HashRouter>
      <AppProvider>
        <Root />
        <Toasts />
      </AppProvider>
    </HashRouter>
  );
}
