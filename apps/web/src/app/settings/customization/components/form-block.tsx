import type { ComponentProps } from "react";

import { FormSection } from "@/components/ui/form-section";
import { cn } from "@/lib/utils";

/** FormSection with the narrower label column of the customization page, which has the preview beside it. */
export function FormBlock({ className, ...props }: ComponentProps<typeof FormSection>) {
  return (
    <FormSection
      className={cn("text-[13.5px] lg:grid-cols-[136px_minmax(0,1fr)] lg:gap-[26px]", className)}
      {...props}
    />
  );
}
