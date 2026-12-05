"use client";

/**
 * <Glass /> — liquid glass that bends whatever is behind it.
 *
 * Use it anywhere: a navbar, a card, a button, a floating widget.
 *
 *   import Glass from "./Glass";
 *
 *   <div style={{ backgroundImage: "url(/photo.jpg)", backgroundSize: "cover", height: "100vh" }}>
 *     <Glass style={{ width: 340, height: 72 }}>Hello</Glass>
 *     <Glass draggable style={{ width: 150, height: 150 }} refraction={260} bezel={60}>Lens</Glass>
 *     <Glass radius={24} style={{ padding: 24 }}><h2>Card</h2><p>Any content</p></Glass>
 *   </div>
 *
 * Edge refraction works in Chromium browsers (Chrome, Edge, Opera, Samsung Internet).
 * Elsewhere you get the same glass without the edge bend.
 * The glass needs something behind it (image, gradient, page content) to bend.
 */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
} from "react";

export interface GlassProps extends HTMLAttributes<HTMLDivElement> {
  /** How far the edges bend the background. 0 turns refraction off. */
  refraction?: number;
  /** How deep the bent edge is, in px. Capped at half the shortest side. */
  bezel?: number;
  /** Colour split at the rim, 0 to 0.5. */
  dispersion?: number;
  /** Frost (background blur) in px. */
  blur?: number;
  /** Corner radius in px. Default is fully rounded. */
  radius?: number;
  /** Let people drag it. Moves with transform, so layout stays put. */
  draggable?: boolean;
}

// Whether this browser can run an SVG filter inside backdrop-filter.
const canRefract = () =>
  typeof navigator !== "undefined" &&
  "userAgentData" in navigator &&
  typeof CSS !== "undefined" &&
  CSS.supports("backdrop-filter", "blur(1px)");

