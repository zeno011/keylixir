# Guide d’utilisation

[English](GUIDE.md) · **Français**

## Avant de commencer

Ouvrez **Profils** et cliquez sur **Enregistrer tous les profils** : les quatre profils du clavier sont copiés dans l’application. Un profil qui s’y trouve déjà tel quel n’est pas copié deux fois. **Enregistrer le profil actif** ne prend que l’actif. **Exporter dans un fichier**, dans le menu **⋯** d’un profil enregistré, en fait une copie à garder ailleurs. Un profil enregistré ne contient que le système actif (Windows ou Mac).

Chaque changement est écrit aussitôt dans le clavier, sauf dans **Avancé** et **Macros**, où il faut enregistrer. L’application demande avant de perdre ce qui n’est pas enregistré. Si le profil change entre-temps, avec Fn, un jeu ou l’icône à côté de l’horloge, vos modifications vous attendent sur leur page, dans leur profil, jusqu’à ce que vous quittiez l’application. Attendez deux secondes après le dernier changement avant de débrancher le clavier.

La langue est celle de Windows. Vous pouvez la changer sur l’écran d’accueil ou dans **Réglages**.

## Les pages

### Éclairage

Choisissez un effet, puis sa luminosité, sa vitesse et sa couleur. La première couleur est un arc-en-ciel et ne se modifie pas. Pour peindre des touches, choisissez la **Couleur du pinceau** et activez **Peindre** : le bouton gauche de la souris peint, le droit gomme. Gardez-le enfoncé et glissez pour faire plusieurs touches d’un coup. Au clavier, Entrée peint la touche qui a le focus et Suppr l’efface. **Peindre** est désactivé quand la page s’ouvre et après un changement de profil : cliquer sur le clavier ne change alors rien. L’effet **Touches peintes** n’allume que les touches peintes. Dans la zone **Décor**, son équivalent est **LED peintes**.

Le clavier n’a qu’**une seule peinture pour ses quatre profils** : ce que vous peignez ou effacez dans l’un se voit dans tous. L’effet, sa luminosité, sa vitesse et ses couleurs restent propres à chaque profil.

**Annuler** et **Rétablir** (Ctrl+Z et Ctrl+Y) parcourent vos derniers changements d’éclairage. Un trait entier compte pour une étape, comme **Tout effacer**. Un changement fait dans l’autre zone la ramène à l’écran. Rien n’est écrit si l’éclairage a été changé autrement depuis, avec Fn par exemple.

La zone **Décor** montre les deux bords du clavier, avec 15 LED de chaque côté. **Peindre les deux côtés** donne la même couleur aux deux LED qui se font face ; désactivez-le pour ne peindre qu’un côté. L’effet, la luminosité et la vitesse valent toujours pour les deux côtés.

Le clavier est dessiné dans ses vraies couleurs sur toutes les pages, avec sa lumière entre les touches et celle du Décor de chaque côté. Désactivez **Réglages → Affichage → Aperçu en direct** pour les figer : elles ne sont alors relues que lorsque l’éclairage change. Sinon, elles continuent de bouger pendant un jeu tant que la fenêtre est visible. L’application les lit 30 fois par seconde, et 10 fois quand elles ne changent pas, pour moins solliciter le processeur.

**Réglages → Affichage → Thème de couleurs** change le liquide et les fonds de l’application, avec douze thèmes au choix. L’éclairage du clavier ne change pas.

**Réglages → Affichage → Réduire les animations** arrête le mouvement du liquide et des guides. Ce réglage s’active tout seul quand Windows est réglé pour ne pas montrer d’animations.

Au repos, le liquide bouge 15 fois par seconde, pour peu de processeur : il reste vivant sur un second écran pendant un jeu. Réduite, l’application arrête ses animations.

### Affectation

![Page Affectation](images/fr/key-map.png)

**Annuler** et **Rétablir**, au-dessus du clavier ici et dans Sensibilité, parcourent vos derniers changements (Ctrl+Z et Ctrl+Y). L’Éclairage a sa propre liste. Les deux se vident quand vous changez de profil ou fermez l’application.

Sélectionnez une touche, puis l’action à lui donner. Les couches **Fn**, **Fn2** et **Fn3** s’appliquent tant que la touche correspondante est maintenue. Ouvrez **Comment marchent les couches**, ou la catégorie **Couches** d’une touche, pour voir une courte animation et le sens de chaque choix.

