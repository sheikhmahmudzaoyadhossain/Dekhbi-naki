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

  const popunderCode =
    !isBlocked && settings.ad_popunder_enabled
      ? settings.ad_popunder_code?.trim() || ''
      : '';
  const socialBarCode =
    !isBlocked && settings.ad_social_bar_enabled
      ? settings.ad_social_bar_code?.trim() || ''
      : '';

  useEffect(() => {
    // Cleanup any previously injected nodes
    for (const node of injectedNodesRef.current) {
      node.parentNode?.removeChild(node);
    }
    injectedNodesRef.current = [];

    if (isBlocked) return;

    const codes = [popunderCode, socialBarCode].filter(Boolean);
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
  }, [isBlocked, popunderCode, socialBarCode]);

  return null;
}
