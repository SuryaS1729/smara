import React from "react";

export interface TickerItem {
  key: string;
  label: string;
  muted?: boolean;
}

export function InfiniteTickerRow({
  items,
  durationSec = 40,
  reverse = false,
  onPressItem,
}: {
  items: TickerItem[];
  durationSec?: number;
  reverse?: boolean;
  onPressItem: (item: TickerItem) => void;
}) {
  if (items.length === 0) return null;

  // Repeat enough times so a single half-track easily exceeds wide viewports
  const repeatCount = Math.max(2, Math.ceil(12 / items.length));
  const halfTrack: TickerItem[] = [];
  for (let i = 0; i < repeatCount; i++) {
    halfTrack.push(...items);
  }

  return (
    <div className="smara-ticker-viewport">
      <div
        className="smara-ticker-track"
        style={{
          animation: `${reverse ? "smaraMarqueeRight" : "smaraMarqueeLeft"} ${durationSec}s linear infinite`,
        }}
      >
        {[0, 1].map((dup) => (
          <div key={dup} className="smara-ticker-group" aria-hidden={dup === 1}>
            {halfTrack.map((item, idx) => (
              <button
                key={`${dup}-${idx}-${item.key}`}
                type="button"
                tabIndex={dup === 1 ? -1 : 0}
                onClick={() => onPressItem(item)}
                className={`smara-pill${item.muted ? " smara-pill--muted" : ""}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
