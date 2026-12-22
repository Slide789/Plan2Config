import { useTranslation } from 'react-i18next';
import { gatewayRouter, interfaceAddressSchema, ipSchema, linksOf, wanPort } from '../../core/model';
import { portsOf, profileOf } from '../../core/profiles';
import { CheckField, Choice, SelectField, TextField } from '../fields';
import type { ProjectState } from '../project-state';
import { ZoneTag } from '../ZoneTag';

/** 203.0.113.0/24 is reserved for documentation, so nobody owns these addresses. */
const EXAMPLE_WAN = { address: '203.0.113.2/30', gateway: '203.0.113.1' };

export function InternetStep({ site, editSite }: ProjectState) {
  const { t } = useTranslation();
  const { wan } = site;
  const router = gatewayRouter(site);
  const linked = new Set(router ? linksOf(site, router.id).map(({ own }) => own.port) : []);
  const freePorts = router ? portsOf(profileOf(router)).filter((port) => !linked.has(port.name)) : [];
  const currentPort = wanPort(site);

  return (
    <>
      <Choice
        legend={t('internet.type')}
        value={wan.type}
        options={(['dhcp', 'static'] as const).map((type) => ({
          value: type,
          label: t(`internet.${type}`),
          description: t(`internet.${type}Hint`),
        }))}
        onChange={(type) =>
          editSite((draft) => {
            const port = draft.wan.port ? { port: draft.wan.port } : {};
            draft.wan = type === 'dhcp' ? { type, ...port } : { type, ...EXAMPLE_WAN, ...port };
          })
        }
      />
      <div className="form-grid">
        {wan.type === 'static' && (
          <>
            <TextField
              label={t('internet.address')}
              hint={t('internet.addressHint')}
              value={wan.address}
              schema={interfaceAddressSchema}
              onCommit={(address) => editSite((draft) => (draft.wan = { ...wan, address }))}
              mono
            />
            <TextField
              label={t('internet.gateway')}
              hint={t('internet.gatewayHint')}
              value={wan.gateway}
              schema={ipSchema}
              onCommit={(gateway) => editSite((draft) => (draft.wan = { ...wan, gateway }))}
              mono
            />
          </>
        )}
        {currentPort && (
          <SelectField
            label={t('internet.port')}
            value={currentPort}
            options={[...new Set([currentPort, ...freePorts.map((port) => port.name)])].map((name) => ({
              value: name,
              label: name,
            }))}
            onChange={(port) => editSite((draft) => (draft.wan.port = port))}
          />
        )}
      </div>
      <fieldset className="checks">
        <legend>{t('internet.zones')}</legend>
        {site.zones.map((zone) => (
          <CheckField
            key={zone.id}
            label={<ZoneTag site={site} zoneId={zone.id} />}
            checked={zone.internet}
            onChange={(internet) =>
              editSite((draft) => (draft.zones.find((candidate) => candidate.id === zone.id)!.internet = internet))
            }
          />
        ))}
      </fieldset>
    </>
  );
}
