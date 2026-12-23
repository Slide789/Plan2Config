# Plan2Config

Plan a Cisco network, generate the configuration for every device and check it against the plan.

**[Open Plan2Config](https://slide789.github.io/Plan2Config/)** | [Deutsche Kurzfassung](README.de.md)

![Network diagram with an ISR 2911 and three Catalyst 2960 switches](docs/images/diagram.png)

> **Status:** All steps work and are covered by automated tests. The acceptance test in Packet Tracer is still open, see [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) (German). Check every configuration before you use it on real devices.

## What it does

1. **Plan.** An assistant asks for zones such as office, guests or servers, the internet connection, the devices and who may reach whom. It suggests VLANs, subnets, DHCP ranges, ports and links. Every value can be changed.
2. **Generate.** Each router and switch gets a complete configuration: VLANs, trunks, routing, DHCP, access lists, NAT and, if you want it, SSH. Port security, DHCP snooping, bundled cables (EtherChannel) and spanning tree can be added. Each block comes with an explanation, which can be switched off.
3. **Check.** The plan and the generated configurations are checked for typical mistakes, for example a VLAN missing on a trunk or an access list in the wrong direction. You can also paste `show running-config` from a real device and compare it with the plan.
4. **Test.** A checklist made from the plan says which PC to connect where, which commands to type in Packet Tracer and what has to work or be blocked.

The user interface is available in English and German.

![Front panel of a switch, each port in the colour of its zone](docs/images/ports.png)

## Supported devices

| Model | Role |
|---|---|
| ISR 1841, 1941, 2811, 2901, 2911, 4321, 4331, Catalyst 8200 | Router: internet, NAT, routing between VLANs |
| Catalyst 2950-24, 2950T-24, 2960-24TT, IE-2000 | Layer 2 switch |
| Catalyst 3560-24PS, 3650-24PS, 9200L-24T, IE-3400 | Layer 3 switch: routing between VLANs, or used as a layer 2 switch |

The port names of six models were read in Packet Tracer. Those of the other ten come from documentation and published labs, see [docs/DEVICES.md](docs/DEVICES.md).

Up to four sites, each with one router. Routers of different sites are connected with a direct line and exchange their networks with OSPF, or they build an encrypted VPN tunnel (IPsec) through the internet.

## Privacy and security

- Everything runs in the browser. A content security policy blocks connections to any server.
- Passwords never appear in a configuration or project file. The tool shows the commands to type on the device instead.
- Pasted device output stays in memory and is never saved.

## How it works

```text
project file ─► planner ─► generator ─► configuration text ─► parser ─► verifier
     └──────────────────────────── plan ───────────────────────────────────┘
```

- The project file is the only source. Configurations are never stored, they are always generated again.
- Parser and verifier must not use code from the generator. Otherwise the check would repeat the generator's mistakes. An ESLint rule enforces this.
- Access lists are not compared as text. The verifier sends simulated packets through them and compares the result with the access table.
- Each device model is one JSON file in `src/core/profiles`.

| Folder | Content |
|---|---|
| `src/core` | Logic without user interface: model, ip, planner, profiles, generate, parse, verify, testplan |
| `src/ui` | Assistant, network diagram, configurations, report |
| `src/i18n` | All texts in English and German |
| `tests/golden` | Reference configurations for three example networks |
| `tests/faults` | Mistakes the verifier has to find |
| `examples` | The three example networks as project files |

## Development

Requires Node.js 22.12 or newer.

```bash
npm ci
npm run dev        # local development server
npm run lint       # code style and import rules
npm test           # unit tests
npm run build      # type check and production build
npx playwright install chromium
npm run test:e2e   # browser tests against the production build
```

The project plan is in [docs/PLAN.md](docs/PLAN.md) (German), device data in [docs/DEVICES.md](docs/DEVICES.md), ideas for later in [docs/IDEAS.md](docs/IDEAS.md).

## License

[MIT](LICENSE)

Not affiliated with or endorsed by Cisco.
