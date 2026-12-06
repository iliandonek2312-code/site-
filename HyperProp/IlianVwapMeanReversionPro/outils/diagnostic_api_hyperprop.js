// =============================================================================
//  ILIAN — DIAGNOSTIC DE L'API HYPERPROP SCRIPTS  (à usage unique)
//
//  But : lire, sur VOTRE terminal, la vraie structure des données que reçoit un
//  script (noms des champs des bougies, unité du temps, fonctions de "hp",
//  format des "inputs"). Rien n'est envoyé nulle part, rien n'est modifié :
//  le script lit les bougies du graphique puis S'ARRÊTE VOLONTAIREMENT en
//  affichant un message d'erreur qui contient le résultat.
//
//  Mode d'emploi :
//    1. Indicators -> New indicator -> coller ce code à la place du modèle.
//    2. L'ajouter au graphique MNQ 1 min.
//    3. Copier le message d'erreur qui commence par ILIAN_DIAG et me l'envoyer.
//    4. Supprimer ensuite cet indicateur : il ne sert qu'une fois.
//
//  Si aucun message d'erreur n'est visible, remplacer MODE = 'erreur' par
//  MODE = 'legende' : le résultat s'affiche alors (tronqué) dans la légende.
// =============================================================================

var MODE = 'erreur';

function compute(bars, inputs, hp) {
  var info = { v: 1 };
  info.n = bars ? bars.length : -1;
  info.isArray = Array.isArray(bars);

  if (bars && bars.length > 0) {
    var b0 = bars[0];
    var bN = bars[bars.length - 1];
    info.keys = Object.keys(b0);
    info.types = {};
    for (var k in b0) info.types[k] = typeof b0[k];
    info.first = b0;
    info.last = bN;

    // Écart entre deux bougies pour chaque champ numérique (révèle le champ temps et son unité).
    if (bars.length > 2) {
      info.step = {};
      for (var k2 in b0) {
        if (typeof b0[k2] === 'number' && typeof bars[1][k2] === 'number') {
          info.step[k2] = [bars[1][k2] - b0[k2], bars[2][k2] - bars[1][k2]];
        }
      }
    }
  }

  info.hp = hp ? Object.keys(hp).map(function (name) { return name + ':' + typeof hp[name]; }) : 'hp absent';
  info.inputs = inputs;

  // Fuseaux horaires disponibles ? (nécessaire pour l'ouverture CME à 18:00 heure de New York)
  try {
    info.intlNY = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false
    }).format(new Date(Date.UTC(2026, 6, 1, 12, 0)));   // attendu "08:00"
  } catch (e) {
    info.intlNY = 'ERREUR ' + e.message;
  }
  info.tzOffsetMin = new Date(Date.UTC(2026, 0, 15)).getTimezoneOffset();
  // "typeof" ne lève pas d'erreur sur un nom inexistant : simple lecture.
  info.globals = {
    input: typeof input,
    indicator: typeof indicator,
    console: typeof console,
    Intl: typeof Intl
  };

  var text = 'ILIAN_DIAG ' + JSON.stringify(info);

  if (MODE === 'legende') {
    var empty = bars.map(function () { return null; });
    return { plots: [
      { title: text.slice(0, 180), values: empty },
      { title: text.slice(180, 360), values: empty },
      { title: text.slice(360, 540), values: empty }
    ] };
  }
  throw new Error(text);
}
