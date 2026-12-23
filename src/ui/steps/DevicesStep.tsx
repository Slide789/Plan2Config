import { useTranslation } from 'react-i18next';
import { hostnameSchema, ipSchema, routingDevice, type Device } from '../../core/model';
import { freeAccessPorts, setDeviceCount } from '../../core/planner';
import { profileOf, PROFILES } from '../../core/profiles';
import { Choice, TextField } from '../fields';
import { Icon } from '../Icon';
import { Meter } from '../Meter';
import type { ProjectState } from '../project-state';

const MAX_PER_MODEL = 8;
const routers = PROFILES.filter((profile) => profile.kind === 'router');
const switches = PROFILES.filter((profile) => profile.kind === 'switch');

export function DevicesStep({ project, site, setSite, editSite }: ProjectState) {
  const { t } = useTranslation();
  const router = site.devices.find((device) => device.role === 'gateway');

  const planned = site.zones.reduce((sum, zone) => sum + zone.wiredPorts, 0);
  const available = freeAccessPorts(site).reduce((sum, { ports }) => sum + ports.length, 0);

  const replaceRouter = (profile: string) => {
    if (!router) return setSite(setDeviceCount(site, profile, 1));
    editSite((draft) => {
      // Port names differ between the models, so the wiring starts from scratch.
      delete draft.wan.port;
      draft.devices.find((device) => device.id === router.id)!.profile = profile;
    });
  };

  return (
    <>
      <Choice
        legend={t('devices.router')}
        value={router?.profile ?? ''}
        options={routers.map((profile) => ({
          value: profile.id,
          label: profile.displayName,
          description: t(`devices.models.${profile.id}`),
          note: profile.portsConfirmed ? undefined : t('devices.portsResearched'),
        }))}
        onChange={replaceRouter}
      />
      <fieldset className="models">
        <legend>{t('devices.switches')}</legend>
        {switches.map((profile) => {
          const count = site.devices.filter((device) => device.profile === profile.id).length;
          const change = (next: number) => setSite(setDeviceCount(site, profile.id, next));
          return (
            <div key={profile.id} className="model">
              <span>
                <strong>{profile.displayName}</strong>
                <span>{t(`devices.models.${profile.id}`)}</span>
                {!profile.portsConfirmed && <span className="model-note">{t('devices.portsResearched')}</span>}
              </span>
              <span className="stepper">
                <button
                  type="button"
                  aria-label={t('devices.less', { model: profile.displayName })}
                  disabled={count === 0}
                  onClick={() => change(count - 1)}
                >
                  −
                </button>
                <output aria-label={t('devices.count', { model: profile.displayName })}>{count}</output>
                <button
                  type="button"
                  aria-label={t('devices.more', { model: profile.displayName })}
                  disabled={count === MAX_PER_MODEL}
                  onClick={() => change(count + 1)}
                >
                  +
                </button>
              </span>
            </div>
          );
        })}
      </fieldset>
      <p className="capacity">
        <strong>{t('devices.capacity')}</strong> {t('devices.capacityText', { planned, available })}
        <Meter used={planned} total={available} />
      </p>
      <h2>{t('devices.names')}</h2>
      <ul className="device-list">
        {site.devices.map((device) => (
          <DeviceRow
            key={device.id}
            device={device}
            devices={project.sites.flatMap(({ devices }) => devices)}
            routes={routingDevice(site)?.id === device.id}
            editSite={editSite}
          />
        ))}
      </ul>
    </>
  );
}

function DeviceRow({
  device,
  devices,
  routes,
  editSite,
}: {
  device: Device;
  /** All devices of the project, because names must be unique. */
  devices: Device[];
  /** True if this device routes between the zones. */
  routes: boolean;
  editSite: ProjectState['editSite'];
}) {
  const { t } = useTranslation();
  const edit = (change: (draft: Device) => void) =>
    editSite((draft) => change(draft.devices.find((candidate) => candidate.id === device.id)!));
  const isTaken = (name: string) =>
    devices.some((other) => other.id !== device.id && other.hostname.toUpperCase() === name.toUpperCase())
      ? 'nameTaken'
      : undefined;
  return (
    <li aria-label={device.hostname}>
      <p className="device-title">
        <Icon name={profileOf(device).kind} />
        <strong>{profileOf(device).displayName}</strong>
        <span>{t(`devices.roles.${device.role === 'gateway' && routes ? 'gatewayRouting' : device.role}`)}</span>
      </p>
      <TextField
        label={t('devices.nameOf')}
        value={device.hostname}
        schema={hostnameSchema}
        validate={isTaken}
        onCommit={(hostname) => edit((draft) => (draft.hostname = hostname))}
      />
      {device.managementIp && (
        <TextField
          label={t('devices.managementIp')}
          hint={t('devices.managementIpHint')}
          value={device.managementIp}
          schema={ipSchema}
          onCommit={(ip) => edit((draft) => (draft.managementIp = ip))}
          mono
        />
      )}
    </li>
  );
}
