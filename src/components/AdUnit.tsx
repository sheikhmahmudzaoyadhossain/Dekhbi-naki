import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Parses an HTML/script snippet and returns:
 * - nonScriptNodes: non-script DOM nodes (e.g. <div id="container-...">)
 * - inlineScripts: real <script> elements with inline textContent
 * - externalScripts: real <script> elements with a src attribute
 */
export function buildExecutableAdElements(rawHtml: string): {
  nonScriptNodes: Node[];
  inlineScripts: HTMLScriptElement[];
  externalScripts: HTMLScriptElement[];
} {
  const template = document.createElement('template');
  template.innerHTML = rawHtml.trim();

  const nonScriptNodes: Node[] = [];
  const inlineScripts: HTMLScriptElement[] = [];
  const externalScripts: HTMLScriptElement[] = [];

  const walk = (node: Node) => {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'SCRIPT') {
      const orig = node as HTMLScriptElement;
      const script = document.createElement('script');
      for (const attr of Array.from(orig.attributes)) {
        script.setAttribute(attr.name, attr.value);
      }
      if (orig.textContent) {
        script.textContent = orig.textContent;
      }
      if (orig.hasAttribute('src')) {
        externalScripts.push(script);
      } else {
        inlineScripts.push(script);
      }
      return;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const clone = node.cloneNode(false) as Element;
      const childScripts: HTMLScriptElement[] = [];
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName === 'SCRIPT') {
          const orig = child as HTMLScriptElement;
          const script = document.createElement('script');
          for (const attr of Array.from(orig.attributes)) {
            script.setAttribute(attr.name, attr.value);
          }
          if (orig.textContent) script.textContent = orig.textContent;
          childScripts.push(script);
        } else {
          clone.appendChild(child.cloneNode(true));
        }
      }
      nonScriptNodes.push(clone);
      for (const s of childScripts) {
        if (s.hasAttribute('src')) externalScripts.push(s);
        else inlineScripts.push(s);
      }
      return;
    }

    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      nonScriptNodes.push(node.cloneNode(true));
    }
  };

  for (const child of Array.from(template.content.childNodes)) {
    walk(child);
  }

  return { nonScriptNodes, inlineScripts, externalScripts };
}

function parseBannerDimensions(code: string): { width: number; height: number } {
  const widthMatch = code.match(/['"]?width['"]?\s*:\s*(\d+)/i);
  const heightMatch = code.match(/['"]?height['"]?\s*:\s*(\d+)/i);
  return {
    width: widthMatch ? Math.max(100, Number(widthMatch[1])) : 300,
    height: heightMatch ? Math.max(50, Number(heightMatch[1])) : 250,
  };
}

interface AdUnitProps {
  code: string | null | undefined;
  enabled: boolean;
  variant?: 'auto' | 'display' | 'native';
  className?: string;
}

export function AdUnit({
  code,
  enabled,
  variant = 'auto',
  className = '',
}: AdUnitProps) {
  const { isAdmin, authLoading } = useAuth();
  const location = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);

  const trimmed = code?.trim() ?? '';
  const isBlocked = authLoading || isAdmin || location.pathname.startsWith('/admin');
  const isActive = !isBlocked && enabled && trimmed.length > 0;
  const isAtOptionsBanner =
    variant === 'display' ||
    (variant === 'auto' && /\batOptions\b/i.test(trimmed));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = '';

    if (!isActive || isAtOptionsBanner) return;

    const { nonScriptNodes, inlineScripts, externalScripts } =
      buildExecutableAdElements(trimmed);

    for (const node of nonScriptNodes) {
      container.appendChild(node);
    }
    for (const s of inlineScripts) {
      container.appendChild(s);
    }
    for (const s of externalScripts) {
      container.appendChild(s);
    }

    return () => {
      container.innerHTML = '';
    };
  }, [isActive, isAtOptionsBanner, trimmed]);

  if (!isActive) return null;

  if (isAtOptionsBanner) {
    const { width, height } = parseBannerDimensions(trimmed);
    const srcDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;}</style></head><body>${trimmed}</body></html>`;

    return (
      <div
        className={`my-3 flex w-full max-w-full items-center justify-center overflow-hidden ${className}`}
      >
        <iframe
          title="Sponsored Banner"
          srcDoc={srcDoc}
          width={width}
          height={height}
          scrolling="no"
          frameBorder="0"
          className="max-w-full overflow-hidden border-0 bg-transparent"
          style={{
            width: `${width}px`,
            height: `${height}px`,
            maxWidth: '100%',
            overflow: 'hidden',
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`my-3 flex w-full max-w-full items-center justify-center overflow-hidden ${className}`}
    />
  );
}
