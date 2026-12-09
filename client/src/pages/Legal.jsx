import { Link } from 'react-router-dom';

const MAJ = '9 décembre 2026';

export function Privacy() {
  return (
    <article className="legal">
      <h2>Politique de confidentialité</h2>
      <p className="muted">Home Market — dernière mise à jour : {MAJ}</p>
      <p>Home Market est une application de marché en ligne (produits vivriers et approvisionnement) qui fonctionne dans le Pi Browser et se paie exclusivement en Pi. Cette page explique quelles données nous utilisons et pourquoi.</p>

      <h3>1. Données que nous recevons</h3>
      <ul>
        <li><b>Compte Pi :</b> votre nom d'utilisateur Pi et votre identifiant Pi, obtenus par Pi Network lorsque vous vous connectez. Nous ne recevons ni votre mot de passe, ni votre phrase secrète, ni la clé de votre portefeuille.</li>
        <li><b>Commandes :</b> les produits commandés, les quantités, les montants en Pi, le statut et les identifiants de paiement.</li>
        <li><b>Livraison :</b> l'adresse et le numéro de téléphone que vous saisissez pour être livré.</li>
        <li><b>Vendeurs :</b> le nom de la boutique, les produits publiés, leurs photos et leurs prix.</li>
      </ul>

      <h3>2. Pourquoi nous les utilisons</h3>
      <ul>
        <li>Traiter et suivre vos commandes et vos paiements en Pi.</li>
        <li>Permettre au vendeur de préparer, peser et livrer votre commande.</li>
        <li>Assurer la sécurité de l'application et prévenir la fraude.</li>
      </ul>

      <h3>3. Paiements</h3>
      <p>Les paiements sont effectués dans le Pi Browser via le Pi SDK. Home Market ne collecte aucune carte bancaire. Les montants sont calculés par notre serveur et vérifiés avant chaque paiement.</p>

      <h3>4. Partage des données</h3>
      <p>Nous ne vendons pas vos données et n'affichons pas de publicité. Votre commande, votre adresse et votre téléphone sont visibles uniquement par le vendeur concerné, le livreur et l'administration de Home Market. Nos prestataires techniques (hébergement et base de données) traitent les données pour notre compte.</p>

      <h3>5. Conservation et vos droits</h3>
      <p>Les données de commande sont conservées le temps nécessaire au suivi, aux litiges et aux obligations légales. Vous pouvez demander l'accès, la correction ou la suppression de vos données personnelles en contactant l'administration de Home Market depuis l'application.</p>

      <h3>6. Sécurité</h3>
      <p>Les échanges sont chiffrés (HTTPS). L'accès aux données est limité et contrôlé par rôle (client, vendeur, administrateur).</p>

      <h3>7. Phase de test</h3>
      <p>Home Market est actuellement en phase de test sur le réseau de test (Testnet) de Pi Network. Les Pi utilisés n'ont pas de valeur réelle pendant cette phase.</p>

      <h3>8. Modifications</h3>
      <p>Nous pouvons mettre à jour cette politique. La date de mise à jour figure en haut de cette page.</p>
      <p><Link to="/conditions">Voir les conditions d'utilisation</Link></p>
    </article>
  );
}

export function Terms() {
  return (
    <article className="legal">
      <h2>Conditions d'utilisation</h2>
      <p className="muted">Home Market — dernière mise à jour : {MAJ}</p>

      <h3>1. Objet</h3>
      <p>Home Market est une place de marché qui met en relation des clients et des vendeurs de produits vivriers et de ravitaillement. En utilisant l'application, vous acceptez ces conditions.</p>

      <h3>2. Compte</h3>
      <p>La connexion se fait avec votre compte Pi. Vous êtes responsable de l'usage de votre compte et vous devez fournir des informations de livraison exactes.</p>

      <h3>3. Commandes et prix</h3>
      <ul>
        <li>Les prix sont affichés et payés en Pi. Les photos sont illustratives et non contractuelles.</li>
        <li><b>Produits à conditionnement fixe :</b> le montant affiché est le montant payé.</li>
        <li><b>Produits vendus au poids variable :</b> le vendeur pèse la commande et vous envoie le poids et le montant exacts. Vous ne payez qu'après avoir accepté ce montant. Vous pouvez le refuser : la commande est alors annulée.</li>
        <li>Le prix appliqué est celui en vigueur au moment de la commande.</li>
      </ul>

      <h3>4. Paiement</h3>
      <p>Le paiement s'effectue dans le Pi Browser. Une commande n'est confirmée qu'une fois le paiement validé.</p>

      <h3>5. Livraison</h3>
      <p>Les frais et les délais de livraison sont indiqués avant le paiement. Le client doit être joignable à l'adresse indiquée.</p>

      <h3>6. Annulation et litiges</h3>
      <p>Une commande peut être annulée avant sa préparation. En cas de problème (produit manquant, non conforme ou abîmé), contactez l'administration depuis l'application. Nous examinons chaque cas avec le vendeur.</p>

      <h3>7. Obligations des vendeurs</h3>
      <p>Les vendeurs publient des produits conformes à leur description, tiennent leur stock et leurs prix à jour, pèsent honnêtement et respectent les règles d'hygiène applicables aux denrées. Home Market peut suspendre un vendeur qui ne respecte pas ces règles.</p>

      <h3>8. Usage interdit</h3>
      <p>Il est interdit de fausser les commandes ou les prix, de contourner le paiement, de publier des contenus illicites ou de nuire au fonctionnement de l'application.</p>

      <h3>9. Phase de test</h3>
      <p>L'application fonctionne actuellement sur le réseau de test (Testnet) de Pi Network. Les Pi utilisés n'ont pas de valeur réelle et les fonctionnalités peuvent changer.</p>

      <h3>10. Responsabilité</h3>
      <p>Home Market fournit la plateforme. Chaque vendeur reste responsable de ses produits. Nous ne garantissons pas une disponibilité continue de l'application.</p>

      <h3>11. Modifications</h3>
      <p>Nous pouvons modifier ces conditions. La date de mise à jour figure en haut de cette page.</p>
      <p><Link to="/confidentialite">Voir la politique de confidentialité</Link></p>
    </article>
  );
}
