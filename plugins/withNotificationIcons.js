const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const ICONS = [
  "ic_star_filled.png",
  "ic_star_outline.png",
  "ic_shuffle_on.png",
  "ic_shuffle_off.png",
];

module.exports = function withNotificationIcons(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const root = cfg.modRequest.projectRoot;
      const resDir = path.join(cfg.modRequest.platformProjectRoot, "app/src/main/res");
      const drawableDir = path.join(resDir, "drawable");
      const rawDir = path.join(resDir, "raw");
      fs.mkdirSync(drawableDir, { recursive: true });
      fs.mkdirSync(rawDir, { recursive: true });

      for (const name of ICONS) {
        fs.copyFileSync(
          path.join(root, "assets/android-icons", name),
          path.join(drawableDir, name),
        );
      }

      // Stop R8 resource shrinking from removing icons that are looked up by name
      const keep = ICONS.map((n) => `@drawable/${n.replace(".png", "")}`).join(",");
      fs.writeFileSync(
        path.join(rawDir, "keep.xml"),
        `<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="${keep}" />\n`,
      );
      return cfg;
    },
  ]);
};