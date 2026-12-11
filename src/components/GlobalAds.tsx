import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useAuth } from '../context/AuthContext';
import { buildExecutableAdElements } from './AdUnit';

interface NetworkScriptGroup {
  key: string;
  codes: string[];
}

/**
 * Injects global body ad scripts (Popunder & Social Bar / In-Page Push / MultiTag)
 * across all public pages, staggered per network (0ms, 1500ms, 3000ms...) into
 * isolated containers so multiple third-party scripts do not block or override
 * each other. Strictly disabled on /admin or whenever an admin is logged in.
 */
export function GlobalAds() {
  const { settings } = useSiteSettings();
  const { isAdmin, authLoading } = useAuth();
  const location = useLocation();
  const containersRef = useRef<HTMLElement[]>([]);
  const timersRef = useRef<number[]>([]);

  const isBlocked = authLoading || isAdmin || location.pathname.startsWith('/admin');

  const groups: NetworkScriptGroup[] = [];
  if (!isBlocked) {
    const legacyCodes = [
      settings.ad_popunder_enabled ? settings.ad_popunder_code?.trim() || '' : '',
      settings.ad_social_bar_enabled ? settings.ad_social_bar_code?.trim() || '' : '',
    ].filter(Boolean);

    if (legacyCodes.length > 0) {
      groups.push({ key: 'legacy', codes: legacyCodes });
    }

    (settings.ad_networks ?? []).forEach((net, idx) => {
      if (!net.enabled) return;
      const netCodes = [
        net.popunder_code?.trim() || '',
        net.social_bar_code?.trim() || '',
      ].filter(Boolean);
      if (netCodes.length > 0) {
        groups.push({ key: `${net.id}-${idx}`, codes: netCodes });
      }
    });
  }

  const serializedGroups = JSON.stringify(groups);

  useEffect(() => {
    const cleanup = () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
      for (const el of containersRef.current) {
        el.parentNode?.removeChild(el);
      }
      containersRef.current = [];
    };

    cleanup();

    if (isBlocked) return cleanup;

    const parsed: NetworkScriptGroup[] = JSON.parse(serializedGroups);
    if (parsed.length === 0) return cleanup;

    const injectGroup = (group: NetworkScriptGroup) => {
      const root = document.createElement('div');
      root.setAttribute('data-ad-network-root', group.key);
      root.style.display = 'contents';

      for (const code of group.codes) {
        const { nonScriptNodes, inlineScripts, externalScripts } =
          buildExecutableAdElements(code);

        for (const node of nonScriptNodes) {
          root.appendChild(node);
        }
        for (const s of inlineScripts) {
          root.appendChild(s);
        }
        for (const s of externalScripts) {
          root.appendChild(s);
        }
      }

      document.body.appendChild(root);
      containersRef.current.push(root);
    };

    parsed.forEach((group, idx) => {
      if (idx === 0) {
        injectGroup(group);
      } else {
        const timerId = window.setTimeout(() => {
          injectGroup(group);
        }, idx * 1500);
        timersRef.current.push(timerId);
      }
    });

    return cleanup;
  }, [isBlocked, serializedGroups]);

  return null;
}
