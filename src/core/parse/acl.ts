import { isIp } from '../ip';
import type { AclAddress, AclEntry, PortMatch } from './types';

/** IOS replaces well-known port numbers with names. */
const PORT_NAMES: Record<string, number> = {
  'ftp-data': 20,
  ftp: 21,
  '22': 22,
  ssh: 22,
  telnet: 23,
  smtp: 25,
  domain: 53,
  bootps: 67,
  bootpc: 68,
  tftp: 69,
  www: 80,
  pop3: 110,
  ntp: 123,
  snmp: 161,
  snmptrap: 162,
  syslog: 514,
};

const ANY: AclAddress = { ip: '0.0.0.0', wildcard: '255.255.255.255' };
const OPERATORS = ['eq', 'neq', 'gt', 'lt', 'range'];

function parsePort(text: string | undefined): number | undefined {
  if (text === undefined) return undefined;
  return /^\d+$/.test(text) ? Number(text) : PORT_NAMES[text];
}

function takeAddress(words: string[]): AclAddress | undefined {
  const word = words.shift();
  if (word === 'any') return ANY;
  if (word === 'host') {
    const ip = words.shift();
    return ip && isIp(ip) ? { ip, wildcard: '0.0.0.0' } : undefined;
  }
  if (!word || !isIp(word)) return undefined;
  // Standard lists may contain a single address without wildcard mask.
  const wildcard = words[0] && isIp(words[0]) ? words.shift()! : '0.0.0.0';
  return { ip: word, wildcard };
}

function takePort(words: string[]): PortMatch | undefined | 'invalid' {
  if (!words[0] || !OPERATORS.includes(words[0])) return undefined;
  const operator = words.shift() as PortMatch['operator'];
  const ports: number[] = [];
  const maximum = operator === 'range' ? 2 : operator === 'eq' || operator === 'neq' ? 10 : 1;
  while (ports.length < maximum) {
    const port = parsePort(words[0]);
    if (port === undefined) break;
    ports.push(port);
    words.shift();
  }
  return ports.length === 0 || (operator === 'range' && ports.length !== 2) ? 'invalid' : { operator, ports };
}

/** Parses one line of a standard or extended access list, without the name of the list. */
export function parseAclEntry(line: string, kind: 'standard' | 'extended'): AclEntry | undefined {
  const words = line.replace(/\(\d+ match(\(?es\)?)?\)/, '').trim().split(/\s+/);
  if (/^\d+$/.test(words[0] ?? '')) words.shift(); // sequence number
  const action = words.shift();
  if (action !== 'permit' && action !== 'deny') return undefined;

  const unsupported: AclEntry = { action, protocol: 'ip', source: ANY, destination: ANY, unsupported: line.trim() };
  const protocol = kind === 'standard' ? 'ip' : words.shift();
  const source = takeAddress(words);
  if (!protocol || !source) return unsupported;
  if (kind === 'standard') {
    const rest = words.filter((word) => word !== 'log');
    return rest.length > 0 ? unsupported : { action, protocol, source, destination: ANY };
  }

  const sourcePort = takePort(words);
  const destination = takeAddress(words);
  const destinationPort = takePort(words);
  if (!destination || sourcePort === 'invalid' || destinationPort === 'invalid') return unsupported;
  const entry: AclEntry = { action, protocol, source, destination };
  if (sourcePort) entry.sourcePort = sourcePort;
  if (destinationPort) entry.destinationPort = destinationPort;
  for (const word of words) {
    if (word === 'established' && protocol === 'tcp') entry.established = true;
    else if ((word === 'echo' || word === 'echo-reply') && protocol === 'icmp') entry.icmpType = word;
    else if (word !== 'log') return unsupported;
  }
  return entry;
}
