# WiiM TV, app WiiM pour les télés Samsung (Tizen)

**WiiM TV** fait d'une télé intelligente Samsung (Tizen) un écran « en cours de lecture » et une télécommande complète pour ton lecteur WiiM, avec un tourne-disque réaliste, des vumètres, un analyseur de spectre et un mode foyer. Elle fonctionne avec un petit serveur que tu héberges toi-même avec Docker.

**[Essayer la démo et l'installation guidée](https://balgio-ca.github.io/wiim-app-tizen-samsung-tv/)** (en anglais) · [English version](README.md) · [Installation](#installation) · [Dépannage](docs/fr/troubleshooting.md) · [Voter pour des idées](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/discussions/categories/ideas) · [Signaler un problème](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues/new/choose) · Questions : **wiimapp@balgio.ca**

Les captures sont en anglais. L'app est aussi complète en français.

![En cours de lecture](docs/images/now-playing.jpg)

## En cours de lecture

- Grande pochette sur un fond flou aux couleurs de l'album.
- Titre, artiste, album et source : Qobuz, TIDAL, Spotify, radio, AirPlay, HDMI et les autres entrées.
- Qualité audio : résolution, fréquence et débit, avec la mention Hi-Res Audio dès 24 bits ou au-dessus de 48 kHz.
- Barre de progression avec temps écoulé et restant, et nom de la pièce.
- **À suivre :** les trois prochains titres de la file sous le titre en cours.
- **Paroles synchronisées** qui suivent la chanson ligne par ligne, avec un réglage de décalage.
- **Mode ambiance :** après un moment sans télécommande, la pochette remplit l'écran, ou le visualiseur de ton choix s'ouvre.
- **Gradation la nuit :** le soir, tout l'écran baisse de moitié jusqu'à 7 h.
- Fondus doux entre les chansons, les pochettes et les couleurs. Aucun clignotement : l'app est faite pour rester à l'écran toute la soirée.

## Le tourne-disque

![Le tourne-disque qui démarre](docs/images/vinyl.gif)

Une platine vue de haut, dessinée et animée comme une vraie. Elle n'a pas besoin de téléphone : elle suit le WiiM.

- **Elle démarre comme une vraie platine.** Quand la musique joue, le bouton d'alimentation tourne et son témoin s'allume, puis le plateau prend sa vitesse. Quand la musique s'arrête, le plateau ralentit doucement au lieu de s'arrêter net.
- **Les vraies vitesses.** Le plateau tourne à 33⅓ tours exactement pour un album et à 45 tours pour un single. En mode automatique, l'app lit le nom de l'album (« - Single », « (Single) ») pour savoir lequel c'est, sinon tu choisis la vitesse toi-même.
- **Un 45 tours est un 45 tours.** Pour un single, le disque rapetisse à 7 pouces, un adaptateur de métal à trois branches se pose dans le grand trou du centre, et le sélecteur de vitesse tourne à 45.
- **Le bras suit la chanson.** Au repos, il attend sur son support. Quand la musique part, il pivote levé, puis descend dans le sillon. La pointe avance du bord vers l'étiquette au fil de la chanson, puis le bras retourne à son support quand la musique s'arrête.
- **Le disque connaît l'album.** Quand tu joues un album, le disque montre un espace entre chaque titre à sa vraie place, selon la durée de chaque chanson, et le bras se pose sur le titre en cours.
- **Une nouvelle chanson retourne le disque.** Il pivote sur la tranche et revient avec la nouvelle pochette, son ombre grandissant quand il se soulève.
- **Ta pochette sert d'étiquette,** au centre d'un disque noir avec ses sillons et ses reflets. Tu peux aussi choisir un disque imprimé, avec la pochette sur tout le disque.
- Repères stroboscopiques sur le bord du plateau, tapis de caoutchouc, ombres douces, et une cellule placée là où la pointe touche vraiment le sillon.

| Album à 33⅓ tours | Single à 45 tours | Disque imprimé |
| --- | --- | --- |
| ![Vinyle à 33](docs/images/vinyl-33.jpg) | ![Vinyle à 45](docs/images/vinyl-45.jpg) | ![Disque imprimé](docs/images/vinyl-picture.jpg) |

## Vumètres, analyseur et plus

Les autres affichages réagissent à ce qui sort vraiment de tes enceintes, mesuré par un téléphone dans la pièce.

### Comment ça marche

1. Sur un téléphone près des enceintes, vise le code QR affiché par la télé, ou ouvre `https://IP-DU-SERVEUR:8102`. Accepte une fois l'avertissement du certificat, puis autorise le micro.
2. Le téléphone écoute et mesure le son environ 30 fois par seconde : le niveau moyen (VU), le niveau de crête, 31 bandes d'un tiers d'octave de 20 Hz à 20 kHz, et les temps forts.
3. Il envoie seulement ces chiffres à la télé, en passant par ton serveur. Le son lui-même ne quitte jamais le téléphone.
4. La page du téléphone choisit aussi ce que la télé affiche, et garde son écran allumé pendant l'écoute.

Pour de vrais vumètres gauche et droite, branche une interface audio au téléphone et envoie-lui la sortie ligne du WiiM : les aiguilles lisent alors le vrai signal de chaque canal.

### Les affichages

| Vumètres crème | Vumètres noirs |
| --- | --- |
| ![Vumètres crème](docs/images/vu-creme.jpg) | ![Vumètres noirs](docs/images/vu-noir.jpg) |

- **Vumètres :** une paire de cadrans analogiques, gauche et droite, avec un témoin de crête rouge. Quatre cadrans : crème, ambre, bleu nuit et noir. L'aiguille peut bouger comme un VU classique (300 ms, comme l'oreille perçoit le volume) ou comme un crêtemètre de studio (PPM). La référence 0 VU est automatique, ou fixée à −14, −18 ou −20 dBFS pour un signal de ligne.

