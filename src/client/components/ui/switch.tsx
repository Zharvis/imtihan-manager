import { Switch as Primitive, SwitchThumb } from "@ui-sdk/react/switch";
import { cn } from "./cn.ts";
import { fieldClass, type PartProps } from "./styles.ts";

export function Switch({
  className,
  ...props
}: Omit<PartProps<typeof Primitive>, "children">) {
  return (
    <Primitive
      className={cn(fieldClass, "outline-offset-2", className)}
      {...props}
    >
      <SwitchThumb />
    </Primitive>
  );
}
