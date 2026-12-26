import { APP_NAME, SUPPORT_EMAIL, SUPPORT_PHONE } from '../../config/phase';

// "Contact support" text with the configured email / phone as links. Generic wording when none is configured.
export default function SupportLine({ prefix = '' }) {
  const parts = [];
  if (SUPPORT_EMAIL) parts.push(<a key="e" className="font-semibold underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>);
  if (SUPPORT_PHONE) parts.push(<a key="p" className="font-semibold underline" href={`tel:${SUPPORT_PHONE.replace(/\s+/g, '')}`}>{SUPPORT_PHONE}</a>);
  return (
    <span data-testid="support-line">
      {prefix}Contact {APP_NAME} support
      {parts.length > 0 && <> on {parts.reduce((acc, p, i) => (i ? [...acc, ' or ', p] : [p]), [])}</>}
    </span>
  );
}
