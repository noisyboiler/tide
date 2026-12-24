import { ReactNode } from "react";

export function Dismissible({ id, children, className = "" }: { id: string; label?: string; children: ReactNode; className?: string }) {
  return <div className={className} data-testid={`feature-${id}`}>{children}</div>;
}
