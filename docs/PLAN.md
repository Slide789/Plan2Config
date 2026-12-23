# Plan2Config – Projektplan

Stand: 22.12.2026 · Status: Planung abgeschlossen, noch kein Code

## 1. Worum es geht

Plan2Config ist eine Webseite, mit der man ein Cisco-Netzwerk plant, daraus die Konfiguration für jedes Gerät erzeugt und sie anschließend gegen den Plan prüft.

**Ablauf:** Planen → Generieren → Prüfen

**Zielgruppe:** Azubis und Lernende sowie Admins kleiner Firmen. Ein Umschalter blendet Erklärungen ein oder aus.

## 2. Feste Entscheidungen

| Thema | Entscheidung |
|---|---|
| Name | Plan2Config |
| Hersteller | nur Cisco, Router und Catalyst-Switches mit IOS und IOS XE |
| Nicht dabei | Nexus, ASA, Meraki |
| Plattform | Webseite ohne Server, läuft komplett im Browser, Veröffentlichung über GitHub Pages |
| Bedienung | Assistent, danach anpassbarer Netzplan |
| Automatik | Tool schlägt alles vor, jeder Wert bleibt änderbar |
| Oberfläche | Englisch als Standard, Deutsch per Umschalter |
| Configs | immer Englisch, nur ASCII-Zeichen |
| README | Englisch, dazu eine kurze deutsche Version |
| Testumgebung | Packet Tracer |
| Passwörter | nur Platzhalter, nie in Config oder Projektdatei gespeichert |
| Abhängigkeiten | Updates von Hand, keine Bots, die committen |

## 3. Der Assistent

1. **Project:** Name, privater IP-Bereich, SSH an oder aus (Standard: an), Domainname nur mit SSH
2. **Zones:** Bereiche mit Rolle (User, Guest, Server, Management), Gerätezahl, Reserve und Anzahl der Kabelanschlüsse
3. **Internet:** feste IP oder DHCP vom Provider
4. **Devices:** Modelle und Anzahl anhaken
5. **Access:** Tabelle, welcher Bereich welchen erreichen darf
6. **Ports & Links:** vorgeschlagene Portbelegung und Verkabelung

Danach folgen Netzplan, Configs, Prüfbericht und eine Checkliste mit Tests für Packet Tracer.

Gerätezahl und Kabelanschlüsse sind getrennte Angaben: Die Gerätezahl bestimmt die Größe des Subnetzes, die Anschlüsse bestimmen die Ports. Ein WLAN mit 60 Geräten braucht nur wenige Ports.

## 4. Planungsregeln

### IP-Adressen

- **Standard „readable“:** ein /24 pro VLAN, das dritte Oktett entspricht der VLAN-ID. VLAN 10 wird zu `10.10.10.0/24`.
- Passt das nicht (VLAN-ID über 255 oder mehr als 253 Geräte), nimmt das Tool das nächste freie, passend große Netz und zeigt einen Hinweis.
- **Option „compact“:** VLSM, größtes Subnetz zuerst.
- Gateway ist die erste nutzbare Adresse. `.2` bis `.50` bleiben für feste Adressen frei, DHCP beginnt bei `.51`. Bei kleineren Netzen wird anteilig gerechnet.

### VLANs

- Vorschläge in Zehnerschritten ab 10, Management ist VLAN 99.
- VLAN 1 wird nicht für Nutzdaten verwendet. 1002 bis 1005 sind reserviert.
- Trunks nutzen ein ungenutztes Native VLAN (999), auf beiden Seiten gleich.
- Freie Ports werden abgeschaltet und in ein Parkplatz-VLAN (998) gelegt.

### Wer routet?

| Auswahl | Routing zwischen VLANs | DHCP | NAT |
|---|---|---|---|
| Router + Layer-2-Switches | Router mit Subinterfaces | Router | Router |
| Router + Layer-3-Switch | Layer-3-Switch mit SVIs | Layer-3-Switch | Router |

Beim Layer-3-Switch kommt ein /30-Transitnetz zum Router dazu, außerdem eine Default-Route auf dem Switch und Rückrouten auf dem Router.

