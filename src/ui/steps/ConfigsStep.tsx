import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { manualSteps, type DeviceConfig } from '../../core/generate';
import { managementZone } from '../../core/model';
import { ConfigText } from '../ConfigText';
import { downloadText, toFileName } from '../download';
import { useExplanations } from '../explanations';
import type { ProjectState } from '../project-state';

export function ConfigsStep({ project, site, configs }: ProjectState) {
  const { t } = useTranslation();
  const explanations = useExplanations();
  const [selected, setSelected] = useState<string>();
  const [copied, setCopied] = useState<string>();
  const current = configs.find(({ device }) => device.id === selected) ?? configs[0];
  if (!current) return <p className="note">{t('configs.blocked')}</p>;

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
  };

  const downloadAll = () => {
    const text = configs
      .map(({ device, text: config }) => `! ===== ${device.hostname} =====\n${config}`)
      .join('\n');
    downloadText(`${toFileName(project.project.name)}-configs.txt`, text);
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
          <button type="button" onClick={() => downloadText(`${current.device.hostname}.txt`, current.text)}>
            {t('configs.download')}
          </button>
          <button type="button" className="quiet" onClick={downloadAll}>
            {t('configs.downloadAll')}
          </button>
        </div>
        {explanations ? <ExplainedConfig config={current} /> : <ConfigText text={current.text} />}
      </section>
      <section>
        <h2>{t('configs.manual')}</h2>
        <p>{t('configs.manualIntro')}</p>
        <ConfigText text={manualSteps(managementZone(site) !== undefined).join('\n')} />
      </section>
    </>
  );
}

function ExplainedConfig({ config }: { config: DeviceConfig }) {
  const { t } = useTranslation();
  return (
    <ol className="explained">
      {config.blocks.map(({ topic, subject, lines }, index) => {
        // The same text for every zone would be noise, so repeated topics only keep their heading.
        const isFirst = config.blocks.findIndex((other) => other.topic === topic) === index;
        return (
          <li key={index}>
            <ConfigText text={lines.join('\n')} />
            <div>
              <h3>{t(`explain.${topic}.title`, { subject })}</h3>
              {isFirst && <p>{t(`explain.${topic}.text`)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
