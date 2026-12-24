import { useEffect } from 'react';
import { useRouteError } from 'react-router-dom';
import { Home, RotateCw, TriangleAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { Card, CardContent, CardTitle } from '../ui/card';
import { Button } from '../ui/button';

/**
 * Shown by the router instead of its raw "Unexpected Application Error!"
 * page when a page crashes while rendering (or a lazy chunk fails to load,
 * e.g. right after a deployment: reloading fetches the new files).
 */
export default function RouteError() {
  const error = useRouteError();
  const { t } = useLanguage();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center p-4 py-12">
      <Card className="w-full max-w-xl overflow-hidden shadow-lg">
        <div className="h-1.5 bg-gradient-to-r from-brand to-brand-3" />
        <CardContent className="flex flex-col items-center gap-6 px-6 py-10">
          <TriangleAlert className="size-12 text-primary" aria-hidden="true" />
          <CardTitle className="text-center text-2xl font-bold">
            {t.error_page.title}
          </CardTitle>
          <p className="text-center text-muted-foreground text-pretty">
            {t.error_page.description}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={() => window.location.reload()}>
              <RotateCw />
              {t.error_page.reload}
            </Button>
            {/* Plain link: a full navigation also resets the broken state. */}
            <Button asChild variant="outline">
              <a href={import.meta.env.BASE_URL}>
                <Home />
                {t.layout.navbar.home}
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
