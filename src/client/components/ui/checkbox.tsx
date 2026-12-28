import {
  Checkbox as Primitive,
  CheckboxGroup,
  CheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import { cn } from "./cn.ts";
import { fieldClass, type PartProps } from "./styles.ts";

export { CheckboxGroup };

export function Checkbox({
  className,
  ...props
}: Omit<PartProps<typeof Primitive>, "children">) {
  return (
    <Primitive
      className={cn(fieldClass, "outline-offset-2", className)}
      {...props}
    >
      <CheckboxIndicator />
    </Primitive>
  );
}
