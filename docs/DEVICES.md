# Device data from Packet Tracer

Read by the project owner on 2026-12-22 with `show version` and `show ip interface brief`, without extra interface modules. This settles the items marked ⚠ in section 5 of [PLAN.md](PLAN.md).

| Profile | Model reported | Software | Physical ports |
|---|---|---|---|
| `c2960-24tt` | WS-C2960-24TT-L | IOS 15.0(2)SE4, LANBASEK9 | FastEthernet0/1–24, GigabitEthernet0/1–2 |
| `c3560-24ps` | WS-C3560-24PS-E | IOS 12.2(37)SE1, ADVIPSERVICESK9 | FastEthernet0/1–24, GigabitEthernet0/1–2 |
| `c3650-24ps` | WS-C3650-24PS | IOS XE 16.3.2, ipservicesk9 | GigabitEthernet1/0/1–24, GigabitEthernet1/1/1–4 |
| `isr-1941` | CISCO1941/K9 | IOS 15.1(4)M4, ipbasek9 | GigabitEthernet0/0–1 |
| `isr-2911` | CISCO2911/K9 | IOS 15.1(4)M4, ipbasek9 | GigabitEthernet0/0–2 |
| `isr-4321` | ISR4321/K9 | IOS XE 03.16.05.S, ipbasek9 and securityk9 | GigabitEthernet0/0/0–1 |

## Added later, not yet read in Packet Tracer

Extends the list in section 5 of the plan at the owner's request. The port names come from the sources below. The owner still has to confirm them with `show ip interface brief`; after that the row moves to the table above.

| Profile | Physical ports | Source |
|---|---|---|
| `isr-1841` | FastEthernet0/0–1 | [Packet Tracer help][routers]: 2 fixed 10/100 ports |
| `isr-2811` | FastEthernet0/0–1 | [Packet Tracer help][routers]: 2 fixed 10/100 ports |
| `isr-2901` | GigabitEthernet0/0–1 | [Packet Tracer help][routers]: 2 integrated gigabit ports |
| `isr-4331` | GigabitEthernet0/0/0–1, SFP slot GigabitEthernet0/0/2 | [Cisco community][4331]: the third port needs an SFP module in Packet Tracer |
| `ie-2000` | FastEthernet1/1–8, GigabitEthernet1/1–2 | [Cisco community][ie2000]: configuration from Packet Tracer |
| `c9200l-24t` | GigabitEthernet1/0/1–24, SFP slots GigabitEthernet1/1/1–4 | [Packet Tracer help][switches] and [Cisco][9200]: numbering of the real device |

The Catalyst 9200L is only in Packet Tracer 9.2 or newer ([What's new][new]). Whether it accepts `ip routing` there is open.

Left out for now:

- Catalyst 2950-24 and 2950T-24: they may not support SSH, which every generated configuration uses.
- IE-3400, IE-9320 and PT8200: no reliable source for their port names in Packet Tracer.
- ISR 2620XM: only one Ethernet port, but the router needs two.

[routers]: https://tutorials.ptnetacad.net/help/default/devicesAndModules_routers.htm
[switches]: https://tutorials.ptnetacad.net/help/default/devicesAndModules_switches.htm
[new]: https://tutorials.ptnetacad.net/help/default/whatsNew.htm
[4331]: https://community.cisco.com/t5/switching/router-4331-in-pt-has-3-gigaethernet-ports-but-only-2-shown-in/m-p/4844323
[ie2000]: https://community.cisco.com/t5/switching/l2nat-on-ie2000-packet-tracer-help-please/td-p/3952165
[9200]: https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst9200/software/release/17-11/configuration_guide/int_hw/b_1711_int_and_hw_9200_cg/configuring_interface_characteristics.html

## Notes

- All six devices also list a `Vlan1` interface that is administratively down.
- Router ports are administratively down by default, so the generated configuration needs `no shutdown`. Switch ports are enabled by default.
- The 3650 needed power connected by hand before it could be used.
- The ISR 4321 has two free NIM slots (seen in the Physical tab).
- GigabitEthernet1/1/1–4 on the 3650 are slots for SFP modules (Cisco data sheet: 4 x 1G SFP uplinks). Without a module no cable can be connected, so the planner prefers the built-in copper ports GigabitEthernet1/0/x for links.

## Not checked yet

- Whether the empty SFP slots of the 3650 behave the same way in Packet Tracer.
- Exact Packet Tracer version. `verifiedIn` stays `null` in the profiles until it is known.
- Whether the devices accept the commands Plan2Config will generate. This is part of the acceptance test in work package 8.
