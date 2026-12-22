import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { manualSteps } from '../../core/generate';
import { managementZone } from '../../core/model';
import type { ProjectState } from '../project-state';

export function ConfigsStep({ site, configs }: ProjectState) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string>();
  const [copied, setCopied] = useState<string>();
  const current = configs.find(({ device }) => device.id === selected) ?? configs[0];
  if (!current) return <p className="note">{t('configs.blocked')}</p>;

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
  };

  return (
    <>
      <p className="note note-warning">{t('configs.warning')}</p>
      <div className="tabs" role="group" aria-label={t('configs.devices')}>
        {configs.map(({ device }) => (
          <button
            key={device.id}
            type="button"
            aria-pressed={device.id === current.device.id}
            onClick={() => setSelected(device.id)}
          >
            {device.hostname}
          </button>
        ))}
      </div>
      <section className="config" aria-label={current.device.hostname}>
        <div className="button-row">
          <button type="button" onClick={() => void copy(current.text, current.device.id)}>
            {copied === current.device.id ? t('configs.copied') : t('configs.copy')}
          </button>
        </div>
        <pre tabIndex={0}>{current.text}</pre>
      </section>
      <section>
        <h2>{t('configs.manual')}</h2>
        <p>{t('configs.manualIntro')}</p>
        <pre tabIndex={0}>{manualSteps(managementZone(site) !== undefined).join('\n')}</pre>
      </section>
    </>
  );
}
