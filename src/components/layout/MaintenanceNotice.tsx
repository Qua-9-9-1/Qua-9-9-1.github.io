import { useEffect } from 'react';
import { toast } from 'sonner';
import { Toaster } from '../ui/sonner';

// Keep in sync with TOAST_KEY in RootLayout.tsx.
const MAINTENANCE_TOAST_KEY = 'maintenance-toast-shown';

// Lazy-loaded by RootLayout only when there is a maintenance message to show,
// so `sonner` stays out of the main bundle for regular visits.
export default function MaintenanceNotice({ message }: { message: string }) {
  useEffect(() => {
    // The <Toaster> child has subscribed by now (child effects run first).
    toast.warning(message, { position: 'bottom-right', duration: 16000 });
    try {
      localStorage.setItem(MAINTENANCE_TOAST_KEY, 'true');
    } catch {
      /* storage unavailable */
    }
  }, [message]);

  return <Toaster />;
}
