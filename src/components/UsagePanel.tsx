import React, { useEffect, useState } from 'react';
import type { Usage } from '../lib/usage';

const number = (value: number, digits: number) => value.toLocaleString('bg-BG', { maximumFractionDigits: digits });

const size = (bytes: number) => {
  const mb = bytes / 1024 / 1024;
  if (mb >= 1024) return `${number(mb / 1024, 1)} GB`;
  return mb >= 1 ? `${number(mb, 1)} MB` : `${number(bytes / 1024, 0)} KB`;
};

const mediaValue = ({ unit, used, limit }: NonNullable<Usage['media']>) =>
  unit === 'bytes'
    ? `${size(used)}${limit ? ` от ${size(limit)}` : ''}`
    : `${number(used, 2)}${limit ? ` от ${number(limit, 0)}` : ''} кредита`;

const Meter = ({ label, used, limit, value, note }: { label: string; used: number; limit: number | null; value: string; note: string }) => {
  const percent = limit ? Math.min(100, (used / limit) * 100) : 0;
  const color = percent >= 90 ? 'bg-red-400' : percent >= 70 ? 'bg-amber-400' : 'bg-cyan-400';
  return (
    <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-medium text-gray-300">{label}</h2>
        <p className="text-sm text-white tabular-nums">{value}</p>
      </div>
      {limit && (
        <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-valuetext={value}
          className="h-2 mt-3 rounded-full bg-white/10 overflow-hidden">
          <div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%`, minWidth: used > 0 ? 4 : 0 }} />
        </div>
      )}
      <p className="text-xs text-gray-400 mt-3">{note}</p>
    </div>
  );
};

/** How much of the free space is used, for the admin panel. */
export const UsagePanel = () => {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch('/api/usage')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then(setUsage)
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="text-sm text-gray-400 mb-10">Заетото място не се зареди. Обнови страницата, за да опиташ пак.</p>;

  const { database, media } = usage ?? {};
  return (
    <section aria-label="Заето място" aria-busy={!usage} className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
      <Meter label="База данни" used={database?.used ?? 0} limit={database?.limit ?? null}
        value={database ? `${size(database.used)} от ${size(database.limit)}` : '…'} note="Статии, коментари и гласове" />
      <Meter label="Снимки, видео и аудио" used={media?.used ?? 0} limit={media?.limit ?? null}
        value={media ? mediaValue(media) : usage ? 'Няма данни' : '…'}
        note={media ? `Файлове ${size(media.storage)}, трафик ${size(media.bandwidth)}.${media.unit === 'credits' ? ' 1 кредит е около 1 GB.' : ''}`
          : usage ? 'Cloudinary не отговори или ключовете липсват.' : 'Cloudinary'} />
    </section>
  );
};
