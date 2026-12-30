import type { PluginServerContext } from "@getpaseo/plugin/server";
import { catalogSettings } from "./shared/labels";
export default function contribute(server: PluginServerContext) {
  server.registerSettings(catalogSettings);
  return () => {};
}
