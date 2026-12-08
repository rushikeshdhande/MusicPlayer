import React from "react";
import { Image } from "react-native";
import Svg, { Path, Circle, Line } from "react-native-svg";

export const ICON_COLOR = "#f92c47";
export const NAVBAR_ICON_COLOR = "#98989e";
export const PLAYER_ICON_COLOR = "#fff";

type IconProps = { size?: number; color?: string };
type HeartProps = IconProps & { filled?: boolean };

// ── Player icon set from assets/icons/player/ ─────────────────────
const PLAY_PNG = require("../../../assets/icons/player/play.webp");
const PAUSE_PNG = require("../../../assets/icons/player/pause.png");
const FAST_FORWARD_PNG = require("../../../assets/icons/player/fast-forward.png");
const FAST_BACKWARD_PNG = require("../../../assets/icons/player/fast-backward.png");
const CAST_PNG = require("../../../assets/icons/player/cast.png");
const LYRICS_PNG = require("../../../assets/icons/player/lyrics.png");
const QUEUE_PNG = require("../../../assets/icons/player/queue.png");
const MORE_PNG = require("../../../assets/icons/player/more.png");

// ── Existing assets ─────────────────────────────────────────
const STAR_PNG = require("../../../assets/icons/star.png");
const MUSIC_DEFAULT_PNG = require("../../../assets/images/music-default.png");

// ── Play / Pause / Forward / Backward ───────────────────────
export const PlayIcon = ({
  size = 28,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Image
    source={PLAY_PNG}
    style={{
      width: size,
      height: size * (28 / 32),
      tintColor: color,
    }}
    resizeMode="contain"
  />
);


// ── Four-line Menu Icon ────────────────────────────────────
export const MenuIcon = ({
  size = 24,
  color = NAVBAR_ICON_COLOR,
}: IconProps) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 15 15"
    fill="none"
    accessible
    accessibilityRole="image"
    accessibilityLabel="Menu"
  >
    <Path
      d="M1.5 1.5H13.5 M1.5 5.5H13.5 M1.5 9.5H13.5 M1.5 13.5H13.5"
      stroke={color}
      strokeWidth={1}
      strokeLinecap="round"
    />
  </Svg>
);

// ── Pin Song ────────────────────────────────────────────────
export const PinSongIcon = ({
  size = 24,
  color = NAVBAR_ICON_COLOR,
}: IconProps) => (
  <Svg
    width={size}
    height={size}
    viewBox="-8 -8 80 80"
    fill={color}
    accessible
    accessibilityRole="image"
    accessibilityLabel="Pin Song"
  >
    <Path
      fill={color}
      d="M32.2 62c.6 0 2.3-3.3 2.3-7.3v-14h-4.6v14c0 4 1.7 7.3 2.3 7.3M16 42.8h32.4c2.3 0 3.8-1.5 3.8-3.7 0-7.5-8.5-15.1-20-15.1s-20 7.6-20 15.1c0 2.2 1.5 3.7 3.8 3.7m1-4c-.5 0-.8-.2-.7-1 .5-4.6 6.5-10 15.9-10s15.3 5.4 15.9 10c0 .8-.2 1-.8 1zm-1.5-34a4 4 0 0 0 1 2.5c1.3 1.7 4.4 4.1 7.6 6.3l-1 13.5h4.2l1-15.4c0-.4 0-.5-.3-.7-4-2-7-4.3-7-4.8-.3-.3 0-.5.2-.5h22c.2 0 .5.2.3.5a25 25 0 0 1-7.1 4.8c-.2.2-.3.3-.2.7L37 27h4l-.9-13.5a37 37 0 0 0 7.7-6.3 4 4 0 0 0 1-2.5c0-1.6-1.2-2.7-3-2.7H18.5c-1.8 0-3 1.1-3 2.7Z"
    />
  </Svg>
);