- Pour changer de profil depuis le clavier, mettez **Contrôle → Profil 1 à 4** sur la couche Fn. Il n’y a pas de raccourci d’usine.
- « Sans effet connu » signale un code d’usine dont l’effet n’a pas été trouvé.
- D’usine, un appui long sur **Fn + Échap** réinitialise le clavier : profils, correction des couleurs et calibration des touches. Évitez cette combinaison si vous n’avez pas de sauvegarde.

### Sensibilité

![Page Sensibilité](images/fr/sensitivity.png)

Sélectionnez une ou plusieurs touches : cliquez dessus, ou gardez le bouton enfoncé et glissez sur plusieurs. Un glissement qui commence sur une touche sélectionnée retire les touches de la sélection. Quand elles n’ont pas toutes la même valeur, la page affiche **Mélangé** et entre quelles valeurs ; celle que vous donnez ensuite va à toutes. Avec **Rapid Trigger**, une touche se réarme dès qu’elle remonte, sans attendre un point fixe. Une valeur très basse peut provoquer des appuis involontaires. Un **préréglage** règle d’un coup toutes les touches sélectionnées : choisissez-en un tout prêt, ou enregistrez les valeurs des touches sélectionnées sous un nom dans **Mes préréglages**. Ils restent sur ce PC. Ouvrez **Comment ça marche** pour voir chaque réglage en action, avec les valeurs de la touche sélectionnée.

### Avancé

![Page Avancé](images/fr/advanced.png)

| Nom | Sigle | Effet |
|---|---|---|
| Touches opposées | SOCD | Choisit la touche qui l’emporte quand les deux sont enfoncées |
| La plus enfoncée | RS | Seule la touche la plus enfoncée est active |
| Selon la profondeur | DKS | Jusqu’à quatre actions, à l’appui et au relâchement |
| Trois profondeurs | MPT | Trois actions à trois profondeurs |
| Appui court ou long | MT | Une action en appui court, une autre en appui long |
| Verrouillage | TGL | Un appui verrouille la touche, le suivant la libère |
| Appui et relâchement | END | Une action à l’appui, une autre au relâchement |

Une courte animation montre comment marche chaque fonction. Pendant que vous en réglez une, ouvrez **Comment ça marche** pour la revoir avec vos réglages.

Certains jeux et tournois interdisent ces fonctions. Ouvrez **Jeux concernés** pour voir lesquels, avec un lien vers chaque règle. La liste n’est pas complète, et les règles changent : vérifiez celles de votre jeu.

### Calibration

Démarrez, enfoncez chaque touche à fond une fois, puis cliquez sur **Terminer** quand toutes affichent « Fait ». Pendant ce temps, le clavier n’écrit rien. **Tester la course** montre la profondeur mesurée sans rien changer. Pendant ce test, l’application ignore les touches que vous enfoncez : cliquez sur **Terminer** pour l’arrêter.

### Macros

![Page Macros](images/fr/macros.png)

Le clavier a quatre macros, qui se partagent 112 actions : appuyer sur une touche en est une, la relâcher en est une autre. Capturez une suite de touches, choisissez comment elle se répète, puis enregistrez-la. **Comment marche ce déclenchement** montre l’effet du déclenchement choisi. Mettez-la ensuite sur une touche depuis **Affectation → Macros**.

### Profils

![Page Profils](images/fr/profiles.png)

- **Dans le clavier** : les quatre profils stockés dans le clavier.
- **Dans l’application** : votre collection, sur ce PC. **Charger** copie un profil dans le profil actif. Son menu **⋯** permet de le renommer, de le remplacer par le profil actif, de l’exporter ou de le supprimer.
- Quand le profil que vous chargez a une autre **correction des couleurs**, l’application demande laquelle garder. Celle du clavier est en général la bonne : c’est elle qui rend le blanc vraiment blanc.
- S’il a été enregistré avec d’autres **touches peintes**, l’application le demande aussi : les utiliser change les quatre profils du clavier.
- Les autres actions sont dans le menu **⋯** de chaque partie. **Tout exporter** crée un seul fichier avec tous les profils enregistrés et la liste des jeux, pour passer à un autre PC. Là-bas, **Ajouter un fichier** le lit : rien n’est remplacé, et ce qui est déjà présent est ignoré.
- **Ajouter un fichier** et **Importer dans le profil actif** acceptent les sauvegardes de l’application. Un fichier `keyboard_config.json` du site officiel doit être chargé sur le site, qui l’écrit dans le clavier : enregistrez ensuite le profil dans l’application.
- Une sauvegarde à laquelle il manque quelque chose (une touche, une zone d’éclairage ou une macro) est refusée, aussi pour un jeu : rien n’est écrit dans le clavier.

