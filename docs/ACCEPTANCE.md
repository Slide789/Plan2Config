# Abnahme in Packet Tracer

Diese Anleitung prüft die drei Netze aus Abschnitt 10 von [PLAN.md](PLAN.md). Bisher hat noch niemand die erzeugten Konfigurationen in Packet Tracer ausgeführt. Trag das Ergebnis unten in die Tabelle ein.

Der Schritt **Testen** auf der Webseite zeigt dieselben Tests passend zu deinem eigenen Plan, zum Abhaken. Ports und feste Adressen der PCs können dort anders sein als hier, beides funktioniert.

## 1. Vorbereitung für jedes Netz

1. Leg in Packet Tracer ein leeres Projekt an und stell die Geräte aus der Tabelle des Netzes auf. Beim 3650 musst du zuerst den Strom anschließen.
2. Öffne in Plan2Config über **Projekt öffnen** die passende Datei aus dem Ordner [`examples`](../examples).
3. Verkabele die Geräte wie im Abschnitt des Netzes. Nimm **Copper Straight-Through** zwischen Router und Switch sowie zwischen PC und Switch, **Copper Cross-Over** zwischen zwei Switches.
4. Bau den Provider auf (Abschnitt 2).
5. Öffne bei jedem Gerät den Tab **CLI**. Beantworte beim Router die Frage nach dem „initial configuration dialog“ mit `no`. Gib `enable` und `configure terminal` ein.
6. Kopiere in Plan2Config im Schritt **Konfigurationen** die Konfiguration des Geräts und füge sie mit **Paste** ein.
7. Lies die Ausgabe durch. Jede Zeile mit `%` (zum Beispiel `% Invalid input detected`) ist ein Fehler: Notier Gerät, Befehl und Meldung.
8. Gib danach die Befehle aus dem Abschnitt **Zum Schluss: Passwörter, SSH-Schlüssel und Speichern** ein. Nimm für den Test einfache Passwörter, die du sonst nirgends verwendest.
9. Warte etwa eine Minute, bis alle Verbindungen grün sind.

## 2. Provider

Der Provider besteht aus einem 2911 (Name `ISP`) und einem Server. Er ist in allen drei Netzen gleich.

| Kabel | von | nach |
|---|---|---|
| Cross-Over | Server FastEthernet0 | ISP GigabitEthernet0/1 |
| Cross-Over | ISP GigabitEthernet0/0 | WAN-Port deines Routers |

Der WAN-Port ist beim 1941 und 2911 `GigabitEthernet0/0`, beim 4321 `GigabitEthernet0/0/0`.

Konfiguration für `ISP`, einzufügen nach `enable` und `configure terminal`:

```text
hostname ISP
interface GigabitEthernet0/0
 ip address 203.0.113.1 255.255.255.252
 no shutdown
interface GigabitEthernet0/1
 ip address 198.51.100.1 255.255.255.0
 no shutdown
ip dhcp excluded-address 203.0.113.1
ip dhcp pool CUSTOMER
 network 203.0.113.0 255.255.255.252
 default-router 203.0.113.1
end
```

Server unter **Desktop → IP Configuration**: Adresse `198.51.100.10`, Maske `255.255.255.0`, Gateway `198.51.100.1`.

Der ISP hat absichtlich keine Route zu den privaten Netzen. Ein Ping zum Server klappt also nur, wenn NAT funktioniert.

## 3. Die drei Netze

Stell pro Bereich einen PC auf. „DHCP“ heißt: unter **Desktop → IP Configuration** auf DHCP umschalten und die Adresse vergleichen.

### Small (`examples/small.json`)

Geräte: 1 × 1941 (`RT-HQ-01`), 1 × 2960-24TT (`SW-HQ-01`)

Kabel: `RT-HQ-01` Gi0/1 – `SW-HQ-01` Gi0/1

| PC | Port an SW-HQ-01 | Adresse | Gateway |
|---|---|---|---|
| OFFICE | Fa0/1 | DHCP, erwartet 10.10.10.51 oder höher | 10.10.10.1 |
| TECH | Fa0/9 | DHCP, erwartet 10.10.20.51 oder höher | 10.10.20.1 |
| GUEST | Fa0/17 | DHCP, erwartet 10.10.30.51 oder höher | 10.10.30.1 |
| MGMT | Fa0/21 | fest: 10.10.99.20, Maske 255.255.255.0 | 10.10.99.1 |

