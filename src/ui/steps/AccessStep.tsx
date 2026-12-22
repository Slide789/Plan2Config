import { useTranslation } from 'react-i18next';
import type { AccessRule, Site } from '../../core/model';
import { Icon } from '../Icon';
import type { ProjectState } from '../project-state';
import { ZoneTag } from '../ZoneTag';

const isPair = (rule: AccessRule, a: string, b: string) =>
  (rule.from === a && rule.to === b) || (rule.from === b && rule.to === a);

function mayConnect(site: Site, from: string, to: string): boolean {
  const rule = site.access.find((candidate) => isPair(candidate, from, to));
  return rule !== undefined && (rule.mode === 'both' || rule.from === from);
}

function setConnection(site: Site, from: string, to: string, allowed: boolean): AccessRule[] {
  const reverse = mayConnect(site, to, from);
  const others = site.access.filter((rule) => !isPair(rule, from, to));
  if (allowed && reverse) return [...others, { from, to, mode: 'both' }];
  if (allowed) return [...others, { from, to, mode: 'oneWay' }];
  if (reverse) return [...others, { from: to, to: from, mode: 'oneWay' }];
  return others;
}

export function AccessStep({ site, editSite }: ProjectState) {
  const { t } = useTranslation();
  return (
    <>
      <p id="matrix-note">{t('access.caption')}</p>
      <div className="table-scroll">
        <table className="matrix" aria-describedby="matrix-note">
          <thead>
            <tr>
              <th scope="col">{t('access.from')}</th>
              {site.zones.map((zone) => (
                <th key={zone.id} scope="col">
                  <ZoneTag site={site} zoneId={zone.id} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {site.zones.map((from) => (
              <tr key={from.id}>
                <th scope="row">
                  <ZoneTag site={site} zoneId={from.id} />
                </th>
                {site.zones.map((to) => (
                  <td key={to.id}>
                    {from.id !== to.id && (
                      <input
                        type="checkbox"
                        aria-label={t('access.cell', { from: from.name, to: to.name })}
                        checked={mayConnect(site, from.id, to.id)}
                        onChange={(event) => {
                          const allowed = event.target.checked;
                          editSite((draft) => (draft.access = setConnection(draft, from.id, to.id, allowed)));
                        }}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section>
        <h2>{t('access.summary')}</h2>
        <ul className="access-summary">
          {site.zones.map((from) => {
            const targets = site.zones.filter((to) => to.id !== from.id && mayConnect(site, from.id, to.id));
            return (
              <li key={from.id}>
                <ZoneTag site={site} zoneId={from.id} />
                <span>{t('access.reaches')}</span>
                {targets.map((to) => (
                  <span key={to.id} className="access-target">
                    <ZoneTag site={site} zoneId={to.id} />
                    <span>{t(mayConnect(site, to.id, from.id) ? 'access.both' : 'access.only')}</span>
                  </span>
                ))}
                {targets.length === 0 && <span>{t('access.nothing')}</span>}
                {from.internet && (
                  <span className="access-internet">
                    <Icon name="internet" />
                    {t('access.internet')}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {site.access.some((rule) => rule.mode === 'oneWay') && (
        <div className="note">
          <p>
            <strong>{t('access.oneWayTitle')}</strong>
          </p>
          <p>{t('access.oneWayNote')}</p>
        </div>
      )}
    </>
  );
}
