import { parseConfig } from '../../src/core/parse';

/**
 * Rewrites a generated configuration the way IOS prints it: ranges are split,
 * defaults disappear, port numbers get names and VLANs are not listed.
 * This imitates a device. It does not replace the test in Packet Tracer.
 */
export function asRunningConfig(text: string): string {
  const lines = text.replace(/^vlan \d+\n name .*\n/gm, '').split('\n');
  const output: string[] = ['Building configuration...', '', 'Current configuration : 2048 bytes', '!', 'version 15.1'];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const range = /^interface range (\D+[\d/]*\/)(\d+) - (\d+)$/.exec(line);
    if (range) {
      const body: string[] = [];
      while (lines[index + 1]?.startsWith(' ')) body.push(lines[++index]!);
      for (let port = Number(range[2]); port <= Number(range[3]); port++) {
        output.push(`interface ${range[1]}${port}`, ...body, '!');
      }
    } else if (line === 'line vty 0 15') {
      const body: string[] = [];
      while (lines[index + 1]?.startsWith(' ')) body.push(lines[++index]!);
      output.push('line con 0', '!', 'line vty 0 4', ...body, 'line vty 5 15', ...body);
    } else {
      output.push(line);
    }
  }
  return output
    .filter((line) => line !== ' no shutdown')
    .join('\r\n')
    .replaceAll('eq 68', 'eq bootpc')
    .replaceAll('eq 67', 'eq bootps')
    .replace('interface Vlan', 'interface Vlan1\r\n no ip address\r\n shutdown\r\n!\r\ninterface Vlan');
}

export function asVlanBrief(text: string): string {
  const rows = Object.entries(parseConfig(text).vlans).map(
    ([id, name]) => `${id.padEnd(5)}${name.padEnd(33)}active    `,
  );
  return ['VLAN Name                             Status    Ports', '1    default                          active    ', ...rows].join(
    '\r\n',
  );
}
