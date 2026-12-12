# Dépannage

[English version](../troubleshooting.md)

La plupart des problèmes viennent du réseau. Commence par la première section, puis cherche ton symptôme plus bas. L'app de la télé a la même aide dans **Réglages > Aide > Dépannage**, et **Réglages > Aide > Tester la connexion** vérifie une par une chaque partie du serveur.

Toujours bloqué ? [Ouvre une demande](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues/new/choose) ou écris à **wiimapp@balgio.ca**.

## Réseau

WiiM TV ne fonctionne que si **la télé, le WiiM et le serveur sont sur le même réseau**. L'app trouve le WiiM et le serveur en cherchant autour du réseau de la télé. Elle ne voit pas les appareils d'un autre réseau.

Tu as probablement plus d'un réseau si :

- tu as **plusieurs routeurs ou points d'accès**, et les appareils de l'un reçoivent des adresses comme `192.168.1.x` alors que les autres ont `192.168.0.x` ;
- la télé ou le WiiM est sur un **Wi-Fi invité** ;
- ton réseau sépare les télés ou les objets connectés dans des **VLAN** ;
- un système maillé ou un répéteur est réglé en **routeur** au lieu de point d'accès.

Pour vérifier, compare les trois premiers nombres des adresses. Sur la télé, ouvre **Paramètres > Général > Réseau > État du réseau > Paramètres IP**. L'app WiiM Home montre l'adresse IP du WiiM dans les réglages de l'appareil, tout comme la liste des appareils de ton routeur. L'adresse du serveur est celle que tu as réservée pendant l'[installation du serveur](docker.md). Si la télé a `192.168.0.40` et le WiiM `192.168.0.25`, ils sont sur le même réseau. Si l'un a `192.168.1.x`, ils ne le sont pas.

Pour corriger :

- Mets le routeur de trop ou le module maillé en mode **point d'accès** (ou **pont**), pour qu'il reçoive ses adresses du routeur principal.
- Ou branche la télé, le WiiM et le serveur sur le même routeur.
- Sors la télé et le WiiM du Wi-Fi invité.

## Installer l'app sur la télé

### Le code 1 2 3 4 5 ne fait rien

Ouvre le menu **Applications**, appuie sur **Bas** jusqu'au bouton **Voir toutes les applications**, sélectionne-le, puis tape **1 2 3 4 5** sur cet écran. Le code ne fait rien sur l'écran d'accueil.

### Apps2Samsung ne trouve pas la télé, ou l'installation est refusée

- En mode développeur, **IP de l'hôte** doit être l'adresse de l'appareil qui fait tourner Apps2Samsung, telle que la télé la voit. Redémarre la télé après chaque changement : garde le bouton d'alimentation enfoncé jusqu'au logo Samsung.
- L'appareil qui fait tourner Apps2Samsung doit être sur le même réseau que la télé (voir [Réseau](#réseau)).
- La [FAQ d'Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung) couvre les cas particuliers.

## Dans l'app de la télé

### L'app reste sur « Connexion au serveur »

Le serveur ne répond pas. Ouvre `http://<adresse du serveur>:8098` dans un ordinateur : la page d'état dit ce qui ne va pas. Si elle ne s'ouvre pas, vérifie que le conteneur tourne avec `docker ps`, et que la télé et le serveur sont sur le même réseau. OK sur cet écran permet de changer l'adresse.

### Aucun WiiM n'apparaît

Ouvre la page d'état du serveur, `http://<adresse du serveur>:8098`, pour voir s'il a trouvé le WiiM. Un Wi-Fi invité ou des VLAN séparés bloquent la recherche : inscris l'adresse du WiiM dans `WIIM_HOST` du fichier Compose, puis relance `docker compose up -d`.

### La bibliothèque est vide

Elle se remplit avec ce que le WiiM a joué récemment. Lance un album depuis l'app WiiM Home, puis rouvre la bibliothèque.

### Le visualiseur ne bouge pas

Sur un téléphone posé près des enceintes, vise le code QR que le visualiseur affiche sur la télé, ou ouvre `https://<adresse du serveur>:8102`. Accepte l'avertissement du certificat, puis autorise le micro. Le téléphone doit être sur le même réseau que le serveur.

### Le feu ne s'affiche pas

La vidéo du foyer n'est pas encore sur le serveur. La page d'état montre si elle se télécharge encore, si elle est désactivée (`FIRE_VIDEO: "off"`) ou si le téléchargement a échoué. Voir [la vidéo du foyer](docker.md#12-la-vidéo-du-foyer).

### L'historique reste vide

Un titre s'ajoute après 30 secondes d'écoute. La page d'état montre combien de titres sont notés.

### Une touche ne fait pas ce qui est prévu

**Réglages > Télécommande** montre ce que fait chaque touche et permet de les changer une par une.

### Le serveur a changé d'adresse

**Réglages > Système > Adresse du serveur** permet d'en entrer une nouvelle. Une réservation DHCP dans le routeur empêche l'adresse de changer.

## Sur le serveur

Les erreurs Docker, les ports déjà utilisés, le pare-feu et l'avertissement du certificat sur le téléphone sont dans la section Dépannage du [guide du serveur](docker.md).