// ── User playlist (list + music note) ───────────────────────
export const UserPlaylistIcon = ({
  size = 24,
  color = ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      fill={color}
      d="M13.079 19.712c1.076 0 2.688-.79 2.688-2.922v-6.702c0-.388.073-.468.417-.542l3.347-.732a.48.48 0 0 0 .403-.483V5.577c0-.388-.315-.637-.688-.564l-3.765.82c-.469.103-.725.359-.725.77l.015 8.144c.036.359-.132.593-.455.659l-1.164.242c-1.465.307-2.153 1.054-2.153 2.16 0 1.12.864 1.904 2.08 1.904M12.046 8.675a.503.503 0 0 0 .498-.498.497.497 0 0 0-.498-.49H5.498a.49.49 0 0 0-.498.49.5.5 0 0 0 .498.498zm0 2.607a.5.5 0 0 0 .498-.505.49.49 0 0 0-.498-.483H5.498a.486.486 0 0 0-.498.483c0 .278.212.505.498.505zm0 2.608a.494.494 0 1 0 0-.989H5.498a.49.49 0 0 0-.498.49.49.49 0 0 0 .498.499z"
    />
  </Svg>
);

export const PauseIcon = ({
  size = 28,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Image
    source={PAUSE_PNG}
    style={{
      width: size,
      height: size * (28 / 32),
      tintColor: color,
    }}
    resizeMode="contain"
  />
);

export const ForwardIcon = ({
  size = 28,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Image
    source={FAST_FORWARD_PNG}
    style={{
      width: size,
      height: size * (28 / 32),
      tintColor: color,
    }}
    resizeMode="contain"
  />
);

export const BackwardIcon = ({
  size = 28,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Image
    source={FAST_BACKWARD_PNG}
    style={{
      width: size,
      height: size * (28 / 32),
      tintColor: color,
    }}
    resizeMode="contain"
  />
);

// ── Cast / Lyrics / Queue ───────────────────────────────────
export const CastIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Image
    source={CAST_PNG}
    style={{ width: size, height: size, tintColor: color }}
    resizeMode="contain"
  />
);

export const LyricsIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Image
    source={LYRICS_PNG}
    style={{ width: size, height: size, tintColor: color }}
    resizeMode="contain"
  />
);

export const QueueIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Image
    source={QUEUE_PNG}
    style={{ width: size, height: size, tintColor: color }}
    resizeMode="contain"
  />
);

// ── Ellipsis (three-dot) ────────────────────────────────────
export const EllipsisIcon = ({ size = 24, color = ICON_COLOR }: IconProps) => (
  <Image
    source={MORE_PNG}
    style={{ width: size, height: size, tintColor: color }}
    resizeMode="contain"
  />
);


// --------------------------- navigation icons ---------------------------


// ── Radio (broadcast waves) ────────────────────────────────
export const RadioIcon = ({
  size = 24,
  color = NAVBAR_ICON_COLOR,
}: IconProps) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    accessible
    accessibilityRole="image"
    accessibilityLabel="Radio"
  >
    <Path
      fill={color}
      d="M19.359 18.57C21.033 16.818 22 14.461 22 11.89s-.967-4.93-2.641-6.68c-.276-.292-.653-.26-.868-.023-.222.246-.176.591.085.868 1.466 1.535 2.272 3.593 2.272 5.835s-.806 4.3-2.272 5.835c-.261.268-.307.621-.085.86.215.245.592.276.868-.016zm-13.85.014c.222-.238.176-.59-.085-.86-1.474-1.535-2.272-3.593-2.272-5.834 0-2.242.798-4.3 2.272-5.835.261-.277.307-.622.085-.868-.215-.238-.592-.269-.868.023C2.967 6.96 2 9.318 2 11.89s.967 4.929 2.641 6.68c.276.29.653.26.868.014m1.957-1.873c.223-.253.162-.583-.1-.867-.951-1.068-1.473-2.45-1.473-3.954s.522-2.887 1.474-3.954c.26-.284.322-.614.1-.876-.23-.26-.622-.26-.891.039-1.175 1.274-1.827 2.963-1.827 4.79 0 1.82.652 3.517 1.827 4.784.269.3.66.307.89.038m9.958-.038c1.175-1.267 1.827-2.964 1.827-4.783 0-1.828-.652-3.517-1.827-4.791-.269-.3-.66-.3-.89-.039-.23.262-.162.592.092.876.96 1.067 1.481 2.449 1.481 3.954 0 1.504-.522 2.886-1.481 3.954-.254.284-.323.614-.092.867.23.269.621.261.89-.038m-8.061-1.966c.23-.26.13-.568-.092-.883-.415-.522-.63-1.197-.63-1.934s.215-1.413.63-1.943c.222-.307.322-.614.092-.875s-.653-.261-.906.054a4.4 4.4 0 0 0-.968 2.764 4.38 4.38 0 0 0 .968 2.756c.253.322.675.322.906.061m6.18-.061a4.38 4.38 0 0 0 .968-2.756 4.4 4.4 0 0 0-.968-2.764c-.253-.315-.675-.315-.906-.054s-.138.568.092.875c.415.53.63 1.206.63 1.943s-.215 1.412-.63 1.934c-.23.315-.322.622-.092.883s.653.261.906-.061m-3.547-.967c.96 0 1.789-.814 1.789-1.797s-.83-1.789-1.789-1.789c-.96 0-1.781.806-1.781 1.789s.821 1.797 1.781 1.797"
    />
  </Svg>
);

