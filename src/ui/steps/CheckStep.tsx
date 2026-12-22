import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkConfigs, readDevice, type Finding } from '../../core/verify';
import { FindingList } from '../FindingList';
import type { ProjectState } from '../project-state';

interface Paste {
  running: string;
  vlans: string;
}

const NOTHING: Paste = { running: '', vlans: '' };

export function CheckStep({ project, site, planFindings, configs, configFindings }: ProjectState) {
  const { t } = useTranslation();
  return (
    <>
      <Report title={t('report.plan')} findings={planFindings} />
      {configs.length > 0 && <Report title={t('report.configs')} findings={configFindings} />}
      <section>
        <h2>{t('report.device')}</h2>
        {configs.length > 0 ? (
          // A new plan needs a new check, so the key discards old pastes of removed devices.
          <DeviceCheck key={site.devices.map(({ id }) => id).join()} project={project} site={site} />
        ) : (
          <p className="note">{t('configs.blocked')}</p>
        )}
      </section>
    </>
  );
}

function Report({ title, findings }: { title: string; findings: Finding[] }) {
  const { t } = useTranslation();
  return (
    <section>
      <h2>{title}</h2>
      {findings.length > 0 ? <FindingList findings={findings} /> : <p className="passed">{t('report.passed')}</p>}
    </section>
  );
}

/** Pasted text can contain password hashes. It stays in the state of this component and is never saved. */
function DeviceCheck({ project, site }: Pick<ProjectState, 'project' | 'site'>) {
  const { t } = useTranslation();
  const id = useId();
  const [selected, setSelected] = useState(site.devices[0]?.id ?? '');
  const [pastes, setPastes] = useState<Record<string, Paste>>({});
  const device = site.devices.find((candidate) => candidate.id === selected);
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
      <div className="tabs" role="group" aria-label={t('configs.devices')}>
        {site.devices.map(({ id: key, hostname }) => (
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
              {(['rsa', 'version', 'users', 'saved'] as const).map((item) => (
                <li key={item}>{t(`report.manual.${item}`)}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
