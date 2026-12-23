# Device data

## Read in Packet Tracer

Read by the project owner on 2026-12-22 with `show version` and `show ip interface brief`, without extra interface modules. This settles the items marked ⚠ in section 5 of [PLAN.md](PLAN.md).

| Profile | Model reported | Software | Physical ports |
|---|---|---|---|
| `c2960-24tt` | WS-C2960-24TT-L | IOS 15.0(2)SE4, LANBASEK9 | FastEthernet0/1–24, GigabitEthernet0/1–2 |
| `c3560-24ps` | WS-C3560-24PS-E | IOS 12.2(37)SE1, ADVIPSERVICESK9 | FastEthernet0/1–24, GigabitEthernet0/1–2 |
| `c3650-24ps` | WS-C3650-24PS | IOS XE 16.3.2, ipservicesk9 | GigabitEthernet1/0/1–24, GigabitEthernet1/1/1–4 |
| `isr-1941` | CISCO1941/K9 | IOS 15.1(4)M4, ipbasek9 | GigabitEthernet0/0–1 |
| `isr-2911` | CISCO2911/K9 | IOS 15.1(4)M4, ipbasek9 | GigabitEthernet0/0–2 |
| `isr-4321` | ISR4321/K9 | IOS XE 03.16.05.S, ipbasek9 and securityk9 | GigabitEthernet0/0/0–1 |

## Researched, not read in Packet Tracer by the owner

Extends the list in section 5 of the plan at the owner's request. The owner asked for online research instead of reading these devices in Packet Tracer (2026-12-23). The profiles have `"portsConfirmed": false`, and the user interface shows a note. Sources were read on 2026-12-23.

**Names seen in published output or configurations from Packet Tracer**

| Profile | Physical ports | Source |
|---|---|---|
| `isr-1841` | FastEthernet0/0–1 | [Fa0/0][1841a] and [Fa0/1][1841b] in two Packet Tracer configurations, 2 ports in the [help][routers] |
| `isr-2811` | FastEthernet0/0–1 | [`show ip interface brief`][2811] |
| `isr-4331` | GigabitEthernet0/0/0–2 | [`show ip interface brief`][4331]; port 2 needs [an SFP module][4331sfp] |
| `c2950t-24` | FastEthernet0/1–24, GigabitEthernet0/1–2 | [`show version` and configuration][2950t] |
| `ie-2000` | FastEthernet1/1–8, GigabitEthernet1/1–2 | [configuration][ie2000] |

**Model exists in Packet Tracer, names derived from Cisco documentation or a related model**

| Profile | Physical ports | Source |
|---|---|---|
| `isr-2901` | GigabitEthernet0/0–1 | 2 gigabit ports in the [help][routers], numbered like the 1941 and 2911 |
| `c2950-24` | FastEthernet0/1–24 | 10/100 switch in the [help][switches], numbered like the 2950T-24 |
| `c8200` | GigabitEthernet0/0/0–1, SFP slots GigabitEthernet0/0/2–3 | [Cisco hardware guide][8200] for the C8200-1N-4T; Packet Tracer calls its model PT8200 |
| `c9200l-24t` | GigabitEthernet1/0/1–24, SFP slots GigabitEthernet1/1/1–4 | ports in the [help][switches], numbering from [Cisco][9200] |
| `ie-3400` | SFP slots GigabitEthernet1/1–2, GigabitEthernet1/3–10 | [Packet Tracer help][prp] uses Gi1/1–4, port types from the [Cisco data sheet][3400ds] and [hardware guide][3400hw] |

Open points:

