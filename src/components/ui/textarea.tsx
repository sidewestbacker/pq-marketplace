import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn("flex min-h-24 w-full rounded-[14px] border border-[rgba(125,211,192,0.16)] bg-[#0b1218] px-3 py-2 text-sm text-[#e8f4f1] outline-none placeholder:text-[#8aa3a0] focus-visible:ring-2 focus-visible:ring-cyan-400/40", className)}
      {...props}
    />
  );
}

export { Textarea };
