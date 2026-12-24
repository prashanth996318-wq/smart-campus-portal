import React from 'react';

function renderInlineBold(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-cyan-200">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

/**
 * Safe plain-text & limited Markdown renderer (**bold**, bullet lists, paragraphs).
 * Never parses raw HTML, scripts, or arbitrary URLs.
 */
export function SafeMarkdownText({ content }: { content: string }) {
  const blocks = String(content || '').split(/\n{2,}/);

  return (
    <div className="space-y-2">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').filter((l) => l.trim().length > 0);
        const isBulletList =
          lines.length > 0 && lines.every((l) => /^\s*(?:•|-|\*)\s+/.test(l));

        if (isBulletList) {
          return (
            <ul key={`blk-${bIdx}`} className="space-y-1 pl-3">
              {lines.map((line, lIdx) => {
                const cleaned = line.replace(/^\s*(?:•|-|\*)\s+/, '');
                return (
                  <li key={`li-${bIdx}-${lIdx}`} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                    <span>{renderInlineBold(cleaned, `li-${bIdx}-${lIdx}`)}</span>
                  </li>
                );
              })}
            </ul>
          );
        }

        return (
          <div key={`blk-${bIdx}`} className="space-y-1">
            {lines.map((line, lIdx) => {
              if (/^\s*(?:•|-|\*)\s+/.test(line)) {
                const cleaned = line.replace(/^\s*(?:•|-|\*)\s+/, '');
                return (
                  <div key={`ln-${bIdx}-${lIdx}`} className="flex items-start gap-1.5 pl-1">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                    <span>{renderInlineBold(cleaned, `ln-${bIdx}-${lIdx}`)}</span>
                  </div>
                );
              }
              return (
                <p key={`p-${bIdx}-${lIdx}`} className="leading-relaxed">
                  {renderInlineBold(line, `p-${bIdx}-${lIdx}`)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
