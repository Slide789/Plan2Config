import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import type { Finding } from '../core/verify';
import { ExplanationsContext } from './explanations';
import { CheckField, SelectField } from './fields';
import { FindingList, SiteNamesContext } from './FindingList';
import { Icon } from './Icon';
import { ProjectFileButtons } from './ProjectFileButtons';
import { useProject, type StepProps } from './project-state';
import { AccessStep } from './steps/AccessStep';
import { CheckStep } from './steps/CheckStep';
import { ConfigsStep } from './steps/ConfigsStep';
import { DevicesStep } from './steps/DevicesStep';
import { ExtrasStep } from './steps/ExtrasStep';
import { InternetStep } from './steps/InternetStep';
import { PortsStep } from './steps/PortsStep';
import { ProjectStep } from './steps/ProjectStep';
import { SitesStep } from './steps/SitesStep';
import { TestStep } from './steps/TestStep';
import { ZonesStep } from './steps/ZonesStep';
import { Terms } from './Terms';

// The diagram library is large, so it is only loaded when the diagram is opened.
const DiagramStep = lazy(() =>
  import('./steps/DiagramStep').then((module) => ({ default: module.DiagramStep })),
);

const STEPS = [
  ['project', ProjectStep],
  ['zones', ZonesStep],
  ['internet', InternetStep],
  ['devices', DevicesStep],
  ['access', AccessStep],
  ['ports', PortsStep],
  ['extras', ExtrasStep],
  ['sites', SitesStep],
  ['diagram', DiagramStep],
  ['configs', ConfigsStep],
  ['check', CheckStep],
  ['test', TestStep],
] as const satisfies [string, ComponentType<StepProps>][];

/** The first steps describe the network, the others show the result. */
const GROUPS = [
  { title: 'nav.plan', steps: STEPS.slice(0, 8) },
  { title: 'nav.result', steps: STEPS.slice(8) },
];

// Every language is listed in its own language.
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch' },
] as const;

type StepId = (typeof STEPS)[number][0];

/** These steps show all sites at once. */
const PROJECT_STEPS: StepId[] = ['sites', 'check'];

/** The step in which a problem of the plan can be fixed. */
function stepOf({ code, variant, params }: Finding): StepId {
  if (variant.startsWith('transit') || params.zone === 'NATIVE' || params.zone === 'PARKING')
    return 'project';
  if (variant === 'wanGateway' || variant === 'noWanPort') return 'internet';
  if (code === 'P10') return 'sites';
  if (code === 'P08') return 'extras';
  if (code === 'P09') return variant === 'ring' ? 'extras' : 'ports';
  if (variant === 'notEnoughPorts') return 'devices';
  if (code === 'P05' || code === 'P07') return 'ports';
  if (code === 'P06') return variant.startsWith('no') || variant === 'multipleRouters' ? 'devices' : 'ports';
  return 'zones';
}

export function App() {
  const { t, i18n } = useTranslation();
  const state = useProject();
  const [step, setStep] = useState<StepId>('project');
  const [explanations, setExplanations] = useState(true);
  // Remounts the step after opening a file, so that no input keeps an old draft.
  const [opened, setOpened] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  const goTo = (next: StepId) => {
    setStep(next);
    window.scrollTo(0, 0);
    // Screen readers announce the new step.
    heading.current?.focus();
  };

  const stepLink = (finding: Finding) => {
    const id = stepOf(finding);
    return {
      title: t(`steps.${id}.title`),
      open: () => {
        if (finding.site) state.selectSite(finding.site);
        goTo(id);
      },
    };
  };
  const openSite = (id: string) => {
    state.selectSite(id);
    goTo('zones');
  };
  const siteNames = Object.fromEntries(state.project.sites.map(({ id, name }) => [id, name]));

  const index = STEPS.findIndex(([id]) => id === step);
  const [, Step] = STEPS[index]!;
  const next = STEPS[index + 1]?.[0];
  const previous = STEPS[index - 1]?.[0];
  const ownFindings = state.planFindings.filter(
    (finding) =>
      (finding.site === undefined || finding.site === state.site.id) &&
      (stepOf(finding) === step || (step === 'diagram' && ['P06', 'P07', 'P09'].includes(finding.code))),
  );

  return (
    <ExplanationsContext value={explanations}>
      <SiteNamesContext value={siteNames}>
      <div className="layout">
        <header>
          <p className="brand">{t('app.title')}</p>
          <p className="tagline">{t('app.tagline')}</p>
          <div className="header-tools">
            <CheckField label={t('header.explanations')} checked={explanations} onChange={setExplanations} />
            <SelectField
              label={t('header.language')}
              compact
              value={i18n.language === 'de' ? 'de' : 'en'}
              options={LANGUAGES}
              onChange={(language) => void i18n.changeLanguage(language)}
            />
            <ProjectFileButtons
              project={state.project}
              onOpen={(project) => {
                state.setProject(project);
                state.clearTests();
                setOpened(opened + 1);
              }}
            />
          </div>
        </header>
        <nav aria-label={t('nav.label')}>
          <div className="nav-groups">
            {GROUPS.map(({ title, steps }) => (
              <div key={title}>
                <p>{t(title)}</p>
                <ol>
                  {steps.map(([id]) => {
                    const problems = state.planFindings.filter(
                      (finding) => finding.severity === 'error' && stepOf(finding) === id,
                    ).length;
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          aria-current={id === step ? 'step' : undefined}
                          onClick={() => goTo(id)}
                        >
                          <Icon name={id} />
                          {t(`steps.${id}.title`)}
                          {problems > 0 && <span className="badge">{t('nav.errors', { number: problems })}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </nav>
        <main>
          {state.project.sites.length > 1 && !PROJECT_STEPS.includes(step) && (
            <div className="site-switch">
              <span>{t('sites.current')}</span>
              <div className="tabs" role="group" aria-label={t('sites.current')}>
                {state.project.sites.map(({ id, name }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={id === state.site.id}
                    onClick={() => state.selectSite(id)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="position">{t('nav.position', { number: index + 1, total: STEPS.length })}</p>
          <h1 ref={heading} tabIndex={-1}>
            {t(`steps.${step}.title`)}
          </h1>
          <p className="intro">{t(`steps.${step}.intro`)}</p>
          <Suspense>
            <Step key={`${step} ${opened} ${state.site.id}`} {...state} stepLink={stepLink} openSite={openSite} />
          </Suspense>
          {ownFindings.length > 0 && (
            <section aria-live="polite">
              <h2>{t('report.here')}</h2>
              <FindingList findings={ownFindings} />
            </section>
          )}
          <Terms step={step} />
          <div className="button-row step-buttons">
            {previous && (
              <button type="button" className="quiet" onClick={() => goTo(previous)}>
                {t('nav.back', { step: t(`steps.${previous}.title`) })}
              </button>
            )}
            {next && (
              <button type="button" className="primary" onClick={() => goTo(next)}>
                {t('nav.next', { step: t(`steps.${next}.title`) })}
              </button>
            )}
          </div>
        </main>
        <footer>
          <p>{t('app.disclaimer')}</p>
          <p>{t('app.privacy')}</p>
        </footer>
      </div>
      </SiteNamesContext>
    </ExplanationsContext>
  );
}
