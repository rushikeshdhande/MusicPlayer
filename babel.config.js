// E:\Music\mobile\babel.config.js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind" }],
      "nativewind/babel",
    ],
    plugins: [
      // MUST be last — Reanimated plugin must be at the end
      "react-native-reanimated/plugin",
    ],
  };
};
