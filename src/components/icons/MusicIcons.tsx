// src/components/icons/MusicIcons.tsx
// Music icon + Music-video icon, together in ONE file.
//
//   import { MusicIcon, MusicVideoIcon } from "@/components/icons/MusicIcons";
//   <MusicIcon size={26} />                    // original artwork
//   <MusicVideoIcon size={26} color="#fff" />  // optional tint
//
// Need the raw image (e.g. for a list that takes `source`)? Use
// MUSIC_ICON_SOURCE / MUSIC_VIDEO_ICON_SOURCE.
import React from "react";
import { Image, ImageStyle, StyleProp } from "react-native";

export const MUSIC_ICON_SOURCE = require("../../../assets/icons/song.png");
export const MUSIC_VIDEO_ICON_SOURCE = require("../../../assets/images/music-video.webp");

type Props = {
  size?: number;
  /** Optional tint. Leave undefined to keep the icon's own colours. */
  color?: string;
  style?: StyleProp<ImageStyle>;
};

const makeIcon =
  (source: number) =>
  ({ size = 24, color, style }: Props) => (
    <Image
      source={source}
      resizeMode="contain"
      fadeDuration={0}
      style={[{ width: size, height: size }, color ? { tintColor: color } : null, style]}
    />
  );

export const MusicIcon = makeIcon(MUSIC_ICON_SOURCE);
export const MusicVideoIcon = makeIcon(MUSIC_VIDEO_ICON_SOURCE);
