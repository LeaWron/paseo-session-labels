import { defineTranslations } from "@getpaseo/plugin/client";
import { en, zhCN } from "./resources";
export const messages = defineTranslations({
  resources: { en, "zh-CN": zhCN },
});
