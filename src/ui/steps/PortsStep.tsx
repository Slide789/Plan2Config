import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { assignedPorts, deviceOf, gatewayRouter, linkTypeBetween, wanPort, type Link, type PortRef, type Site } from '../../core/model';
import { assignPort, resetToSuggestions } from '../../core/planner';
import { portsOf, profileOf } from '../../core/profiles';
import { Faceplate } from '../Faceplate';
import { SelectField } from '../fields';
import type { ProjectState } from '../project-state';
import { Icon } from '../Icon';
import { zoneColor } from '../ZoneTag';

const UNUSED = '';

export function PortsStep({ site, setSite }: ProjectState) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<string>();
  // The chosen zone may have been removed in the meantime.
  const brush =
    chosen === UNUSED || site.zones.some((zone) => zone.id === chosen) ? chosen : (site.zones[0]?.id ?? UNUSED);
  const switches = site.devices.filter((device) => device.role !== 'gateway');
  const brushes = [
    ...site.zones.map(({ id, name, wiredPorts: planned }) => {
      const assigned = site.portAssignments
        .filter((assignment) => assignment.zone === id)
        .reduce((sum, assignment) => sum + assignedPorts(assignment).length, 0);
      return { id, name, count: { assigned, planned } };
    }),
    { id: UNUSED, name: t('ports.unused'), count: undefined },
  ];

  return (
    <>
      <fieldset className="brushes">
        <legend>{t('ports.brush')}</legend>
        {brushes.map(({ id, name, count }) => (
          <button
            key={id}
            type="button"
            className={`port-brush ${id === UNUSED ? 'port-unused' : zoneColor(site, id)}`}
            aria-pressed={brush === id}
            onClick={() => setChosen(id)}
          >
            {name}
            {count && (
              <span className="brush-count" title={t('ports.assignedLabel', count)}>
                {t('ports.assigned', count)}
              </span>
            )}
          </button>
        ))}
      </fieldset>
      <ul className="legend">
        <li className="legend-zone">{t('ports.legendZone')}</li>
        <li className="legend-link">{t('ports.legendLink')}</li>
        <li className="legend-unused">{t('ports.legendUnused')}</li>
      </ul>
      {switches.map((device) => (
        <Faceplate
          key={device.id}
          site={site}
          device={device}
          onPort={(port) => setSite(assignPort(site, device.id, port.name, brush || null))}
        />
      ))}
      <div className="button-row">
        <button type="button" className="quiet" onClick={() => setSite(resetToSuggestions(site, 'ports'))}>
          {t('ports.resetPorts')}
        </button>
      </div>
      <Links site={site} setSite={setSite} />
    </>
  );
}

function Links({ site, setSite }: { site: Site; setSite: ProjectState['setSite'] }) {
  const { t } = useTranslation();
  const withType = (link: Omit<Link, 'type'>): Link => ({
    ...link,
    type: linkTypeBetween(deviceOf(site, link.a.device), deviceOf(site, link.b.device)),
  });
  /** A cable that leads to another device leaves its bundle. */
  const changeEnd = (link: Link, end: 'a' | 'b', next: PortRef): Link => {
    const { bundle, ...rest } = link;
    const stays = bundle !== undefined && next.device === link[end].device;
    return withType({ ...rest, [end]: next, ...(stays ? { bundle } : {}) });
  };
  const update = (index: number, link: Link) => setSite({ ...site, links: site.links.with(index, link) });
  const [first, second] = site.devices;
  const router = gatewayRouter(site);
  const provider = wanPort(site);
  const firstPort = (id: string) => portsOf(profileOf(deviceOf(site, id)))[0]!.name;

  return (
    <>
      <h2>{t('ports.links')}</h2>
      <p>{t('ports.linksIntro')}</p>
      {router && provider && (
        <p className="wan-link">
          <Icon name="internet" />
          {t('ports.wan', { device: router.hostname, port: provider })}
        </p>
      )}
      <ul className="links">
        {site.links.map((link, index) => (
          <li key={index} aria-label={t('ports.link', { number: index + 1 })}>
            <LinkEnd
              label={t('ports.endA')}
              site={site}
              end={link.a}
              other={link.b.device}
              onChange={(end) => update(index, changeEnd(link, 'a', end))}
            />
            <LinkEnd
              label={t('ports.endB')}
              site={site}
              end={link.b}
              other={link.a.device}
              onChange={(end) => update(index, changeEnd(link, 'b', end))}
            />
            <span className="link-type">
              {t(`ports.${link.type}`)}
              {link.bundle !== undefined && ` ${t('ports.bundle', { number: link.bundle })}`}
            </span>
            <button
              type="button"
              className="quiet"
              onClick={() => setSite({ ...site, links: site.links.toSpliced(index, 1) })}
            >
              {t('ports.removeLink')}
            </button>
          </li>
        ))}
      </ul>
      <div className="button-row">
        {first && second && (
          <button
            type="button"
            onClick={() =>
              setSite({
                ...site,
                links: [
                  ...site.links,
                  withType({
                    a: { device: first.id, port: firstPort(first.id) },
                    b: { device: second.id, port: firstPort(second.id) },
                  }),
                ],
              })
            }
          >
            {t('ports.addLink')}
          </button>
        )}
        <button type="button" className="quiet" onClick={() => setSite(resetToSuggestions(site, 'links'))}>
          {t('ports.resetLinks')}
        </button>
      </div>
    </>
  );
}

function LinkEnd({
  label,
  site,
  end,
  other,
  onChange,
}: {
  label: string;
  site: Site;
  end: PortRef;
  other: string;
  onChange: (end: PortRef) => void;
}) {
  const { t } = useTranslation();
  const ports = portsOf(profileOf(deviceOf(site, end.device))).map((port) => port.name);
  // A project file can contain a port that the model does not have. Check P07 reports it.
  const options = ports.includes(end.port) ? ports : [end.port, ...ports];
  return (
    <span className="link-end">
      <SelectField
        label={label}
        value={end.device}
        options={site.devices
          .filter((device) => device.id !== other)
          .map((device) => ({ value: device.id, label: device.hostname }))}
        onChange={(device) =>
          onChange({ device, port: portsOf(profileOf(deviceOf(site, device)))[0]!.name })
        }
      />
      <SelectField
        label={t('ports.port')}
        value={end.port}
        options={options.map((name) => ({ value: name, label: name }))}
        onChange={(port) => onChange({ ...end, port })}
      />
    </span>
  );
}
