import { useTranslation } from 'react-i18next';
import {
  gatewayRouter,
  linesOf,
  MAX_SITES,
  siteLinksOf,
  siteNameSchema,
  siteOf,
  type ProjectFile,
  type Site,
  type SiteLink,
} from '../../core/model';
import { addSite, removeSite, setConnected, updateSite } from '../../core/planner';
import { shortPort } from '../diagram-layout';
import { CheckField, TextField } from '../fields';
import type { StepProps } from '../project-state';
import { ZoneTag } from '../ZoneTag';

export function SitesStep({ project, setProject, openSite }: StepProps) {
  const { t } = useTranslation();
  return (
    <>
      {project.sites.length === 1 && <p className="note">{t('sites.single')}</p>}
      {project.siteLinks.length > 0 && (
        <ul className="bundles" aria-label={t('sites.connections')}>
          {project.siteLinks.map((link) => (
            <Connection key={`${link.a.site} ${link.b.site}`} project={project} link={link} />
          ))}
        </ul>
      )}
      {project.sites.length > 1 && (
        <ul className="zones">
          {project.sites.map((site) => (
            <SiteCard key={site.id} project={project} site={site} setProject={setProject} openSite={openSite} />
          ))}
        </ul>
      )}
      {project.sites.length < MAX_SITES && (
        <div className="button-row">
          <button
            type="button"
            onClick={() => setProject(addSite(project, (number) => t('sites.newName', { number })))}
          >
            {t('sites.add')}
          </button>
        </div>
      )}
    </>
  );
}

/** Two routers with the line between them. */
function Connection({ project, link }: { project: ProjectFile; link: SiteLink }) {
  const { t } = useTranslation();
  const ends = [link.a.site, link.b.site].map((id) => {
    const site = project.sites.find((candidate) => candidate.id === id)!;
    const line = linesOf(project, site).find((candidate) => candidate.link === link)!;
    return (
      <span key={id}>
        <strong>{site.name}</strong>
        <span>{gatewayRouter(site)?.hostname}</span>
        <span>{line.port ? shortPort(line.port) : t('sites.noPort')}</span>
        <span className="mono">{line.address}</span>
      </span>
    );
  });
  return (
    <li>
      {ends[0]}
      <span className="bundle-line site-line">{t('sites.line')}</span>
      {ends[1]}
    </li>
  );
}

interface SiteCardProps {
  project: ProjectFile;
  site: Site;
  setProject: StepProps['setProject'];
  openSite: StepProps['openSite'];
}

function SiteCard({ project, site, setProject, openSite }: SiteCardProps) {
  const { t } = useTranslation();
  const main = siteOf(project);
  const isMain = site.id === main.id;
  const isConnected = siteLinksOf(project, site.id).some(({ peer }) => peer.id === main.id);
  return (
    <li className="site" aria-label={site.name}>
      <TextField
        label={t('sites.name')}
        value={site.name}
        schema={siteNameSchema}
        onCommit={(name) => setProject(updateSite(project, { ...site, name }))}
      />
      <dl className="facts">
        <div>
          <dt>{t('project.supernet')}</dt>
          <dd className="mono">{site.addressing.supernet}</dd>
        </div>
        <div>
          <dt>{t('sites.zones')}</dt>
          <dd className="path-zones">
            {site.zones.map((zone) => (
              <ZoneTag key={zone.id} site={site} zoneId={zone.id} />
            ))}
          </dd>
        </div>
      </dl>
      {!isMain && (
        <CheckField
          label={t('sites.connected', { site: main.name })}
          checked={isConnected}
          onChange={(connected) => setProject(setConnected(project, main.id, site.id, connected))}
        />
      )}
      <div className="button-row">
        <button type="button" onClick={() => openSite(site.id)}>
          {t('sites.edit', { site: site.name })}
        </button>
        {!isMain && (
          <button type="button" className="quiet" onClick={() => setProject(removeSite(project, site.id))}>
            {t('sites.remove', { site: site.name })}
          </button>
        )}
      </div>
    </li>
  );
}
