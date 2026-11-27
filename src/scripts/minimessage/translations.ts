// Minecraft client translations are fetched from Mojang at runtime instead of
// being shipped with the site, since we may not redistribute them.
//
// Only en_us can be fetched from a browser: it lives in the client JAR on
// piston-data.mojang.com, which allows CORS. Every other locale is a launcher
// asset on resources.download.minecraft.net, which sends no CORS headers.
import { englishTranslations } from "@scripts/minimessage/mojang";

export const SUPPORTED_LOCALES: readonly string[] = ["en_us"];

class MinecraftTranslationsImpl {
  async get(locale: string): Promise<Record<string, string> | null> {
    try {
      if (locale !== "en_us") {
        throw new Error("only en_us can be fetched in the browser");
      }
      return await englishTranslations();
    } catch (err) {
      console.warn(`Could not load translations for "${locale}":`, err);
      return null;
    }
  }
}

const MinecraftTranslations = new MinecraftTranslationsImpl();
export default MinecraftTranslations;
