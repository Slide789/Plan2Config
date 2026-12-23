import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { hasRemoteAccess, type ProjectFile } from '../../core/model';
import { activeChecks, checkConfigs, readDevice, type Finding, type FindingCode } from '../../core/verify';
import { CheckList } from '../CheckList';
import { FindingList } from '../FindingList';
import { HowTo } from '../HowTo';
import type { ProjectState, StepProps } from '../project-state';

const devicesOf = (project: ProjectFile) => project.sites.flatMap((site) => site.devices);

interface Paste {
  running: string;
  vlans: string;
}

const NOTHING: Paste = { running: '', vlans: '' };

export function CheckStep({ project, planFindings, configs, configFindings, stepLink }: StepProps) {
  const { t } = useTranslation();
  const checks = activeChecks(project);
  const isPlanCheck = (code: FindingCode) => code.startsWith('P');
  return (
    <>
      <Report title={t('report.plan')} findings={planFindings} checks={checks.filter(isPlanCheck)} stepLink={stepLink} />
      {configs.length > 0 && (
        <Report title={t('report.configs')} findings={configFindings} checks={checks.filter((code) => !isPlanCheck(code))} />
      )}
      <section>
        <h2>{t('report.device')}</h2>
        {configs.length > 0 ? (
          // A new plan needs a new check, so the key discards old pastes of removed devices.
          <DeviceCheck key={devicesOf(project).map(({ id }) => id).join()} project={project} />
        ) : (
          <p className="note">{t('configs.blocked')}</p>
        )}
      </section>
    </>
  );
}

interface ReportProps {
  title: string;
  findings: Finding[];
  /** Lists these checks below the result. */
  checks?: FindingCode[];
  stepLink?: StepProps['stepLink'];
}

function Report({ title, findings, checks, stepLink }: ReportProps) {
  const { t } = useTranslation();
  return (
    <section>
      <h2>{title}</h2>
      {findings.length > 0 ? (
        <FindingList findings={findings} {...(stepLink ? { stepLink } : {})} />
      ) : (
        <p className="passed">{t('report.passed')}</p>
      )}
      {checks && <CheckList checks={checks} findings={findings} />}
    </section>
  );
}

/** Pasted text can contain password hashes. It stays in the state of this component and is never saved. */
function DeviceCheck({ project }: Pick<ProjectState, 'project'>) {
  const { t } = useTranslation();
  const id = useId();
  const devices = devicesOf(project);
  const [selected, setSelected] = useState(devices[0]?.id ?? '');
  const [pastes, setPastes] = useState<Record<string, Paste>>({});
  const device = devices.find((candidate) => candidate.id === selected);
  if (!device) return null;

  const paste = pastes[selected] ?? NOTHING;
  const update = (change: Partial<Paste>) => setPastes({ ...pastes, [selected]: { ...paste, ...change } });
  const states = Object.fromEntries(
    Object.entries(pastes)
      .filter(([, { running }]) => running.trim() !== '')
      .map(([key, { running, vlans }]) => [key, readDevice(running, vlans)]),
  );

  return (
    <>
      <p>{t('report.deviceIntro')}</p>
      <HowTo
        steps={(['show', 'copy', 'paste'] as const).map((part) => ({
          title: t(`report.howTo.${part}.title`),
          text: t(`report.howTo.${part}.text`),
          ...(part === 'show' ? { code: 'show running-config' } : {}),
        }))}
      />
      <div className="tabs" role="group" aria-label={t('configs.devices')}>
        {devices.map(({ id: key, hostname }) => (
          <button key={key} type="button" aria-pressed={key === selected} onClick={() => setSelected(key)}>
            {hostname}
          </button>
        ))}
      </div>
      <div className="paste">
        <label htmlFor={`${id}-running`}>{t('report.pasteRunning', { device: device.hostname })}</label>
        <textarea
          id={`${id}-running`}
          rows={10}
          value={paste.running}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => update({ running: event.target.value })}
        />
        {device.role !== 'gateway' && (
          <>
            <label htmlFor={`${id}-vlans`}>{t('report.pasteVlans', { device: device.hostname })}</label>
            <textarea
              id={`${id}-vlans`}
              rows={5}
              value={paste.vlans}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => update({ vlans: event.target.value })}
            />
          </>
        )}
      </div>
      {Object.keys(states).length > 0 && (
        <>
          <Report title={t('report.deviceResult')} findings={checkConfigs(project, states)} />
          <section>
            <h2>{t('report.checklist')}</h2>
            <p>{t('report.checklistIntro')}</p>
            <ul className="plain-list">
              {([...(project.sites.some(hasRemoteAccess) ? (['rsa', 'version'] as const) : []), 'users', 'saved'] as const).map((item) => (
                <li key={item}>{t(`report.manual.${item}`)}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