### Jeux

1. Lancez le jeu, ouvrez **Profils**, puis cliquez sur **Ajouter un jeu** et choisissez-le. **Chercher le fichier .exe** marche aussi quand il est fermé.
2. Choisissez son profil : un de ceux du clavier, ou un de ceux enregistrés dans l’application.
3. Choisissez le **profil par défaut**, qui revient quand le jeu se ferme.

Le clavier n’a que quatre profils : un profil enregistré emprunte donc la place de l’un d’eux pendant le jeu. L’application choisit cette place, jamais celle du profil par défaut, et y remet ce qu’elle contenait quand le jeu se ferme. La copie prend environ une seconde, alors qu’un profil déjà dans le clavier est actif presque aussitôt.

Ce que vous changez pendant un jeu est enregistré dans son profil. Si vous chargez un autre profil à la main entre-temps, il ne reste que jusqu’à la fermeture du jeu.

La peinture fait exception, puisque les quatre profils la partagent : un jeu la laisse comme elle est, et ce que vous peignez pendant un jeu reste ensuite. Les touches peintes d’un profil enregistré ne servent que quand vous le chargez à la main.

Si l’application a été coupée pendant un jeu, elle remet tout en place la fois suivante. Si cette place a été modifiée entre-temps, sur un autre ordinateur par exemple, l’application n’écrit rien et affiche une ligne en haut de la page : **Choisir** ce qu’il faut garder. Il en va de même si le clavier est réinitialisé avec **Fn + Échap** pendant un jeu : le profil enregistré du jeu reste comme il était.