### Zugriffstabelle und ACLs

Jedes Paar aus zwei Bereichen hat einen von drei Zuständen:

- **Blocked** (Standard)
- **Both ways**
- **One way:** Nur Bereich A darf Verbindungen aufbauen.

**Wichtig:** Normale ACLs merken sich keine Verbindungen. Sperrt man B → A komplett, kommen auch die Antworten auf Verbindungen von A nicht zurück. Für „One way“ erzeugt das Tool deshalb Regeln mit `established` (nur TCP) und `echo-reply` (Ping). UDP-Antworten gehen damit nicht durch, darauf weist die Oberfläche hin.

Reihenfolge der Regeln, eingehend am Gateway jedes Bereichs:

1. DHCP-Anfragen erlauben
2. Ping zum eigenen Gateway erlauben
3. erlaubte Bereiche freigeben
4. Antworten für „One way“ freigeben
5. alle übrigen internen Netze sperren
6. Internet erlauben, falls gewünscht

SSH auf die Geräte ist zusätzlich mit `access-class` auf den Management-Bereich beschränkt. SSH ist abschaltbar. Dann entfallen Domainname, SSH-Regeln und SSH-Schlüssel, und `transport input none` sperrt den Fernzugriff ganz.

## 5. Geräteprofile

Jedes Modell ist eine eigene Datei. Neue Geräte kommen dazu, ohne dass der Generator geändert wird.

| Profil | Ports | Trunk-Befehl | Layer 3 | Besonderheit |
|---|---|---|---|---|
| `c2960-24tt` | Fa0/1–24, Gi0/1–2 ⚠ | ohne `encapsulation` ✔ | nein | braucht `ip default-gateway` |
| `c3560-24ps` | Fa0/1–24, Gi0/1–2 ⚠ | erst `switchport trunk encapsulation dot1q` ✔ | ja, mit `ip routing` | |
| `c3650-24ps` | Gi1/0/1–24, Gi1/1/1–4 ⚠ | ohne `encapsulation` ✔ | ja, mit `ip routing` ✔ | Netzteil in Packet Tracer evtl. erst einbauen ⚠ |
| `isr-1941` | 2 × Gigabit ✔, Gi0/0–1 ⚠ | Subinterfaces | ja | 2 EHWIC-Slots ✔ |
| `isr-2911` | 3 × Gigabit ✔, Gi0/0–2 ⚠ | Subinterfaces | ja | 4 EHWIC-Slots ✔ |
| `isr-4321` | Gi0/0/0–1 ⚠ | Subinterfaces | ja | 2 NIM-Slots ⚠ |

✔ = in Cisco-Quellen gefunden · ⚠ = aus Fachwissen, vor dem Bauen in Packet Tracer prüfen (Arbeitspaket 0)

Beispielprofil:

```json
{
  "id": "c3560-24ps",
  "displayName": "Catalyst 3560-24PS",
  "kind": "switch",
  "os": "ios",
  "ports": [
    { "prefix": "FastEthernet0/", "from": 1, "to": 24, "use": "access" },
    { "prefix": "GigabitEthernet0/", "from": 1, "to": 2, "use": "uplink" }
  ],
  "features": {
    "layer3": true,
    "needsIpRoutingCommand": true,
    "needsTrunkEncapsulation": true,
    "nat": false,
    "dhcpServer": true
  },
  "verifiedIn": null
}
```

`verifiedIn` enthält später die Packet-Tracer-Version, in der das Profil geprüft wurde. NAT läuft in Plan2Config grundsätzlich nur auf dem Router.

## 6. Projektdatei

Der Plan ist die einzige Quelle für alles andere. Configs werden nie gespeichert, sondern immer neu daraus erzeugt.