| Ping von | nach | erwartet |
|---|---|---|
| OFFICE | TECH | geht |
| TECH | OFFICE | geht |
| MGMT | OFFICE, TECH | geht |
| OFFICE, TECH | MGMT | gesperrt |
| GUEST | OFFICE, TECH, MGMT | gesperrt |
| MGMT | GUEST | gesperrt |
| OFFICE, TECH, GUEST | Server 198.51.100.10 | geht |
| MGMT | Server 198.51.100.10 | gesperrt |

SSH-Ziele: 10.10.99.1 (Router), 10.10.99.11 (Switch)

### Medium (`examples/medium.json`)

Geräte: 1 × 2911 (`RT-HQ-01`), 3 × 2960-24TT (`SW-HQ-01` bis `SW-HQ-03`)

Kabel:

- `RT-HQ-01` Gi0/1 – `SW-HQ-01` Gi0/1
- `SW-HQ-01` Gi0/2 – `SW-HQ-02` Gi0/1
- `SW-HQ-02` Gi0/2 – `SW-HQ-03` Gi0/1

| PC | Port | Adresse | Gateway |
|---|---|---|---|
| OFFICE | SW-HQ-01 Fa0/1 | DHCP, erwartet 10.10.10.51 oder höher | 10.10.10.1 |
| TECH | SW-HQ-02 Fa0/7 | DHCP, erwartet 10.10.20.51 oder höher | 10.10.20.1 |
| GUEST | SW-HQ-02 Fa0/19 | DHCP, erwartet 10.10.30.51 oder höher | 10.10.30.1 |
| SERVER | SW-HQ-03 Fa0/1 | fest: 10.10.40.10, Maske 255.255.255.0 | 10.10.40.1 |
| MGMT | SW-HQ-03 Fa0/5 | fest: 10.10.99.20, Maske 255.255.255.0 | 10.10.99.1 |

| Ping von | nach | erwartet |
|---|---|---|
| OFFICE | SERVER | geht |
| SERVER | OFFICE | gesperrt |
| TECH | SERVER | geht |
| SERVER | TECH | geht |
| MGMT | SERVER | geht |
| SERVER | MGMT | gesperrt |
| OFFICE | TECH | gesperrt |
| GUEST | OFFICE, TECH, SERVER, MGMT | gesperrt |
| OFFICE, TECH, GUEST, SERVER | Server 198.51.100.10 | geht |
| MGMT | Server 198.51.100.10 | gesperrt |

SSH-Ziele: 10.10.99.1 (Router), 10.10.99.11, 10.10.99.12 und 10.10.99.13 (Switches)

### Large (`examples/large.json`)

Geräte: 1 × 4321 (`RT-HQ-01`), 1 × 3650-24PS (`SW-HQ-01`), 2 × 2960-24TT (`SW-HQ-02`, `SW-HQ-03`)

Kabel:

- `RT-HQ-01` Gi0/0/1 – `SW-HQ-01` Gi1/0/24 (Straight-Through)
- `SW-HQ-01` Gi1/0/23 – `SW-HQ-02` Gi0/1
- `SW-HQ-01` Gi1/0/22 – `SW-HQ-03` Gi0/1

Der Router bekommt seine WAN-Adresse hier per DHCP vom ISP. `show ip interface brief` muss am Port Gi0/0/0 die Adresse 203.0.113.2 zeigen, `show ip route` eine Default-Route.

| PC | Port | Adresse | Gateway |
|---|---|---|---|
| OFFICE | SW-HQ-02 Fa0/1 | DHCP, erwartet 10.10.2.51 oder höher | 10.10.2.1 |
| GUEST | SW-HQ-03 Fa0/1 | DHCP, erwartet 10.10.0.51 oder höher, Maske 255.255.254.0 | 10.10.0.1 |
| SERVER | SW-HQ-03 Fa0/7 | fest: 10.10.3.10, Maske 255.255.255.224 | 10.10.3.1 |
| MGMT | SW-HQ-03 Fa0/19 | fest: 10.10.3.40, Maske 255.255.255.240 | 10.10.3.33 |

