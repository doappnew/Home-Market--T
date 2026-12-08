import * as StellarSdk from '@stellar/stellar-sdk';

// Réseau fixé en dur sur Pi Testnet : aucun paramètre ne permet de viser Mainnet.
const PASSPHRASE = 'Pi Testnet';
const HORIZON = 'https://api.testnet.minepi.com';

// La phrase secrète reste dans cette fermeture : jamais enregistrée, renvoyée ni journalisée.
export function createChain(seed) {
  const keypair = StellarSdk.Keypair.fromSecret(seed); // lève une erreur si la phrase est invalide
  const server = new StellarSdk.Horizon.Server(HORIZON);

  return {
    publicKey: keypair.publicKey(),
    async send({ destination, amount, memo, from }) {
      if (from && from !== keypair.publicKey()) {
        throw Object.assign(new Error('wallet'), { code: 'portefeuille_different', notSent: true });
      }
      let tx;
      try {
        const account = await server.loadAccount(keypair.publicKey());
        const fee = String(await server.fetchBaseFee());
        const timebounds = await server.fetchTimebounds(180);
        tx = new StellarSdk.TransactionBuilder(account, { fee, networkPassphrase: PASSPHRASE, timebounds })
          .addOperation(StellarSdk.Operation.payment({
            destination,
            asset: StellarSdk.Asset.native(),
            amount: Number(amount).toFixed(7)
          }))
          .addMemo(StellarSdk.Memo.text(memo))
          .build();
        tx.sign(keypair);
      } catch (e) {
        throw Object.assign(new Error('prepare'), { code: 'preparation', notSent: true });
      }
      try {
        const res = await server.submitTransaction(tx);
        return res.hash;
      } catch (e) {
        const status = e?.response?.status;
        // 400 = transaction rejetée par le réseau : elle n'est pas passée. Autre = incertain.
        const codes = e?.response?.data?.extras?.result_codes;
        const c = codes?.transaction || codes?.operations?.[0] || status || 'reseau';
        throw Object.assign(new Error('submit'), { code: String(c), notSent: status === 400 });
      }
    }
  };
}