```json
{
  "schemaVersion": 1,
  "project": { "name": "Demo Small", "domain": "example.internal" },
  "sites": [
    {
      "id": "hq",
      "name": "HQ",
      "addressing": { "supernet": "10.10.0.0/16", "mode": "readable" },
      "wan": { "type": "static", "address": "203.0.113.2/30", "gateway": "203.0.113.1" },
      "zones": [
        {
          "id": "office", "name": "OFFICE", "role": "user", "vlan": 10,
          "hosts": 20, "reservePercent": 30, "wiredPorts": 8,
          "subnet": "10.10.10.0/24", "gateway": "10.10.10.1",
          "dhcp": { "enabled": true, "start": "10.10.10.51", "end": "10.10.10.254", "dns": ["9.9.9.9"] },
          "internet": true
        },
        {
          "id": "tech", "name": "TECH", "role": "user", "vlan": 20,
          "hosts": 15, "reservePercent": 30, "wiredPorts": 8,
          "subnet": "10.10.20.0/24", "gateway": "10.10.20.1",
          "dhcp": { "enabled": true, "start": "10.10.20.51", "end": "10.10.20.254", "dns": ["9.9.9.9"] },
          "internet": true
        },
        {
          "id": "guest", "name": "GUEST", "role": "guest", "vlan": 30,
          "hosts": 60, "reservePercent": 30, "wiredPorts": 4,
          "subnet": "10.10.30.0/24", "gateway": "10.10.30.1",
          "dhcp": { "enabled": true, "start": "10.10.30.51", "end": "10.10.30.254", "dns": ["9.9.9.9"] },
          "internet": true
        },
        {
          "id": "mgmt", "name": "MGMT", "role": "management", "vlan": 99,
          "hosts": 5, "reservePercent": 30, "wiredPorts": 2,
          "subnet": "10.10.99.0/24", "gateway": "10.10.99.1",
          "dhcp": { "enabled": false },
          "internet": false
        }
      ],
      "access": [
        { "from": "office", "to": "tech", "mode": "both" },
        { "from": "mgmt", "to": "office", "mode": "oneWay" },
        { "from": "mgmt", "to": "tech", "mode": "oneWay" }
      ],
      "devices": [
        { "id": "rt1", "profile": "isr-1941", "hostname": "RT-HQ-01", "role": "gateway" },
        { "id": "sw1", "profile": "c2960-24tt", "hostname": "SW-HQ-01", "role": "access", "managementIp": "10.10.99.11" }
      ],
      "links": [
        {
          "type": "trunk",
          "a": { "device": "rt1", "port": "GigabitEthernet0/1" },
          "b": { "device": "sw1", "port": "GigabitEthernet0/1" }
        }
      ],
      "portAssignments": [
        { "device": "sw1", "prefix": "FastEthernet0/", "from": 1, "to": 8, "zone": "office" },
        { "device": "sw1", "prefix": "FastEthernet0/", "from": 9, "to": 16, "zone": "tech" },
        { "device": "sw1", "prefix": "FastEthernet0/", "from": 17, "to": 20, "zone": "guest" },
        { "device": "sw1", "prefix": "FastEthernet0/", "from": 21, "to": 22, "zone": "mgmt" }
      ]
    }
  ],
  "siteLinks": []
}
```

- `sites` ist schon jetzt eine Liste und `siteLinks` ist vorgesehen. Damit braucht Stufe 2 keinen Umbau.
- `schemaVersion` erlaubt es, ältere Projektdateien später umzuwandeln.
- Nicht aufgeführte Paare in `access` gelten als gesperrt.

## 7. Referenzausschnitt Router

So soll die Ausgabe für das Beispiel oben aussehen, hier nur der Gastbereich und NAT. **Noch nicht in Packet Tracer getestet.**

