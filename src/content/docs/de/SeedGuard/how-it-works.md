---
title: Funktionsweise
sidebar:
  order: 2
---

Seed-Cracker-Mods sammeln Informationen, die der Server jedem Spieler preisgibt, und berechnen daraus den World-Seed. SeedGuard macht diese Informationen an drei Stellen unbrauchbar.

## Falscher Seed-Hash

Wenn ein Spieler joint oder respawnt, sendet Minecraft die ersten 64 Bit eines SHA-256-Hashs des World-Seeds an den Client. Ein Seed-Cracker kann jeden Kandidaten selbst hashen und vergleichen und weiß so sofort, wenn er richtig geraten hat. SeedGuard sendet stattdessen eine Zufallszahl. Sie hat nichts mit deinem Seed zu tun, es gibt also nichts zu vergleichen. Bei jedem Serverstart wird eine neue Zahl gewählt.

## Struktur-Salts

Wo Strukturen generiert werden, hängt vom World-Seed und einem **Salt** pro Strukturtyp ab. Fast alle Welten benutzen dieselben Salts, deshalb setzen Seed-Cracker sie in ihren Berechnungen voraus: Jede gefundene Struktur grenzt den Seed ein. Ändert man die Salts, ändert sich dieser Bezugspunkt.

Beim Start prüft SeedGuard die Werte `world-settings.<welt>.seed-*` in der `spigot.yml`. Jeder Wert, der noch dem Vanilla-Standard entspricht, wird durch einen zufälligen ersetzt. Selbst geänderte Werte bleiben unangetastet.

## End-Säulen

In Vanilla wird die Anordnung der Obsidiansäulen im End aus den unteren 16 Bit des Seeds berechnet, es gibt also nur 65.536 mögliche Anordnungen. Wer die Säulen sieht, verkleinert den Suchraum für einen Seed-Cracker um den Faktor 65.536. SeedGuard vertauscht die Kristallhöhen zweier Säulen (oder senkt eine um einen Block, je nach Modus in der Konfiguration). Das Ergebnis passt fast nie zu einer Vanilla-Anordnung, die Säulen verraten den Seed also nicht mehr.

## Was sich an deiner Welt ändert

SeedGuard verändert leicht, wo Strukturen und bestimmte Features generiert werden. Die Terraingenerierung bleibt gleich: Berge, Höhlen und Biome sind dieselben wie ohne das Plugin.