// A displacement map for a rounded rectangle. Red and green hold how far, and which way,
// each pixel samples the backdrop: zero in the flat middle, rising smoothly across the bezel.
function lensMap(w: number, h: number, radius: number, bezel: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const px = img.data;
  const hx = w / 2;
  const hy = h / 2;
  const r = Math.min(radius, hx, hy);
  const sdf = (x: number, y: number) => {
    const qx = Math.abs(x - hx) - (hx - r);
    const qy = Math.abs(y - hy) - (hy - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      const depth = -sdf(cx, cy);
      let red = 128;
      let green = 128;
      if (depth > 0 && depth < bezel) {
        const gx = sdf(cx + 1, cy) - sdf(cx - 1, cy);
        const gy = sdf(cx, cy + 1) - sdf(cx, cy - 1);
        const len = Math.hypot(gx, gy) || 1;
        const t = 1 - depth / bezel;
        const m = t * t * (3 - 2 * t); // smoothstep: gentle slope, no stretched streaks
        red = 128 - (gx / len) * m * 127;
        green = 128 - (gy / len) * m * 127;
      }
      const i = (y * w + x) * 4;
      px[i] = red;
      px[i + 1] = green;
      px[i + 2] = 128;
      px[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

const CHANNELS: [string, string][] = [
  ["r", "1 0 0 0 0"],
  ["g", "0 1 0 0 0"],
  ["b", "0 0 1 0 0"],
];

export default function Glass({
  refraction = 220,
  bezel = 36,
  dispersion = 0.12,
  blur = 0,
  radius = 999,
  draggable = false,
  style,
  className,
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  ...rest
}: GlassProps) {
  const filterId = "glass-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [supported, setSupported] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef({ sx: 0, sy: 0, ox: 0, oy: 0, left: 0, right: 0, top: 0, bottom: 0 });

  useEffect(() => setSupported(canRefract()), []);

  // Track the element's size so the lens map always fits it.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setSize({ w: Math.round(node.offsetWidth), h: Math.round(node.offsetHeight) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  // The bezel can't be deeper than half the shortest side, or the bends from
  // opposite edges meet in the middle and leave a seam.
  const safeBezel = Math.min(bezel, Math.min(size.w, size.h) / 2);
  const refracting = supported && refraction > 0 && size.w > 0 && size.h > 0;

  // The map only depends on the shape, so strength and dispersion don't rebuild it.
  const map = useMemo(
    () => (refracting ? lensMap(size.w, size.h, radius, safeBezel) : ""),
    [refracting, size.w, size.h, radius, safeBezel]
  );

  const backdrop = `${refracting ? `url(#${filterId}) ` : ""}blur(${blur}px) saturate(120%)`;

  const glassStyle: CSSProperties = {
    position: "relative",
    isolation: "isolate",
    boxSizing: "border-box",
    display: "grid",
    placeItems: "center",
    borderRadius: radius,
    color: "#fff",
    textShadow: "0 1px 8px rgb(0 0 0 / 0.45)",
    background: "rgb(255 255 255 / 0.04)",
    WebkitBackdropFilter: backdrop,
    backdropFilter: backdrop,
    boxShadow: [
      "inset 1px 1px 0 rgb(255 255 255 / 0.55)",
      "inset -1px -1px 0 rgb(255 255 255 / 0.18)",
      "inset 0 0 0 1px rgb(255 255 255 / 0.10)",
      "0 1px 1px rgb(0 0 0 / 0.2)",
      "0 24px 48px -20px rgb(0 0 0 / 0.5)",
    ].join(", "),
    ...(draggable && {
      cursor: dragging ? "grabbing" : "grab",
      touchAction: "none" as const,
      userSelect: "none" as const,
      WebkitUserSelect: "none" as const,
      willChange: "transform",
      transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
      zIndex: dragging ? 10 : undefined,
    }),
    ...style,
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    onPointerDown?.(e);
    if (!draggable || (e.button !== undefined && e.button !== 0)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      sx: e.clientX,
      sy: e.clientY,
      ox: pos.x,
      oy: pos.y,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
    };
    setDragging(true);
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    onPointerMove?.(e);
    if (!draggable || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const d = drag.current;
    // Keep the glass fully inside the window.
    const dx = Math.max(-d.left, Math.min(window.innerWidth - d.right, e.clientX - d.sx));
    const dy = Math.max(-d.top, Math.min(window.innerHeight - d.bottom, e.clientY - d.sy));
    setPos({ x: d.ox + dx, y: d.oy + dy });
  };

  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.type === "pointerup") onPointerUp?.(e);
    else onPointerCancel?.(e);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };

  return (
    <>
      {refracting && (
        <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
          <defs>
            <filter
              id={filterId}
              x={0}
              y={0}
              width={size.w}
              height={size.h}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage href={map} x={0} y={0} width={size.w} height={size.h} preserveAspectRatio="none" result="raw" />
              {/* Smooths the 8-bit steps in the map. */}
              <feGaussianBlur in="raw" stdDeviation={2.5} edgeMode="duplicate" result="map" />
              {dispersion > 0 ? (
                <>
                  {/* Each colour bends a little more than the last, which splits light at the rim. */}
                  {CHANNELS.map(([c, row], i) => (
                    <g key={c}>
                      <feDisplacementMap
                        in="SourceGraphic"
                        in2="map"
                        scale={refraction * (1 + dispersion * i)}
                        xChannelSelector="R"
                        yChannelSelector="G"
                        result={`d${c}`}
                      />
                      <feColorMatrix
                        in={`d${c}`}
                        type="matrix"
                        values={`${CHANNELS.map(([k]) => (k === c ? row : "0 0 0 0 0")).join(" ")} 0 0 0 1 0`}
                        result={c}
                      />
                    </g>
                  ))}
                  <feComposite in="r" in2="g" operator="arithmetic" k2={1} k3={1} result="rg" />
                  <feComposite in="rg" in2="b" operator="arithmetic" k2={1} k3={1} />
                </>
              ) : (
                <feDisplacementMap in="SourceGraphic" in2="map" scale={refraction} xChannelSelector="R" yChannelSelector="G" />
              )}
            </filter>
          </defs>
        </svg>
      )}

      <div
        ref={ref}
        className={className}
        style={glassStyle}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        {...rest}
      >
        {/* Soft highlight across the top-left edge */}
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            zIndex: -1,
            borderRadius: "inherit",
            pointerEvents: "none",
            background: "linear-gradient(160deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 42%)",
            mixBlendMode: "soft-light",
          }}
        />
        {children}
      </div>
    </>
  );
}