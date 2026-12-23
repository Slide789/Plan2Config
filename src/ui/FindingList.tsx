import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import type { Finding } from '../core/verify';
import { useExplanations } from './explanations';

/** Site id to name, to tell problems of several sites apart. */
export const SiteNamesContext = createContext<Record<string, string>>({});

interface FindingListProps {
  findings: Finding[];
  /** Offers a way to the step in which the problem can be fixed. */
  stepLink?: (finding: Finding) => { title: string; open: () => void };
}

export function FindingList({ findings, stepLink }: FindingListProps) {
  const { t } = useTranslation();
  const explanations = useExplanations();
  const siteNames = useContext(SiteNamesContext);
  return (
    <ul className="findings">
      {findings.map((finding, index) => {
        const key = `checks.${finding.code}`;
        const link = stepLink?.(finding);
        return (
          <li key={index} className={`finding finding-${finding.severity}`}>
            <p className="finding-head">
              <strong>{t(`severity.${finding.severity}`)}</strong> <span className="mono">{finding.code}</span>{' '}
              {t(`${key}.title`)}
              {finding.site && ` (${siteNames[finding.site]})`}
            </p>
            <p>{t(`${key}.${finding.variant}.message`, finding.params)}</p>
            <p className="finding-fix">
              <strong>{t('report.fix')}</strong> {t(`${key}.${finding.variant}.fix`, finding.params)}
            </p>
            {link && (
              <button type="button" onClick={link.open}>
                {t('report.goTo', { step: link.title })}
              </button>
            )}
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
