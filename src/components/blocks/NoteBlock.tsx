import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { BlockViewProps } from "./types";

// react-markdown varsayılan olarak ham HTML'i render etmez ve tehlikeli
// URL şemalarını (javascript: vb.) temizler. rehype-raw bilinçli olarak yok.
export function NoteBlock({ data }: BlockViewProps<"note">) {
  return (
    <div className="md text-[0.92rem] leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">
              {children}
            </a>
          ),
          img: () => null,
        }}
      >
        {data.markdown || "_Boş not_"}
      </ReactMarkdown>
    </div>
  );
}