```text
interface GigabitEthernet0/0
 description WAN
 ip address 203.0.113.2 255.255.255.252
 ip nat outside
 no shutdown
!
interface GigabitEthernet0/1
 description Trunk to SW-HQ-01
 no ip address
 no shutdown
!
interface GigabitEthernet0/1.30
 description GUEST
 encapsulation dot1Q 30
 ip address 10.10.30.1 255.255.255.0
 ip nat inside
 ip access-group GUEST-IN in
!
ip dhcp excluded-address 10.10.30.1 10.10.30.50
ip dhcp pool GUEST
 network 10.10.30.0 255.255.255.0
 default-router 10.10.30.1
 dns-server 9.9.9.9
!
ip access-list extended GUEST-IN
 permit udp any eq 68 any eq 67
 permit icmp 10.10.30.0 0.0.0.255 host 10.10.30.1
 deny ip 10.10.30.0 0.0.0.255 10.10.0.0 0.0.255.255
 permit ip 10.10.30.0 0.0.0.255 any
!
ip access-list standard NAT-INSIDE
 permit 10.10.10.0 0.0.0.255
 permit 10.10.20.0 0.0.0.255
 permit 10.10.30.0 0.0.0.255
!
ip nat inside source list NAT-INSIDE interface GigabitEthernet0/0 overload
ip route 0.0.0.0 0.0.0.0 203.0.113.1
```

## 8. Prüfungen

Jede Meldung hat eine Nummer, eine Stufe (Error, Warning, Hint), eine Erklärung und einen Lösungsvorschlag.

**Plan (sofort beim Eingeben)**

| Nr. | Prüfung |
|---|---|
| P01 | Subnetze überlappen sich oder liegen außerhalb des IP-Bereichs |
| P02 | Subnetz ist zu klein für Geräte plus Reserve |
| P03 | Gateway oder DHCP-Bereich liegt nicht im Subnetz |
| P04 | VLAN-ID doppelt oder reserviert |
| P05 | mehr Anschlüsse geplant als Ports vorhanden |
| P06 | kein Gerät kann zwischen den VLANs routen |
| P07 | Port doppelt belegt oder beim Modell nicht vorhanden |

**Config (nach dem Generieren)**

| Nr. | Prüfung |
|---|---|
| C01 | VLAN fehlt auf einem Trunk |
| C02 | VLAN wird an einem Port genutzt, ist aber nicht angelegt |
| C03 | Native VLAN ist auf beiden Seiten verschieden |
| C04 | Gateway fehlt oder hat die falsche Adresse |
| C05 | DHCP-Pool verteilt das falsche Gateway |
| C06 | Bereich für feste Adressen ist nicht vom DHCP ausgenommen |
| C07 | Netz mit Internetzugang fehlt in der NAT-Regel |
| C08 | `ip nat inside` oder `ip nat outside` fehlt |
| C09 | ACL fehlt am Interface, hat die falsche Richtung oder widerspricht der Zugriffstabelle |
| C10 | Telnet ist erlaubt, SSH nicht auf Management beschränkt oder trotz Abschaltung im Plan offen |

**Echtes Gerät (eingefügte Ausgabe)**

Dieselben Prüfungen laufen gegen `show running-config`, plus Abweichungen vom Plan. Dabei gilt:

- Verglichen wird nach Bedeutung, nicht Zeile für Zeile, weil IOS Befehle umformatiert und Standardwerte ausblendet.
- VLANs stehen bei VTP im Server- oder Client-Modus normalerweise nicht in `show running-config`. Deshalb wird zusätzlich `show vlan brief` abgefragt. Fehlt sie, meldet das Tool „nicht prüfbar“ statt „fehlt“.
- SSH-Schlüssel sind in der Config nicht sichtbar und stehen daher auf einer Checkliste.
- Eingefügte Configs können Passwort-Hashes enthalten. Sie bleiben nur im Arbeitsspeicher und werden nie gespeichert.

## 9. Technik

| Aufgabe | Wahl |
|---|---|
| Sprache und Build | TypeScript, Vite |
| Oberfläche | React |
| Netzplan | React Flow (`@xyflow/react`) |
| Prüfung der Projektdatei | Zod |
| Übersetzung | i18next, Texte in `en.json` und `de.json` |
| Tests | Vitest für die Logik, Playwright für die Oberfläche |
| Prüfung und Veröffentlichung | GitHub Actions, GitHub Pages über `actions/deploy-pages` (kein `gh-pages`-Branch) |

