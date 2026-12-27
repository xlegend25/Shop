import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function UpiQr({ link }: { link: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    setSrc('');
    void QRCode.toDataURL(link, { width: 240 }).then((url) => { if (live) setSrc(url); });
    return () => { live = false; };
  }, [link]);
  return (
    <figure className="text-center">
      {src && <img className="mx-auto" src={src} alt="UPI payment QR" />}
      <figcaption>QR does not confirm payment. Check your UPI app.</figcaption>
    </figure>
  );
}
