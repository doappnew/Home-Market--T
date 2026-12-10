var o=document.getElementById('o');function log(s){o.textContent+='\n'+s}
o.textContent='URL: '+location.origin+'\nPi SDK présent: '+(!!window.Pi)+'\nNavigateur: '+navigator.userAgent;
function t(sb,scopes){
  scopes=scopes||['username','payments'];
  log('\n--- '+(sb?'sandbox':'normal')+' --- clic reçu '+new Date().toLocaleTimeString());
  if(!window.Pi){log('ERREUR: le SDK Pi est absent (ouvrez dans le Pi Browser)');return}
  try{ Pi.init({version:'2.0',sandbox:sb}); log('init ok'); }catch(e){ log('init erreur: '+e); }
  var to=setTimeout(function(){log('aucune réponse après 30 s')},30000);
  Pi.authenticate(scopes,function(p){log('paiement incomplet trouvé')}).then(function(a){
    clearTimeout(to);log('SUCCÈS utilisateur: '+(a.user&&a.user.username));
    return fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accessToken:a.accessToken})}).then(function(r){return r.text().then(function(x){log('serveur: '+r.status+' '+x.replace(/"token":"[^"]*"/,'"token":"…"'))})});
  }).catch(function(e){clearTimeout(to);log('ERREUR: '+(typeof e==='string'?e:JSON.stringify(e,Object.getOwnPropertyNames(Object(e)))))});
}

document.getElementById('b1').addEventListener('click',function(){t(false)});
document.getElementById('b2').addEventListener('click',function(){t(true)});
document.getElementById('b3').addEventListener('click',function(){t(false,['username'])});
document.getElementById('b4').addEventListener('click',function(){t(true,['username'])});
