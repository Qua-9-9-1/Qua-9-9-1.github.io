// Route chunk loaders, shared by the router (React.lazy) and links (preload
// on hover/focus/touch so the page is usually ready when the click lands).
export const loadProjects = () => import('../pages/Projects');
export const loadContact = () => import('../pages/Contact');
export const loadNoContent = () => import('../pages/NoContent');

/** Physics filter (~840 kB gzip of wasm/three): desktop only, after the list. */
export const loadPhysicsScene = () =>
  import('../components/projects/PhysicsFilterScene');
/** Same breakpoint as useIsMobile(): below it, plain chips replace physics. */
export const PHYSICS_MIN_WIDTH = 900;

const preloaders: Record<string, () => Promise<unknown>> = {
  '/projects': () =>
    Promise.all([
      loadProjects(),
      window.innerWidth >= PHYSICS_MIN_WIDTH ? loadPhysicsScene() : null,
    ]),
  '/contact': loadContact,
};

const done = new Set<string>();

export function preloadRoute(path: string) {
  const loader = preloaders[path];
  if (!loader || done.has(path)) return;
  done.add(path);
  loader().catch(() => done.delete(path));
}
