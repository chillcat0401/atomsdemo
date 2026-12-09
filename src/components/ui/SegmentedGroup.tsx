"use client";

import { Children, isValidElement, type CSSProperties, type ReactNode } from "react";

export function SegmentedGroup({ label, children }: { label: string; children: ReactNode }) {
  const buttons = Children.toArray(children);
  const active = buttons.findIndex((child) =>
    isValidElement<{ "aria-pressed"?: boolean }>(child) && child.props["aria-pressed"]);
  const style = { "--segment-count": buttons.length, "--segment-active": active } as CSSProperties;

  return (
    <div role="group" aria-label={label} className="studio-segments" style={style}>
      {active >= 0 && <span aria-hidden="true" className="studio-segment-indicator" />}
      {buttons}
    </div>
  );
}
