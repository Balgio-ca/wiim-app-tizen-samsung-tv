# Installer l'app sur la télé

[English version](../install-tv.md)

L'app n'est pas dans la boutique Samsung. Tu l'installes toi-même depuis un ordinateur, un téléphone ou une tablette branché au même réseau que la télé, avec l'outil gratuit [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung). Il fonctionne sur Windows, macOS, Linux, Android et iOS.

Installe d'abord le serveur : voir [Installer le serveur avec Docker](docker.md). Sans lui, l'app n'affiche rien.

## 1. Activer le mode développeur de la télé

1. Sur la télé, ouvre **Applications**.
2. Sur la télécommande, tape rapidement **1 2 3 4 5**. Avec une télécommande sans chiffres, utilise le pavé numérique à l'écran.
3. Dans la fenêtre qui s'ouvre, mets **Mode développeur** à **Activé**.
4. Dans **IP de l'hôte**, entre l'adresse IP de l'appareil qui fait tourner Apps2Samsung.
5. Choisis **OK**, puis redémarre la télé : garde le bouton d'alimentation enfoncé jusqu'au logo Samsung.

Si ton réseau a deux routeurs, entre l'adresse de l'appareil telle que la télé la voit. La [FAQ d'Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung) couvre les cas particuliers.

## 2. Télécharger l'app

Télécharge `WiiM-TV-<version>.wgt` dans la [dernière version publiée](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest).

## 3. L'installer

1. Ouvre Apps2Samsung et choisis ta télé.
2. Choisis d'installer un fichier `.wgt` personnalisé, puis le fichier téléchargé.
3. Attends la fin de l'installation : **WiiM TV** apparaît dans les applications de la télé.

## 4. Premier démarrage

L'app cherche le serveur sur ton réseau. Voir [Brancher l'app de la télé](docker.md#8-brancher-lapp-de-la-télé). Un court tutoriel montre ensuite les touches de la télécommande. Tu peux le revoir dans **Réglages > Aide**.

## Mises à jour

Après cette première installation, la plupart des mises à jour se font sans Apps2Samsung. L'app vérifie une fois par jour s'il existe une nouvelle version, puis te demande, l'installe seule ou attend, selon ton choix dans **Réglages > Système > Mises à jour**. La même page permet de revenir à la version précédente, ou à celle installée avec Apps2Samsung. Si une nouvelle version ne démarre pas deux fois de suite, l'app revient seule en arrière.

Quelques mises à jour ont besoin de nouveaux fichiers sur la télé. Leurs notes le disent : installe alors le nouveau `.wgt` avec Apps2Samsung, comme la première fois.

## Statistiques anonymes

Une fois par jour, l'app envoie un identifiant tiré au hasard, sa version et sa langue, pour compter combien de télés l'utilisent. Elle n'envoie ni adresse, ni nom, ni rien de ce que tu écoutes. Pour couper l'envoi : **Réglages > Système > Statistiques anonymes**.

## Retirer l'app

Sur la télé, ouvre **Applications**, choisis **WiiM TV**, garde OK enfoncé sur la télécommande, puis choisis **Supprimer**.
