import { useTranslation } from 'react-i18next';
import type { AccessRule, Site } from '../../core/model';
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
  const name = (id: string) => site.zones.find((zone) => zone.id === id)?.name;
  const oneWay = site.access.filter((rule) => rule.mode === 'oneWay');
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
      {oneWay.length > 0 && (
        <div className="note">
          <p>{t('access.oneWayNote')}</p>
          <ul>
            {oneWay.map((rule) => (
              <li key={`${rule.from} ${rule.to}`}>
                {t('access.oneWay', { from: name(rule.from), to: name(rule.to) })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
