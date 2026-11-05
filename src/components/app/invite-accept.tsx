"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { acceptInvite } from "@/lib/actions/team";
import { toastAction } from "./primitives";

export function InviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      className="mt-5 w-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const { ok } = await toastAction(acceptInvite(token));
          if (ok) {
            router.push("/app");
            router.refresh();
          }
        })
      }
    >
      {pending ? "Joining…" : "Accept invitation"}
    </Button>
  );
}
