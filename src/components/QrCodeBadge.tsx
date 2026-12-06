'use client';

import React from 'react';
import QRCode from 'qrcode';

export function QrCodeBadge({ payload, code }: { payload: string; code: string }) {
  const [dataUrl, setDataUrl] = React.useState<string>('');

  React.useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, { width: 128, margin: 1 })
      .then(url => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload]);

  return (
    <div className="flex flex-col items-center rounded-xl border border-emerald-200 bg-white p-2.5 shadow-xs">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR Pickup Pass ${code}`}
          className="h-24 w-24 rounded-md"
        />
      ) : (
        <div className="flex h-24 w-24 items-center justify-center rounded-md bg-zinc-100 text-xs text-zinc-500">
          QR...
        </div>
      )}
      <span className="mt-1.5 font-mono text-xs font-semibold tracking-wider text-emerald-800">
        {code}
      </span>
    </div>
  );
}
