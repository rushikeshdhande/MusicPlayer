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
      const destDir = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/res/drawable",
      );
      fs.mkdirSync(destDir, { recursive: true });

      for (const name of ICONS) {
        fs.copyFileSync(
          path.join(root, "assets/android-icons", name),
          path.join(destDir, name),
        );
      }
      return cfg;
    },
  ]);
};