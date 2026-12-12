# Installer le serveur avec Docker

*[English version](../docker.md)*

L'app de la télé ne parle pas seule à ton WiiM : un petit serveur sur ton réseau fait le travail pour elle. C'est une seule image Docker, `ghcr.io/balgio-ca/wiim-tv`, qui tourne sur un NAS, un Raspberry Pi, un ordinateur Linux, un Mac ou un PC Windows.

**Temps à prévoir :** une dizaine de minutes.

> **Le plus simple :** l'[installation guidée sur le site](https://balgio-ca.github.io/wiim-app-tizen-samsung-tv/#install) (en anglais) pose trois questions et montre seulement les étapes de ton installation, avec le fichier prêt à coller.

## Sommaire

1. [Ce que fait le serveur](#1-ce-que-fait-le-serveur)
2. [Ce qu'il te faut](#2-ce-quil-te-faut)
3. [Installer sur un NAS Synology](#3-installer-sur-un-nas-synology)
4. [Installer sur un NAS UGREEN](#4-installer-sur-un-nas-ugreen)
5. [Installer sur un autre NAS ou dans Portainer](#5-installer-sur-un-autre-nas-ou-dans-portainer)
6. [Installer sur Linux ou un Raspberry Pi](#6-installer-sur-linux-ou-un-raspberry-pi)
7. [Installer sur un Mac ou un PC Windows](#7-installer-sur-un-mac-ou-un-pc-windows)
8. [Vérifier que tout fonctionne](#8-vérifier-que-tout-fonctionne)
9. [Brancher l'app de la télé](#9-brancher-lapp-de-la-télé)
10. [Réserver des adresses IP fixes](#10-réserver-des-adresses-ip-fixes)
11. [Réglages](#11-réglages)
12. [La vidéo du foyer](#12-la-vidéo-du-foyer)
13. [Mettre à jour, arrêter, désinstaller](#13-mettre-à-jour-arrêter-désinstaller)
14. [Passer de l'ancienne installation](#14-passer-de-lancienne-installation)
15. [Sécurité](#15-sécurité)
16. [Dépannage](#16-dépannage)

## 1. Ce que fait le serveur

Un seul conteneur fait tout ce dont l'app de la télé a besoin :

| Port | Rôle |
|---|---|
| 8098 | Trouve ton WiiM, transmet son état et les commandes de la télécommande, cherche les paroles. Sa page, `http://<serveur>:8098`, dit en mots simples ce qui fonctionne. |
| 8099 | Garde l'historique de ce qui a joué. |
| 8097 | Diffuse la vidéo du foyer. |
| 8101 | Envoie à la télé les niveaux du visualiseur. |
| 8102 | La page du visualiseur pour le téléphone (HTTPS). Le téléphone écoute près des enceintes et n'envoie que des niveaux, jamais le son. |

Tout est gardé dans un seul volume, `/data` : les réglages, l'historique, le certificat de la page du téléphone et la vidéo du foyer. L'image pèse environ 75 Mo et utilise environ 64 Mo de mémoire. Elle tourne sur `amd64` et `arm64`.

## 2. Ce qu'il te faut

- **Un appareil toujours allumé,** sur le même réseau que le WiiM et la télé : un NAS, un Raspberry Pi 3, 4 ou 5 avec Raspberry Pi OS en **64 bits**, un mini-PC Linux, ou un Mac ou un PC qui ne se met jamais en veille.
- **Docker.** Les NAS l'ont dans leur boutique d'apps (Container Manager chez Synology, Docker chez UGREEN, Container Station chez QNAP). Sur un ordinateur, c'est Docker Engine sous Linux et Docker Desktop sur Mac et Windows.
- **Des ports libres :** 8097, 8098, 8099, 8101 et 8102.

Le dossier [`install`](../../install) contient deux fichiers Compose :

- [`docker-compose.yml`](../../install/docker-compose.yml) pour Linux, Raspberry Pi et les NAS. Il utilise le réseau de l'hôte, ce qui permet au serveur de trouver le WiiM tout seul.
- [`docker-compose.desktop.yml`](../../install/docker-compose.desktop.yml) pour Docker Desktop sur Mac et Windows. Le réseau de l'hôte n'y fonctionne pas, alors les ports sont publiés et il faut donner l'adresse du WiiM.

## 3. Installer sur un NAS Synology

Il faut DSM 7.2 ou plus récent.

1. **Installe Container Manager :** ouvre le **Centre de paquets**, cherche **Container Manager**, puis **Installer**. Il crée le dossier partagé `docker`.
2. **Crée un dossier :** dans **File Station**, ouvre le dossier partagé `docker` et crée un dossier nommé `wiim-tv`.
3. **Crée le projet :** ouvre **Container Manager**, puis **Projet**, puis **Créer**.
   - Nom du projet : `wiim-tv`.
   - Chemin : le dossier `docker/wiim-tv`.
   - Source : **Créer docker-compose.yml**, puis colle le contenu de [`install/docker-compose.yml`](../../install/docker-compose.yml). Remplace `TZ` par ton fuseau horaire.
4. Choisis **Suivant**, passe le portail web, puis **Terminé**.

Le NAS télécharge l'image, puis la démarre. Elle redémarre toute seule après un redémarrage du NAS. Passe ensuite à la [section 8](#8-vérifier-que-tout-fonctionne).

## 4. Installer sur un NAS UGREEN

1. **Installe Docker :** ouvre l'**App Center**, trouve **Docker**, puis **Installer**.
2. Ouvre **Docker**, puis **Projet**, puis **Créer**.
3. Nomme-le `wiim-tv`, choisis un dossier où le garder, puis colle le contenu de [`install/docker-compose.yml`](../../install/docker-compose.yml) dans la zone Compose. Remplace `TZ` par ton fuseau horaire.
4. Choisis **Déployer**.

Le nom des boutons peut changer un peu d'une version d'UGOS à l'autre. Passe ensuite à la [section 8](#8-vérifier-que-tout-fonctionne).

## 5. Installer sur un autre NAS ou dans Portainer

Chaque NAS a un endroit où coller un fichier Compose. Colle le contenu de [`install/docker-compose.yml`](../../install/docker-compose.yml), remplace `TZ`, puis déploie :

- **QNAP :** Container Station, **Applications**, **Créer**.
- **TrueNAS SCALE** 24.10 ou plus récent : **Apps**, **Discover Apps**, le menu, **Install via YAML**.
- **Unraid :** installe le plugin **Compose Manager**, puis **Add New Stack**.
- **Portainer** ou **Dockge**, sur n'importe quel système : **Stacks**, **Add stack**.
- **CasaOS :** **Custom Install**, puis **Import** du fichier Compose.

## 6. Installer sur Linux ou un Raspberry Pi

1. **Installe Docker,** s'il n'y est pas déjà :

   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   ```

2. **Démarre le serveur** dans un nouveau dossier :

   ```bash
   mkdir -p ~/wiim-tv && cd ~/wiim-tv
   curl -fsSLO https://raw.githubusercontent.com/Balgio-ca/wiim-app-tizen-samsung-tv/main/install/docker-compose.yml
   sudo docker compose up -d
   ```

   Change d'abord `TZ` dans `docker-compose.yml` si tu veux l'historique à ton heure.

Sans Compose, une seule commande fait la même chose :

```bash
docker run -d --name wiim-tv --network host --restart unless-stopped \
  -e TZ=America/Toronto -v wiim-tv-data:/data \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true \
  ghcr.io/balgio-ca/wiim-tv:latest
```

## 7. Installer sur un Mac ou un PC Windows

1. **Installe Docker Desktop** depuis [docker.com](https://www.docker.com/products/docker-desktop/). Sur Windows, accepte l'installation de WSL si elle est proposée, puis redémarre. Dans ses réglages, active **Start Docker Desktop when you sign in**.
2. **Trouve l'adresse IP de ton WiiM :** dans l'app **WiiM Home**, choisis ton WiiM, l'engrenage, puis **Informations sur l'appareil**.
3. **Crée un dossier** nommé `wiim-tv` et enregistre-y [`install/docker-compose.desktop.yml`](../../install/docker-compose.desktop.yml) sous le nom `docker-compose.yml`.
4. **Inscris l'adresse du WiiM** dans `WIIM_HOST`, par exemple `WIIM_HOST: "192.168.1.30"`. Remplace `TZ`. Tu peux aussi inscrire l'adresse de l'ordinateur dans `SERVER_IP`, pour la page d'état.
5. **Démarre-le :** ouvre un terminal dans ce dossier (sur Mac, ouvre Terminal, tape `cd` suivi d'une espace et glisse le dossier dans la fenêtre ; sur Windows, clic droit dans le dossier, puis **Ouvrir dans le terminal**), puis lance :

   ```bash
   docker compose up -d
   ```

6. **Garde l'ordinateur éveillé.** Sur Mac : Réglages Système, **Énergie**, **Empêcher la suspension d'activité automatique lorsque l'écran est éteint**. Sur Windows : Paramètres, Système, **Alimentation**, mise en veille **Jamais** sur secteur. Si Windows pose une question sur le pare-feu, autorise les **réseaux privés**.

## 8. Vérifier que tout fonctionne

Sur n'importe quel ordinateur ou téléphone de ton réseau, ouvre :

```
http://<adresse du serveur>:8098
```

L'adresse du serveur est celle qui ouvre ton NAS, la première que montre `hostname -I` sous Linux, ou celle des réglages Wi-Fi d'un Mac ou d'un PC.

![La page d'état](../images/status-page.png)

La page dit en mots simples ce qui fonctionne : le WiiM trouvé, la télé branchée, la vidéo du foyer, l'historique, le visualiseur et les paroles. Un point vert veut dire prêt, un point orange signale quelque chose à regarder, et la ligne dit quoi faire. Le point de la télé devient vert une fois l'app installée. La page se rafraîchit toutes les 10 secondes. La section **Avancé** donne les détails techniques, aussi offerts à `/status.json`.

## 9. Brancher l'app de la télé

Installe l'app sur la télé avec Apps2Samsung : [Installer l'app sur la télé](install-tv.md). À l'ouverture, elle trouve le serveur toute seule. Sinon, tape l'adresse du serveur avec la télécommande. **Réglages > Système > Adresse du serveur** permet de la changer plus tard.

## 10. Réserver des adresses IP fixes

La télé trouve le serveur par son adresse IP, et le serveur trouve le WiiM par la sienne. Ton routeur peut donner de nouvelles adresses après une panne de courant. Une **réservation DHCP** règle le problème : le routeur donne toujours la même adresse au même appareil. Compte deux minutes par appareil.

1. Ouvre l'app de ton routeur (Deco, eero, Google Home, Orbi...) ou sa page web, souvent `http://192.168.0.1` ou `http://192.168.1.1`.
2. Trouve le réglage appelé **Réservation d'adresse**, **Réservation DHCP**, **Reserve IP**, **Bail statique** ou **IP fixe**, souvent sous **Avancé**, **LAN** ou **Serveur DHCP**.
3. Choisis le serveur dans la liste des appareils et garde l'adresse qu'il a déjà. Fais la même chose pour le WiiM et pour la télé.

Réserve l'adresse que chaque appareil utilise déjà : rien n'a besoin de changer ailleurs.

## 11. Réglages

Chaque réglage est une variable d'environnement dans le fichier Compose. Tous sont facultatifs.

| Variable | Par défaut | Rôle |
|---|---|---|
| `TZ` | `UTC` | Ton fuseau horaire, pour l'historique et l'horloge, par exemple `America/Toronto` ou `Europe/Paris`. |
| `WIIM_HOST` | vide | L'adresse IP du WiiM. Le serveur la trouve seul avec le réseau de l'hôte ; elle est obligatoire avec Docker Desktop. Un port peut suivre, comme dans `192.168.1.30:49152`. |
| `FIRE_VIDEO` | `on` | `off` évite le téléchargement de la vidéo du foyer (323 Mo). |
| `SERVER_IP` | devinée | L'adresse que la page d'état affiche pour ce serveur, quand elle se trompe. |

**Plusieurs WiiM :** le serveur trouve chaque WiiM du réseau. Chaque télé choisit celui qu'elle affiche dans **Réglages > Pièces** et garde son propre WiiM par défaut (bêta).

## 12. La vidéo du foyer

À son premier démarrage, le serveur télécharge la vidéo du foyer (323 Mo) dans le volume. La page d'état montre la progression. Pour t'en passer, inscris `FIRE_VIDEO: "off"`.

Pour utiliser ta propre vidéo, place-la dans le dossier `fire` du volume sous le nom `fire.mp4`. Depuis le dossier qui contient ta vidéo, ici `mon-feu.mp4` :

```bash
docker run --rm --user 0 --entrypoint sh \
  -v wiim-tv-data:/data -v "$PWD:/new:ro" ghcr.io/balgio-ca/wiim-tv:latest -c \
  'cp /new/mon-feu.mp4 /data/fire/fire.mp4 && chown 1000:1000 /data/fire/fire.mp4'
docker restart wiim-tv
```

Un MP4 H.264 en 1080p ou en 4K, avec une boucle sans coupure, donne le meilleur résultat.

## 13. Mettre à jour, arrêter, désinstaller

Dans le dossier du fichier Compose :

```bash
docker compose pull && docker compose up -d   # mettre le serveur à jour
docker logs -f wiim-tv                          # voir ce qu'il fait
docker compose down                             # l'arrêter
docker compose down -v                          # l'arrêter et effacer ses données
```

Sur un NAS, les mêmes boutons se trouvent dans la page du projet (**Action**, **Build** ou **Mettre à jour** dans Container Manager). Pour des mises à jour automatiques, pointe Watchtower ou l'outil de mise à jour de ton NAS vers `ghcr.io/balgio-ca/wiim-tv`.

L'app de la télé se met à jour toute seule, selon **Réglages > Système > Mises à jour**.

## 14. Passer de l'ancienne installation

Avant la version 1.61, le serveur comptait quatre conteneurs lancés depuis le dossier `server` du dépôt, avec un fichier `.env` et `setup.sh`. La nouvelle image les remplace tous. Ton historique et ta vidéo du foyer suivent, donc le serveur ne retélécharge pas la vidéo. Pour passer à la nouvelle :

1. **Copie ton historique et la vidéo du foyer** dans le volume du nouveau serveur. Lance ceci dans l'ancien dossier `server`, pendant que l'ancien serveur tourne encore. Les anciens fichiers sont seulement lus :

   ```bash
   docker volume create wiim-tv-data
   docker run --rm --user 0 --entrypoint sh \
     -v wiim-tv-data:/data -v "$PWD:/old:ro" ghcr.io/balgio-ca/wiim-tv:latest -c \
     'mkdir -p /data/history /data/fire;
      cp /old/data/history/history.jsonl /data/history/ 2>/dev/null;
      cp /old/fire/media/fire.mp4 /data/fire/ 2>/dev/null;
      chown -R 1000:1000 /data; ls -l /data/history /data/fire'
   ```

   La liste à la fin montre ce qui a été copié. Si elle est vide, il n'y avait rien à garder : le nouveau serveur démarre avec un historique vide et télécharge la vidéo.

2. **Arrête l'ancien serveur,** dans le même dossier. `stop` garde ses conteneurs, donc `docker compose start` permet de revenir en arrière :

   ```bash
   docker compose stop
   ```

3. **Démarre le nouveau** en suivant une des sections 3 à 7, depuis un nouveau dossier.

Au démarrage du nouveau serveur, Docker peut dire que le volume `wiim-tv-data` « already exists but was not created by Docker Compose ». C'est sans conséquence : c'est le volume rempli à l'étape 1, et le serveur l'utilise.

L'app de la télé garde son adresse : si le nouveau serveur tourne sur la même machine, rien ne change sur la télé. Le téléphone affiche une fois de plus l'avertissement de certificat à l'ouverture du visualiseur, parce que le nouveau serveur a son propre certificat. Quand tout fonctionne, tu peux supprimer les anciens conteneurs avec `docker compose down` dans l'ancien dossier.

## 15. Sécurité

- Le serveur est fait pour ton réseau à la maison et n'a pas de mot de passe. **N'ouvre jamais ses ports sur Internet.**
- Le conteneur tourne comme un utilisateur normal, en lecture seule, sans capacités Linux, avec `no-new-privileges` et une limite de 256 Mo de mémoire.
- Ses pages refusent les requêtes envoyées par d'autres sites web.
- Il parle seulement à ton WiiM, à lrclib.net quand les paroles sont activées, aux serveurs de pochettes, et une fois au serveur de la vidéo du foyer.

## 16. Dépannage

### La page d'état ne s'ouvre pas

- Vérifie que le conteneur tourne : `docker ps` doit afficher `wiim-tv`. S'il redémarre sans arrêt, `docker logs wiim-tv` dit pourquoi.
- Vérifie que l'ordinateur et le serveur sont sur le même réseau, et que l'adresse du serveur est la bonne.
- Sur Windows, autorise Docker Desktop sur les **réseaux privés** dans le pare-feu.

### La page d'état ne montre aucun WiiM

- Avec le réseau de l'hôte, le serveur cherche le WiiM sur le réseau. Un Wi-Fi invité, des VLAN séparés ou un deuxième routeur bloquent cette recherche : voir [Dépannage > Réseau](troubleshooting.md#réseau).
- Inscris l'adresse du WiiM dans `WIIM_HOST`, puis relance `docker compose up -d`. Avec Docker Desktop, elle est obligatoire.

### « Address already in use »

Un autre programme utilise un des ports 8097 à 8102. C'est souvent l'ancien serveur à quatre conteneurs : arrête-le ([section 14](#14-passer-de-lancienne-installation)).

### La télé ne joint pas le serveur

- La télé et le serveur doivent être sur le même réseau.
- Avec Docker Desktop, la télé se branche à l'adresse de l'ordinateur, pas à celle de Docker : inscris-la dans `SERVER_IP` pour que la page d'état affiche la bonne.
- Un pare-feu sur le serveur doit laisser passer les ports 8097 à 8102 sur le réseau local.

### Le téléphone dit que la connexion n'est pas privée

La page du téléphone utilise un certificat fait par le serveur, que les navigateurs ne connaissent pas. Choisis **Afficher les détails**, puis **Consulter ce site web** (ou **Paramètres avancés**, puis **Continuer**). Tout reste dans ton réseau.

### Repartir de zéro

```bash
docker compose down -v
docker compose up -d
```

Cette commande efface l'historique, le certificat et la vidéo du foyer, qui se télécharge de nouveau.
