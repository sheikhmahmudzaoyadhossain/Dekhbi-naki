import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useAuth } from '../context/AuthContext';
import { buildExecutableAdElements } from './AdUnit';

/**
 * Injects global body ad scripts (Popunder & Social Bar / Vignette) across all
 * public pages (HomePage, VideoListPage, VideoDetailPage), and strictly removes
 * them on /admin or whenever an admin is logged in.
 */
export function GlobalAds() {
  const { settings } = useSiteSettings();
  const { isAdmin, authLoading } = useAuth();
  const location = useLocation();
  const injectedNodesRef = useRef<Node[]>([]);

  const isBlocked = authLoading || isAdmin || location.pathname.startsWith('/admin');

  const legacyPopunder =
    !isBlocked && settings.ad_popunder_enabled
      ? settings.ad_popunder_code?.trim() || ''
      : '';
  const legacySocialBar =
    !isBlocked && settings.ad_social_bar_enabled
      ? settings.ad_social_bar_code?.trim() || ''
      : '';

  const networkCodes = !isBlocked
    ? (settings.ad_networks ?? [])
        .filter((net) => net.enabled)
        .flatMap((net) => [net.popunder_code?.trim() || '', net.social_bar_code?.trim() || ''])
        .filter(Boolean)
    : [];

  const allCodesKey = [legacyPopunder, legacySocialBar, ...networkCodes].filter(Boolean).join('\n<!--SEP-->\n');

  useEffect(() => {
    // Cleanup any previously injected nodes
    for (const node of injectedNodesRef.current) {
      node.parentNode?.removeChild(node);
    }
    injectedNodesRef.current = [];

    if (isBlocked || !allCodesKey) return;

    const codes = allCodesKey.split('\n<!--SEP-->\n').filter(Boolean);
    if (codes.length === 0) return;

    const added: Node[] = [];
    for (const code of codes) {
      const { nonScriptNodes, inlineScripts, externalScripts } =
        buildExecutableAdElements(code);

      for (const node of nonScriptNodes) {
        document.body.appendChild(node);
        added.push(node);
      }
      for (const s of inlineScripts) {
        document.body.appendChild(s);
        added.push(s);
      }
      for (const s of externalScripts) {
        document.body.appendChild(s);
        added.push(s);
      }
    }

    injectedNodesRef.current = added;

    return () => {
      for (const node of injectedNodesRef.current) {
        node.parentNode?.removeChild(node);
      }
      injectedNodesRef.current = [];
    };
  }, [isBlocked, allCodesKey]);

  return null;
}