| Ping von | nach | erwartet |
|---|---|---|
| OFFICE | SERVER | geht |
| SERVER | OFFICE | geht |
| MGMT | OFFICE, SERVER | geht |
| OFFICE, SERVER | MGMT | gesperrt |
| GUEST | OFFICE, SERVER, MGMT | gesperrt |
| OFFICE, GUEST, SERVER | Server 198.51.100.10 | geht |
| MGMT | Server 198.51.100.10 | gesperrt |

SSH-Ziele: 10.10.3.33 (3650), 10.10.255.253 (Router), 10.10.3.43 und 10.10.3.44 (2960)

## 4. SSH und Telnet

Unter **Desktop → Command Prompt**, für jedes SSH-Ziel des Netzes:

| Von | Befehl | erwartet |
|---|---|---|
| MGMT | `ssh -l admin <Ziel>` | fragt nach dem Passwort, Anmeldung klappt |
| MGMT | `telnet <Ziel>` | keine Verbindung |
| OFFICE und GUEST | `ssh -l admin <Ziel>` | keine Verbindung |

## 5. Ausgabe prüfen

1. Führ auf jedem Gerät im privilegierten Modus `show running-config` aus, auf Switches zusätzlich `show vlan brief`.
2. Füge die Ausgaben in Plan2Config im Schritt **Prüfung** unter **Ein echtes Gerät vergleichen** ein, für alle Geräte des Netzes.
3. Es darf keine Meldung erscheinen. Falls doch, notier die Nummer (zum Beispiel C09) und heb die Ausgabe auf. Lösch vor dem Weitergeben alle Zeilen mit `secret` oder `password`.

## 6. Worauf besonders zu achten ist

Diese Punkte lassen sich ohne Packet Tracer nicht sicher beurteilen:

- `access-class SSH-ACCESS in` mit einem Namen statt einer Nummer
- `line vty 0 15` auf den Routern
- `switchport nonegotiate` auf den Switches
- die Default-Route per DHCP auf dem 4321
- `established` und `echo-reply` in den ACLs des 3650
- ob `show running-config` in Packet Tracer anders aussieht, als der Parser erwartet

## 7. Zusatzfunktionen

Teste sie erst, wenn Small ohne Fehler läuft. Der Provider aus Abschnitt 2 bleibt gleich.

### Schutz an den Ports (`examples/protected.json`)

Geräte: 1 × 1941 (`RT-HQ-01`), 2 × 2960-24TT (`SW-HQ-01`, `SW-HQ-02`)

Kabel: `RT-HQ-01` Gi0/1 – `SW-HQ-01` Gi0/1, `SW-HQ-01` Gi0/2 – `SW-HQ-02` Gi0/1

| Test | So geht es | erwartet |
|---|---|---|
| DHCP läuft weiter | PC an `SW-HQ-01` Fa0/1, auf DHCP stellen | Adresse 10.10.10.51 oder höher |
| Port-Security | An Fa0/2 einen Hub mit drei PCs hängen, feste Adressen aus 10.10.10.0/24, jeder pingt 10.10.10.1 | Zwei PCs kommen durch, der dritte nicht. `show port-security interface fa0/2` zählt Verstöße |
| DHCP-Snooping | Server an Fa0/3, dort DHCP mit einem Pool für 192.168.77.0 einschalten. Danach einen PC an Fa0/4 auf DHCP stellen | Der PC bekommt nie eine Adresse aus 192.168.77.0 |

### Ausfallsicherheit (`examples/redundant.json`)

Geräte: 1 × 2911 (`RT-HQ-01`), 1 × 3560-24PS (`SW-HQ-01`), 2 × 2960-24TT (`SW-HQ-02`, `SW-HQ-03`)

Kabel: wie im Schritt **Ports und Kabel**. Zwischen `SW-HQ-01` und `SW-HQ-02` sowie zwischen `SW-HQ-02` und `SW-HQ-03` liegen je zwei. Stell erst alle Geräte ein und steck dann die doppelten Kabel.

