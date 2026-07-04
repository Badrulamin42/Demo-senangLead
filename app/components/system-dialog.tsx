import type { HTMLAttributes, ReactNode } from "react";

export function SystemDialogPanel({
  children,
  className = "",
  scroll = false,
  ...props
}: {
  children: ReactNode;
  className?: string;
  scroll?: boolean;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={`modal-box system-dialog-panel w-[calc(100vw-1rem)] max-w-2xl max-sm:p-4 ${
        scroll ? "flex max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden sm:max-h-[88dvh]" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}
