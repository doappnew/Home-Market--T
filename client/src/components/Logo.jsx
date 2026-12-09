// Logo Home Market : maison + panier de produits. Aucun élément de l'identité Pi Network.
export default function Logo({ size = 34, text = true }) {
  return (
    <span className="logo-wrap">
      <img src="/icon-192.png" width={size} height={size} alt="" style={{ borderRadius: 9 }} />
      {text && <strong>Home Market</strong>}
    </span>
  );
}