| Test | So geht es | erwartet |
|---|---|---|
| Bündel stehen | `show etherchannel summary` auf jedem Switch | Port-channel mit `(SU)`, beide Ports mit `(P)` |
| Kabel fällt aus | PC an `SW-HQ-03` (OFFICE) pingt dauerhaft 10.10.10.1 (`ping -t`), dann ein Kabel eines Bündels löschen | Der Ping läuft nach höchstens kurzer Pause weiter |
| Mitte des Netzes | `show spanning-tree vlan 10` auf `SW-HQ-01` | „This bridge is the root“ |
| BPDU Guard | Einen weiteren 2960 an einen OFFICE-Port stecken | Der Port wird rot (err-disabled) |

### Mehrere Standorte (`examples/sites.json`)

Geräte in der Zentrale: 1 × 2911 (`RT-HQ-01`), 1 × 2960-24TT (`SW-HQ-01`)

Geräte in der Filiale: 1 × 2911 (`RT-BR1-01`), 1 × 2960-24TT (`SW-BR1-01`), 1 × 3560-24PS (`SW-BR1-02`)

Kabel: in beiden Standorten wie im Schritt **Ports und Kabel**, dazu `RT-HQ-01` Gi0/2 – `RT-BR1-01` Gi0/2 (gekreuztes Kabel). Den Provider brauchst du hier nicht.

| Test | So geht es | erwartet |
|---|---|---|
| Router kennen sich | `show ip ospf neighbor` auf `RT-HQ-01` | Ein Nachbar mit `FULL` |
| Netze sind bekannt | `show ip route` auf `RT-HQ-01` | Zeilen mit `O E2` für 10.20.10.0 und 10.20.99.0 |
| Erlaubt | PC in OFFICE der Filiale pingt einen PC in SERVER der Zentrale | Antwort |
| Gesperrt | PC in SERVER der Zentrale pingt einen PC in OFFICE der Filiale | keine Antwort |

### VPN (`examples/vpn.json`)

Geräte in der Zentrale: 1 × 1941 (`RT-HQ-01`), 1 × 2960-24TT (`SW-HQ-01`)

Geräte in der Filiale: 1 × 1941 (`RT-BR1-01`), 1 × 2960-24TT (`SW-BR1-01`)

Internet: Bau es so nach, wie es im Schritt **Testen** unter „Internet zum Testen nachbauen“ steht. Der Provider verbindet dort beide Standorte.

Reihenfolge auf beiden Routern: erst die Lizenz einschalten und neu starten, dann die Konfiguration einfügen, dann die Befehle „Zum Schluss“ mit demselben VPN-Schlüssel.

| Test | So geht es | erwartet |
|---|---|---|
| Lizenz aktiv | `show version` | `security` mit `securityk9` |
| Tunnel entsteht | PC in OFFICE der Filiale pingt zweimal einen PC in SERVER der Zentrale | Spätestens beim zweiten Mal kommt eine Antwort |
| Daten sind verschlüsselt | `show crypto ipsec sa` auf `RT-HQ-01` | `pkts encaps` und `pkts decaps` steigen bei jedem Ping |
| Gesperrt | PC in SERVER der Zentrale pingt einen PC in OFFICE der Filiale | keine Antwort |
| Internet geht weiter | PC in OFFICE pingt den Server beim Provider | Antwort |

| Prüfung | Ergebnis |
|---|---|
| Schutz an den Ports | offen |
| Ausfallsicherheit | offen |
| Mehrere Standorte | offen |
| VPN | offen |

## 8. Ergebnis

| Prüfung | Small | Medium | Large |
|---|---|---|---|
| Alle Befehle ohne Fehlermeldung angenommen | offen | offen | offen |
| PCs bekommen per DHCP eine Adresse aus dem richtigen Netz | offen | offen | offen |
| Erlaubte Pings gehen durch, gesperrte nicht | offen | offen | offen |
| Bereiche mit Internetzugang erreichen den Server hinter dem Provider | offen | offen | offen |
| SSH nur aus dem Management-Bereich, Telnet gar nicht | offen | offen | offen |
| `show running-config` besteht die Prüfung ohne Fehlalarm | offen | offen | offen |

Packet-Tracer-Version: offen

Nach bestandener Abnahme kommt die Version in `verifiedIn` der Geräteprofile in `src/core/profiles`, und der Hinweis „noch nicht in Packet Tracer getestet“ in den Sprachdateien und in der README kann weg. Der 3560 kommt nur im Netz „Ausfallsicherheit“ vor.
