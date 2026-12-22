import { useTranslation } from 'react-i18next';
import {
  hostsSchema,
  ipSchema,
  reserveSchema,
  subnetSchema,
  vlanSchema,
  wiredPortsSchema,
  zoneNameSchema,
  type Site,
  type Zone,
} from '../../core/model';
import { addZone, defaultDhcp, resetToSuggestions } from '../../core/planner';
import { addressUsage } from '../address-usage';
import { CheckField, NumberField, SelectField, TextField } from '../fields';
import { Meter } from '../Meter';
import type { ProjectState } from '../project-state';
import { zoneColor } from '../ZoneTag';

const ROLES = ['user', 'guest', 'server', 'management'] as const;

/** Zone names end up in configurations, so umlauts and spaces are replaced. */
export const toConfigName = (text: string): string =>
  text
    .trim()
    .toUpperCase()
    .replaceAll('Ä', 'AE')
    .replaceAll('Ö', 'OE')
    .replaceAll('Ü', 'UE')
    .replaceAll('ẞ', 'SS')
    .replace(/\s+/g, '-');

function unusedName(site: Site): string {
  let number = 1;
  while (site.zones.some((zone) => zone.name === `ZONE-${number}`)) number++;
  return `ZONE-${number}`;
}

export function ZonesStep({ site, setSite, editSite }: ProjectState) {
  const { t } = useTranslation();
  return (
    <>
      <ul className="zones">
        {site.zones.map((zone) => (
          <ZoneCard key={zone.id} zone={zone} site={site} editSite={editSite} />
        ))}
      </ul>
      <div className="button-row">
        <button
          type="button"
          onClick={() => setSite(addZone(site, { name: unusedName(site), role: 'user', hosts: 10, wiredPorts: 4 }))}
        >
          {t('zones.add')}
        </button>
        <button type="button" className="quiet" onClick={() => setSite(resetToSuggestions(site, 'addresses'))}>
          {t('zones.reset')}
        </button>
      </div>
    </>
  );
}

function ZoneCard({ zone, site, editSite }: { zone: Zone; site: Site; editSite: ProjectState['editSite'] }) {
  const { t } = useTranslation();
  const edit = (change: (draft: Zone) => void) =>
    editSite((draft) => change(draft.zones.find((candidate) => candidate.id === zone.id)!));
  const isNameTaken = (name: string) =>
    site.zones.some((other) => other.id !== zone.id && other.name.toUpperCase() === name) ? 'nameTaken' : undefined;

  const usage = addressUsage(site, zone);

  return (
    <li className={`zone ${zoneColor(site, zone.id)}`} aria-label={zone.name}>
      <div className="zone-main">
        <TextField
          label={t('zones.name')}
          value={zone.name}
          schema={zoneNameSchema}
          normalize={toConfigName}
          validate={isNameTaken}
          onCommit={(name) => edit((draft) => (draft.name = name))}
        />
        <SelectField
          label={t('zones.role')}
          value={zone.role}
          options={ROLES.map((role) => ({ value: role, label: t(`roles.${role}`) }))}
          onChange={(role) => edit((draft) => (draft.role = role))}
        />
        <NumberField
          label={t('zones.hosts')}
          value={zone.hosts}
          schema={hostsSchema}
          onCommit={(hosts) => edit((draft) => (draft.hosts = hosts))}
        />
        <NumberField
          label={t('zones.reserve')}
          value={zone.reservePercent}
          schema={reserveSchema}
          onCommit={(reserve) => edit((draft) => (draft.reservePercent = reserve))}
        />
        <NumberField
          label={t('zones.wiredPorts')}
          value={zone.wiredPorts}
          schema={wiredPortsSchema}
          onCommit={(ports) => edit((draft) => (draft.wiredPorts = ports))}
        />
      </div>
      <dl className="facts">
        <div>
          <dt>{t('zones.vlanShort')}</dt>
          <dd className="mono">{zone.vlan}</dd>
        </div>
        <div>
          <dt>{t('zones.subnet')}</dt>
          <dd className="mono">{zone.subnet}</dd>
        </div>
        <div>
          <dt>{t('zones.gateway')}</dt>
          <dd className="mono">{zone.gateway}</dd>
        </div>
        <div>
          <dt>{t('zones.dhcpShort')}</dt>
          <dd>{t(zone.dhcp.enabled ? 'zones.dhcpOn' : 'zones.dhcpOff')}</dd>
        </div>
        <div>
          <dt>{t('zones.usage')}</dt>
          <dd>
            {t('addressPlan.usage', usage)}
            <Meter {...usage} />
          </dd>
        </div>
      </dl>
      <details className="more">
        <summary>{t('zones.addresses')}</summary>
        <div className="form-grid">
          <NumberField
            label={t('zones.vlan')}
            value={zone.vlan}
            schema={vlanSchema}
            onCommit={(vlan) => edit((draft) => (draft.vlan = vlan))}
          />
          <TextField
            label={t('zones.subnet')}
            value={zone.subnet}
            schema={subnetSchema}
            onCommit={(subnet) => edit((draft) => (draft.subnet = subnet))}
            mono
          />
          <TextField
            label={t('zones.gateway')}
            value={zone.gateway}
            schema={ipSchema}
            onCommit={(gateway) => edit((draft) => (draft.gateway = gateway))}
            mono
          />
        </div>
        <CheckField
          label={t('zones.dhcp')}
          checked={zone.dhcp.enabled}
          onChange={(enabled) => edit((draft) => (draft.dhcp = enabled ? defaultDhcp(draft) : { enabled: false }))}
        />
        {zone.dhcp.enabled && <DhcpFields dhcp={zone.dhcp} edit={edit} />}
      </details>
      <button
        type="button"
        className="quiet"
        onClick={() =>
          editSite((draft) => (draft.zones = draft.zones.filter((candidate) => candidate.id !== zone.id)))
        }
      >
        {t('zones.remove', { zone: zone.name })}
      </button>
    </li>
  );
}

type EnabledDhcp = Extract<Zone['dhcp'], { enabled: true }>;

function DhcpFields({ dhcp, edit }: { dhcp: EnabledDhcp; edit: (change: (draft: Zone) => void) => void }) {
  const { t } = useTranslation();
  const set = (values: Partial<EnabledDhcp>) => edit((draft) => (draft.dhcp = { ...dhcp, ...values }));
  return (
    <div className="form-grid">
      <TextField
        label={t('zones.dhcpStart')}
        value={dhcp.start}
        schema={ipSchema}
        onCommit={(start) => set({ start })}
        mono
      />
      <TextField label={t('zones.dhcpEnd')} value={dhcp.end} schema={ipSchema} onCommit={(end) => set({ end })} mono />
      <TextField
        label={t('zones.dns')}
        value={dhcp.dns[0]!}
        schema={ipSchema}
        onCommit={(server) => set({ dns: [server, ...dhcp.dns.slice(1)] })}
        mono
      />
    </div>
  );
}
