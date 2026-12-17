import type { HTMLAttributes } from "react";

export default function PageTransition({
  as: Tag = "main",
  ...props
}: HTMLAttributes<HTMLElement> & { as?: "main" | "div" }) {
  return <Tag data-page="" {...props} />;
}
