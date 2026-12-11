# WiiM TV, app WiiM pour les télés Samsung (Tizen)

**WiiM TV** est une app non officielle pour les télés intelligentes Samsung (Tizen). Elle fait de la télé un écran « en cours de lecture » et une télécommande pour ton lecteur WiiM : pochette, infos du morceau et qualité audio, commandes de lecture, bibliothèque, vumètres, analyseur de spectre, visualiseur vinyle et mode foyer. Elle fonctionne avec un petit serveur hébergé chez toi avec Docker.

[English version](README.md)

![En cours de lecture](docs/images/now-playing.jpg)

## Ce qu'elle fait

- **En cours de lecture :** grande pochette, titre, artiste, album, source, résolution, fréquence et débit, avec une mention Hi-Res.
- **Télécommande :** lecture, pause, suivant, précédent, aléatoire, répétition, avance, volume, avec la télécommande de la télé.
- **Bibliothèque et file d'attente :** les préréglages et playlists du WiiM, et l'album ou la playlist en cours.
- **Visualiseur :** vumètres, analyseur de spectre et vinyle, alimentés par le micro de ton téléphone.
- **Mode foyer :** une vidéo de feu calme avec son crépitement, pour les soirées.
- **Paroles synchronisées, notes sur l'artiste et l'album** quand elles existent.
- **Démarrage facile :** l'app trouve le serveur sur ton réseau, avec un court tutoriel et un test de connexion.
- **Mises à jour depuis l'app**, avec retour à la version précédente.
- **11 langues**, dont le français et l'anglais au complet.

## Ce qu'il te faut

- Un lecteur WiiM.
- Une télé Samsung sous Tizen 6.0 ou plus récent (la plupart des modèles depuis 2021), en mode développeur.
- Un appareil de ton réseau toujours allumé qui fait tourner Docker : un NAS, un Raspberry Pi ou un ordinateur.

## Installation

1. **Le serveur :** [Installer le serveur avec Docker](docs/fr/docker.md). Compte une dizaine de minutes.
2. **L'app de la télé :** [Installer l'app sur la télé](docs/fr/install-tv.md), avec l'outil gratuit Apps2Samsung.
3. Ouvre **WiiM TV** sur la télé. Elle trouve le serveur toute seule.

## Vie privée

L'app et le serveur ne parlent qu'à l'intérieur de ton réseau, sauf pour trois choses :

- les notes sur l'album et l'artiste, les paroles et les crédits viennent de bases publiques (Wikipédia, Wikidata, MusicBrainz, LRCLIB) ;
- une fois par jour, l'app cherche une mise à jour ;
- au même moment, elle envoie un compte anonyme : un identifiant tiré au hasard, la version et la langue. Ni adresse, ni nom, ni rien de ce que tu écoutes. Pour le couper : **Réglages > Système > Statistiques anonymes**.

## Aide

Voir le dépannage du [guide du serveur](docs/fr/docker.md), ou ouvre une « issue » sur GitHub.

## Crédits et licence

Le code est sous [licence MIT](LICENSE). Voir [CREDITS.md](CREDITS.md) pour les projets et médias utilisés.

WiiM est une marque de Linkplay Technology. Samsung et Tizen sont des marques de Samsung Electronics. Ce projet n'est ni affilié à ces sociétés, ni approuvé ou commandité par elles.
