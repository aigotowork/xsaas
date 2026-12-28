/** The original Fieldnotes notebook mark also supplies the optional shared image renderer. */
const LOGO_VIEW_BOX = "0 0 40 40";
export const EMAIL_LOGO = { pathname: "/logo.png", width: 40, height: 40 } as const;
export const SITE_LOGO = { ...EMAIL_LOGO, width: 120, height: 120 } as const;

export function renderLogoSvg({ size }: { size?: { width: number; height: number } } = {}): string {
  const dimensions = size ? ` width="${size.width}" height="${size.height}"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_VIEW_BOX}"${dimensions}><rect width="40" height="40" rx="9" fill="#245747"/><path d="M12 9h17v23H12z" fill="#fff9ec"/><path d="M9 9v23m8-16h8m-8 5h8m-8 5h5" stroke="#245747" stroke-width="2"/></svg>`;
}
