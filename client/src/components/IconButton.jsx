// Icon-Knopf für wiederkehrende Aktionen (Annehmen, Ablehnen, Kopieren …). Der Name steht als aria-label (Screenreader)
// und als Tooltip (title). Einzelne Hauptaktionen behalten Symbol plus Wort (siehe .icon-btn-text).
export default function IconButton({ icon: Icon, label, tone = 'ghost', className = '', ...rest }) {
  return (
    <button type="button" className={`icon-btn is-${tone} ${className}`.trim()} aria-label={label} title={label} {...rest}>
      <Icon />
    </button>
  );
}
