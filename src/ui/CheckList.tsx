import { useTranslation } from 'react-i18next';
import { FINDING_VARIANTS, type Finding, type FindingCode } from '../core/verify';
import { useExplanations } from './explanations';
import { Icon } from './Icon';

const codes = Object.keys(FINDING_VARIANTS) as FindingCode[];
export const PLAN_CHECKS = codes.filter((code) => code.startsWith('P'));
export const CONFIG_CHECKS = codes.filter((code) => !code.startsWith('P'));

/** Lists everything that was checked, so that a passed report says what it covers. */
export function CheckList({ checks, findings }: { checks: FindingCode[]; findings: Finding[] }) {
  const { t } = useTranslation();
  const explanations = useExplanations();
  const failed = new Set(findings.filter(({ severity }) => severity !== 'hint').map(({ code }) => code));
  return (
    <div className="check-list">
      <p>{explanations ? t('report.checked') : t('report.checkedShort')}</p>
      <ul>
        {checks.map((code) => {
          const isFailed = failed.has(code);
          const title = (
            <>
              <span className={isFailed ? 'check-mark check-failed' : 'check-mark'}>
                <Icon name={isFailed ? 'failed' : 'check'} />
                <span className="visually-hidden">{t(isFailed ? 'report.found' : 'report.ok')}</span>
              </span>
              {t(`checks.${code}.title`)}
            </>
          );
          return (
            <li key={code}>
              {explanations ? (
                <details>
                  <summary>{title}</summary>
                  <p>{t(`checks.${code}.explain`)}</p>
                </details>
              ) : (
                <p className="check-title">{title}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