// ── Legacy skip icons (kept for backwards compatibility) ────
export const SkipNextIcon = ({
  size = 24,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M6 6l8.5 6L6 18zM15 6h2v12h-2z" fill={color} />
  </Svg>
);

// ── Shuffle / Repeat ────────────────────────────────────────
export const ShuffleIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size * (14 / 18)} viewBox="0 0 18 14">
    <Path
      fill={color}
      d="M.012 10.903c0 .43.333.732.79.732H2.54c1.272 0 2.019-.37 2.89-1.397l1.79-2.13 1.767 2.093c.894 1.065 1.737 1.434 3.009 1.434h1.478v1.782c0 .355.214.562.57.562.162 0 .31-.06.435-.155l2.898-2.418c.281-.23.281-.584 0-.828L14.48 8.161a.67.67 0 0 0-.436-.156c-.355 0-.569.2-.569.562v1.597H12.04c-.872 0-1.442-.288-2.07-1.042L8.166 6.985l1.811-2.144c.643-.761 1.161-1.035 2.019-1.035h1.478v1.627c0 .355.214.562.57.562.162 0 .31-.06.435-.156l2.898-2.417c.281-.23.281-.584 0-.828L14.48.177a.67.67 0 0 0-.436-.156c-.355 0-.569.2-.569.562v1.745h-1.471c-1.316 0-2.122.362-3.06 1.486L7.22 5.862l-1.79-2.13c-.87-1.027-1.67-1.397-2.933-1.397H.803c-.458 0-.791.303-.791.732s.333.74.79.74h1.635c.828 0 1.404.288 2.04 1.042l1.797 2.136-1.797 2.137c-.636.754-1.168 1.042-1.988 1.042H.803c-.458 0-.791.31-.791.74Z"
    />
  </Svg>
);

export const RepeatIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"
      fill={color}
    />
  </Svg>
);

// ── Navigation ──────────────────────────────────────────────
export const BackIcon = ({
  size = 24,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M15 4l-8 8 8 8"
      stroke={color}
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const ChevronRightIcon = ({
  size = 22,
  color = NAVBAR_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M9 4l8 8-8 8"
      stroke={color}
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const SearchIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth={2} fill="none" />
    <Line
      x1="16.5"
      y1="16.5"
      x2="21"
      y2="21"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
  </Svg>
);

// Vertical 3-dot (⋮) — the "more" button used by every header menu.
export const MoreVerticalIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      fill={color}
      d="M12 3C10.9 3 10 3.9 10 5C10 6.1 10.9 7 12 7C13.1 7 14 6.1 14 5C14 3.9 13.1 3 12 3ZM12 17C10.9 17 10 17.9 10 19C10 20.1 10.9 21 12 21C13.1 21 14 20.1 14 19C14 17.9 13.1 17 12 17ZM12 10C10.9 10 10 10.9 10 12C10 13.1 10.9 14 12 14C13.1 14 14 13.1 14 12C14 10.9 13.1 10 12 10Z"
    />
  </Svg>
);

// Arrow-left used by the page headers.
export const ArrowLeftIcon = ({
  size = 24,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19 12H5M12 19l-7-7 7-7"
    />
  </Svg>
);

export const ShareIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle
      cx="6"
      cy="12"
      r="2.4"
      stroke={color}
      strokeWidth={1.8}
      fill="none"
    />
    <Circle
      cx="18"
      cy="6"
      r="2.4"
      stroke={color}
      strokeWidth={1.8}
      fill="none"
    />
    <Circle
      cx="18"
      cy="18"
      r="2.4"
      stroke={color}
      strokeWidth={1.8}
      fill="none"
    />
    <Line x1="8" y1="11" x2="16" y2="7" stroke={color} strokeWidth={1.8} />
    <Line x1="8" y1="13" x2="16" y2="17" stroke={color} strokeWidth={1.8} />
  </Svg>
);

export const TrashIcon = ({
  size = 22,
  color = PLAYER_ICON_COLOR,
}: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13"
      stroke={color}
      strokeWidth={1.8}
      fill="none"
      strokeLinecap="round"
    />
  </Svg>
);

export const MUSIC_DEFAULT_IMAGE = MUSIC_DEFAULT_PNG;