| Analyseur en segments | Analyseur en courbe, aux couleurs de la pochette |
| --- | --- |
| ![Analyseur en segments](docs/images/analyzer-segments.jpg) | ![Analyseur en courbe](docs/images/analyzer-curve.jpg) |

- **Analyseur de spectre :** 31 bandes de 20 Hz à 20 kHz, en segments allumés, en barres fines avec repère de crête, ou en courbe continue. Couleurs : ambre, ivoire, glacier, ou les couleurs de chaque pochette. Le maintien des crêtes et la vitesse de retombée se règlent.

| Crêtes dansantes | Halo |
| --- | --- |
| ![Crêtes dansantes](docs/images/ridges.jpg) | ![Halo](docs/images/halo.jpg) |

- **Crêtes dansantes :** un paysage lent du spectre, ligne après ligne.
- **Halo :** la pochette dans un lent halo de lumière tiré de ses propres couleurs.
- La fiche du titre peut suivre le mode foyer (elle paraît à chaque chanson, puis s'efface), rester à l'écran, ou être masquée pour un affichage plein écran.

## Mode foyer

![Mode foyer](docs/images/fireplace.jpg)

- Une vidéo de feu calme avec la fiche du titre et l'heure.
- Crépitement en option sous la musique, avec son propre niveau, réglé avec Haut et Bas.
- Il s'allume depuis la barre du bas ou une touche de couleur de la télécommande.

## Bibliothèque, file et fiches

![Bibliothèque](docs/images/library.jpg)

- **Bibliothèque :** albums récents, playlists récentes, titres favoris, albums écoutés sur ce WiiM, préréglages et radios, en rayons avec leurs pochettes. OK les fait jouer.
- **File d'attente :** l'album ou la playlist en cours, avec le titre en cours marqué. Lance n'importe quel titre, ou l'album complet.
- **Historique d'écoute :** les derniers titres joués sur le WiiM, gardés par le serveur.

| File d'attente | Fiche de l'artiste et de l'album |
| --- | --- |
| ![File d'attente](docs/images/queue.jpg) | ![Fiche de l'artiste](docs/images/info.jpg) |

- **Fiches :** biographie, pays, années et genres de l'artiste, de Wikipédia et Wikidata, dans la langue de l'app quand elle existe, avec les notes et les crédits de l'album de MusicBrainz.

## Télécommande

![Barre de contrôle](docs/images/controls.jpg)

- Lecture, pause, suivant, précédent, aléatoire, répétition et avance avec la télécommande de la télé, et le volume du WiiM avec les touches de volume.
- Une barre du bas avec toutes les actions, ouverte avec OK ou une flèche.
- **Retour sur l'écran principal** ouvre l'album ou la playlist en cours. Appuie trois fois de suite sur Retour, ou sur Home, pour quitter l'app.
- **Ta télécommande, tes touches :** choisis ton modèle de télécommande Samsung, vois ce que fait chaque touche, et apprends à l'app n'importe quelle touche de plus (chiffres, touches de couleur) pour l'action de ton choix.

## Réglages

| Réglages | Son |
| --- | --- |
| ![Réglages](docs/images/settings.jpg) | ![Son](docs/images/settings-sound.jpg) |
| **Visualiseur** | **Télécommande** |
| ![Visualiseur](docs/images/settings-visualizer.jpg) | ![Télécommande](docs/images/settings-remote.jpg) |

- **Son :** source, volume, sourdine, égaliseurs enregistrés dans le WiiM, et caisson de basse (coupure, niveau, délai, phase) sur les modèles qui en ont un.
- **Chemin du signal :** ce que le WiiM fait au son entre la source et la sortie, et si le signal reste bit-perfect.
- **Pièces :** groupe d'autres lecteurs WiiM pour la même musique dans plusieurs pièces, chacune avec son volume.
- **Affichage :** à suivre, mode ambiance, décalage des paroles, gradation la nuit, fondus des pochettes.
- **Minuterie de sommeil :** le WiiM s'éteint seul après 15 à 90 minutes.
- **Crédits :** qui a fait l'app, d'où viennent les textes, les paroles et le feu, et où écrire.

## Démarrage, aide et mises à jour

| Premier démarrage | Tutoriel |
| --- | --- |
| ![Premier démarrage](docs/images/first-start.jpg) | ![Tutoriel](docs/images/tutorial.jpg) |
| **Test de connexion** | **Mises à jour** |
| ![Test de connexion](docs/images/connection-test.jpg) | ![Mises à jour](docs/images/updates.jpg) |

- L'app trouve elle-même le serveur sur ton réseau. Sinon, tape son adresse avec le pavé à l'écran.
- Un tutoriel en six cartes explique la télécommande. Revois-le dans **Réglages > Aide**.
- **Test de connexion :** vérifie un par un le serveur, le WiiM, l'historique, la vidéo du foyer et le visualiseur.
- **Dépannage :** les problèmes courants et leurs solutions, sur la télé et dans [docs/fr/troubleshooting.md](docs/fr/troubleshooting.md).
- **Mises à jour :** l'app vérifie une fois par jour, puis te demande, installe seule ou attend, selon ton choix. Chaque téléchargement est vérifié avant usage, la version précédente est gardée pour y revenir, et une version qui ne démarre pas deux fois de suite est retirée d'elle-même.
- **Langues :** anglais, français, espagnol, italien, allemand, portugais, néerlandais, chinois, japonais, coréen et russe. L'anglais et le français sont complets. Toute aide pour les autres est la bienvenue.

![Crédits](docs/images/credits.jpg)

## Ce qu'il te faut

- Un lecteur WiiM.
- Une télé Samsung de 2021 ou plus récente (Tizen 6.0 et plus), en mode développeur.
- Un appareil toujours allumé qui fait tourner Docker : un NAS (Synology, UGREEN, QNAP, Unraid, TrueNAS), un Raspberry Pi avec un système 64 bits, un ordinateur Linux, ou un Mac ou un PC Windows qui ne se met jamais en veille.
- **La télé, le WiiM et le serveur sur le même réseau.** Plusieurs routeurs ou points d'accès qui créent chacun leur réseau, un Wi-Fi invité ou des VLAN séparés les empêchent de se voir. Voir [Dépannage > Réseau](docs/fr/troubleshooting.md#réseau).
- Pour les vumètres, l'analyseur, les crêtes et le halo : un téléphone près des enceintes. Le vinyle n'en a pas besoin.

## Installation

Le plus simple reste l'[installation guidée sur le site](https://balgio-ca.github.io/wiim-app-tizen-samsung-tv/#install) (en anglais) : trois questions, puis seulement les étapes qui te concernent.

1. **Le serveur :** une seule image Docker, `ghcr.io/balgio-ca/wiim-tv`. Sur un NAS, colle [`install/docker-compose.yml`](install/docker-compose.yml) dans un nouveau projet. Sur Linux ou un Raspberry Pi :

   ```bash
   mkdir -p ~/wiim-tv && cd ~/wiim-tv
   curl -fsSLO https://raw.githubusercontent.com/Balgio-ca/wiim-app-tizen-samsung-tv/main/install/docker-compose.yml
   sudo docker compose up -d
   ```

   Ouvre ensuite `http://<adresse du serveur>:8098` : la page d'état dit en mots simples ce qui fonctionne. Chaque système, étape par étape, Mac et Windows compris : [Installer le serveur](docs/fr/docker.md). Tu utilises encore l'ancien serveur à quatre conteneurs ? Voir [Passer de l'ancienne installation](docs/fr/docker.md#14-passer-de-lancienne-installation).
2. **L'app de la télé, avec Apps2Samsung.** Docker n'intervient pas de ce côté. [Installer l'app sur la télé](docs/fr/install-tv.md) présente les deux façons :
   - **Recommandée :** dans Apps2Samsung, ouvre le catalogue, cherche **WiiM TV** et installe-la, sans fichier à télécharger.
   - **Autrement,** télécharge `WiiM-TV-<version>.wgt` dans la [dernière version publiée](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest) et installe-le comme fichier personnalisé.
3. Ouvre **WiiM TV** sur la télé. Elle trouve le serveur toute seule.

Quelque chose ne marche pas ? Voir le [Dépannage](docs/fr/troubleshooting.md).

## Aide-nous à faire la meilleure app WiiM pour la télé

L'app grandit avec ceux qui l'utilisent. Dis-nous ce qui marche, ce qui brise et ce que tu aimerais voir :

- **Un problème ?** [Ouvre un rapport de bogue](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues/new?template=bug_report.md) avec ton modèle de télé, ton modèle de WiiM et ce qui s'est passé.
- **Une idée ?** [Propose-la ou vote dans Ideas](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/discussions/categories/ideas) : Android TV, Roku, LG, Apple TV, Home Assistant et plus encore. On regarde d'abord les idées qui ont le plus de votes. Tu peux écrire en français.
- **Une traduction à corriger ?** Ouvre une demande ou une « pull request » sur `app/i18n.js`.
- **Une question ?** Écris à **wiimapp@balgio.ca**.

Regarde d'abord les [demandes existantes](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues) : un pouce levé sur l'une d'elles nous aide à voir ce qui compte le plus. Tu peux écrire en français.

**Tu aimes l'app ?** Elle est gratuite et sans publicité. [Paye-moi une bière sur Ko-fi](https://ko-fi.com/mathieugiosi), et si tu la montres sur Instagram, identifie [@matt_giosi](https://www.instagram.com/matt_giosi/). Faite avec amour à Sainte-Sophie, au Québec.

## Vie privée

L'app et le serveur ne parlent qu'à l'intérieur de ton réseau, sauf pour trois choses :

- les fiches de l'album et de l'artiste, les paroles et les crédits viennent de bases publiques (Wikipédia, Wikidata, MusicBrainz, LRCLIB) ;
- une fois par jour, l'app cherche une mise à jour ;
- au même moment, elle envoie un compte anonyme : un identifiant tiré au hasard, la version et la langue. Ni adresse, ni nom, ni rien de ce que tu écoutes. Pour le couper : **Réglages > Système > Statistiques anonymes**.

## Crédits et licence

Le code est sous [licence MIT](LICENSE). Voir [CREDITS.md](CREDITS.md) pour les projets et médias utilisés.

## Marques

WiiM et le logo WiiM sont des marques de Linkplay Technology Inc. Le logo Hi-Res Audio est une marque de la Japan Audio Society. Samsung et Tizen sont des marques de Samsung Electronics. Les pochettes appartiennent à leurs ayants droit. Ces noms et logos servent seulement à montrer avec quoi l'app fonctionne. Ils n'appartiennent pas à ce projet, qui n'est ni affilié à ces sociétés, ni approuvé ou commandité par elles.
