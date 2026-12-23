import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { portLimit, portLimitSchema, suggestPortLimit, type Site } from '../../core/model';
import { profileOf } from '../../core/profiles';
import { CheckField, NumberField } from '../fields';
import type { ProjectState } from '../project-state';
import { ZoneTag } from '../ZoneTag';

/** Functions that a network can do without. Each one has a switch and shows its settings only when it is on. */
export function ExtrasStep({ site, editSite }: ProjectState) {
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
