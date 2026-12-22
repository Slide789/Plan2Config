import { useTranslation } from 'react-i18next';
import type { Site } from '../core/model';
import { addressRange, addressUsage } from './address-usage';
import { Meter } from './Meter';
import { ZoneTag } from './ZoneTag';

/** Shows how the address range is divided between the zones. */
export function AddressPlan({ site }: { site: Site }) {
  const { t } = useTranslation();
  return (
    <section>
      <h2 id="address-plan">{t('addressPlan.title')}</h2>
      <div className="table-scroll">
        <table className="address-plan" aria-labelledby="address-plan">
          <thead>
            <tr>
              <th scope="col">{t('addressPlan.zone')}</th>
              <th scope="col">{t('zones.vlanShort')}</th>
              <th scope="col">{t('addressPlan.subnet')}</th>
              <th scope="col">{t('zones.gateway')}</th>
              <th scope="col">{t('addressPlan.range')}</th>
              <th scope="col">{t('addressPlan.used')}</th>
            </tr>
          </thead>
          <tbody>
            {site.zones.map((zone) => {
              const usage = addressUsage(site, zone);
              return (
                <tr key={zone.id}>
                  <th scope="row">
                    <ZoneTag site={site} zoneId={zone.id} />
                  </th>
                  <td className="mono">{zone.vlan}</td>
                  <td className="mono">{zone.subnet}</td>
                  <td className="mono">{zone.gateway}</td>
                  <td className="mono">{addressRange(zone)}</td>
                  <td>
                    {t('addressPlan.usage', usage)}
                    <Meter {...usage} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
