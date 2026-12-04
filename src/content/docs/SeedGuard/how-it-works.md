---
title: How it works
sidebar:
  order: 2
---

Seed cracker mods collect information that the server reveals to every player, and use it to calculate the world seed. SeedGuard makes that information useless in three places.

## Fake hashed seed

When a player joins or respawns, the server sends a hashed version of the world seed. SeedGuard replaces it with a random number that has nothing to do with your seed. A new number is picked every time the server starts.

## Structure salts

Where structures generate depends on the world seed and a **salt** for each structure type. Vanilla salts are public knowledge, so a few located structures say a lot about the seed.

On startup, SeedGuard checks the `world-settings.<world>.seed-*` values in `spigot.yml`. Every value still at its vanilla default is replaced with a random one. Values you have changed yourself are left alone.

## End spikes

The obsidian pillars in the End follow a fixed vanilla layout that can help narrow down a seed. SeedGuard slightly rearranges them.

## What changes in your world

SeedGuard slightly changes where structures and certain features generate. Terrain generation is not affected: mountains, caves and biomes are the same as without the plugin.
