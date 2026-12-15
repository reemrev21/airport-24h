"use client";

/**
 * A script that runs while the page is parsed, before the first paint. React never runs
 * script tags it renders in the browser (and warns about them in development), so on the
 * client the tag is inert text.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
