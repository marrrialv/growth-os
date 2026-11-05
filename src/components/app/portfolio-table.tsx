"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { switchWorkspace } from "@/lib/actions/workspace";
import { cn } from "@/lib/utils";
import { TimeAgo, toastAction } from "./primitives";

type Row = { id: string; name: string; plan: string; openTasks: number; overdue: number; recommendations: number; lastActivity: string | null };

export function PortfolioTable({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[40rem] text-[0.8125rem]">
        <thead>
          <tr className="text-muted-foreground border-b text-left text-xs">
            {["Workspace", "Plan", "Open tasks", "Overdue", "Open recommendations", "Last activity"].map((h) => <th key={h} scope="col" className="px-4 py-2.5 font-normal">{h}</th>)}
            <th scope="col"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="px-4 py-2.5 text-left font-medium">{row.name}</th>
              <td className="px-4 py-2.5">{row.plan}</td>
              <td className="px-4 py-2.5 tabular-nums">{row.openTasks}</td>
              <td className={cn("px-4 py-2.5 tabular-nums", row.overdue > 0 && "text-destructive")}>{row.overdue}</td>
              <td className="px-4 py-2.5 tabular-nums">{row.recommendations}</td>
              <td className="text-muted-foreground px-4 py-2.5 text-xs">{row.lastActivity ? <TimeAgo date={row.lastActivity} /> : "Nothing yet"}</td>
              <td className="px-4 py-2.5 text-right">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const { ok } = await toastAction(switchWorkspace(row.id));
                      if (ok) {
                        router.push("/app");
                        router.refresh();
                      }
                    })
                  }
                >
                  Open
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
