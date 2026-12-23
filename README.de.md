# Plan2Config

Plant ein Cisco-Netzwerk, erzeugt daraus die Konfiguration für jedes Gerät und prüft sie gegen den Plan.

**[Plan2Config öffnen](https://slide789.github.io/Plan2Config/)** | [Full version in English](README.md)

> **Stand:** Alle Schritte funktionieren und sind automatisch getestet. Die Abnahme in Packet Tracer steht noch aus, siehe [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md). Prüfe jede Konfiguration, bevor du sie auf echten Geräten verwendest.

1. **Planen:** Ein Assistent fragt nach Bereichen, Internetanschluss, Geräten und Zugriffsrechten. VLANs, Subnetze, DHCP-Bereiche, Ports und Kabel schlägt er vor, jeder Wert lässt sich ändern.
2. **Generieren:** Jeder Router und Switch bekommt eine vollständige Konfiguration mit Erklärungen, die man ausblenden kann. Port-Security, DHCP-Snooping, gebündelte Kabel (EtherChannel) und Spanning Tree lassen sich dazuschalten. Mehrere Standorte tauschen ihre Netze über OSPF aus oder sind per VPN durch das Internet verbunden.
3. **Prüfen:** Das Tool sucht nach typischen Fehlern, im Plan, in den erzeugten Konfigurationen und in eingefügten Ausgaben echter Geräte.
4. **Testen:** Eine Checkliste aus dem Plan zeigt, welcher PC an welchen Port kommt, welche Befehle in Packet Tracer einzugeben sind und was gehen oder gesperrt sein muss.

Unterstützt werden die Router ISR 1841, 1941, 2811, 2901, 2911, 4321, 4331 und Catalyst 8200 sowie die Switches Catalyst 2950-24, 2950T-24, 2960-24TT, 3560-24PS, 3650-24PS, 9200L-24T, IE-2000 und IE-3400. Bei zehn dieser Modelle sind die Portnamen recherchiert und noch nicht in Packet Tracer geprüft, siehe [docs/DEVICES.md](docs/DEVICES.md).

Alles läuft im Browser, es werden keine Daten gesendet. Passwörter stehen nie in einer Konfiguration oder Projektdatei.

Lizenz: [MIT](LICENSE). Kein Angebot von Cisco und nicht von Cisco geprüft oder unterstützt.
