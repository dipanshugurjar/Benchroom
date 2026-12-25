/**
 * The courtroom has its own shell: no marketing header or footer, and the
 * workspace manages its own height so the transcript, controls and timer stay
 * in place while only the conversation scrolls.
 */
export default function CourtroomLayout({ children }: { children: React.ReactNode }) {
  return <main id="main">{children}</main>;
}
