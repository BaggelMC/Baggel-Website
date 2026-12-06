---
title: How it works
sidebar:
  order: 2
---

Seed cracker mods collect information that the server reveals to every player, and use it to calculate the world seed. SeedGuard makes that information useless in three places.

## Fake hashed seed

When a player joins or respawns, Minecraft sends the first 64 bits of a SHA-256 hash of the world seed to the client. A seed cracker can hash every candidate seed itself and compare the result, so it knows right away when it has guessed correctly. SeedGuard sends a random number instead. It has nothing to do with your seed, so there is nothing to compare against. A new number is picked every time the server starts.

## Structure salts

Where structures generate depends on the world seed and a **salt** for each structure type. Almost every world uses the same salts, which is why seed crackers build them into their calculations: every located structure narrows down the seed. Changing the salts changes that point of reference.

On startup, SeedGuard checks the `world-settings.<world>.seed-*` values in `spigot.yml`. Every value still at its vanilla default is replaced with a random one. Values you have changed yourself are left alone.

## End spikes

In vanilla, the layout of the obsidian pillars in the End is calculated from the lowest 16 bits of the seed, so there are only 65,536 possible layouts. Seeing the pillars reduces the search space for a seed cracker by a factor of 65,536. SeedGuard swaps the crystal heights of two pillars (or lowers one by a block, depending on the configured mode). The result almost never matches any vanilla layout, so the pillars no longer reveal the seed.

## What changes in your world

SeedGuard slightly changes where structures and certain features generate. Terrain generation is not affected: mountains, caves and biomes are the same as without the plugin.
