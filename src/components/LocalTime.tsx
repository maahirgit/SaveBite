'use client';

import React from 'react';

function utcFallback(iso: string, mode: 'time' | 'datetime'): string {
  return mode === 'time' ? `${iso.slice(11, 16)} UTC` : `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

export function LocalTime({
  iso,
  mode = 'time',
}: {
  iso: string;
  mode?: 'time' | 'datetime';
}) {
  const [label, setLabel] = React.useState<string>(() => utcFallback(iso, mode));

  React.useEffect(() => {
    const d = new Date(iso);
    setLabel(
      mode === 'time'
        ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : d.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }),
    );
  }, [iso, mode]);

  return <span>{label}</span>;
}
