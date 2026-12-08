import React, { useMemo } from 'react';
import { marked } from 'marked';

interface MarkdownRendererProps {
  content: string;
  className?: string;
  onOpenUrl?: (url: string, title?: string) => void;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  className = '',
  onOpenUrl,
}) => {
  // Configure marked options
  marked.setOptions({
    gfm: true,
    breaks: true,
  });

  const parsedHtml = useMemo(() => {
    try {
      return marked.parse(content || '') as string;
    } catch (err) {
      console.warn('Markdown parsing error:', err);
      return content;
    }
  }, [content]);

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const anchor = target.closest('a');
    if (anchor && anchor.href) {
      e.preventDefault();
      const href = anchor.getAttribute('href') || anchor.href;
      if (onOpenUrl) {
        onOpenUrl(href, anchor.textContent || undefined);
      } else {
        window.open(href, '_blank', 'noopener,noreferrer');
      }
    }
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`prose prose-sm max-w-none text-slate-800 leading-relaxed font-sans
        [&_p]:mb-2.5 [&_p:last-child]:mb-0
        [&_h1]:text-base [&_h1]:font-bold [&_h1]:text-slate-900 [&_h1]:mt-3 [&_h1]:mb-2 [&_h1]:border-b [&_h1]:border-slate-100 [&_h1]:pb-1
        [&_h2]:text-sm [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:mt-2.5 [&_h2]:mb-1.5
        [&_h3]:text-xs [&_h3]:font-bold [&_h3]:text-slate-800 [&_h3]:mt-2 [&_h3]:mb-1
        [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2 [&_ul]:space-y-1
        [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2 [&_ol]:space-y-1
        [&_li]:text-xs [&_li]:leading-normal
        [&_blockquote]:border-l-3 [&_blockquote]:border-[#185ba8] [&_blockquote]:bg-blue-50/50 [&_blockquote]:px-3 [&_blockquote]:py-1.5 [&_blockquote]:rounded-r-lg [&_blockquote]:my-2 [&_blockquote]:italic [&_blockquote]:text-slate-700
        [&_table]:w-full [&_table]:text-xs [&_table]:my-2 [&_table]:border-collapse [&_table]:rounded-lg [&_table]:overflow-hidden [&_table]:border [&_table]:border-slate-200
        [&_th]:bg-slate-100 [&_th]:font-semibold [&_th]:text-slate-700 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:border-b [&_th]:border-slate-200
        [&_td]:px-3 [&_td]:py-1.5 [&_td]:border-b [&_td]:border-slate-100
        [&_tr:last-child_td]:border-b-0
        [&_tr:nth-child(even)]:bg-slate-50/50
        [&_code]:bg-slate-100 [&_code]:text-[#185ba8] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-md [&_code]:text-[11px] [&_code]:font-mono
        [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-3 [&_pre]:rounded-xl [&_pre]:my-2.5 [&_pre]:overflow-x-auto [&_pre]:shadow-xs
        [&_pre_code]:bg-transparent [&_pre_code]:text-slate-100 [&_pre_code]:p-0 [&_pre_code]:text-xs
        [&_a]:text-[#185ba8] [&_a]:underline [&_a]:font-medium [&_a:hover]:text-[#0b2853] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-0.5 [&_a]:cursor-pointer
        [&_strong]:font-bold [&_strong]:text-slate-900
        [&_hr]:my-3 [&_hr]:border-slate-200
        ${className}
      `}
      dangerouslySetInnerHTML={{ __html: parsedHtml }}
    />
  );
};

export default MarkdownRenderer;