- Catalyst 9200L: only in Packet Tracer 9.2 or newer. C8200 (PT8200) and IE-3400: since 9.0 ([What's new][new]).
- Catalyst 9200L and IE-3400 can route on the real device. No source shows `ip routing` in Packet Tracer.
- Catalyst 2950: one [lab][1841a] uses `crypto key generate rsa` and SSH on it but shows no output, and its software image has no `k9` in the name. SSH may therefore not work.

Left out:

- IE-9320: 22 of its 24 device ports are SFP slots, so PCs cannot be plugged in without modules.
- ISR 2620XM: only one Ethernet port, but the router needs two.
- ISR 2621XM, 819, 829, CGR1240, IR1101 and IR8340: old or special models, not researched further.

[routers]: https://tutorials.ptnetacad.net/help/default/devicesAndModules_routers.htm
[switches]: https://tutorials.ptnetacad.net/help/default/devicesAndModules_switches.htm
[new]: https://tutorials.ptnetacad.net/help/default/whatsNew.htm
[prp]: https://tutorials.ptnetacad.net/help/default/ot_prp.htm
[1841a]: https://vimoire.com/blog/2025/configuring_router-on-a-stick_on_cisco_router_and_switch_in_packet_tracer
[1841b]: https://gist.github.com/theassyrian/56b48afdbfd1ac1ba173c350bca1dc5c
[2811]: https://community.cisco.com/t5/network-management/status-up-protocol-down-2811-router-on-cisco-packet-tracer/td-p/4403100
[4331]: https://maxstanley.uk/page/packet_tracer/2_networks_connected_via_router/
[4331sfp]: https://community.cisco.com/t5/switching/router-4331-in-pt-has-3-gigaethernet-ports-but-only-2-shown-in/m-p/4844323
[2950t]: https://dwaves.de/2026/10/07/cisco-switch-terminal-cli-scripting-language/
[ie2000]: https://community.cisco.com/t5/switching/l2nat-on-ie2000-packet-tracer-help-please/td-p/3952165
[8200]: https://www.cisco.com/c/en/us/td/docs/routers/cloud_edge/c8200/hardware_install/b-cat-8200-series-edge-platforms-hig/m-overview-c8200.html
[9200]: https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst9200/software/release/17-11/configuration_guide/int_hw/b_1711_int_and_hw_9200_cg/configuring_interface_characteristics.html
[3400ds]: https://www.cisco.com/c/en/us/products/collateral/switches/catalyst-ie3400-rugged-series/cat-ie3400-rugged-series-ds.html
[3400hw]: https://www.cisco.com/c/en/us/td/docs/switches/lan/cisco_ie3X00/Hardware/installation/guide/b_ie3x00_hig.pdf

## Optional functions in Packet Tracer

Read on 2026-12-23. The owner has not tested any of these functions yet.

| Function | What sources show |
|---|---|
| Port security with `maximum` and `violation restrict` | used in a [Packet Tracer lab][l116] of the CCNA course |
| DHCP snooping | used in the [same lab][l116]. The author of a [practice lab][snoop] could configure it on the 2960 and the 3650, but it only worked on the 2960 (`dhcpSnoopingConfirmed` in the profile) |
| `no ip dhcp snooping information option` | used in a [second practice lab][snoop2]; without it the request carries option 82 |
| `ip dhcp snooping limit rate` | [not supported][snoop] in Packet Tracer 8.0, so Plan2Config does not use it |
| EtherChannel with LACP (`channel-group ... mode active`) | used in a [Packet Tracer lab][l624] of the CCNA course |
| Spanning tree root through the priority | used in the [same lab][l624] |
| OSPF with `network ... area 0`, `router-id`, `passive-interface` | used in a [Packet Tracer lab][l271] of the CCNA course. `passive-interface default` and `redistribute static subnets` are standard IOS commands, but no source shows them in Packet Tracer |
| Site-to-site VPN (IPsec with `crypto map`) | used in [Packet Tracer labs][l1955] of the Cisco security courses on 1900 and 2900 routers. The strongest methods there are Diffie-Hellman group 5 and SHA-1. A blog post (nagareaniruddh.vercel.app) shows it on the 4321, but reports that its 2911 rejected the commands, perhaps because of the missing licence. The 1841 is also reported to work. These models have `vpnConfirmed` in the profile, nothing was found for the 2811, 2901, 4331 and Catalyst 8200 |
| `license boot module ... technology-package securityk9` | needed on 1900 and 2900 routers before they accept VPN commands, shown in the [same labs][l1955]. The 4321 already has it, see its `show version` above |
| NAT exception for the VPN with an extended access list | the usual way on IOS, no source shows it in Packet Tracer |
| PortFast and BPDU guard per port | used in the [switch security lab][l116] |

The labs do not name the switch model for every command, so it is open whether all switches in the list accept them.

[l116]: https://itexamanswers.net/11-6-1-packet-tracer-switch-security-configuration-instructions-answer.html
[l624]: https://itexamanswers.net/6-2-4-packet-tracer-configure-etherchannel-instructions-answer.html
[l1955]: https://itexamanswers.net/19-5-5-packet-tracer-configure-and-verify-a-site-to-site-ipsec-vpn-answers.html
[l271]: https://itexamanswers.net/2-7-1-packet-tracer-single-area-ospfv2-configuration-answers.html
[snoop]: https://blog.certskills.com/clab343/
[snoop2]: https://www.certskills.com/clab344/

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
