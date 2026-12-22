import { useTranslation } from 'react-i18next';
import type { Finding } from '../core/verify';
import { useExplanations } from './explanations';

export function FindingList({ findings }: { findings: Finding[] }) {
  const { t } = useTranslation();
  const explanations = useExplanations();
  return (
    <ul className="findings">
      {findings.map((finding, index) => {
        const key = `checks.${finding.code}`;
        return (
          <li key={index} className={`finding finding-${finding.severity}`}>
            <p className="finding-head">
              <strong>{t(`severity.${finding.severity}`)}</strong> <span className="mono">{finding.code}</span>{' '}
              {t(`${key}.title`)}
            </p>
            <p>{t(`${key}.${finding.variant}.message`, finding.params)}</p>
            <p className="finding-fix">{t(`${key}.${finding.variant}.fix`, finding.params)}</p>
            {explanations && (
              <details>
                <summary>{t('report.why')}</summary>
                <p>{t(`${key}.explain`)}</p>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}
