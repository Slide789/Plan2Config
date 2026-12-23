import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { gatewayRouter, ipSchema, routingDevice, wanPort, type Site } from '../../core/model';
import { isDhcpAddress, otherPcs, testCases, testPcs, testProvider, type OtherPc, type TestCase, type TestPc, type TestProvider } from '../../core/testplan';
import { ConfigText } from '../ConfigText';
import { TextField } from '../fields';
import { HowTo } from '../HowTo';
import { Icon } from '../Icon';
import { Meter } from '../Meter';
import { EMPTY_TEST_LOG, type StepProps, type TestLog } from '../project-state';
import { ZoneTag } from '../ZoneTag';

export function TestStep({ project, site, configs, testLogs, setTestLog }: StepProps) {
  const { t } = useTranslation();
  const testLog = testLogs[site.id] ?? EMPTY_TEST_LOG;
  if (configs.length === 0) return <p className="note">{t('configs.blocked')}</p>;

  const pcs = testPcs(site, testLog.addresses);
  const reported = Object.fromEntries(Object.entries(testLogs).map(([id, { addresses }]) => [id, addresses]));
  const others = otherPcs(project, site, reported);
  const provider = testProvider(site, project);
  const withoutPort = site.zones.filter((zone) => !pcs.some((pc) => pc.zone.id === zone.id));
  return (
    <>
      <HowTo
        steps={(['devices', 'computers', 'run'] as const).map((part) => ({
          title: t(`test.howTo.${part}.title`),
          text: t(`test.howTo.${part}.text`),
        }))}
      />
      <section>
        <h2>{t('test.computers')}</h2>
        <p>{t('test.computersIntro')}</p>
        <ul className="test-pcs">
          {pcs.map((pc) => (
            <PcCard
              key={pc.zone.id}
              site={site}
              pc={pc}
              onAddress={(address) =>
                setTestLog({ ...testLog, addresses: { ...testLog.addresses, [pc.zone.id]: address } })
              }
            />
          ))}
        </ul>
        {withoutPort.length > 0 && (
          <p className="note">{t('test.withoutPort', { zones: withoutPort.map(({ name }) => name).join(', ') })}</p>
        )}
        <ProviderSetup provider={provider} />
      </section>
      {pcs.length > 0 && <Tests site={site} pcs={pcs} others={others} provider={provider} log={testLog} onChange={setTestLog} />}
    </>
  );
}

function PcCard({ site, pc, onAddress }: { site: Site; pc: TestPc; onAddress: (address: string) => void }) {
  const { t } = useTranslation();
  const { zone, device, port, address, mask } = pc;
  return (
    <li aria-label={t('test.pc', { zone: zone.name })}>
      <h3>
        <Trans i18nKey="test.pcTitle" components={{ zone: <ZoneTag site={site} zoneId={zone.id} /> }} />
      </h3>
      <dl>
        <dt>{t('test.cable')}</dt>
        <dd>
          {device}, <span className="mono">{port}</span>
        </dd>
        <dt>{t('test.settings')}</dt>
        <dd>{t(zone.dhcp.enabled ? 'test.dhcp' : 'test.static')}</dd>
        {!zone.dhcp.enabled && (
          <>
            <dt>{t('test.address')}</dt>
            <dd className="mono">{address}</dd>
            <dt>{t('test.mask')}</dt>
            <dd className="mono">{mask}</dd>
            <dt>{t('zones.gateway')}</dt>
            <dd className="mono">{zone.gateway}</dd>
          </>
        )}
      </dl>
      {zone.dhcp.enabled && (
        <TextField
          label={t('test.received')}
          hint={t('test.receivedHint')}
          mono
          value={address}
          schema={ipSchema}
          validate={(value) => (isDhcpAddress(zone, value) ? undefined : 'notFromDhcp')}
          onCommit={onAddress}
        />
      )}
    </li>
  );
}

function ProviderSetup({ provider: { server, cables, config } }: { provider: TestProvider }) {
  const { t } = useTranslation();
  return (
    <details className="more">
      <summary>{t('test.provider.title')}</summary>
      <p>{t('test.provider.intro')}</p>
      <ol className="number-list">
        <li>{t('test.provider.place')}</li>
        {cables.map(({ port, site }) => (
          <li key={port}>
            {t('test.provider.wanCable', {
              own: port,
              device: gatewayRouter(site)?.hostname ?? '',
              port: wanPort(site) ?? '',
            })}
          </li>
        ))}
        <li>{t('test.provider.serverCable')}</li>
        <li>{t('test.provider.server', server)}</li>
        <li>{t('test.provider.config')}</li>
      </ol>
      <ConfigText text={config} />
    </details>
  );
}

