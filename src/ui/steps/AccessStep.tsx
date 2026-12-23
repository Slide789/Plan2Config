import { Trans, useTranslation } from 'react-i18next';
import { reachableSites, type AccessRule, type Site } from '../../core/model';
import { mayReachSite, setSiteAccess } from '../../core/planner';
import { CheckField } from '../fields';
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

export function AccessStep({ project, site, editSite, setProject }: ProjectState) {
  const { t } = useTranslation();
  const nameOf = (id: string) => site.zones.find((zone) => zone.id === id)?.name;
  const others = reachableSites(project, site.id);
  const oneWay = site.access.find((rule) => rule.mode === 'oneWay');
  return (
    <>
      <ul className="access">
        {site.zones.map((from) => (
          <li key={from.id}>
            <fieldset>
              <legend>
                <Trans
                  i18nKey="access.from"
                  values={{ from: from.name }}
                  components={{ zone: <ZoneTag site={site} zoneId={from.id} /> }}
                />
              </legend>
              <div className="access-targets">
                {site.zones
                  .filter((to) => to.id !== from.id)
                  .map((to) => {
                    const allowed = mayConnect(site, from.id, to.id);
                    return (
                      <CheckField
                        key={to.id}
                        label={<Target site={site} zoneId={to.id} allowed={allowed} />}
                        checked={allowed}
                        onChange={(value) =>
                          editSite((draft) => (draft.access = setConnection(draft, from.id, to.id, value)))
                        }
                      />
                    );
                  })}
              </div>
              {others.map((other) => (
                <div key={other.id} className="access-remote" role="group" aria-label={other.name}>
                  <p>{t('access.atSite', { site: other.name })}</p>
                  <div className="access-targets">
                    {other.zones.map((zone) => {
                      const start = { site: site.id, zone: from.id };
                      const target = { site: other.id, zone: zone.id };
                      const allowed = mayReachSite(project, start, target);
                      return (
                        <CheckField
                          key={zone.id}
                          label={<Target site={other} zoneId={zone.id} allowed={allowed} />}
                          checked={allowed}
                          onChange={(value) => setProject(setSiteAccess(project, start, target, value))}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>
      <p className="field-hint">{t('access.internetHint')}</p>
      {oneWay && (
        <div className="note">
          <p>
            <strong>{t('access.oneWayTitle')}</strong>
          </p>
          <p>{t('access.oneWayNote', { from: nameOf(oneWay.from), to: nameOf(oneWay.to) })}</p>
          <p>{t('access.udpNote')}</p>
        </div>
      )}
    </>
  );
}

function Target({ site, zoneId, allowed }: { site: Site; zoneId: string; allowed: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <ZoneTag site={site} zoneId={zoneId} />
      <span className={allowed ? 'access-allowed' : 'access-blocked'}>
        {t(allowed ? 'access.allowed' : 'access.blocked')}
      </span>
    </>
  );
}
