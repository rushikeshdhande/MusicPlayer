
const isDev = process.env.APP_VARIANT === "development";

export default {
  expo: {
    name: isDev ? "Music Dev" : "Music Player",
    slug: "local-music-video-player",
    version: "1.1.3",
    runtimeVersion: "1.0.7",
    userInterfaceStyle: "automatic",
    icon: "./assets/images/icon.png",

    android: {
      package: isDev
        ? "com.netease.cloudmusic.dev"
        : "com.netease.cloudmusic",

      versionCode: 14,

      adaptiveIcon: {
        foregroundImage: "./assets/images/applogo-adaptive.png",
        backgroundColor: "#000000",
      },

      permissions: [
        "android.permission.READ_MEDIA_AUDIO",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
        "android.permission.WAKE_LOCK",
        "android.permission.CAMERA",
      ],

      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: [
            {
              scheme: "https",
              host: "music-rushi.vercel.app",
              pathPrefix: "/in/song",
            },
            {
              scheme: "https",
              host: "music-rushi.vercel.app",
              pathPrefix: "/in/album",
            },
            {
              scheme: "https",
              host: "music-rushi.vercel.app",
              pathPrefix: "/in/music-video",
            },
            {
              scheme: "https",
              host: "music-rushi.vercel.app",
              pathPrefix: "/in/video",
            },
            {
              scheme: "https",
              host: "rushicdhande.vercel.app",
              pathPrefix: "/video",
            },
          ],
          category: ["BROWSABLE", "DEFAULT"],
        },
        {
          action: "VIEW",
          category: ["DEFAULT"],
          data: [
            {
              mimeType: "audio/*",
            },
            {
              mimeType: "video/*",
            },
          ],
        },
      ],
    },

    ios: {
      bundleIdentifier: "com.localmedia.player",
      supportsTablet: true,
      buildNumber: "10",
      associatedDomains: [
        "applinks:music-rushi.vercel.app",
        "applinks:rushicdhande.vercel.app",
      ],
      infoPlist: {
        UIBackgroundModes: ["audio"],
      },
    },

    plugins: [
      "./plugins/withNotificationIcons.js",
      "expo-updates",
      "expo-media-library",
      "expo-notifications",

      [
        "expo-build-properties",
        {
          android: {
            enableMinifyInReleaseBuilds: true,

            extraProguardRules:
              "-keep class expo.modules.** { *; }\n" +
              "-keep class com.facebook.react.** { *; }\n" +
              "-keep class com.swmansion.reanimated.** { *; }\n" +
              "-keep class com.swmansion.gesturehandler.** { *; }\n" +
              "-keep class com.doublesymmetry.trackplayer.** { *; }\n" +
              "-keep class com.reactnative.** { *; }\n" +
              "-dontwarn okhttp3.**\n" +
              "-dontwarn okio.**\n" +
              "-dontwarn javax.annotation.**\n" +
              "-dontwarn kotlinx.**",

            buildArchs: ["arm64-v8a"],
            enableShrinkResourcesInReleaseBuilds: true,
            targetSdkVersion: 35,
            enableProguardInReleaseBuilds: true,
            compileSdkVersion: 35,
          },
        },
      ],

      "expo-sharing",

      [
        "expo-image-picker",
        {
          cameraPermission:
            "Allow $(PRODUCT_NAME) to use your photos to set a playlist cover.",
          photosPermission:
            "Allow $(PRODUCT_NAME) to access your photos to set a playlist cover.",
          microphonePermission: false,
        },
      ],

      [
        "expo-splash-screen",
        {
          backgroundColor: "#208AEF",
          android: {
            image: "./assets/images/splash-icon.png",
            imageWidth: 76,
          },
        },
      ],

      [
        "expo-video",
        {
          supportsBackgroundPlayback: true,
          supportsPictureInPicture: true,
        },
      ],

      "expo-asset",
      "expo-font",
      "expo-status-bar",
    ],

    extra: {
      eas: {
        projectId: "5779159b-e86f-4729-b8fc-8231c0cdf612",
      },

      portfolioUrl: "https://rushicdhande.vercel.app/",
      shareBaseUrl: "https://music-rushi.vercel.app",
    },

    updates: {
      url: "https://u.expo.dev/5779159b-e86f-4729-b8fc-8231c0cdf612",
      enabled: true,
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0,

      requestHeaders: {
        "expo-channel-name": isDev
          ? "development"
          : "production",
      },
    },
  },
};
