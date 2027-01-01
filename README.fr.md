# Keylixir

[English](README.md) · **Français**

Application Windows pour régler le clavier **KEYZ ELITE 400 HE**, sans navigateur. En anglais et en français.

> Projet indépendant, ni affilié à The G-Lab, ni approuvé ou soutenu par la marque. « KEYZ » et « The G-Lab » appartiennent à leurs propriétaires.

![Page Éclairage, sur le clavier simulé](docs/images/fr/lighting.png)

## Ce qu’elle fait

- **Éclairage** : effets, couleurs, peinture touche par touche, aperçu en direct, annuler et rétablir
- **Affectation** : l’action de chaque touche, sur quatre couches, avec annuler et rétablir
- **Sensibilité** : point de déclenchement, Rapid Trigger, zones mortes, pour plusieurs touches à la fois, avec des préréglages
- **Avancé** : SOCD, RS, DKS, MPT, MT, TGL, END
- **Calibration**, et test de la course des touches
- **Macros** : capture et modification, les quatre du clavier
- **Profils** : les quatre du clavier, et autant que vous voulez enregistrés dans l’application
- **Jeux** : prend le profil du jeu auquel vous jouez, et revient à celui par défaut quand le dernier se ferme
- **À côté de l’horloge** : changez de profil depuis son icône, et voyez le profil actif dans le coin de l’écran quand il change ([avec quelques limites](docs/GUIDE.fr.md#quand-lapplication-est-hors-de-vue))
- **Réglages** : taux d’interrogation, mode manette, thème de couleurs, langue

Les réglages sont enregistrés **dans le clavier** : ils marchent encore quand l’application est fermée. Seul ce qui appartient à l’application reste sur le PC : profils enregistrés, jeux, préréglages, thème et langue. Pour changer de profil avec les jeux, l’application doit être ouverte.

Ni compte, ni connexion à Internet nécessaires. L’application ne s’en sert que pour chercher une nouvelle version : elle demande à GitHub, une fois par jour au plus. GitHub voit alors votre adresse IP et l’heure, comme tout site web. Rien n’est envoyé sur vous, sur votre clavier ni sur la version que vous avez. Vous pouvez désactiver cette recherche dans **Réglages → Informations**.

![Page Profils, avec un jeu ouvert](docs/images/fr/profiles.png)

## Installer

1. Téléchargez `Keylixir-Setup-x.y.z.exe` depuis la [dernière version](https://github.com/zeno011/keylixir/releases/latest) et lancez-le. Windows peut afficher un avertissement : voir [L’installateur n’est pas signé](#linstallateur-nest-pas-signé).
2. Branchez le clavier avec son câble USB et fermez le site officiel.
3. Cliquez sur **Connecter le clavier**. « Essayer sans clavier » ouvre une démonstration.

Avant vos premiers changements, ouvrez **Profils** et cliquez sur **Enregistrer tous les profils**.

### L’installateur n’est pas signé

Pour signer, il faut un certificat lié à une identité vérifiée, que ce projet n’a pas encore. Windows ne peut donc pas nommer l’éditeur, et peut afficher un avertissement. Cela ne veut pas dire que quelque chose a été trouvé dans le fichier, ni que le fichier est sûr.

Pour vérifier que votre fichier est bien celui qui a été publié, comparez son SHA-256 avec celui de `SHA256SUMS.txt`, publié avec lui. Dans PowerShell :

```powershell
Get-FileHash ".\Keylixir-Setup-x.y.z.exe"
```

S’ils sont différents, ne lancez pas le fichier. Cette vérification repère un fichier abîmé ou remplacé, mais, contrairement à une signature, elle ne prouve pas qui l’a fait. GitHub enregistre aussi à partir de quel commit, et par quelle suite d’opérations automatiques, chaque installateur a été fabriqué. Avec la [ligne de commande de GitHub](https://cli.github.com) :

```powershell
gh attestation verify ".\Keylixir-Setup-x.y.z.exe" --repo zeno011/keylixir
```

Vous pouvez aussi fabriquer l’installateur vous-même avec `npm run dist`.

## Compatibilité

Vérifiée seulement sur un KEYZ ELITE 400 HE BW (USB `1CA6:3925`, firmware 0.0.2.0), sous Windows 11. Les autres claviers ne sont pas pris en charge. Avec un autre firmware, l’application refuse de se connecter, pour protéger vos profils. Elle ne met pas le firmware à jour.

## Documentation

| Document | Pour |
|---|---|
| [Guide d’utilisation](docs/GUIDE.fr.md) | Utiliser l’application, résoudre un problème |
| [Contribuer](CONTRIBUTING.md) (en anglais) | Installer le projet, tester, traduire, publier |
| [Architecture](docs/ARCHITECTURE.md) (en anglais) | Comprendre l’organisation du code |
| [Protocole](docs/PROTOCOL.md) (en anglais) | Comprendre ce que le clavier et l’application échangent |
| [Versions](CHANGELOG.md) (en anglais) | Suivre les changements |

## Développement

Il faut Node.js 24 ou plus récent.

```
npm install
npm start
```

## Licence

Copyright (C) 2026 zeno011

Keylixir est un logiciel libre : vous pouvez le redistribuer et le modifier selon les termes de la [licence publique générale GNU](LICENSE) publiée par la Free Software Foundation, dans sa version 3 ou, si vous préférez, toute version ultérieure. Il est distribué sans aucune garantie. Seul le texte anglais de la licence fait foi.

Le nom et le logo de Keylixir n’en font pas partie : une version modifiée doit utiliser les siens. Les noms et les marques du clavier n’en font pas partie non plus.

**Vous reprenez un morceau de Keylixir, ou vous vous en inspirez ?** Que ce soit le code, la description du protocole ou une idée, une mention de [Keylixir](https://github.com/zeno011/keylixir) avec un lien ferait très plaisir. C’est une demande amicale, pas une condition ajoutée à la licence.
