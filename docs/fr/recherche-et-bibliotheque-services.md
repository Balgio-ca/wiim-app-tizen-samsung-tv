# Recherche et bibliothèque par service : exploration abandonnée

Statut : **abandonnée** (décembre 2026). Ce document garde la trace de ce qui a été
essayé, de ce qui marche, de ce qui est bloqué et pourquoi, pour servir de piste si
quelqu'un reprend l'idée. Le code est conservé sur la branche `feat/service-library`,
non fusionné dans `main`.

## Le but visé

Permettre à la télé de :

1. chercher un album ou un artiste sur les services branchés au WiiM (Qobuz, Tidal, etc.)
   et jouer le résultat ;
2. parcourir la bibliothèque du compte (albums favoris, listes de lecture) de chaque
   service, directement.

La règle de vie privée tenue tout du long : l'app est auto-hébergée par chaque
utilisateur. Le serveur lit les clés du compte sur le WiiM au moment voulu, les utilise
côté serveur, et ne renvoie à la télé que des listes normalisées (titres, identifiants
d'album, pochettes). Les **valeurs** des clés ne quittent jamais le réseau de la personne,
ne passent jamais dans l'app, ni dans une session d'assistant.

## Ce qui marche

### Recherche Qobuz, sans aucune clé de compte

Qobuz accepte la recherche avec le seul identifiant public de l'app (`app_id`), sans jeton
utilisateur. L'`app_id` se lit dans `GetUserInfo` (champ `clientId`, 9 chiffres ; il est le
même pour tous les WiiM, ce n'est pas un secret de compte).

```
GET https://www.qobuz.com/api.json/0.2/catalog/search?query=<q>&type=albums&limit=<n>&app_id=<clientId>
```

Testé en direct contre un vrai WiiM : « daft punk », « stromae », « adele », « la bottine
souriante » renvoient chacun 50 albums avec pochettes. On joue ensuite l'album avec le lien
que le WiiM ouvre lui-même (il fait le flux ; nous ne lui passons qu'une `SearchUrl`) :

```
https://www.qobuz.com/api.json/0.2/album/get?album_id=<id>&offset=0&limit=50     (qualité « 27 »)
```

C'est la seule partie pleinement fonctionnelle. Elle pourrait être livrée seule si on veut
juste la recherche Qobuz.

### Récents de tous les services de musique (correctif indépendant)

Séparé de la recherche, mais venu de la même exploration : les tablettes « Albums récents »
et « Playlists récentes » ne gardaient que Qobuz et Tidal, ce qui laissait très peu de
tuiles. Elles gardent maintenant les albums, listes et favoris de **n'importe quel service
de musique** (Qobuz, Tidal, Prime…), en classant par le lien (`listKind`) et en excluant les
radios. Pour les services autres que Qobuz et Tidal, on rejoue la description que le WiiM a
lui-même stockée (`innerXml` de `<ListInfo>`), mot pour mot, comme le fait déjà la relecture
de l'historique. Qobuz et Tidal gardent la forme reconstruite, éprouvée. Voir
`app/src/22-library.js` (`readLists`, `listKind`, `innerXml`, `openList`). La lecture d'un
album Prime par ce chemin n'a pas été vérifiée sur appareil.

## Ce qui est bloqué, et pourquoi

Le WiiM distribue, par `GetUserInfo` (UPnP, service `PlayQueue`), des jetons que **seul son
propre nuage (Linkplay) utilise**. Les API publiques des services les refusent.

Arguments de `GetUserInfo` : Qobuz `{AccountSource:"Qobuz", RefreshToken:""}` ;
Tidal `{AccountSource:"Tidal", Version:"2"}`. Le résultat est un `<Result>` contenant du JSON.

### Bibliothèque Qobuz (favoris, listes) : jeton refusé

Le champ `accessToken` (44 caractères) n'est **pas** un `user_auth_token` Qobuz valide.
Toutes les routes de compte renvoient `401 "User authentication is required"` :
`favorite/getUserFavorites`, `favorite/getUserFavoriteIds`, `playlist/getUserPlaylists`,
`purchase/getUserPurchases`, `user/get`. Essayé en paramètre `user_auth_token`, en en-tête
`X-User-Auth-Token`, en `Authorization: Bearer` ; la signature avec `appSecret` (32) ne
change rien. L'objet `credential{}` n'est que le forfait d'abonnement, pas de l'auth.

### Tidal : tout bloqué (recherche ET bibliothèque)

Le champ `access_token` (556 caractères) est refusé par `api.tidal.com/v1` avec
`401 subStatus 11002 "Token has invalid payload"`, autant pour les favoris
(`users/<id>/favorites/albums` et `/playlists`) que pour la recherche (`search/albums`).
L'ancien `X-Tidal-Token` (client web) donne `403`. L'objet `user{}` contient bien `userId` et
`countryCode` (valeur stockée vue : `CO`), mais sans jeton valide ça ne sert à rien. Tidal
n'offre donc rien d'exploitable à partir des jetons du WiiM.

### Favoris via le WiiM lui-même : non pris en charge par le firmware

Le service UPnP `PlayQueue` (`urn:schemas-wiimu-com`) expose `GetUserFavorites(AccountSource,
MediaType, Filter)`, mais tout appel renvoie `UPnP 501 "UserRegister failed"`, quel que soit
le `MediaType`. Même famille d'impasse que `SearchQueueOnline` / `GetQueueOnline`, qui
renvoient `501 "GetPlayListFormOnline failed"`. L'appareil n'expose aucun service
`ContentDirectory` / `MediaServer` (ses services : `AVTransport`, `ConnectionManager`,
`RenderingControl`, `PlayQueue` (wiimu), `QPlay` (tencent)).

## Conclusion

Montrer la bibliothèque personnelle (favoris, listes) n'est pas atteignable par ce que le
WiiM expose sur le réseau local : ses jetons sont refusés par les API des services, et son
action de favoris n'est pas servie par ce firmware. Seule la recherche Qobuz fonctionne, et
sans aucune clé.

## Pistes pour reprendre

- **Ouvrir une vraie session OAuth côté serveur** vers chaque service, avec les identifiants
  de la personne (pas les jetons du WiiM). Donnerait des jetons valides pour parcourir la
  bibliothèque. Lourd (identifiants, flux OAuth par service) et sort du principe « rien à
  configurer » tenu jusqu'ici.
- **Livrer la recherche Qobuz seule**, qui marche déjà sans clé, si le besoin se limite à
  « trouver et jouer un album ».
- **Revérifier plus tard le firmware du WiiM** : si une mise à jour sert les favoris sur le
  réseau local (`GetUserFavorites` sans 501), la bibliothèque redeviendrait possible sans
  toucher aux API des services.

## Où est le code (branche `feat/service-library`)

Serveur (Python, bibliothèque standard seulement) :

- `server/core/services.py` : `creds_from_result`, `qobuz_search_url`, `qobuz_albums`,
  `SERVICES`. Fonctions pures, testées dans `tests/server/test_core.py`.
- `server/core/wiimtv.py` : `wiim_account` (lit `GetUserInfo`), `service_fetch`,
  `service_caps` ; routes `GET /services.json` (quels services connectés savent chercher) et
  `GET /service/<qobuz|tidal>/search?q=` (albums normalisés). Les valeurs des clés restent
  côté serveur.

App (TV) :

- `app/src/38-service-browse.js` : recherche unifiée, loupe, clavier natif hors écran,
  filtre par service.
- `app/src/23-shelves.js` : tablette « Rechercher » avec la loupe, affichée seulement si un
  service connecté sait chercher (`/services.json`).
- `app/src/22-library.js` : élargissement des récents à tous les services (correctif
  indépendant, utile même sans la recherche).
- `app/index.html` : `<input id="kbd">` (clavier natif de la télé, hors écran) et le style de
  la loupe.
- `app/src/37-service-keys.js` : **sonde de débogage temporaire**. Affiche les NOMS des champs
  de `GetUserInfo` (jamais les valeurs), via une ligne « Clés des services » dans
  Réglages > Système. Pratique pour réinspecter les champs. **À retirer avant toute release.**

Pourquoi ce n'est pas livré : le serveur du NAS ne se met à jour qu'à une release
(l'image `ghcr.io/balgio-ca/wiim-tv:latest` est reconstruite au tag et récupérée par le NAS).
Sans release, la Frame parle au vieux serveur et la recherche répond « ne répond pas ».
Décision de décembre 2026 : abandonner l'idée et garder cette trace.
