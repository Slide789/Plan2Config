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
