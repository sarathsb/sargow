import { createElement, type ReactNode } from 'react';
import { secureUrl } from './data';

const tags = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'blockquote', 'pre', 'code', 'br', 'hr', 'sub', 'sup']);
const ignored = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math']);

function render(node: Node, index: number): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (!(node instanceof HTMLElement)) return null;
  const tag = node.localName;
  if (ignored.has(tag)) return null;
  const children = Array.from(node.childNodes, render);
  if (tag === 'a') {
    const url = secureUrl(node.getAttribute('href'));
    return url ? <a href={url} target="_blank" rel="noreferrer" key={index}>{children}</a> : <span key={index}>{children}</span>;
  }
  if (tag === 'br' || tag === 'hr') return createElement(tag, { key: index });
  return createElement(tags.has(tag) ? tag : 'span', { key: index }, children);
}

export function RichText({ value }: { value: string }) {
  if (!/<(?:p|h[2-4]|ul|ol|li|strong|em|b|i|blockquote|pre|code|br|sub|sup)\b/i.test(value)) {
    return <div className="preline readable">{value}</div>;
  }
  const template = document.createElement('template');
  template.innerHTML = value;
  return <div className="readable">{Array.from(template.content.childNodes, render)}</div>;
}
