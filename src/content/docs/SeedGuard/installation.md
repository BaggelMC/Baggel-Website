---
title: Installation
sidebar:
  order: 1
---

:::caution
SeedGuard only affects chunks generated **after** it has been applied. Install it before your world is generated. Structures in existing chunks stay where they are and can still leak the original seed.
:::

## Requirements

- A Spigot, Paper, Purpur or Folia server. See [Modrinth](https://modrinth.com/plugin/buildmc-seedguard/versions) for the supported Minecraft versions.
- [ProtocolLib](https://www.spigotmc.org/resources/protocollib.1997/)

Minecraft 1.8.8 and 1.8.9 have a separate **Legacy** build, which works differently. Pick the matching file on Modrinth.

## Steps

1. Download SeedGuard from [Modrinth](https://modrinth.com/plugin/buildmc-seedguard/versions).
2. Put the SeedGuard and ProtocolLib `.jar` files into your server's `plugins` folder.
3. Start the server.
4. If SeedGuard finds structure salts that are still at their vanilla defaults, it replaces them in `spigot.yml` and **stops the server**. This is intended.
5. Start the server again. The new values are now active.

When everything is in place, the log shows:

```
SeedGuard: All structure salts look non-default. Ok.
```

:::note
When SeedGuard updates `spigot.yml`, the file is rewritten and may lose custom formatting or comments. Keep a backup if that matters to you.
:::

## Existing worlds

To protect a world that has already been generated, the world has to be deleted and generated again. Only do this if you don't need anything in it, and make a backup first.