L’application doit être ouverte, en fenêtre ou [à côté de l’horloge](#quand-lapplication-est-hors-de-vue).

Quand le profil enregistré d’un jeu a une autre correction des couleurs, le jeu démarre avec celle du clavier. L’application affiche alors une ligne en haut de la page : **Choisir** répond une fois pour toutes pour ce profil.

Si plusieurs jeux sont ouverts, le clavier prend le profil de celui auquel vous jouez, après une demi-seconde à une seconde au premier plan. Le bureau et les autres programmes ne changent rien : le profil du dernier jeu utilisé reste jusqu’à ce qu’un autre prenne le relais, ou jusqu’à sa fermeture. Un profil choisi à la main reste aussi longtemps.

L’application lit seulement les noms des programmes ouverts et la fenêtre qui est au premier plan, comme le Gestionnaire des tâches. Elle ne touche pas au jeu. Certains lanceurs démarrent un second programme : si rien ne se passe, ajoutez celui qui reste ouvert pendant le jeu.

### Quand l’application est hors de vue

En bas de **Profils → Jeux**, **Rester ouverte quand la fenêtre est fermée** laisse l’application à côté de l’horloge. **Démarrer avec Windows** l’ouvre alors sans fenêtre. Aucun des deux ne demande d’avoir un jeu dans la liste.

**L’icône à côté de l’horloge.** Cliquez dessus pour ouvrir la fenêtre. Faites un clic droit pour choisir l’un des quatre profils du clavier, ou pour quitter. Les profils sont grisés pendant que le clavier est lu ou modifié, et pendant une calibration. Les profils enregistrés dans l’application ne sont pas dans ce menu.

**Ce que l’application vous dit.** Seulement quand elle est réduite ou à côté de l’horloge :

| Quand | Carte dans le coin de l’écran principal | Notification Windows |
|---|---|---|
| Le profil vient de changer, avec Fn, un jeu ou l’icône | Son nom, pendant 2 secondes | Non |
| Un jeu ou l’icône n’a pas pu changer le profil | « Profil non chargé », pendant 5 secondes | Oui. Cliquez dessus pour ouvrir l’application et voir pourquoi |
| Le changement attend que vous relâchiez les touches | « Relâchez les touches », après une seconde et demie, jusqu’à ce que vous le fassiez | Non |

La carte ne prend ni le focus ni les clics, et ne fait aucun bruit. **Réglages → Affichage → Afficher le profil quand il change** la désactive. La notification Windows se règle dans les paramètres de Windows.

**Leurs limites :**

- **Un jeu en plein écran exclusif cache la carte.** Un tel jeu a tout l’écran pour lui, et aucune fenêtre ordinaire ne peut s’afficher par-dessus. Pour dessiner dans le jeu, il faudrait y mettre du code, ce que les logiciels anti-triche peuvent punir : Keylixir ne le fait jamais. Si le jeu le propose, choisissez « sans bordure » ou « plein écran fenêtré » pour voir la carte.
- **Windows peut retenir ses notifications pendant un jeu**, ou quand « Ne pas déranger » est activé. Elles attendent alors dans le centre de notifications.
- **Une fenêtre derrière le jeu n’est pas hors de vue.** L’application ne sait pas qu’une autre fenêtre la recouvre : réduisez-la pour voir la carte.
- **La carte ne s’affiche que sur l’écran principal** de Windows.
- **Rien ne s’affiche quand l’application est fermée.** Le clavier change toujours de profil avec Fn, mais personne ne vous le dit.
- **Brancher ou débrancher le clavier n’affiche rien**, pas plus que le profil trouvé à la connexion.

### Réglages

![Page Réglages](images/fr/settings.png)

- **Taux d’interrogation** : le clavier n’en a qu’un pour tous ses profils, et redémarre quand il change : il se coupe pendant quelques secondes.
- **Mode manette** : Windows voit le clavier comme une manette. Affectez ensuite des boutons depuis **Affectation → Manette**. Un jeu qui n’accepte que les manettes Xbox peut ne pas le reconnaître.
- **Extinction de l’éclairage après** : combien de minutes le clavier attend avant d’éteindre son éclairage, ou jamais.
- **Protection contre les appuis fantômes** : évite que des touches se déclenchent seules avec des réglages très sensibles.
- **Me prévenir des nouvelles versions** : l’application cherche une nouvelle version une fois par jour au plus, et au plus tôt 30 secondes après son ouverture. Elle vous parle de chacune une seule fois, jamais pendant un jeu, et n’installe rien : **Voir les nouveautés** ouvre sa page dans le navigateur. Pour cela, elle demande à GitHub, qui voit votre adresse IP et l’heure. Rien n’est envoyé sur vous, sur votre clavier ni sur la version que vous avez. Quand ce réglage est désactivé, l’application ne contacte aucun site d’elle-même ; **Vérifier maintenant** demande quand même une fois.
- **Rétablir les paramètres d’usine** : efface tous les profils du clavier, sans retour possible. **Tout enregistrer, puis effacer** copie d’abord les quatre profils dans l’application, et n’efface rien si l’un d’eux ne peut pas être enregistré. Les profils enregistrés dans l’application restent.

## Résoudre un problème

| Problème | Solution |
|---|---|
| « Clavier introuvable » | Vérifiez son câble USB, fermez le site officiel, puis rebranchez-le |
| « Le clavier n’a pas répondu » | Fermez tout autre logiciel qui règle le clavier, rebranchez-le, puis reconnectez-vous |
| « Cette version du clavier n’est pas encore prise en charge » | Keylixir n’a jamais été vérifié avec ce firmware et n’a rien écrit. Le clavier garde ses réglages et marche comme avant. Cherchez une version plus récente de l’application avec **Voir toutes les versions**, ou signalez la version affichée |
| Le clavier se coupe pendant quelques secondes | C’est normal après un changement de taux d’interrogation ou de mode manette |
| Un jeu ne change pas le profil | Vérifiez que « En cours » s’affiche à côté de lui dans **Profils**. Sinon, ajoutez le programme qui est ouvert pendant le jeu |
| La carte avec le profil n’apparaît pas | Elle ne s’affiche que quand l’application est réduite ou à côté de l’horloge, et jamais par-dessus un jeu en plein écran exclusif : voir [ses limites](#quand-lapplication-est-hors-de-vue) |
| Le profil ne change pas | Relâchez toutes les touches : l’application l’attend, pour qu’aucune ne reste bloquée |
| Le mode Mac est refusé | Le clavier revient tout seul en mode Windows : le firmware 0.0.2.0 se comporte ainsi |
| Le clavier est en mode Xbox | Windows n’a pas de pilote pour lui : choisissez « Activé » ou « Désactivé » dans **Réglages → Mode manette** |
| Le clavier n’écrit rien | L’application a peut-être été coupée pendant une calibration : reconnectez le clavier dans l’application, ou débranchez-le puis rebranchez-le. L’application dit ensuite ce qui s’est passé |
| Une touche se déclenche seule | Augmentez son point de déclenchement, activez la protection contre les appuis fantômes, puis calibrez à nouveau |

Pour signaler un problème, [ouvrez une issue](https://github.com/zeno011/keylixir/issues/new/choose), en français ou en anglais, avec la version de l’application et le firmware (**Réglages → Informations**) et le message affiché. Les issues sont publiques : retirez d’abord ce qui vous concerne des textes et des images, comme le nom de votre compte Windows dans un chemin.
