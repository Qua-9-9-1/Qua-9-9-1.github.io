import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import { useRemoteConfig } from '../../hooks/useRemoteConfig';
import { useLanguage } from '../../context/LanguageContext';

// Not needed for the first paint: loaded right after it.
const Background = lazy(() => import('./PcbBackground'));
// Only loaded when a maintenance message has to be shown.
const MaintenanceNotice = lazy(() => import('./MaintenanceNotice'));

// Keep in sync with MaintenanceNotice.tsx.
const TOAST_KEY = 'maintenance-toast-shown';

function alreadyShown() {
  try {
    return !!localStorage.getItem(TOAST_KEY);
  } catch {
    return true;
  }
}

/** Mounts its children once the browser is idle after the first paint. */
function useAfterFirstPaint() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const go = () => setReady(true);
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(go, { timeout: 600 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(go, 200);
    return () => clearTimeout(id);
  }, []);
  return ready;
}

export default function RootLayout() {
  const { config } = useRemoteConfig();
  const { t } = useLanguage();
  const showBackground = useAfterFirstPaint();
  // Decided once per visit: the notice marks itself as shown.
  const [canNotify] = useState(() => !alreadyShown());
  const showMaintenance = canNotify && config?.website_status === 'maintenance';

  return (
    <div className="min-h-screen flex flex-col">
      {showBackground && (
        <Suspense fallback={null}>
          <Background />
        </Suspense>
      )}
      {showMaintenance && (
        <Suspense fallback={null}>
          <MaintenanceNotice message={t.layout.informationToast.maintenance} />
        </Suspense>
      )}
      <Navbar />
      <main className="flex-1 flex flex-col items-center justify-center">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
