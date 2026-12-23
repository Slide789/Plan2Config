import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { NetworkDocument } from '../document/NetworkDocument';
import { toFileName } from '../download';
import type { ProjectState } from '../project-state';

export function DocumentStep({ project, site, planFindings }: ProjectState) {
  const { t } = useTranslation();
  const fileName = `${toFileName(project.project.name)}-${t('document.fileName')}`;

  // Browsers suggest the title of the page as the name of the PDF file.
  useEffect(() => {
    const title = document.title;
    const rename = () => (document.title = fileName);
    const restore = () => (document.title = title);
    window.addEventListener('beforeprint', rename);
    window.addEventListener('afterprint', restore);
    return () => {
      restore();
      window.removeEventListener('beforeprint', rename);
      window.removeEventListener('afterprint', restore);
    };
  }, [fileName]);

  if (planFindings.some(({ severity }) => severity === 'error')) {
    return <p className="note">{t('document.blocked')}</p>;
  }
  return (
    <>
      <div className="document-actions">
        <button type="button" className="primary" onClick={() => window.print()}>
          {t('document.save')}
        </button>
        <p className="field-hint">{t('document.saveHint')}</p>
      </div>
      <NetworkDocument project={project.project} site={site} />
    </>
  );
}
