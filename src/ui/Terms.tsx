import { useTranslation } from 'react-i18next';
import { useExplanations } from './explanations';

/** Technical terms that are explained in a step. The texts are in the language files under terms.<step>.<term>. */
export const TERMS = {
  project: ['range', 'subnet', 'vlan'],
  zones: ['devices', 'cables', 'management', 'gateway', 'dhcp'],
  internet: ['nat', 'wan'],
  devices: ['layer2', 'layer3', 'routing'],
  access: ['acl'],
  ports: ['access', 'trunk'],
  extras: ['mac', 'rogueDhcp', 'loop'],
  sites: ['line', 'ospf', 'vpn'],
  diagram: [],
  configs: ['console', 'ssh'],
  check: ['running'],
  test: ['ping', 'prompt'],
} as const satisfies Record<string, readonly string[]>;

export function Terms({ step }: { step: keyof typeof TERMS }) {
  const { t } = useTranslation();
  const explanations = useExplanations();
  if (!explanations || TERMS[step].length === 0) return null;
  return (
    <section className="terms" aria-label={t('termsTitle')}>
      <h2>{t('termsTitle')}</h2>
      <dl>
        {TERMS[step].map((term) => (
          <div key={term}>
            <dt>{t(`terms.${step}.${term}.name`)}</dt>
            <dd>{t(`terms.${step}.${term}.text`)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
