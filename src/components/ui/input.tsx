import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn("field flex h-8 w-full rounded-md border border-white/10 bg-[#0c0c0e] px-2.5 py-1.5 text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/40", className)}
      {...props}
    />
  );
}

export { Input };
