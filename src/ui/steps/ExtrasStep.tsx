import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  bundlesOf,
  deviceOf,
  portLimit,
  portLimitSchema,
  rootCandidates,
  suggestPortLimit,
  type Site,
} from '../../core/model';
import { setDoubleLinks } from '../../core/planner';
import { profileOf } from '../../core/profiles';
import { shortPort } from '../diagram-layout';
import { CheckField, NumberField } from '../fields';
import type { ProjectState } from '../project-state';
import { ZoneTag } from '../ZoneTag';

/** Functions that a network can do without. Each one has a switch and shows its settings only when it is on. */
export function ExtrasStep({ site, editSite, setSite }: ProjectState) {
  const { t } = useTranslation();
  return (
    <>
      <h2>{t('extras.protection')}</h2>
      <Extra
        name="portSecurity"
        checked={site.portSecurity === true}
        onChange={(on) => editSite((draft) => (draft.portSecurity = on))}
      >
        <PortLimits site={site} editSite={editSite} />
      </Extra>
      <Extra
        name="dhcpSnooping"
        checked={site.dhcpSnooping === true}
        onChange={(on) => editSite((draft) => (draft.dhcpSnooping = on))}
      >
        <SnoopingNote site={site} />
      </Extra>
      <h2>{t('extras.redundancy')}</h2>
      <Extra
        name="doubleLinks"
        checked={site.doubleLinks === true}
        onChange={(on) => setSite(setDoubleLinks(site, on))}
      >
        <BundleFigure site={site} />
      </Extra>
      <Extra
        name="spanningTree"
        checked={site.spanningTree === true}
        onChange={(on) => editSite((draft) => (draft.spanningTree = on))}
      >
        <SpanningTreeFacts site={site} />
      </Extra>
    </>
  );
}

interface ExtraProps {
  /** Key of the texts below extras. */
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children?: ReactNode;
}

function Extra({ name, checked, onChange, children }: ExtraProps) {
  const { t } = useTranslation();
  const title = t(`extras.${name}.title`);
  return (
    <section className="extra" aria-label={title}>
      <CheckField label={<strong>{title}</strong>} checked={checked} onChange={onChange} />
      <p>{t(`extras.${name}.text`)}</p>
      {checked && children}
    </section>
  );
}

function PortLimits({ site, editSite }: Pick<ProjectState, 'site' | 'editSite'>) {
  const { t } = useTranslation();
  return (
    <>
      <p>{t('extras.portSecurity.limits')}</p>
      <ul className="port-limits">
        {site.zones.map((zone) => (
          <li key={zone.id}>
            <ZoneTag site={site} zoneId={zone.id} />
            <NumberField
              label={t('extras.portSecurity.limit', { zone: zone.name })}
              value={portLimit(zone)}
              schema={portLimitSchema}
              onCommit={(limit) =>
                editSite((draft) => {
                  const changed = draft.zones.find((candidate) => candidate.id === zone.id)!;
                  // The suggestion is not stored, so that it follows the number of devices.
                  if (limit === suggestPortLimit(zone)) delete changed.portLimit;
                  else changed.portLimit = limit;
                })
              }
            />
          </li>
        ))}
      </ul>
      <p className="field-hint">{t('extras.portSecurity.limitHint')}</p>
    </>
  );
}

function SnoopingNote({ site }: { site: Site }) {
  const { t } = useTranslation();
  const models = site.devices
    .filter((device) => device.role !== 'gateway')
    .map(profileOf)
    .filter((profile) => !profile.features.dhcpSnoopingConfirmed)
    .map((profile) => profile.displayName);
  if (models.length === 0) return null;
  return <p className="note note-warning">{t('extras.dhcpSnooping.models', { models: [...new Set(models)].join(', ') })}</p>;
}

/** Every bundle as two switches with a double line between them. */
function BundleFigure({ site }: { site: Site }) {
  const { t } = useTranslation();
  const known = new Set<number>();
  const bundles = site.devices.flatMap((device) =>
    bundlesOf(site, device.id)
      .filter(({ id }) => !known.has(id) && known.add(id))
      .map((bundle) => ({ ...bundle, device, peer: deviceOf(site, bundle.peer) })),
  );
  if (bundles.length === 0) return <p className="note">{t('extras.doubleLinks.none')}</p>;
  return (
    <ul className="bundles">
      {bundles.map(({ id, device, peer, ports }) => {
        const peerPorts = bundlesOf(site, peer.id).find((bundle) => bundle.id === id)!.ports;
        const speed = ports[0]!.startsWith('Gigabit') ? '1 Gbit/s' : '100 Mbit/s';
        return (
          <li key={id}>
            <span>
              <strong>{device.hostname}</strong>
              <span>{ports.map(shortPort).join(', ')}</span>
            </span>
            <span className="bundle-line">{t('extras.doubleLinks.speed', { count: ports.length, speed })}</span>
            <span>
              <strong>{peer.hostname}</strong>
              <span>{peerPorts.map(shortPort).join(', ')}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function SpanningTreeFacts({ site }: { site: Site }) {
  const { t } = useTranslation();
  const [root, second] = rootCandidates(site);
  if (!root) return null;
  return (
    <>
      <dl className="facts">
        <div>
          <dt>{t('extras.spanningTree.root')}</dt>
          <dd>{root.hostname}</dd>
        </div>
        {second && (
          <div>
            <dt>{t('extras.spanningTree.second')}</dt>
            <dd>{second.hostname}</dd>
          </div>
        )}
      </dl>
      <p className="field-hint">{t('extras.spanningTree.hint')}</p>
    </>
  );
}
