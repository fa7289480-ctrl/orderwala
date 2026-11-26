import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Megaphone } from 'lucide-react';
import { filterAdsForPlacement } from '../../lib/features';
import { t } from '../../lib/i18n';
import { recordBrandAdClick, recordBrandAdImpression } from '../../services/firestoreService';
import type { BrandAd, BrandAdPlacement, Language } from '../../types/models';
import { SafeImage } from './SafeImage';

interface SponsoredAdBannerProps {
  ads: BrandAd[];
  placement: Exclude<BrandAdPlacement, 'both'>;
  lang: Language;
  hasAuthSession?: boolean;
  className?: string;
}

export const SponsoredAdBanner: React.FC<SponsoredAdBannerProps> = ({
  ads,
  placement,
  lang,
  hasAuthSession = false,
  className = '',
}) => {
  const matchingAds = useMemo(
    () => filterAdsForPlacement(ads, placement),
    [ads, placement]
  );

  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    setActiveIdx(0);
  }, [matchingAds.length, placement]);

  useEffect(() => {
    if (matchingAds.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % matchingAds.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [matchingAds.length]);

  const currentAd = matchingAds[activeIdx] || matchingAds[0];

  useEffect(() => {
    if (!currentAd || !hasAuthSession) return;
    const sessionKey = `ow_ad_imp_${currentAd.id}_${placement}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // Ignore storage restrictions
    }
    void recordBrandAdImpression(currentAd.id);
  }, [currentAd, placement, hasAuthSession]);

  if (!currentAd) return null;

  return (
    <aside
      aria-label={t(lang, 'sponsored')}
      className={`bg-card border border-hairline rounded-[6px] p-4 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b border-dashed border-hairline">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-carrot min-w-0">
          <Megaphone className="w-3.5 h-3.5 shrink-0" />
          <span className="shrink-0">{t(lang, 'sponsored')}</span>
          <span aria-hidden="true">·</span>
          <span className="text-muted font-medium truncate">{currentAd.brandName}</span>
        </div>
        {matchingAds.length > 1 && (
          <div className="flex items-center gap-1.5 shrink-0" role="tablist" aria-label="Sponsored promotions">
            {matchingAds.map((ad, idx) => (
              <button
                key={ad.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIdx}
                onClick={() => setActiveIdx(idx)}
                aria-label={`Show ad ${idx + 1}: ${ad.brandName}`}
                className={`h-1.5 rounded-[2px] transition-all cursor-pointer ${
                  idx === activeIdx ? 'w-5 bg-forest dark:bg-kiwi' : 'w-2 bg-hairline hover:bg-muted'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {currentAd.imageUrl && (
            <SafeImage
              src={currentAd.imageUrl}
              alt={currentAd.brandName}
              hideOnError
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-[6px] object-cover border border-hairline shrink-0 bg-cream"
            />
          )}
          <div className="flex-1 min-w-0 space-y-1">
            <h3 className="font-display font-semibold text-sm sm:text-base text-ink leading-snug">
              {currentAd.title}
            </h3>
            {currentAd.tagline && (
              <p className="text-xs text-muted leading-relaxed line-clamp-2">
                {currentAd.tagline}
              </p>
            )}
          </div>
        </div>
        <a
          href={currentAd.targetUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            if (hasAuthSession) {
              void recordBrandAdClick(currentAd.id);
            }
          }}
          className="btn-secondary bg-cream text-xs font-semibold shrink-0 whitespace-nowrap w-full sm:w-auto hover:border-carrot"
        >
          <span>{currentAd.ctaLabel}</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      </div>

      <div className="mt-2.5 text-[11px] text-muted">{t(lang, 'adDisclaimer')}</div>
    </aside>
  );
};
