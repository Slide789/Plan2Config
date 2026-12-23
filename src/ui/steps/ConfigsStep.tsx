import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { licenseSteps, manualSteps, type DeviceConfig } from '../../core/generate';
import { hasRemoteAccess, vpnPeersOf } from '../../core/model';
import { profileOf } from '../../core/profiles';
import { ConfigText } from '../ConfigText';
import { downloadText, toFileName } from '../download';
import { useExplanations } from '../explanations';
import { HowTo } from '../HowTo';
import { Icon } from '../Icon';
import type { ProjectState } from '../project-state';

export function ConfigsStep({ project, site, configs: allConfigs }: ProjectState) {
  const { t } = useTranslation();
  const explanations = useExplanations();
  const configs = allConfigs.filter(({ device }) => site.devices.some(({ id }) => id === device.id));
  const [selected, setSelected] = useState<string>();
  const [copied, setCopied] = useState<string>();
  const current = configs.find(({ device }) => device.id === selected) ?? configs[0];
  if (!current) return <p className="note">{t('configs.blocked')}</p>;

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
  };

  const downloadAll = () => {
    const text = allConfigs
      .map(({ device, text: config }) => `! ===== ${device.hostname} =====\n${config}`)
      .join('\n');
    downloadText(`${toFileName(project.project.name)}-configs.txt`, text);
  };

  const remoteAccess = hasRemoteAccess(site);
  // Only the router ends a VPN, so its steps differ from those of the switches.
  const vpnPeers = current.device.role === 'gateway' ? vpnPeersOf(project, site) : [];
  const license = vpnPeers.length > 0 ? licenseSteps(profileOf(current.device)) : [];
  const manualTopics = [
    ['enable', 'enable secret'],
    ['username', 'username admin secret'],
    ...(remoteAccess ? [['crypto', 'crypto key generate rsa'] as const] : []),
    ...(vpnPeers.length > 0 ? [['vpnKey', 'crypto isakmp key'] as const] : []),
    ['console', 'line console 0, login local'],
    ['save', 'copy running-config startup-config'],
  ] as const;

  return (
    <>
      <HowTo
        steps={(['open', 'mode', 'paste', 'finish'] as const).map((part) => ({
          title: t(`configs.howTo.${part}.title`),
          text: t(`configs.howTo.${part}.text`),
          ...(part === 'mode' ? { code: 'enable\nconfigure terminal' } : {}),
        }))}
      />
      <p className="note note-warning">{t('configs.warning')}</p>
      <div className="tabs" role="group" aria-label={t('configs.devices')}>
        {configs.map(({ device }) => (
          <button
            key={device.id}
            type="button"
            aria-pressed={device.id === current.device.id}
            onClick={() => setSelected(device.id)}
          >
            <Icon name={profileOf(device).kind} />
            {device.hostname}
          </button>
        ))}
      </div>
      {license.length > 0 && (
        <section className="note">
          <h2>{t('configs.license', { device: current.device.hostname })}</h2>
          <p>{t('configs.licenseIntro')}</p>
          <ConfigText text={license.join('\n')} />
        </section>
      )}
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
        <h2>{remoteAccess ? t('configs.manual') : t('configs.manualWithoutSsh')}</h2>
        <p>{t('configs.manualIntro')}</p>
        <ConfigText text={manualSteps(remoteAccess, vpnPeers).join('\n')} />
        {explanations && (
          <dl className="command-list">
            {manualTopics.map(([topic, command]) => (
              <div key={topic}>
                <dt className="mono">{command}</dt>
                <dd>{t(`configs.manualExplain.${topic}`)}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </>
  );
}

function ExplainedConfig({ config }: { config: DeviceConfig }) {
  const { t } = useTranslation();
  return (
    <ol className="explained">
      {config.blocks.map(({ topic, subject, lines }, index) => {
        // The same text for every zone would be noise, so repeated topics refer to the first one.
        const first = config.blocks.find((other) => other.topic === topic)!;
        const isFirst = config.blocks.indexOf(first) === index;
        return (
          <li key={index}>
            <ConfigText text={lines.join('\n')} />
            <div>
              <h3>{t(`explain.${topic}.title`, { subject })}</h3>
              {isFirst && <p>{t(`explain.${topic}.text`)}</p>}
              {!isFirst && subject && first.subject && (
                <p>{t('configs.sameAs', { first: first.subject, subject })}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
