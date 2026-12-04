---
title: Funktionsweise
sidebar:
  order: 2
---

Seed-Cracker-Mods sammeln Informationen, die der Server jedem Spieler preisgibt, und berechnen daraus den World-Seed. SeedGuard macht diese Informationen an drei Stellen unbrauchbar.

## Falscher Seed-Hash

Wenn ein Spieler joint oder respawnt, sendet der Server eine gehashte Version des World-Seeds. SeedGuard ersetzt sie durch eine Zufallszahl, die nichts mit deinem Seed zu tun hat. Bei jedem Serverstart wird eine neue Zahl gewählt.

## Struktur-Salts

Wo Strukturen generiert werden, hängt vom World-Seed und einem **Salt** pro Strukturtyp ab. Die Vanilla-Salts sind öffentlich bekannt, deshalb verraten schon wenige gefundene Strukturen viel über den Seed.

Beim Start prüft SeedGuard die Werte `world-settings.<welt>.seed-*` in der `spigot.yml`. Jeder Wert, der noch dem Vanilla-Standard entspricht, wird durch einen zufälligen ersetzt. Selbst geänderte Werte bleiben unangetastet.

## End-Säulen

Die Obsidiansäulen im End folgen einer festen Vanilla-Anordnung, die helfen kann, einen Seed einzugrenzen. SeedGuard ordnet sie leicht um.

## Was sich an deiner Welt ändert

SeedGuard verändert leicht, wo Strukturen und bestimmte Features generiert werden. Die Terraingenerierung bleibt gleich: Berge, Höhlen und Biome sind dieselben wie ohne das Plugin.