```text
src/
  core/        reine Logik, ohne Oberfläche testbar
    model/     Projektdatei und Schema
    ip/        Subnetzberechnung
    planner/   Vorschläge für IPs, VLANs, Ports
    profiles/  ein Profil pro Gerät
    generate/  Plan → Config
    parse/     Config-Text → Struktur
    verify/    Struktur gegen Plan
  ui/          Assistent, Netzplan, Configs, Bericht
  i18n/        en.json, de.json
tests/
  golden/      Beispielnetze mit erwarteten Configs
  faults/      Configs mit eingebauten Fehlern
```

**Drei Grundregeln**

1. `verify` und `parse` dürfen nichts aus `generate` verwenden. Sonst übersieht die Prüfung die Denkfehler des Generators. Eine ESLint-Regel erzwingt das.
2. Die Seite lädt nichts von fremden Servern und sendet nichts. Eine Content-Security-Policy sichert das ab.
3. Kein Text steht fest im Code, alles kommt aus den Sprachdateien. Ein Test prüft, dass beide Sprachen vollständig sind.

## 10. Stufe 1 in Arbeitspaketen

| Nr. | Paket | Fertig, wenn |
|---|---|---|
| 0 | Repo anlegen, Gerätedaten in Packet Tracer ablesen (`show ip interface brief`, `show version`) | alle ⚠ aus Abschnitt 5 geklärt sind |
| 1 | Projektdatei und Subnetzberechnung | Beispiel aus Abschnitt 6 geladen wird, P01–P04 greifen |
| 2 | Geräteprofile und Planer | das Tool drei Beispielnetze selbst vorschlägt, P05–P07 greifen |
| 3 | Generator | Configs für alle Beispielnetze stimmen mit den Referenzen überein |
| 4 | Parser und Prüfung | je ein eingebauter Fehler für C01–C10 gefunden wird, fehlerfreie Configs keine Meldung erzeugen |
| 5 | Assistent | man ohne Vorwissen vom Start zur Config kommt |
| 6 | Netzplan | Geräte und Verbindungen sichtbar und änderbar sind |
| 7 | Erklärungen, Deutsch, Export | jeder Config-Block in beiden Sprachen erklärt ist, Download funktioniert |
| 8 | Abnahme in Packet Tracer, README, Veröffentlichung | die Abnahme unten bestanden ist |

Die Logik (1–4) entsteht vor der Oberfläche. So ist der schwierige Teil getestet, bevor Zeit ins Aussehen fließt.

### Abnahme

| Netz | Geräte |
|---|---|
| Small | 1 × 1941, 1 × 2960 |
| Medium | 1 × 2911, 3 × 2960 |
| Large | 1 × 4321, 1 × 3650, 2 × 2960 |

Für jedes Netz in Packet Tracer:

- [ ] Alle Befehle werden ohne Fehlermeldung angenommen.
- [ ] PCs bekommen per DHCP eine Adresse aus dem richtigen Netz.
- [ ] Erlaubte Pings gehen durch, gesperrte nicht.
- [ ] Bereiche mit Internetzugang erreichen einen Server hinter dem Provider-Router.
- [ ] SSH geht nur aus dem Management-Bereich, Telnet gar nicht.
- [ ] Die Ausgabe von `show running-config` besteht die Prüfung ohne Fehlalarm.

## 11. Spätere Stufen

- **Stufe 2, mehrere Standorte:** statische Routen, OSPF, Verbindungen zwischen Standorten
- **Stufe 3, Ausfallsicherheit:** Spanning Tree, EtherChannel, HSRP
- **Stufe 4, Sicherheit und Extras:** Port-Security, DHCP-Snooping, Site-to-Site-VPN, IPv6, WLAN, neuere Geräte wie der Catalyst 9200

In Stufe 1 bekommt ein Access Point nur einen passend konfigurierten Switchport.

## 12. Noch offen

- [ ] Namen „Plan2Config“ bei TMview (https://www.tmdn.org/tmview/) auf Markenrechte prüfen. Domains, npm und GitHub-Repos waren am 22.12.2026 frei.
- [ ] Lizenz bestätigen. Vorschlag: MIT.
- [ ] Hinweis in README und Fußzeile: „Not affiliated with or endorsed by Cisco.“
- [ ] Hinweis im Tool: Configs vor dem Einsatz auf echten Geräten prüfen.
