import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadProject, saveProject, type LoadResult, type ProjectFile } from '../core/model';
import { downloadText, toFileName } from './download';

interface ProjectFileButtonsProps {
  project: ProjectFile;
  onOpen: (project: ProjectFile) => void;
}

export function ProjectFileButtons({ project, onOpen }: ProjectFileButtonsProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<LoadResult>();

  const open = async (file: File) => {
    const loaded = loadProject(await file.text());
    setResult(loaded);
    if (loaded.ok) onOpen(loaded.project);
  };

  return (
    <>
      <button type="button" onClick={() => input.current?.click()}>
        {t('header.open')}
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ''; // allows opening the same file again
          if (file) void open(file);
        }}
      />
      <button
        type="button"
        onClick={() => downloadText(`${toFileName(project.project.name)}.json`, saveProject(project))}
      >
        {t('header.save')}
      </button>
      {result && (
        <div className="open-result" role={result.ok ? 'status' : 'alert'}>
          {result.ok ? (
            <p>{t('open.done', { name: result.project.project.name })}</p>
          ) : (
            <>
              <p>{t(`open.${result.reason}`)}</p>
              {result.details.length > 0 && (
                <ul className="plain-list mono">
                  {result.details.slice(0, 5).map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          <button type="button" className="quiet" onClick={() => setResult(undefined)}>
            {t('open.close')}
          </button>
        </div>
      )}
    </>
  );
}
