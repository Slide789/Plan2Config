import { describe, expect, test } from 'vitest';
import { generateConfigs } from '../../src/core/generate';
import { siteOf, type ProjectFile } from '../../src/core/model';
import { proposeProject, setDeviceCount } from '../../src/core/planner';
import { checkConfigs, FINDING_VARIANTS, readDevice, type DeviceStates, type Finding } from '../../src/core/verify';
import { FAULTS } from '../faults/faults';
import { exampleProject, readFixture, withSite } from '../fixtures';
import { network, NETWORK_INPUTS, NETWORK_NAMES } from '../fixtures/networks';
import { asRunningConfig, asVlanBrief } from '../fixtures/running-config';

const names = (findings: Finding[]) => findings.map(({ code, variant }) => `${code} ${variant}`);

/** Reads the reference files, so that these tests do not depend on the generator. */
function goldenTexts(name: (typeof NETWORK_NAMES)[number]): Record<string, string> {
  return Object.fromEntries(
    network(name)
      .sites.flatMap((site) => site.devices)
      .map(({ id, hostname }) => [id, readFixture(`../golden/${name}/${hostname}.cfg`)]),
  );
}

const read = (texts: Record<string, string>): DeviceStates =>
  Object.fromEntries(Object.entries(texts).map(([id, text]) => [id, readDevice(text)]));

const readGenerated = (project: ProjectFile): DeviceStates =>
  read(Object.fromEntries(generateConfigs(project).map(({ device, text }) => [device.id, text])));

describe('correct configurations', () => {
  test.each(NETWORK_NAMES)('%s: reference files have no findings', (name) => {
    expect(checkConfigs(network(name), read(goldenTexts(name)))).toEqual([]);
  });

  test.each(NETWORK_NAMES)('%s: output in the style of show running-config has no findings', (name) => {
    const states = Object.fromEntries(
      Object.entries(goldenTexts(name)).map(([id, text]) => [
        id,
        readDevice(asRunningConfig(text), id.includes('sw') ? asVlanBrief(text) : ''),
      ]),
    );
    expect(checkConfigs(network(name), states)).toEqual([]);
  });

  test('variants of the plan have no findings', () => {
    const example = exampleProject();
    const { small } = NETWORK_INPUTS;
    const variants: ProjectFile[] = [
      withSite(example, setDeviceCount(siteOf(example), 'c3560-24ps', 1)),
      proposeProject({ ...small, zones: small.zones.slice(0, 3), access: [] }),
      proposeProject({ ...small, mode: 'compact', supernet: '192.168.8.0/21' }),
      exampleProject((site) => {
        site.zones[3]!.dhcp = { enabled: true, start: '10.10.99.5', end: '10.10.99.200', dns: ['9.9.9.9'] };
        site.zones.forEach((zone) => (zone.internet = false));
      }),
    ];
    for (const project of variants) expect(checkConfigs(project, readGenerated(project))).toEqual([]);
  });
});

describe('faults', () => {
  test.each(FAULTS.map((fault) => [`${fault.expected} (${fault.network}, ${fault.device}, ${fault.find})`, fault] as const))(
    '%s',
    (_title, { expected, network: name, device, find, replace }) => {
      const texts = goldenTexts(name);
      const faulty = texts[device]!.replace(find, replace);
      expect(faulty).not.toBe(texts[device]);
      expect(names(checkConfigs(network(name), read({ ...texts, [device]: faulty })))).toContain(expected);
    },
  );

  test('every check of a configuration has at least one fault', () => {
    const covered = new Set(FAULTS.map(({ expected }) => expected.split(' ')[0]));
    const codes = Object.keys(FINDING_VARIANTS).filter((code) => /^[CD]/.test(code));
    expect(codes.filter((code) => !covered.has(code))).toEqual([]);
  });
});

test('in a bundle the port channel has to be trusted for DHCP', () => {
  const project = network('redundant');
  siteOf(project).dhcpSnooping = true;
  const texts = Object.fromEntries(generateConfigs(project).map(({ device, text }) => [device.id, text]));
  expect(checkConfigs(project, read(texts))).toEqual([]);
  const faulty = texts['sw2']!.replace(/(interface Port-channel1\n(?: .*\n)*?) ip dhcp snooping trust\n/, '$1');
  expect(names(checkConfigs(project, read({ ...texts, sw2: faulty })))).toEqual(['C12 trunk']);
});

describe('incomplete input', () => {
  const texts = goldenTexts('small');

  test('without show vlan brief the VLANs are "not checkable" instead of missing', () => {
    const findings = checkConfigs(network('small'), { sw1: readDevice(asRunningConfig(texts['sw1']!)) });
    expect(findings).toMatchObject([{ code: 'C02', variant: 'notCheckable', severity: 'hint' }]);
  });

  test('a single device is compared with the plan', () => {
    expect(checkConfigs(network('small'), read({ rt1: texts['rt1']! }))).toEqual([]);
    const other = texts['sw1']!.replace('native vlan 999', 'native vlan 998');
    expect(names(checkConfigs(network('small'), read({ sw1: other })))).toEqual(['C03 notPlanned']);
  });

  test('text without any configuration does not crash', () => {
    const findings = names(checkConfigs(network('small'), read({ rt1: '% Invalid input detected', sw1: '' })));
    expect(findings).toContain('C04 missing');
    expect(findings).toContain('C10 noVty');
  });

  test('with SSH switched off only closed lines are correct', () => {
    for (const name of NETWORK_NAMES) {
      const project = network(name);
      const withSsh = generateConfigs(project);
      siteOf(project).ssh = false;
      const states = (configs: typeof withSsh) =>
        Object.fromEntries(configs.map(({ device, text }) => [device.id, readDevice(text)]));
      expect(checkConfigs(project, states(generateConfigs(project)))).toEqual([]);
      expect(new Set(names(checkConfigs(project, states(withSsh))))).toEqual(new Set(['C10 shouldBeOff']));
    }
  });

  test('without a management zone open lines are reported', () => {
    const { small } = NETWORK_INPUTS;
    const project = proposeProject({ ...small, zones: small.zones.slice(0, 3), access: [] });
    const states = Object.fromEntries(
      generateConfigs(project).map(({ device, text }) => [
        device.id,
        readDevice(text.replace('transport input none', 'transport input ssh')),
      ]),
    );
    expect(names(checkConfigs(project, states))).toEqual(['C10 shouldBeOff', 'C10 shouldBeOff']);
  });
});
