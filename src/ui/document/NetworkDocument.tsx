import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  deviceOf,
  gatewayRouter,
  hasRemoteAccess,
  managementZone,
  mayConnect,
  routingDevice,
  wanPort,
  type ProjectFile,
  type Site,
} from '../../core/model';
import { profileOf } from '../../core/profiles';
import { Faceplate } from '../Faceplate';
import { ZoneTag } from '../ZoneTag';
import { NetworkFigure } from './NetworkFigure';
import { portRanges } from './port-ranges';

interface PartProps {
  site: Site;
}

/** The whole plan on a few pages. Every sheet starts on a new page when it is printed. */
export function NetworkDocument({ project, site }: { project: ProjectFile['project']; site: Site }) {
  const { t } = useTranslation();
  return (
    <article className="document" aria-label={t('document.preview')}>
      <div className="sheet">
        <Cover name={project.name} site={site} />
      </div>
      <div className="sheet">
        <Zones site={site} />
        <Access site={site} />
        <TechnicalNetworks site={site} />
      </div>
      <div className="sheet">
        <Devices site={site} />
        <Cables site={site} />
      </div>
      <div className="sheet">
        <Ports site={site} />
      </div>
    </article>
  );
}

function Cover({ name, site }: PartProps & { name: string }) {
  const { t, i18n } = useTranslation();
  const [today] = useState(() => new Date());
  const { wan } = site;
  const facts = [
    [t('document.range'), site.addressing.supernet],
    [
      t('document.internet'),
      wan.type === 'static'
        ? t('document.internetStatic', { address: wan.address, gateway: wan.gateway })
        : t('document.internetDhcp'),
    ],
    [
      t('document.remote'),
      hasRemoteAccess(site)
        ? t('document.remoteSsh', { zone: managementZone(site)?.name })
        : t('document.remoteOff'),
    ],
  ] as const;
  return (
    <>
      <header className="document-head">
        <div>
          <p>{t('document.kind')}</p>
          <h2>{name}</h2>
          <p className="document-origin">
            {t('document.origin', { date: today.toLocaleDateString(i18n.language, { dateStyle: 'long' }) })}
          </p>
        </div>
        <dl className="facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </header>
      <h3>{t('document.diagram')}</h3>
      <NetworkFigure site={site} />
      <ul className="document-key">
        {site.zones.map((zone) => (
          <li key={zone.id}>
            <ZoneTag site={site} zoneId={zone.id} /> {t('document.vlan', { vlan: zone.vlan })}
            <span className="mono">{zone.subnet}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Table({ title, columns, note, children }: { title: string; columns: string[]; note?: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      {note && <p className="document-note">{note}</p>}
      <div className="document-table">
        <table aria-label={title}>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th key={index} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </section>
  );
}

function Zones({ site }: PartProps) {
  const { t } = useTranslation();
  const columns = ['zone', 'purpose', 'vlanShort', 'subnet', 'gateway', 'dhcp', 'dns', 'hosts'];
  return (
    <Table title={t('document.zones')} columns={columns.map((column) => t(`document.${column}`))}>
      {site.zones.map(({ id, role, vlan, subnet, gateway, dhcp, hosts }) => (
        <tr key={id}>
          <th scope="row">
            <ZoneTag site={site} zoneId={id} />
          </th>
          <td>{t(`roles.${role}`)}</td>
          <td className="mono">{vlan}</td>
          <td className="mono">{subnet}</td>
          <td className="mono">{gateway}</td>
          {dhcp.enabled ? (
            <td className="mono">{`${dhcp.start} – ${dhcp.end}`}</td>
          ) : (
            <td>{t('document.dhcpOff')}</td>
          )}
          <td className="mono document-wrap">{dhcp.enabled ? dhcp.dns.join(', ') : '–'}</td>
          <td>{hosts}</td>
        </tr>
      ))}
    </Table>
  );
}

function Access({ site }: PartProps) {
  const { t } = useTranslation();
  return (
    <Table
      title={t('document.access')}
      note={t('document.accessNote')}
      columns={[t('document.zone'), t('document.accessTo')]}
    >
      {site.zones.map(({ id, internet }) => {
        const targets = site.zones.filter((zone) => zone.id !== id && mayConnect(site, id, zone.id));
        return (
          <tr key={id}>
            <th scope="row">
              <ZoneTag site={site} zoneId={id} />
            </th>
            <td className="document-wrap">
              <span className="document-tags">
                {targets.map((zone) => (
                  <ZoneTag key={zone.id} site={site} zoneId={zone.id} />
                ))}
                {internet && <span className="zone-tag document-internet">{t('document.internet')}</span>}
                {targets.length === 0 && !internet && t('document.accessNone')}
              </span>
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

function TechnicalNetworks({ site }: PartProps) {
  const { t } = useTranslation();
  const router = gatewayRouter(site);
  const core = routingDevice(site);
  const { transit, vlans } = site;
  return (
    <section>
      <h3>{t('document.technical')}</h3>
      <dl className="document-list">
        <div>
          <dt className="mono">{t('document.vlan', { vlan: vlans.native })}</dt>
          <dd>{t('document.native')}</dd>
        </div>
        <div>
          <dt className="mono">{t('document.vlan', { vlan: vlans.parking })}</dt>
          <dd>{t('document.parking')}</dd>
        </div>
        {transit && router && core && (
          <div>
            <dt className="mono">{transit.subnet}</dt>
            <dd>
              {t('document.transit', {
                router: router.hostname,
                routerAddress: transit.routerAddress,
                switch: core.hostname,
                switchAddress: transit.switchAddress,
              })}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function Devices({ site }: PartProps) {
  const { t } = useTranslation();
  const columns = ['name', 'model', 'task', 'managementIp'];
  return (
    <Table title={t('document.devices')} columns={columns.map((column) => t(`document.${column}`))}>
      {site.devices.map((device) => {
        const routesZones = device.role === 'gateway' && routingDevice(site)?.id === device.id;
        return (
          <tr key={device.id}>
            <th scope="row">{device.hostname}</th>
            <td>{profileOf(device).displayName}</td>
            <td className="document-wrap">{t(`devices.roles.${routesZones ? 'gatewayRouting' : device.role}`)}</td>
            {device.managementIp ? (
              <td className="mono">{device.managementIp}</td>
            ) : (
              <td>{t('document.noAddress')}</td>
            )}
          </tr>
        );
      })}
    </Table>
  );
}

function Cables({ site }: PartProps) {
  const { t } = useTranslation();
  const router = gatewayRouter(site);
  const nameOf = (id: string) => deviceOf(site, id).hostname;
  const cables = [
    ...(router
      ? [{ type: 'wan', from: [t('document.provider'), '–'], to: [router.hostname, wanPort(site) ?? '–'] }]
      : []),
    ...site.links.map(({ type, a, b }) => ({ type, from: [nameOf(a.device), a.port], to: [nameOf(b.device), b.port] })),
  ];
  const columns = ['fromDevice', 'port', 'toDevice', 'port', 'cableType'];
  return (
    <Table title={t('document.cables')} columns={columns.map((column) => t(`document.${column}`))}>
      {cables.map(({ type, from, to }, index) => (
        <tr key={index}>
          <th scope="row">{from[0]}</th>
          <td className="mono">{from[1]}</td>
          <td>
            <strong>{to[0]}</strong>
          </td>
          <td className="mono">{to[1]}</td>
          <td className="document-wrap">{t(`document.cable.${type}`)}</td>
        </tr>
      ))}
    </Table>
  );
}

function Ports({ site }: PartProps) {
  const { t } = useTranslation();
  return (
    <section>
      <h3>{t('document.ports')}</h3>
      {site.devices
        .filter((device) => device.role !== 'gateway')
        .map((device) => (
          <div key={device.id} className="document-switch">
            {/* The list below says the same in words. */}
            <div aria-hidden="true">
              <Faceplate site={site} device={device} />
            </div>
            <ul aria-label={device.hostname}>
              {portRanges(site, device).map(({ name, count, zone, peer }) => (
                <li key={name}>
                  <span className="mono">{name}</span>
                  {zone && <ZoneTag site={site} zoneId={zone} />}
                  {peer && <strong>{t('document.linkTo', { device: deviceOf(site, peer).hostname })}</strong>}
                  {!zone && !peer && <span className="document-unused">{t('document.unused')}</span>}
                  {count > 1 && <span className="document-count">{t('document.count', { number: count })}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}
