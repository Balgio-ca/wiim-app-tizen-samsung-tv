# Installer le serveur avec Docker

*[English version](../docker.md)*

L'app de la télé ne parle pas seule à ton WiiM : un petit serveur sur ton réseau fait le travail pour elle. Ce guide installe ce serveur avec Docker, sur un NAS, un Raspberry Pi ou n'importe quel ordinateur Linux qui reste allumé.

**Temps à prévoir :** environ 15 minutes.

## Sommaire

1. [Ce que fait le serveur](#1-ce-que-fait-le-serveur)
2. [Ce qu'il te faut](#2-ce-quil-te-faut)
3. [Réserver des adresses IP fixes](#3-réserver-des-adresses-ip-fixes)
4. [Installer sur Linux ou un Raspberry Pi](#4-installer-sur-linux-ou-un-raspberry-pi)
5. [Installer sur un NAS Synology](#5-installer-sur-un-nas-synology)
6. [Autres systèmes : Unraid, QNAP, Portainer, Docker Desktop](#6-autres-systèmes)
7. [Vérifier que tout fonctionne](#7-vérifier-que-tout-fonctionne)
8. [Brancher l'app de la télé](#8-brancher-lapp-de-la-télé)
9. [Mode foyer : la vidéo du feu](#9-mode-foyer--la-vidéo-du-feu)
10. [Mettre à jour, arrêter, désinstaller](#10-mettre-à-jour-arrêter-désinstaller)
11. [Sécurité](#11-sécurité)
12. [Dépannage](#12-dépannage)

## 1. Ce que fait le serveur

Le serveur, ce sont quatre petits conteneurs lancés ensemble par un seul fichier `docker-compose.yml`.

| Conteneur | Port | Rôle |
|---|---|---|
| `wiim-tv-server` | 8098 | [WiiM Now Playing](https://github.com/cvdlinden/wiim-now-playing), de cvdlinden. Il trouve ton WiiM et transmet son état et les commandes à l'app de la télé. |
| `wiim-tv-history` | 8099 | Tient l'historique d'écoute. Il lit ce que joue le WiiM toutes les 10 secondes et ne lui envoie jamais de commande. |
| `wiim-tv-fire` | 8097 | Diffuse la vidéo du feu pour le mode foyer. |
| `wiim-tv-visual` | 8101, 8102 | Le visualiseur : un téléphone près des enceintes écoute la pièce sur une page HTTPS (8102) et envoie les niveaux de la musique à la télé (8101). Aucun son ne quitte le téléphone, seulement les niveaux. |
| `wiim-tv-certs` | aucun | Tourne une seule fois au premier démarrage pour créer le certificat dont la page du téléphone a besoin, puis s'arrête. |

Tous restent sur ton réseau local. Chaque conteneur est en lecture seule, tourne avec ton utilisateur plutôt qu'en root, et a sa mémoire et ses processus plafonnés.

## 2. Ce qu'il te faut

- **Un ordinateur qui reste allumé**, sur le même réseau que le WiiM et la télé :
  - un NAS Synology, QNAP ou Unraid ;
  - un Raspberry Pi 4 ou 5 avec Raspberry Pi OS **64 bits** ;
  - n'importe quel mini-PC ou serveur Linux.

  Le serveur est léger : les quatre conteneurs sont plafonnés à moins de 500 Mo de mémoire en tout.
- **Docker avec Compose v2.** La commande `docker compose version` doit répondre.
- **Le réseau de l'hôte.** Les conteneurs utilisent le réseau de l'ordinateur lui-même pour trouver le WiiM. C'est le cas sur Linux et sur les NAS.
- **Docker Desktop sur Mac ou Windows n'est pas recommandé.** Son réseau de l'hôte est limité et n'a pas été testé avec ce projet. Voir la [section 6](#6-autres-systèmes).

Ces ports doivent être libres sur cet ordinateur : **8097, 8098, 8099, 8101 et 8102**.

## 3. Réserver des adresses IP fixes

Le WiiM, le serveur et la télé se trouvent par leur adresse IP. Par défaut, ton routeur prête ces adresses pour un temps limité, et peut en donner une nouvelle à un appareil après une panne de courant ou un redémarrage du routeur. Quand ça arrive, l'historique perd le WiiM, ou la télé perd le serveur.

Une **réservation DHCP** règle le problème : le routeur s'engage à toujours donner la même adresse au même appareil. Ça prend deux minutes par appareil, sans rien changer sur les appareils eux-mêmes.

| Appareil | Pourquoi son adresse ne doit pas changer | Où elle sert |
|---|---|---|
| **WiiM** | L'historique lit le WiiM à cette adresse. | `WIIM_HOST` dans le `.env` du serveur |
| **Serveur** (NAS, Raspberry Pi, ordinateur Linux) | L'app de la télé se connecte à cette adresse. | **Réglages > Système > Adresse du serveur** dans l'app de la télé |
| **Télé** | Recommandé : l'installation d'une nouvelle version de l'app avec apps2samsung s'en sert. | La commande d'installation d'apps2samsung |

### Trouver les adresses actuelles

- **Le WiiM :** dans l'app **WiiM Home**, ouvre ton WiiM, puis ses réglages. L'adresse IP est dans les informations de l'appareil, par exemple `192.168.1.50`.
- **Le serveur :** sur un Synology, dans **Panneau de configuration > Réseau > Interface réseau**. Sur Linux ou un Raspberry Pi, lance `hostname -I` ; la première adresse est la bonne.
- **La télé :** **Paramètres > Général > Réseau > État du réseau > Paramètres IP** (les noms des menus varient un peu selon le modèle).

Tu les trouves aussi toutes les trois dans la liste des appareils connectés de ton routeur.

### Faire la réservation dans le routeur

1. Ouvre les réglages de ton routeur : son app (Deco, eero, Google Home, Orbi...) ou sa page web, souvent `http://192.168.0.1` ou `http://192.168.1.1`.
2. Trouve le réglage de réservation. Son nom change d'une marque à l'autre : **Réservation d'adresse**, **Réservation DHCP**, **Réserver l'IP**, **Bail statique** ou **IP fixe**. Il se trouve souvent sous **Avancé**, **LAN** ou **Serveur DHCP**, ou dans les réglages de l'appareil lui-même.
3. Choisis l'appareil dans la liste des appareils connectés, et garde l'adresse qu'il a déjà. Comme ça, rien d'autre n'est à changer.
4. Enregistre. Recommence pour le serveur et la télé.

> **Conseil :** réserve l'adresse que l'appareil utilise déjà. Si tu en choisis une nouvelle, redémarre l'appareil pour qu'il la prenne, puis mets à jour `WIIM_HOST` dans `.env` (pour le WiiM) ou l'adresse du serveur dans l'app de la télé (pour le serveur).

> **Pourquoi pas une IP fixe réglée sur l'appareil lui-même ?** Ça fonctionne pour le serveur, mais la réservation est plus sûre : le routeur sait que l'adresse est prise et ne la donne jamais à un autre appareil. Le WiiM n'offre de toute façon aucun réglage d'IP fixe.

## 4. Installer sur Linux ou un Raspberry Pi

**Étape 1. Installe Docker,** s'il n'est pas déjà là. Suis le guide officiel pour ton système : <https://docs.docker.com/engine/install/>. Permets ensuite à ton utilisateur de lancer Docker sans `sudo` :

```bash
sudo usermod -aG docker $USER
```

Déconnecte-toi puis reconnecte-toi pour que ce soit pris en compte.

**Étape 2. Télécharge les fichiers du serveur.** Avec git :

```bash
git clone https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv.git
cd wiim-app-tizen-samsung-tv/server
```

Sans git, télécharge le `.zip` de la dernière version sur la page **Releases** du projet, décompresse-le, puis ouvre son dossier `server`.

**Étape 3. Prépare le dossier.** Lance le script de préparation avec ton utilisateur habituel, sans `sudo` :

```bash
./setup.sh
```

Il crée les dossiers de données à ton nom, crée le fichier de réglages `.env`, te demande l'adresse IP de ton WiiM et propose de télécharger la vidéo du feu.

**Étape 4. Vérifie les réglages.** Ouvre `.env` et vérifie ses trois valeurs :

| Réglage | Sens |
|---|---|
| `WIIM_HOST` | L'adresse IP de ton WiiM. Obligatoire. |
| `TZ` | Ton fuseau horaire, pour l'historique. Par exemple `America/Toronto` ou `Europe/Paris`. |
| `PUID`, `PGID` | Les numéros de ton utilisateur et de ton groupe, remplis par `setup.sh`. |

**Étape 5. Démarre le serveur :**

```bash
docker compose up -d
```

Le premier démarrage télécharge les images, ce qui prend une minute ou deux. Passe ensuite à la [section 7](#7-vérifier-que-tout-fonctionne).

## 5. Installer sur un NAS Synology

Ce guide suit DSM 7.2 et Container Manager.

**Étape 1. Installe Container Manager.** Dans le **Centre de paquets**, cherche *Container Manager* et installe-le. Ça crée aussi le dossier partagé `docker`.

**Étape 2. Active SSH,** pour lancer deux commandes : **Panneau de configuration > Terminal et SNMP > Activer le service SSH**. Tu pourras le désactiver à la fin.

**Étape 3. Copie les fichiers.** Télécharge le `.zip` de la dernière version sur la page **Releases** du projet et décompresse-le sur ton ordinateur. Dans **File Station**, crée un dossier `wiim-tv` dans le dossier partagé `docker`. Téléverse-y le **contenu** du dossier `server`. Tu dois alors avoir `/docker/wiim-tv/docker-compose.yml`.

**Étape 4. Connecte-toi en SSH** depuis un terminal sur ton ordinateur, avec ton compte du NAS et l'adresse de ton NAS :

```bash
ssh ton-utilisateur@192.168.1.10
cd /volume1/docker/wiim-tv
```

**Étape 5. Prépare et démarre.** Lance le script de préparation avec ton compte, sans `sudo`, puis démarre le serveur :

```bash
sh setup.sh
sudo docker compose up -d
```

Le script demande l'adresse IP de ton WiiM, et `sudo` demande le mot de passe de ton NAS. Sur les anciennes versions de DSM, utilise `sudo docker-compose up -d`, avec un tiret.

Les cinq conteneurs apparaissent ensuite dans **Container Manager > Conteneur**. Si le pare-feu du Synology est activé, autorise les ports TCP 8097 à 8102 depuis ton réseau local dans **Panneau de configuration > Sécurité > Pare-feu**.

## 6. Autres systèmes

**Unraid, QNAP, Portainer, CasaOS :**
- Crée une « stack » ou un projet « compose » à partir du `docker-compose.yml` du projet.
- Garde `network_mode: host`.
- Règle `WIIM_HOST`, `TZ`, `PUID` et `PGID` dans les variables d'environnement de la stack.
- Les fichiers du dossier `server` doivent être à côté du fichier compose, puisqu'ils sont montés de là : `history/`, `visual/`, `fire/`, et les dossiers vides `data/server`, `data/history` et `data/certs`.
- Ces dossiers doivent appartenir à `PUID:PGID`.

**Docker Desktop sur Mac ou Windows :** pas recommandé et pas testé.
- Les conteneurs ont besoin du réseau de l'hôte. Dans Docker Desktop, c'est un réglage en bêta : **Settings > Resources > Network > Enable host networking**.
- Même activé, la recherche du WiiM et l'accès depuis la télé peuvent échouer.
- Un Raspberry Pi ou un NAS reste le choix fiable.

## 7. Vérifier que tout fonctionne

**Les conteneurs :**

```bash
docker compose ps
```

`wiim-tv-server`, `wiim-tv-history`, `wiim-tv-fire` et `wiim-tv-visual` doivent être **running**. `wiim-tv-certs` doit être **exited (0)**, ce qui est normal : il ne tourne qu'une fois.

**Depuis un ordinateur ou un téléphone sur le même réseau,** remplace `192.168.1.10` par l'adresse du serveur :

| Ouvre | Tu dois voir |
|---|---|
| `http://192.168.1.10:8098` | La page WiiM Now Playing avec ce que joue ton WiiM. |
| `http://192.168.1.10:8099/history` | Une liste de titres en JSON. Elle reste vide tant qu'aucune chanson n'a joué 30 secondes. |
| `https://192.168.1.10:8102` | La page du téléphone pour le visualiseur. Le navigateur avertit d'abord au sujet du certificat, c'est prévu : voir la [section 12](#le-téléphone-dit-que-la-connexion-nest-pas-privée). |

**Les journaux, si quelque chose cloche :**

```bash
docker compose logs --tail 50
```

## 8. Brancher l'app de la télé

À la première ouverture sur la télé, l'app cherche elle-même ce serveur sur ton réseau. Elle essaie d'abord le réseau de la télé, puis les réseaux domestiques les plus courants. Quand elle trouve le serveur, choisis-le et appuie sur OK.

Si la recherche ne trouve rien, choisis **Entrer l'adresse** et tape l'adresse IP de l'ordinateur où tourne Docker, avec le pavé à l'écran ou les chiffres de ta télécommande. L'app teste l'adresse avant de l'enregistrer.

Tu peux changer l'adresse plus tard dans **Réglages > Système > Adresse du serveur**, et vérifier chaque service dans **Réglages > Aide > Tester la connexion**.

L'installation de l'app sur la télé est expliquée dans [Installer l'app sur la télé](install-tv.md).

## 9. Mode foyer : la vidéo du feu

Le mode foyer montre un feu de foyer derrière ce qui joue, avec le son du crépitement. La vidéo est une boucle 4K de 5 minutes qui pèse 323 Mo. Elle est trop lourde pour le dépôt de code, alors elle est jointe à chaque version publiée.

**Avec `setup.sh` :** le script demande s'il doit la télécharger. Réponds **Y** et il la place dans `fire/media/fire.mp4`, puis vérifie que le fichier est intact.

**À la main :** télécharge `fire.mp4` dans la dernière version de la page **Releases** du projet, puis place-le dans le dossier `fire/media`.

**Ta propre vidéo :** remplace `fire/media/fire.mp4` par n'importe quelle boucle de feu que tu as le droit d'utiliser.
- un fichier **MP4** en **H.264 ou H.265 (HEVC)**, en 1080p ou en 4K ;
- une boucle de quelques minutes ;
- **avec son son**, puisque le crépitement que tu entends est la piste sonore de la vidéo.

Rien à redémarrer : la télé la joue la prochaine fois que tu allumes le feu.

**Crédits :** vidéo du feu de [Pexels](https://www.pexels.com/video/11751758/), son du crépitement de [Pexels](https://www.pexels.com/video/946600/), les deux sous la [licence Pexels](https://www.pexels.com/license/).

## 10. Mettre à jour, arrêter, désinstaller

**Mettre à jour** vers une nouvelle version. Remplace les fichiers par ceux de la nouvelle version, garde ton `.env` et ton dossier `data`, puis :

```bash
git pull                 # ou copie les fichiers de la nouvelle version
docker compose pull
docker compose up -d
```

**Arrêter :**

```bash
docker compose down
```

**Désinstaller :** lance `docker compose down`, puis supprime le dossier. Ton historique est dans `data/history`, garde ce dossier si tu veux le récupérer plus tard.

## 11. Sécurité

- **Garde le serveur sur ton réseau local.** Ne redirige jamais ses ports vers Internet dans ton routeur.
  - La page WiiM Now Playing (8098) n'a pas de mot de passe, et n'importe qui qui peut l'ouvrir peut contrôler ton WiiM et mettre le serveur à jour.
  - C'est aussi pour ça que ce conteneur est en lecture seule.
- La page du téléphone utilise un **certificat auto-signé**, créé sur ton serveur au premier démarrage. Il sert seulement à donner au navigateur du téléphone le droit d'utiliser le micro.
- Le visualiseur n'envoie aucun son : le téléphone mesure les niveaux de la musique et n'envoie que ces chiffres à la télé.
- L'historique lit seulement ce que joue le WiiM. Il ne lui envoie jamais de commande.

## 12. Dépannage

### Erreur `WIIM_HOST` au démarrage

```
required variable WIIM_HOST is missing a value: Set WIIM_HOST in .env to your WiiM's IP address
```

Le fichier `.env` n'a pas l'adresse du WiiM. Relance `./setup.sh` ou modifie `.env`, puis `docker compose up -d`.

### « Address already in use » ou un conteneur qui redémarre sans arrêt

Un autre programme utilise déjà un des ports 8097 à 8102. Trouve lequel :

```bash
sudo ss -ltnp | grep -E ':(8097|8098|8099|8101|8102)\b'
```

Arrête ce programme, ou déplace-le sur un autre port. Les ports de ce projet ne peuvent pas changer, parce que l'app de la télé les attend.

### « Permission denied » dans les journaux

Les dossiers `data` n'appartiennent pas à l'utilisateur de `PUID`/`PGID`. Ça arrive quand ils ont été créés avec `sudo` ou par Docker lui-même. Corrige-le depuis le dossier `server` :

```bash
sudo chown -R "$(id -u):$(id -g)" data
```

Vérifie que `PUID` et `PGID` dans `.env` correspondent à `id -u` et `id -g`, puis `docker compose up -d`.

### La page du serveur ne montre aucun WiiM

- Vérifie que le serveur et le WiiM sont sur le **même réseau**. Des VLAN séparés ou un réseau Wi-Fi invité bloquent la recherche.
- Vérifie que le conteneur utilise `network_mode: host`.
- Un pare-feu sur le serveur peut bloquer les réponses de la recherche. Autorise le port UDP 1900, ou désactive le pare-feu le temps d'un essai.
- Redémarre-le : `docker compose restart server`.

### La télé ne joint pas le serveur

- Depuis un téléphone sur le même Wi-Fi que la télé, ouvre `http://IP-DU-SERVEUR:8098`. Si la page ne s'ouvre pas, le serveur n'est pas joignable depuis ce réseau.
- Sur Linux avec `ufw`, autorise les ports :

  ```bash
  sudo ufw allow 8097:8099/tcp
  sudo ufw allow 8101:8102/tcp
  ```

- Sur un NAS Synology, vérifie **Panneau de configuration > Sécurité > Pare-feu**.

### Le téléphone dit que la connexion n'est pas privée

C'est prévu : le certificat est créé par ton propre serveur, pas par une autorité publique.
- Sur iPhone, touche **Afficher les détails**, puis **visiter ce site web**.
- Sur Android avec Chrome, touche **Paramètres avancés**, puis **Continuer**.

Le navigateur laisse ensuite la page utiliser le micro.

### La page du téléphone s'ouvre, mais le micro est refusé

- La page doit être ouverte en **https://** sur le port **8102**.
- Vérifie que le navigateur a le droit d'utiliser le micro, dans les réglages du téléphone.
- Sur iPhone, Safari fonctionne, alors que certains autres navigateurs n'ont pas accès au micro.

### Le mode foyer n'affiche pas de vidéo

- Vérifie que `fire/media/fire.mp4` existe et que la télé peut la lire : ouvre `http://IP-DU-SERVEUR:8097/fire.mp4` sur un ordinateur, la vidéo doit jouer.
- Utilise du H.264 ou du H.265 en MP4. D'autres formats, comme WebM ou AV1, peuvent ne pas jouer sur toutes les télés.

### L'historique ou la télé a perdu le fil après une panne de courant

Le WiiM ou le serveur a reçu une nouvelle adresse du routeur. Trouve la nouvelle (voir la [section 3](#3-réserver-des-adresses-ip-fixes)), puis :
- pour le WiiM, mets à jour `WIIM_HOST` dans `.env` et lance `docker compose up -d` ;
- pour le serveur, change **Réglages > Système > Adresse du serveur** dans l'app de la télé, ou appuie sur OK sur l'écran « Connexion au serveur ».

Fais ensuite une réservation DHCP pour que ça ne se reproduise plus.

### Tout reprendre à zéro

```bash
docker compose down
rm -rf data/certs    # un nouveau certificat est créé au prochain démarrage
docker compose up -d
```

Supprimer `data/history` efface l'historique, et supprimer `data/server` efface les réglages de WiiM Now Playing.