interface TestsProps {
  site: Site;
  pcs: TestPc[];
  /** Computers at other sites. */
  others: OtherPc[];
  provider: TestProvider;
  log: TestLog;
  onChange: (log: TestLog) => void;
}

function Tests({ site, pcs, others, provider, log, onChange }: TestsProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string>();
  const pc = pcs.find(({ zone }) => zone.id === selected) ?? pcs[0]!;
  const tests = testCases(site, pcs, others, provider);
  const count = (list: TestCase[]) => ({
    total: list.length,
    used: list.filter(({ id }) => log.results[id]).length,
    different: list.filter(({ id }) => log.results[id] === 'different').length,
  });
  const all = count(tests);

  return (
    <section>
      <h2>{t('test.tests')}</h2>
      <div className="test-progress" role="status">
        {all.used === all.total && all.different === 0 ? (
          <p className="passed">{t('test.allExpected')}</p>
        ) : (
          <p>
            {t('test.progress', all)}
            {all.different > 0 && <strong> {t('test.different', { number: all.different })}</strong>}
          </p>
        )}
        <Meter {...all} />
      </div>
      <p>{t('test.testsIntro')}</p>
      <div className="tabs" role="group" aria-label={t('test.choosePc')}>
        {pcs.map(({ zone }) => {
          const own = count(tests.filter(({ from }) => from === zone.id));
          return (
            <button
              key={zone.id}
              type="button"
              aria-pressed={zone.id === pc.zone.id}
              onClick={() => setSelected(zone.id)}
            >
              <ZoneTag site={site} zoneId={zone.id} />
              {t('test.count', own)}
              {own.different > 0 && <span className="badge">{t('test.different', { number: own.different })}</span>}
            </button>
          );
        })}
      </div>
      <ul className="tests" aria-label={t('test.pc', { zone: pc.zone.name })}>
        {tests
          .filter(({ from }) => from === pc.zone.id)
          .map((test) => (
            <TestRow
              key={test.id}
              site={site}
              targetSite={others.find((other) => other.site.id === test.targetSite)?.site}
              pc={pc}
              test={test}
              result={log.results[test.id]}
              onResult={(result) => {
                const results = { ...log.results };
                // A second click takes the result back.
                if (results[test.id] === result) delete results[test.id];
                else results[test.id] = result;
                onChange({ ...log, results });
              }}
            />
          ))}
      </ul>
      <p className="field-hint">{t('test.kept')}</p>
    </section>
  );
}

type Result = TestLog['results'][string];

interface TestRowProps {
  site: Site;
  targetSite: Site | undefined;
  pc: TestPc;
  test: TestCase;
  result: Result | undefined;
  onResult: (result: Result) => void;
}

function TestRow({ site, targetSite, pc, test, result, onResult }: TestRowProps) {
  const { t } = useTranslation();
  const { kind, target, command, works } = test;
  const expectation = kind === 'address' ? 'range' : works ? 'works' : 'blocked';
  const range = pc.zone.dhcp.enabled ? { start: pc.zone.dhcp.start, end: pc.zone.dhcp.end } : {};
  return (
    <li className={result && `test-${result}`}>
      <div>
        <p>
          <Trans
            i18nKey={`test.kind.${kind}`}
            values={{ ...range, site: targetSite?.name }}
            components={{
              target: ['zone', 'site', 'vpn'].includes(kind) ? (
                <ZoneTag site={targetSite ?? site} zoneId={target} />
              ) : (
                <strong>{target}</strong>
              ),
            }}
          />
        </p>
        <code className="mono">{command}</code>
      </div>
      <p className={works ? 'expect-works' : 'expect-blocked'}>
        <Icon name={works ? 'check' : 'blocked'} />
        {t(`test.expect.${expectation}`)}
      </p>
      <div className="test-result" role="group" aria-label={t('test.result', { command })}>
        {(['expected', 'different'] as const).map((value) => (
          <button key={value} type="button" aria-pressed={result === value} onClick={() => onResult(value)}>
            {t(`test.results.${value}`)}
          </button>
        ))}
      </div>
      {result === 'different' && (
        <p className="test-help">
          <strong>{t('test.helpTitle')}</strong>{' '}
          {t(`test.help.${kind}.${works ? 'works' : 'blocked'}`, {
            device: pc.device,
            port: pc.port,
            routing: routingDevice(site)?.hostname,
            router: gatewayRouter(site)?.hostname,
          })}
        </p>
      )}
    </li>
  );
}
