"use client";

import Konva from "konva";
import { useEffect, useRef, useState } from "react";
import { FORMATS, safeBox } from "@/lib/creative/formats";
import { buildSlide, ensureFonts, fontFamily, imageIds, loadImages, type FontChoice, type ImageCache } from "@/lib/creative/render";
import type { FormatId, Layer, Slide, TextLayer } from "@/lib/creative/types";

export type LayerPatch = Partial<Pick<Layer, "x" | "y" | "w" | "h" | "rotation">> & { text?: string };

/**
 * The editing canvas. Konva draws the slide at full size and the stage is scaled to fit, so
 * positions are always in output pixels. Changes are reported up; the slide is the source of truth.
 */
export function SlideCanvas({
  slide,
  format,
  fonts,
  images,
  scale,
  selectedId,
  showSafeArea,
  onSelect,
  onChange,
  onMeasured,
}: {
  slide: Slide;
  format: FormatId;
  fonts: FontChoice;
  images: ImageCache;
  scale: number;
  selectedId: string | null;
  showSafeArea: boolean;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: LayerPatch) => void;
  onMeasured?: (measured: Record<string, number>) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Konva.Stage | null>(null);
  const nodes = useRef<Map<string, Konva.Group>>(new Map());
  const transformer = useRef<Konva.Transformer | null>(null);
  const [ready, setReady] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const { width: W, height: H } = FORMATS[format];
  const handlers = useRef({ onSelect, onChange, onMeasured });
  useEffect(() => {
    handlers.current = { onSelect, onChange, onMeasured };
  });

  // Images and fonts load before drawing, so text is measured with the real font.
  useEffect(() => {
    let live = true;
    Promise.all([loadImages(imageIds([slide]), images), ensureFonts([slide], fonts)]).then(() => live && setReady((n) => n + 1));
    return () => { live = false; };
  }, [slide, fonts, images]);

  useEffect(() => {
    if (!host.current) return;
    const s = new Konva.Stage({ container: host.current, width: W * scale, height: H * scale });
    stage.current = s;
    return () => { s.destroy(); stage.current = null; };
  }, [W, H, scale]);

  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    s.destroyChildren();
    const layer = new Konva.Layer({ scale: { x: scale, y: scale } });
    s.add(layer);
    const { nodes: built, measured } = buildSlide(layer, slide, format, fonts, images);
    nodes.current = built;
    handlers.current.onMeasured?.(measured);

    const ui = new Konva.Layer({ scale: { x: scale, y: scale } });
    s.add(ui);
    if (showSafeArea) {
      const box = safeBox(format);
      ui.add(new Konva.Rect({ x: box.x, y: box.y, width: box.w, height: box.h, stroke: "#B8F24E", strokeWidth: 2 / scale, dash: [10 / scale, 8 / scale], listening: false }));
      const shade = "rgba(255,134,189,0.3)";
      ui.add(new Konva.Rect({ x: 0, y: 0, width: W, height: box.y, fill: shade, listening: false }));
      ui.add(new Konva.Rect({ x: 0, y: box.y + box.h, width: W, height: H - box.y - box.h, fill: shade, listening: false }));
      ui.add(new Konva.Rect({ x: 0, y: box.y, width: box.x, height: box.h, fill: shade, listening: false }));
      ui.add(new Konva.Rect({ x: box.x + box.w, y: box.y, width: W - box.x - box.w, height: box.h, fill: shade, listening: false }));
    }
    const tr = new Konva.Transformer({
      rotateEnabled: true,
      keepRatio: false,
      borderStroke: "#B8F24E",
      anchorStroke: "#B8F24E",
      anchorFill: "#10160a",
      anchorSize: 9,
      borderStrokeWidth: 1.5,
      ignoreStroke: true,
      boundBoxFunc: (oldBox, box) => (box.width < 20 || box.height < 20 ? oldBox : box),
    });
    ui.add(tr);
    transformer.current = tr;

    for (const [id, node] of built) {
      const data = slide.layers.find((l) => l.id === id)!;
      node.draggable(true);
      node.on("mousedown touchstart", (e) => { e.cancelBubble = true; handlers.current.onSelect(id); });
      node.on("dragmove", () => {
        // Snap to the slide's center lines, which is where most alignment happens.
        const cx = node.x() + data.w / 2;
        const cy = node.y() + data.h / 2;
        if (Math.abs(cx - W / 2) < 12) node.x(W / 2 - data.w / 2);
        if (Math.abs(cy - H / 2) < 12) node.y(H / 2 - data.h / 2);
      });
      node.on("dragend", () => handlers.current.onChange(id, { x: Math.round(node.x()), y: Math.round(node.y()) }));
      node.on("transformend", () => {
        const w = Math.max(20, Math.round(data.w * node.scaleX()));
        const h = Math.max(20, Math.round(data.h * node.scaleY()));
        node.scale({ x: 1, y: 1 });
        handlers.current.onChange(id, { x: Math.round(node.x()), y: Math.round(node.y()), w, h, rotation: Math.round(node.rotation()) });
      });
      if (data.kind === "text") node.on("dblclick dbltap", () => setEditing(id));
    }
    // Layers stop their own events, so anything reaching the stage is the background, except the handles.
    s.on("mousedown touchstart", (e) => { if (e.target.getParent() !== tr) handlers.current.onSelect(null); });
    layer.draw();
  }, [slide, format, fonts, images, scale, showSafeArea, ready, W, H]);

  useEffect(() => {
    const tr = transformer.current;
    if (!tr) return;
    const node = selectedId && !editing ? nodes.current.get(selectedId) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, editing, slide, ready, scale, showSafeArea]);

  const editingLayer = editing ? (slide.layers.find((l) => l.id === editing) as TextLayer | undefined) : undefined;

  return (
    <div className="relative" style={{ width: W * scale, height: H * scale }}>
      <div ref={host} className="overflow-hidden rounded-md shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]" aria-label="Slide canvas" role="img" />
      {editingLayer && (
        <TextEditor
          layer={editingLayer}
          scale={scale}
          family={fontFamily(editingLayer.font, fonts)}
          onDone={(text) => {
            setEditing(null);
            if (text !== editingLayer.text) onChange(editingLayer.id, { text });
          }}
        />
      )}
    </div>
  );
}

function TextEditor({ layer, scale, family, onDone }: { layer: TextLayer; scale: number; family: string; onDone: (text: string) => void }) {
  const [value, setValue] = useState(layer.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <textarea
      ref={ref}
      aria-label={`Edit ${layer.name}`}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => onDone(value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onDone(layer.text);
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onDone(value);
      }}
      className="ring-primary absolute resize-none overflow-hidden bg-black/20 p-0 ring-2 outline-none"
      style={{
        left: layer.x * scale,
        top: layer.y * scale,
        width: layer.w * scale,
        height: Math.max(layer.h, layer.size * layer.lineHeight) * scale,
        fontFamily: family,
        fontSize: layer.size * scale,
        fontWeight: layer.weight,
        lineHeight: layer.lineHeight,
        letterSpacing: layer.letterSpacing * scale,
        textAlign: layer.align,
        color: layer.color,
        textTransform: layer.uppercase ? "uppercase" : "none",
        transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
        transformOrigin: "top left",
      }}
    />
  );
}
