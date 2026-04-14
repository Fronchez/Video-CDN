'use client';

import { useEffect, useState } from 'react';
import { getClientApiUrl } from './public-urls';

const DEFAULT_PLATFORM_NAME = 'Video CDN';

type PublicSettings = {
  branding?: {
    name?: string | null;
    primaryColor?: string | null;
  };
};

export function usePlatformBranding() {
  const [name, setName] = useState(DEFAULT_PLATFORM_NAME);
  const [primaryColor, setPrimaryColor] = useState('#ff6b2c');

  useEffect(() => {
    let cancelled = false;

    async function loadBranding() {
      try {
        const response = await fetch(`${getClientApiUrl()}/settings/public`, {
          cache: 'no-store',
        });

        if (!response.ok) {
          return;
        }

        const settings = (await response.json()) as PublicSettings;
        const nextName = settings.branding?.name?.trim();
        const nextPrimaryColor = settings.branding?.primaryColor?.trim();

        if (cancelled) {
          return;
        }

        if (nextName) {
          setName(nextName);
          document.title = nextName;
        }

        if (nextPrimaryColor) {
          setPrimaryColor(nextPrimaryColor);
        }
      } catch {
        // Branding is decorative; the app should still load if settings are temporarily unavailable.
      }
    }

    void loadBranding();

    return () => {
      cancelled = true;
    };
  }, []);

  return { name, primaryColor };
}
