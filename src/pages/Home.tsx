import { lazy, Suspense, type ReactNode } from 'react';
import { useLanguage } from '../context/LanguageContext';
import PresentationCard from '../components/home/PresentationCard';
import SmartLink from '../components/ui/smartLink';
import { useInView } from '../hooks/useInView';
import { useIsMobile } from '../hooks/useMediaQuery';
import { ThumbsUp, Wrench } from 'lucide-react';

// Declared at module level: a lazy() created inside the component body is a
// new component type on every render, which remounted the whole 3D carousel
// (and its WebGL canvases) each time Home re-rendered.
const HobbiesCarousel = lazy(
  () => import('../components/home/HobbiesCarousel')
);

// Only the variant for the current layout is downloaded.
const SkillsGraph = lazy(() => import('../components/home/SkillsGraph'));
const CompetenciesCarousel = lazy(
  () => import('../components/home/CompetenciesCarousel')
);

const hobbiesPlaceholder = (
  <div className="w-full min-h-[500px] bg-muted/40 animate-pulse rounded-xl" />
);

function SectionHeading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 text-center">
      <div
        aria-hidden="true"
        className="mx-auto mb-10 h-px w-full bg-gradient-to-r from-transparent via-primary/40 to-transparent"
      />
      <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-legible">
        {title}
      </h2>
      <div
        aria-hidden="true"
        className="mx-auto mt-3 h-1 w-12 rounded-full bg-gradient-to-r from-brand to-brand-3"
      />
      {children && (
        <p className="mx-auto mt-4 max-w-3xl w-fit rounded-xl surface-glass px-4 py-2 text-foreground/80 text-pretty">
          {children}
        </p>
      )}
    </div>
  );
}

function Panel({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="relative flex flex-col overflow-hidden rounded-2xl border bg-card p-6 shadow-sm">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand to-brand-3"
      />
      <h2 className="mb-2 flex items-center gap-2.5 text-2xl font-bold tracking-tight">
        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-primary/12 text-primary [&_svg]:size-5">
          {icon}
        </span>
        {title}
      </h2>
      {children}
    </article>
  );
}

function ProjectsLink() {
  const { t } = useLanguage();
  return (
    <SmartLink
      to="/projects"
      className="font-medium text-primary underline underline-offset-4 decoration-primary/40 hover:decoration-primary"
    >
      {t.home.skills.my_projects}
    </SmartLink>
  );
}

export default function Home() {
  const { t } = useLanguage();
  const isDesktop = !useIsMobile(1100);
  // three.js / react-three-fiber (~1 MB) are only downloaded when the hobbies
  // section approaches the viewport, not on first paint.
  const [hobbiesRef, hobbiesNear] = useInView<HTMLDivElement>({
    rootMargin: '600px 0px',
    once: true,
  });

  return (
    <div className="w-full text-foreground pb-12">
      <header className="pt-10 pb-6 px-4 text-center relative">
        <h1 className="text-4xl md:text-6xl py-2 font-extrabold tracking-tight text-gradient-brand text-legible relative z-2 text-balance">
          {t.home.title}
        </h1>
        <div
          aria-hidden="true"
          className="mt-4 mx-auto h-1 w-40 max-w-full rounded-full bg-gradient-to-r from-brand to-brand-3 relative z-2"
        />
        <h2 className="mt-8 text-xl md:text-2xl font-semibold text-foreground/80 text-legible">
          {t.home.about}
        </h2>
      </header>

      <PresentationCard />

      {isDesktop ? (
        // Desktop: skills graph and hobbies side by side in a double frame.
        <section ref={hobbiesRef} className="max-w-7xl mx-auto px-4 py-8">
          <div
            aria-hidden="true"
            className="mx-auto mb-10 h-px w-full bg-gradient-to-r from-transparent via-primary/40 to-transparent"
          />
          <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3 rounded-3xl border surface-glass p-3 shadow-sm">
            <Panel title={t.home.skills.title} icon={<Wrench />}>
              <p className="text-sm text-muted-foreground text-pretty">
                {t.home.skills.description}
                <ProjectsLink />
              </p>
              <Suspense
                fallback={<div className="mt-4 min-h-[540px] flex-1" />}
              >
                <SkillsGraph className="mt-4 flex-1" />
              </Suspense>
            </Panel>
            <Panel title={t.home.hobbies.title} icon={<ThumbsUp />}>
              <p className="text-sm text-muted-foreground text-pretty">
                {t.home.hobbies.description}
              </p>
              <div className="mt-6 flex flex-1 flex-col">
                {hobbiesNear ? (
                  <Suspense fallback={hobbiesPlaceholder}>
                    <HobbiesCarousel compact />
                  </Suspense>
                ) : (
                  hobbiesPlaceholder
                )}
              </div>
            </Panel>
          </div>
        </section>
      ) : (
        <>
          <section className="max-w-7xl mx-auto px-4 py-8">
            <SectionHeading title={t.home.skills.title}>
              {t.home.skills.description}
              <ProjectsLink />
            </SectionHeading>
            <Suspense fallback={<div className="min-h-[640px]" />}>
              <CompetenciesCarousel />
            </Suspense>
          </section>

          <section ref={hobbiesRef} className="max-w-7xl mx-auto px-4 py-8">
            <SectionHeading title={t.home.hobbies.title}>
              {t.home.hobbies.description}
            </SectionHeading>
            {hobbiesNear ? (
              <Suspense fallback={hobbiesPlaceholder}>
                <HobbiesCarousel />
              </Suspense>
            ) : (
              hobbiesPlaceholder
            )}
          </section>
        </>
      )}
    </div>
  );
}
