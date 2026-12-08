// Logo Home Market : maison + panier + feuille. Aucun élément de l'identité Pi Network.
export default function Logo({ size = 34, text = true }) {
  return (
    <span className="logo-wrap">
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#14532d" />
        <path d="M8 22 24 9l16 13" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M13 24h22l-2.5 12a2 2 0 0 1-2 1.6H17.5a2 2 0 0 1-2-1.6Z" fill="#fff" />
        <path d="M24 33c-4-1-5.5-4-5-7 3 0 5.600 1.500 5 7Zm0 0c4-1 5.500-4 5-7-3 0-5.600 1.500-5 7Z" fill="#16a34a" />
        <circle cx="38" cy="11" r="3.500" fill="#f97316" />
      </svg>
      {text && <strong>Home Market</strong>}
    </span>
  );
}
