import { useTranslation } from 'react-i18next';
import { assignedPorts, linksOf, type Device, type Site } from '../core/model';
import { portsOf, profileOf, type Port } from '../core/profiles';
import { zoneColor } from './ZoneTag';

interface FaceplateProps {
  site: Site;
  device: Device;
  /** Without it, the panel is only a picture. */
  onPort?: (port: Port) => void;
}

/** Front panel of a switch. Odd ports are in the upper row, as on the real device. */
export function Faceplate({ site, device, onPort }: FaceplateProps) {
  const { t } = useTranslation();
  const profile = profileOf(device);
  const ports = portsOf(profile);
  const zoneOf = new Map(
    site.portAssignments
      .filter((assignment) => assignment.device === device.id)
      .flatMap((assignment) => assignedPorts(assignment).map((port) => [port, assignment.zone] as const)),
  );
  const linked = new Map(
    linksOf(site, device.id).map(({ own, peer }) => [
      own.port,
      site.devices.find((candidate) => candidate.id === peer.device)?.hostname ?? '',
    ]),
  );

  const groups = [...new Set(ports.map((port) => port.prefix))];
  return (
    <div className="faceplate" role="group" aria-label={device.hostname}>
      <p className="faceplate-name">
        <strong>{device.hostname}</strong> {profile.displayName}
      </p>
      <div className="faceplate-groups">
        {groups.map((prefix) => (
          <div key={prefix} className="faceplate-group">
            <p className="mono">{prefix}</p>
            <div className="faceplate-ports">
              {ports
                .filter((port) => port.prefix === prefix)
                .map((port) => {
                  const zoneId = zoneOf.get(port.name);
                  const peer = linked.get(port.name);
                  const zone = site.zones.find((candidate) => candidate.id === zoneId);
                  const use = peer
                    ? t('ports.linkTo', { device: peer })
                    : (zone?.name ?? t('ports.unused'));
                  const look = peer ? 'port-link' : zoneId ? zoneColor(site, zoneId) : 'port-unused';
                  if (!onPort) {
                    return (
                      <span key={port.name} className={`port ${look}`}>
                        {port.number}
                      </span>
                    );
                  }
                  return (
                    <button
                      key={port.name}
                      type="button"
                      className={`port ${look}`}
                      disabled={peer !== undefined}
                      aria-label={`${port.name}: ${use}`}
                      title={`${port.name}: ${use}`}
                      onClick={() => onPort(port)}
                    >
                      {port.number}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
