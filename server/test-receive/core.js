// Test de réception Pi : l'application ENVOIE quelques Test-Pi à un pionnier (paiement App -> Utilisateur).
// Toutes les dépendances (base, API Pi, blockchain) sont injectées : la logique se teste sans réseau.
// Règle d'or : on ne renvoie JAMAIS automatiquement un envoi dont le résultat est incertain.

export const NETWORK = 'Pi Testnet';
export const MAX_AMOUNT = 1; // plafond en dur, quoi que dise la configuration

export function createTestReceive({ enabled, amount = 0.1, store, pi, chain, log = () => {} }) {
  const amt = Math.min(Math.max(Number(amount) || 0.1, 0.0000001), MAX_AMOUNT);
  let busy = false; // un seul envoi à la fois dans ce processus (la base garantit le reste)

  const code = (e) => String(e?.code ?? e?.response?.status ?? e?.status ?? 'inconnu').slice(0, 40);

  async function status(user) {
    if (!enabled) return { enabled: false };
    const s = await store.summary(user.id);
    return { enabled: true, open: s.open, remaining: s.remaining, mine: s.mine };
  }

  async function finalize(claimId, paymentId, txid) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const r = await pi.complete(paymentId, txid);
      if (r.ok || r.alreadyCompleted) {
        await store.setStatus(claimId, 'complete');
        await log(claimId, 'finalise');
        return true;
      }
      await log(claimId, 'finalisation_echec', String(r.status ?? 'inconnu'));
    }
    return false; // la reprise automatique finira le travail
  }

  async function claim(user) {
    if (!enabled) return { error: 'desactive' };
    if (!user?.pi_uid) return { error: 'pi_uid_manquant' };
    if (busy) return { error: 'occupe' };
    busy = true;
    let claimId = null;
    let sent = false;
    try {
      const r = await store.reserve(user.id, user.pi_uid, amt);
      if (r.code !== 'ok') return { error: r.code };
      claimId = r.claimId;
      await log(claimId, 'place_reservee');

      const created = await pi.createPayment({
        amount: amt,
        memo: 'Test de reception Home Market',
        metadata: { type: 'test_receive', claimId },
        uid: user.pi_uid
      });
      if (!created.ok) {
        await store.setStatus(claimId, 'echoue', 'creation_paiement');
        await log(claimId, 'creation_paiement_echec', String(created.status ?? 'inconnu'));
        return { error: 'creation_paiement' };
      }
      const p = created.data;
      await store.setPayment(claimId, p.identifier);
      await log(claimId, 'paiement_cree');

      // Garde-fou : aucun chemin ne doit mener à Mainnet
      if (p.network !== NETWORK) {
        await pi.cancel(p.identifier);
        await store.setStatus(claimId, 'echoue', 'reseau_non_testnet');
        await log(claimId, 'reseau_refuse');
        return { error: 'reseau_non_testnet' };
      }
      if (!p.to_address) {
        await pi.cancel(p.identifier);
        await store.setStatus(claimId, 'echoue', 'destinataire_manquant');
        return { error: 'destinataire_manquant' };
      }

      await store.setStatus(claimId, 'envoi');
      let txid;
      try {
        txid = await chain.send({ destination: p.to_address, amount: amt, memo: p.identifier, from: p.from_address });
      } catch (e) {
        if (e?.notSent === true) {
          // Échec sûr : rien n'est parti, on annule et on libère la place
          await pi.cancel(p.identifier);
          await store.setStatus(claimId, 'echoue', code(e));
          await log(claimId, 'envoi_refuse', code(e));
          return { error: 'envoi_impossible' };
        }
        // Résultat incertain : on ne renvoie jamais, vérification manuelle
        await store.setStatus(claimId, 'a_verifier', code(e));
        await log(claimId, 'envoi_incertain', code(e));
        return { error: 'a_verifier' };
      }
      sent = true;
      await store.setTx(claimId, txid);
      await log(claimId, 'envoye_blockchain');

      const done = await finalize(claimId, p.identifier, txid);
      return { ok: true, status: done ? 'complete' : 'envoye' };
    } catch (e) {
      if (claimId && !sent) {
        await store.setStatus(claimId, 'a_verifier', code(e)).catch(() => {});
        await log(claimId, 'erreur_interne', code(e)).catch(() => {});
      }
      return { error: 'erreur_serveur' };
    } finally {
      busy = false;
    }
  }

  // Reprise automatique : termine les envois déjà partis, jamais de renvoi.
  async function recover() {
    if (!enabled) return;
    for (const c of await store.stale()) {
      try {
        if (c.status === 'envoye' && c.txid && c.payment_id) {
          await finalize(c.id, c.payment_id, c.txid);
        } else if (c.status === 'envoi' && c.payment_id) {
          const g = await pi.get(c.payment_id);
          const txid = g.ok && g.data?.transaction?.txid;
          if (txid) {
            await store.setTx(c.id, txid);
            await finalize(c.id, c.payment_id, txid);
          } else {
            await store.setStatus(c.id, 'a_verifier', 'txid_introuvable');
            await log(c.id, 'reprise_a_verifier');
          }
        } else if (c.status === 'reserve') {
          if (c.payment_id) await pi.cancel(c.payment_id);
          await store.setStatus(c.id, 'echoue', 'abandonne');
        }
      } catch (e) {
        await log(c.id, 'reprise_erreur', code(e)).catch(() => {});
      }
    }
  }

  return { claim, status, recover, amount: amt };
}
