---
title: Installation
sidebar:
  order: 1
---

:::caution
SeedGuard wirkt sich nur auf Chunks aus, die **nach** der Anwendung generiert werden. Installiere es, bevor deine Welt generiert wird. Strukturen in vorhandenen Chunks bleiben, wo sie sind, und können weiterhin den ursprünglichen Seed verraten.
:::

## Voraussetzungen

- Ein Spigot-, Paper-, Purpur- oder Folia-Server. Die unterstützten Minecraft-Versionen findest du auf [Modrinth](https://modrinth.com/plugin/buildmc-seedguard/versions).
- [ProtocolLib](https://www.spigotmc.org/resources/protocollib.1997/)

Für Minecraft 1.8.8 und 1.8.9 gibt es eine eigene **Legacy**-Version, die anders funktioniert. Wähle auf Modrinth die passende Datei.

## Schritte

1. Lade SeedGuard von [Modrinth](https://modrinth.com/plugin/buildmc-seedguard/versions) herunter.
2. Lege die `.jar`-Dateien von SeedGuard und ProtocolLib in den `plugins`-Ordner deines Servers.
3. Starte den Server.
4. Findet SeedGuard Struktur-Salts, die noch auf den Vanilla-Standardwerten stehen, ersetzt es sie in der `spigot.yml` und **stoppt den Server**. Das ist beabsichtigt.
5. Starte den Server erneut. Jetzt sind die neuen Werte aktiv.

Wenn alles passt, steht im Log:

```
SeedGuard: All structure salts look non-default. Ok.
```

:::note
Wenn SeedGuard die `spigot.yml` aktualisiert, wird die Datei neu geschrieben und kann eigene Formatierungen oder Kommentare verlieren. Lege ein Backup an, falls dir das wichtig ist.
:::

## Bestehende Welten

Um eine bereits generierte Welt zu schützen, muss sie gelöscht und neu generiert werden. Mach das nur, wenn du nichts darin brauchst, und lege vorher ein Backup an.
