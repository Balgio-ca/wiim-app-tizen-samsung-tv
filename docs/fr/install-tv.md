# Installer l'app sur la télé

[English version](../install-tv.md)

L'app n'est pas dans la boutique Samsung. Tu l'installes toi-même depuis un ordinateur, un téléphone ou une tablette branché au même réseau que la télé, avec l'outil gratuit [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung). Il fonctionne sur Windows, macOS, Linux, Android et iOS.

## Avant de commencer

**Ta télé doit dater de 2021 ou plus tard (Tizen 6.0 et plus).** Les modèles plus anciens refusent l'installation.

WiiM TV a deux parties, et cette page couvre la deuxième :

1. **Le serveur**, quelques petits conteneurs Docker sur un appareil de ton réseau toujours allumé (un NAS, un Raspberry Pi ou un ordinateur). Il parle au WiiM, garde l'historique, sert la vidéo du feu et relaie le visualiseur. Installe-le d'abord avec le guide [Installer le serveur avec Docker](docker.md). Sans lui, l'app n'affiche rien.
2. **L'app de la télé**, installée plus bas avec Apps2Samsung. Docker n'intervient pas dans cette partie.

**Tout doit être sur le même réseau :** la télé, le WiiM, le serveur, et l'ordinateur ou le téléphone qui fait tourner Apps2Samsung. Dans la plupart des maisons, il n'y a qu'un réseau et c'est automatique. Ce n'est pas le cas avec un Wi-Fi invité, des VLAN séparés, ou un deuxième routeur ou point d'accès qui crée son propre réseau (ses appareils reçoivent des adresses comme `192.168.1.x` alors que les autres ont `192.168.0.x`). La télé ne trouve alors ni le serveur ni le WiiM. Mets le deuxième routeur en mode point d'accès (pont), ou branche tout sur le même. Voir [Dépannage](troubleshooting.md#réseau).

## 1. Obtenir Apps2Samsung

Apps2Samsung est gratuit. Installe-le sur un ordinateur si tu peux, c'est le plus simple.

| Sur | Comment |
| --- | --- |
| **Windows** | `winget install Apps2Samsung.Apps2Samsung`, ou le fichier `-win-x64.zip` de la [dernière version](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest). |
| **macOS** | Le fichier `-macos-arm64.dmg` (puce Apple) ou `-macos-x64.dmg` (Intel) de la [dernière version](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest). |
| **Linux** | Le `.deb`, le `.rpm`, l'AppImage ou le `.tar.gz` de la [dernière version](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest). |
| **Android** | Le fichier `-android.apk` de la [dernière version](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest), ou par Obtainium ou F-Droid comme l'explique leur page. |
| **iPhone** | Il n'est pas dans l'App Store : il passe par SideStore, qui demande un ordinateur une première fois. Préfère un ordinateur. |

Détails et cas particuliers : la [page d'Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung).

## 2. Activer le mode développeur de la télé

1. Sur la télé, ouvre le menu **Applications**.
2. Appuie sur **Bas** sur la télécommande jusqu'au bouton **Voir toutes les applications**, puis sélectionne-le.
3. Sur cet écran, tape rapidement **1 2 3 4 5** sur la télécommande. Avec une télécommande sans chiffres, utilise le pavé numérique à l'écran.
4. Dans la fenêtre qui s'ouvre, mets **Mode développeur** à **Activé**.
5. Dans **IP de l'hôte**, entre l'adresse IP de l'appareil qui fait tourner Apps2Samsung.
6. Choisis **OK**, puis redémarre la télé : garde le bouton d'alimentation enfoncé jusqu'au logo Samsung.

Si ton réseau a deux routeurs, entre l'adresse de l'appareil telle que la télé la voit. La [FAQ d'Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung) et notre page [Dépannage](troubleshooting.md) couvrent les cas particuliers.

## 3. Installer l'app

Il y a deux façons de faire, et la première est la plus simple.

### Option A, recommandée : depuis le catalogue d'Apps2Samsung

1. Ouvre Apps2Samsung et choisis ta télé.
2. Ouvre le catalogue, cherche **WiiM TV**, puis choisis **Installer**.
3. Attends la fin de l'installation : **WiiM TV** apparaît dans les applications de la télé.

Apps2Samsung télécharge lui-même la dernière version, tu n'as aucun fichier à chercher.

### Option B : avec le fichier `.wgt`

Utile si tu veux une version précise, ou si le catalogue n'est pas offert chez toi.

1. Télécharge `WiiM-TV-<version>.wgt` dans la [dernière version publiée](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest).
2. Ouvre Apps2Samsung et choisis ta télé.
3. Choisis d'installer un fichier `.wgt` personnalisé, puis le fichier téléchargé.
4. Attends la fin de l'installation : **WiiM TV** apparaît dans les applications de la télé.

## 4. Premier démarrage

L'app cherche le serveur sur ton réseau. Voir [Brancher l'app de la télé](docker.md#8-brancher-lapp-de-la-télé). Un court tutoriel montre ensuite les touches de la télécommande. Tu peux le revoir dans **Réglages > Aide**.

## Mises à jour

Après cette première installation, la plupart des mises à jour se font sans Apps2Samsung. L'app vérifie une fois par jour s'il existe une nouvelle version, puis te demande, l'installe seule ou attend, selon ton choix dans **Réglages > Système > Mises à jour**. La même page permet de revenir à la version précédente, ou à celle installée avec Apps2Samsung. Si une nouvelle version ne démarre pas deux fois de suite, l'app revient seule en arrière.

Quelques mises à jour ont besoin de nouveaux fichiers sur la télé. Leurs notes le disent : réinstalle-la alors avec Apps2Samsung, depuis le catalogue ou avec le nouveau `.wgt`.

## Statistiques anonymes

Une fois par jour, l'app envoie un identifiant tiré au hasard, sa version et sa langue, pour compter combien de télés l'utilisent. Elle n'envoie ni adresse, ni nom, ni rien de ce que tu écoutes. Pour couper l'envoi : **Réglages > Système > Statistiques anonymes**.

## Retirer l'app

Sur la télé, ouvre **Applications**, choisis **WiiM TV**, garde OK enfoncé sur la télécommande, puis choisis **Supprimer**.
