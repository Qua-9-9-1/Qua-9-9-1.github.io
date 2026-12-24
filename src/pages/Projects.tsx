import { lazy, Suspense, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useProjects } from '../hooks/useGithubProjects';
import { useLanguage } from '../context/LanguageContext';
import { useIsMobile } from '../hooks/useMediaQuery';
import ProjectList from '../components/projects/ProjectList';
import LoadingContent from '../components/home/LoadingContent';
import { TOPIC_TO_CATEGORY, getCategoryColor } from '../data/topicCategories';
import { loadPhysicsScene, PHYSICS_MIN_WIDTH } from '../lib/routePreload';
import { cn } from '../lib/utils';
import { hasWebGL } from '../lib/webgl';

// The physics engine is heavy: the list is shown right away and the scene
// arrives when its chunk is ready (desktop only; mobile gets plain chips).
const PhysicsFilterScene = lazy(loadPhysicsScene);

const chipStyle = (cat: string, active = true): CSSProperties => {
  const color = getCategoryColor(cat);
  return active
    ? {
        borderColor: `color-mix(in oklch, ${color} 55%, transparent)`,
        background: `color-mix(in oklch, ${color} 16%, var(--card))`,
      }
    : {};
};

function Dot({ cat, className }: { cat: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('size-2.5 shrink-0 rounded-full', className)}
      style={{ background: getCategoryColor(cat) }}
    />
  );
}

/** Static look-alike of the physics scene while its chunk downloads. */
function ScenePlaceholder({
  categories,
  hint,
}: {
  categories: string[];
  hint: string;
}) {
  return (
    <div aria-hidden="true" className="absolute inset-0 flex items-end">
      <div className="flex flex-1 flex-wrap items-end justify-evenly gap-2 px-6 pb-5">
        {categories.map((cat) => (
          <span
            key={cat}
            className="size-14 animate-pulse rounded-full opacity-70 shadow-inner"
            style={{ background: getCategoryColor(cat) }}
          />
        ))}
      </div>
      <div className="flex mb-2 mr-0.5 h-[50%] w-[21%] min-w-48 items-center justify-center rounded-tl-2xl border-l-4 border-t border-primary/50 bg-primary/5 p-6 text-center text-muted-foreground">
        {hint}
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  const { projects, loading, error } = useProjects();
  const { t } = useLanguage();
  const isMobile = useIsMobile(PHYSICS_MIN_WIDTH);
  // No WebGL (hardware acceleration off, blocked GPU...): same chips as mobile.
  // The physics scene crashed after loading: switch to the chips too.
  const [sceneCrashed, setSceneCrashed] = useState(false);
  const showChips = isMobile || !hasWebGL() || sceneCrashed;
  const [selectedTechnos, setSelectedTechnos] = useState<string[]>([]);

  const categoryLabel = (cat: string) =>
    t.projects.categories[cat as keyof typeof t.projects.categories] ?? cat;

  const allCategories = useMemo(() => {
    if (!projects) return [];
    const categories = new Set<string>();
    projects.forEach((p) =>
      p.topics.forEach((topic) => {
        const cat = TOPIC_TO_CATEGORY[topic];
        if (cat) categories.add(cat);
      })
    );
    return Array.from(categories).sort();
  }, [projects]);

  const filteredProjects = useMemo(() => {
    if (selectedTechnos.length === 0) return projects;
    return projects.filter((project) =>
      project.topics.some((topic) =>
        selectedTechnos.includes(TOPIC_TO_CATEGORY[topic])
      )
    );
  }, [projects, selectedTechnos]);

  const toggle = (cat: string) =>
    setSelectedTechnos((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat].sort()
    );

  if (loading) return <LoadingContent />;
  if (error)
    return (
      <div>
        {t.projects.loadingError} {error}
      </div>
    );

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col p-4 sm:px-6">
      {showChips ? (
        // Mobile: tappable chips instead of the physics scene (no 840 kB
        // download, and easier with a thumb).
        <section className="mb-8 rounded-2xl border bg-card p-4 shadow-sm">
          <p className="mb-3 text-sm text-muted-foreground">
            {t.projects.chipsHint}
          </p>
          <div className="flex flex-wrap gap-2">
            {allCategories.map((cat) => {
              const active = selectedTechnos.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(cat)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'text-foreground shadow-sm'
                      : 'bg-muted/40 text-muted-foreground'
                  )}
                  style={chipStyle(cat, active)}
                >
                  <Dot cat={cat} className={cn(!active && 'opacity-60')} />
                  {categoryLabel(cat)}
                </button>
              );
            })}
            {selectedTechnos.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTechnos([])}
                className="rounded-full px-3 py-1.5 text-sm font-medium text-primary underline underline-offset-4"
              >
                {t.projects.showAll}
              </button>
            )}
          </div>
        </section>
      ) : (
        <div
          style={{ touchAction: 'none' }}
          className="relative mb-8 h-[clamp(280px,42vh,460px)] w-full overflow-hidden rounded-2xl border bg-card shadow-sm"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-gradient-to-r from-brand to-brand-3"
          />
          <Suspense
            fallback={
              <ScenePlaceholder
                categories={allCategories}
                hint={t.projects.ballsInstructions}
              />
            }
          >
            <PhysicsFilterScene
              technos={allCategories}
              onFilterChange={setSelectedTechnos}
              onCrash={() => setSceneCrashed(true)}
            />
          </Suspense>
        </div>
      )}

      <div className="w-full">
        <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-legible">
            {selectedTechnos.length === 0
              ? t.projects.categories.all
              : t.projects.categories.filter}
          </h2>
          {!showChips &&
            selectedTechnos.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm font-medium shadow-sm"
                style={chipStyle(cat)}
              >
                <Dot cat={cat} />
                {categoryLabel(cat)}
              </span>
            ))}
          <span className="ml-auto rounded-full border bg-card px-3 py-1 text-sm tabular-nums text-muted-foreground shadow-sm">
            {filteredProjects.length}
          </span>
        </div>
        <ProjectList projects={filteredProjects} />
      </div>
    </div>
  );
}
