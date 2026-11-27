import type { TagDefinition, TagModalDefinition } from "../tags";
import {
  createInfoBlock,
  createSearchableDropdown,
  createSpriteList,
} from "../util/components";
import type { SpriteThumbnailInfo } from "../util/components";

// ResourcePacks / Key from window.adventure (minimessage.umd.js)
type ResourcePacks = any;
const Key = {
  key: (namespace: string, value: string) =>
    (window as any).adventure.Key.key(namespace, value),
};

interface AtlasId {
  namespace: string;
  id: string;
}

interface TextureId {
  namespace: string;
  path: string;
}

function getResourcePacks(): ResourcePacks | null {
  return (window as any).__resourcePacks ?? null;
}

function atlasDisplay(atlas: AtlasId): string {
  return `${atlas.namespace}:${atlas.id}`;
}

function parseAtlasDisplay(display: string): AtlasId {
  const sep = display.indexOf(":");
  return {
    namespace: display.substring(0, sep),
    id: display.substring(sep + 1),
  };
}

// Thumbnails get their own object URLs: the ones handed out by
// Sprite.use() are revoked once the callback settles.
const thumbCache = new WeakMap<
  ResourcePacks,
  Map<string, Promise<SpriteThumbnailInfo | null>>
>();

function resolveThumbnail(
  packs: ResourcePacks,
  atlas: AtlasId,
  sprite: TextureId,
): Promise<SpriteThumbnailInfo | null> {
  let cache = thumbCache.get(packs);
  if (!cache) thumbCache.set(packs, (cache = new Map()));
  const id = `${atlasDisplay(atlas)};${sprite.namespace}:${sprite.path}`;
  let hit = cache.get(id);
  if (!hit) {
    const s = packs.sprite(
      Key.key(sprite.namespace, sprite.path),
      Key.key(atlas.namespace, atlas.id),
    );
    hit = s
      ? s
          .use((info: any) => ({
            url: URL.createObjectURL(info.blob),
            width: info.width,
            height: info.height,
            animation: info.animation,
          }))
          .catch(() => null)
      : Promise.resolve(null);
    cache.set(id, hit);
  }
  return hit;
}

function formatArg(namespace: string, value: string): string {
  if (namespace === "minecraft" && !value.includes(":")) {
    return value;
  }
  const raw = `${namespace}:${value}`;
  const escaped = raw.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

const toolbarIcon = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm1 2v10h14V7H5Zm2 8 3.5-4.5 2.5 3 3-4L18 15H7Z"/></svg>`;

function buildIcon(): HTMLElement {
  const wrapper = document.createElement("span");
  wrapper.className = "w-6 h-6 flex items-center justify-center";

  const parser = new DOMParser();
  const doc = parser.parseFromString(toolbarIcon, "image/svg+xml");
  const svgEl = doc.querySelector("svg");
  if (!svgEl) throw new Error("SVG parsing failed");

  wrapper.appendChild(svgEl);
  return wrapper;
}

export const spriteTag: TagDefinition = {
  id: "sprite",
  label: "Sprite",
  appearance: buildIcon(),

  modal: (): TagModalDefinition => {
    const resourcePacks = getResourcePacks();
    const atlases: AtlasId[] = resourcePacks
      ? resourcePacks.atlases.map((k: any) => ({ namespace: k.namespace(), id: k.value() }))
      : [];

    if (!resourcePacks || atlases.length === 0) {
      return {
        title: "Insert Sprite",
        render(container) {
          createInfoBlock(
            container,
            "No resource packs are loaded yet. Upload one above, then try again.",
          );
        },
        validate() {
          return false;
        },
        submit() {
          return { start: "", end: null }; // unreachable: validate() always fails
        },
      };
    }

    const atlasOptions = atlases.map(atlasDisplay);
    let spriteList: ReturnType<typeof createSpriteList<TextureId>> | null =
      null;
    let spriteListContainer: HTMLDivElement;

    function loadSpritesForAtlas(display: string | null) {
      spriteListContainer.innerHTML = "";
      spriteList = null;
      if (!display) return;

      const atlas = parseAtlasDisplay(display);
      const sprites: TextureId[] = (
        resourcePacks!.atlasSprites(Key.key(atlas.namespace, atlas.id)) ?? []
      )
        .map((k: any) => ({ namespace: k.namespace(), path: k.value() }))
        .sort((a, b) => a.path.localeCompare(b.path));

      spriteList = createSpriteList<TextureId>({
        items: sprites,
        resolve: (sprite) => resolveThumbnail(resourcePacks!, atlas, sprite),
      });
      spriteList.render(spriteListContainer);
    }

    const atlasDropdown = createSearchableDropdown({
      label: "Atlas",
      items: atlasOptions,
      placeholder: "Search atlases...",
      initial: atlasOptions.length === 1 ? atlasOptions[0] : undefined,
      onSelect: loadSpritesForAtlas,
    });

    return {
      title: "Insert Sprite",

      render(container) {
        createInfoBlock(
          container,
          "Pick the atlas the texture lives in, then the sprite itself.",
        );

        atlasDropdown.render(container);

        spriteListContainer = document.createElement("div");
        spriteListContainer.className = "mt-3";
        container.appendChild(spriteListContainer);

        // createSearchableDropdown's `initial` only sets the displayed value,
        // it doesn't fire onSelect. So if we pre-selected the only atlas,
        // load its sprites explicitly
        if (atlasOptions.length === 1) {
          loadSpritesForAtlas(atlasOptions[0]);
        }
      },

      validate() {
        return (
          atlasDropdown.isValid() && spriteList !== null && spriteList.isValid()
        );
      },

      submit() {
        const atlas = parseAtlasDisplay(atlasDropdown.getValue()!);
        const sprite = spriteList!.getValue()!;
        return {
          start: `<sprite:${formatArg(atlas.namespace, atlas.id)}:${formatArg(sprite.namespace, sprite.path)}>`,
          end: null,
        };
      },
    };
  },
};
