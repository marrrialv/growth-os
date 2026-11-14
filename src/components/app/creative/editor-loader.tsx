"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

/** The editor draws with Konva, which needs a browser, so it never renders on the server. */
export const EditorLoader = dynamic(() => import("./editor").then((m) => m.CreativeEditor), {
  ssr: false,
  loading: () => (
    <div className="text-muted-foreground flex min-h-[60vh] items-center justify-center gap-2 text-sm">
      <Loader2 className="size-4 animate-spin" /> Opening the editor…
    </div>
  ),
});
