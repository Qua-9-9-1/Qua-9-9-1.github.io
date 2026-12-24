import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { LanguageProvider } from '../src/context/LanguageContext';
import RouteError from '../src/components/layout/RouteError';
import { fr } from '../src/locales/fr';
import { en } from '../src/locales/en';

function Boom(): never {
  throw new Error('render crash');
}

describe('Component : RouteError', () => {
  it('Should replace a crashed page and keep the layout around it', () => {
    // React and the router log the caught error: keep the output clean.
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <div>
            <nav>layout navbar</nav>
            <Outlet />
          </div>
        ),
        errorElement: <RouteError />,
        children: [
          {
            errorElement: <RouteError />,
            children: [{ path: '', element: <Boom /> }],
          },
        ],
      },
    ]);
    render(
      <LanguageProvider>
        <RouterProvider router={router} />
      </LanguageProvider>
    );

    expect(screen.getByText('layout navbar')).toBeTruthy();
    const titles = [fr.error_page.title, en.error_page.title];
    expect(screen.getByText((text) => titles.includes(text))).toBeTruthy();
    expect(screen.queryByText(/Unexpected Application Error/)).toBeNull();
    spy.mockRestore();
  });
});
