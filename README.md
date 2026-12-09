# AfterCoach

Application web de coaching running : le coach programme les séances de ses athlètes, chaque athlète retrouve les siennes sur son téléphone.

AfterCoach est une **PWA** (Progressive Web App) : elle s'installe sur l'écran d'accueil du téléphone, sans passer par un store.

<!-- Ajoute ici une ou deux captures d'écran : ![Vue coach](docs/coach.png) -->

## Fonctionnalités

### Côté coach
- Gestion des athlètes (nom, e-mail).
- Allures de référence par athlète : EF, Tempo, Seuil, VMA, 5 km, 10 km, Semi, Marathon.
- Création, modification et suppression de séances, avec sept types : endurance fondamentale, fractionné, seuil, sortie longue, côtes, récupération, course.
- Éditeur de séances par blocs :
  - échauffement et retour au calme en EF ;
  - blocs d'effort répétables, en mètres, minutes ou secondes ;
  - plusieurs efforts enchaînés dans un même bloc (par exemple 3 × [30 s VMA → 2 min 5 km]) ;
  - récupération en EF entre les répétitions.
- Saisie simplifiée pour les séances d'endurance (durée seule) et pour les sorties longues 100 % EF.
- **Calcul automatique de la distance et de la durée** à partir des blocs et des allures de l'athlète.
- Affichage semaine par semaine, avec filtre par athlète et total de km hebdomadaire.

### Côté athlète
- Consultation de ses séances, semaine par semaine, avec les allures cibles affichées à côté de chaque bloc, par exemple `8 × 400m VMA (3'30"/km) · récup 1'30 EF`.
- Choix de son propre mot de passe à la première connexion.
- Application installable sur l'écran d'accueil.

## Stack technique

| Domaine | Outil |
|---|---|
| Interface | [React](https://react.dev) + [Vite](https://vite.dev) |
| Base de données, authentification | [Supabase](https://supabase.com) (PostgreSQL, Auth, Row Level Security) |
| PWA | [vite-plugin-pwa](https://vite-pwa-org.netlify.app) |
| Qualité du code | [Oxlint](https://oxc.rs) |
| Hébergement | [Netlify](https://www.netlify.com) |

## Démarrage rapide

### Prérequis
- [Node.js](https://nodejs.org) (version LTS récente)
- Un compte [Supabase](https://supabase.com) (le plan gratuit suffit)

### 1. Récupérer le projet

```bash
git clone https://github.com/IvanVeltz/AppliCoaching.git
cd AppliCoaching
npm install
```

### 2. Créer la base de données

1. Crée un projet sur Supabase.
2. Ouvre **SQL Editor**, colle le contenu de [`supabase/schema.sql`](supabase/schema.sql) et lance-le **une seule fois** sur un projet vierge.

### 3. Configurer l'environnement

Crée un fichier `.env` à la racine du projet :

```env
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

Ces deux valeurs se trouvent dans **Project Settings → API**. N'utilise **jamais** la clé `service_role` ou `sb_secret_...` dans ce projet. Le fichier `.env` est ignoré par Git.

### 4. Créer le compte coach

Les inscriptions publiques doivent être **désactivées** (**Authentication → Sign In / Providers**). Le compte coach se crée à la main :

**Authentication → Users → Add user**, avec **Auto Confirm User** coché.

### 5. Lancer l'application

```bash
npm run dev
```

L'application est disponible sur `http://localhost:5173`.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement avec rechargement instantané |
| `npm run build` | Construit la version de production dans `dist/` |
| `npm run preview` | Sert la version de production en local (PWA active) |
| `npm run lint` | Analyse le code avec Oxlint |

> La PWA n'est active qu'en version de production. Après un `build`, le service worker peut garder l'ancienne version en cache : désinscris-le dans les outils de développement du navigateur (**Application → Service Workers**) puis recharge la page.

## Inviter un athlète

1. Dans l'application, crée la fiche de l'athlète avec son **e-mail**.
2. Dans Supabase, **Authentication → Users → Add user** : même e-mail, mot de passe provisoire, **Auto Confirm User** coché.
3. Communique l'adresse du site et le mot de passe provisoire à l'athlète.
4. À sa première connexion, il choisit son mot de passe, puis voit uniquement ses séances.

Le compte est relié à la fiche par une fonction SQL (`claim_athlete`) qui compare les e-mails. Ils doivent donc être identiques.

## Structure du projet

```
├── public/                 Icônes de la PWA
├── supabase/
│   └── schema.sql          Schéma complet de la base (tables, règles de sécurité, fonctions)
├── src/
│   ├── App.jsx             Session, détection du rôle, aiguillage des écrans
│   ├── Login.jsx           Connexion
│   ├── SetPassword.jsx     Choix du mot de passe (première connexion)
│   ├── Athletes.jsx        Liste et ajout des athlètes (coach)
│   ├── AthletePaces.jsx    Formulaire des allures d'un athlète
│   ├── Sessions.jsx        Formulaire et liste des séances (coach)
│   ├── AthleteView.jsx     Séances de l'athlète (lecture seule)
│   ├── WeekView.jsx        Navigation semaine par semaine
│   ├── SessionCard.jsx     Carte d'une séance
│   ├── BlockEditor.jsx     Éditeur de blocs
│   ├── paces.js            Moteur de calcul (km, durée) et descriptions des blocs
│   ├── constants.js        Types de séance, dates, modes de saisie
│   ├── supabaseClient.js   Client Supabase
│   └── index.css           Styles
└── vite.config.js          Configuration de Vite et de la PWA
```

## Modèle de données

| Table | Contenu |
|---|---|
| `athletes` | Fiche de l'athlète : nom, e-mail, allures (`paces`, en secondes par km), compte lié (`user_id`) |
| `sessions` | Séance : date, type, distance, titre, détails, blocs (`blocks`, au format JSON) |

Les allures sont stockées en **secondes par kilomètre** : `{"ef": 360, "vma": 210}` correspond à EF à 6'00" et VMA à 3'30".

## Calcul des distances et des durées

Pour chaque bloc d'effort :
- un effort défini en **mètres** donne sa distance directement, et sa durée à partir de l'allure ;
- un effort défini en **durée** donne sa distance à partir de l'allure ;
- la récupération est toujours en EF et compte dans le total ;
- elle n'est **pas comptée après la toute dernière répétition de la séance**, puisqu'on enchaîne sur le retour au calme.

Si une allure n'est pas renseignée pour l'athlète, l'application l'indique et le total affiché est partiel.

## Sécurité

- La sécurité des données repose sur la **Row Level Security** de PostgreSQL : un coach ne voit que ses athlètes et ses séances, un athlète ne voit que les siennes, et il ne peut rien modifier.
- La clé `sb_publishable_...` est conçue pour être publique : ce sont les règles de la base qui protègent les données, pas la clé.
- Les inscriptions publiques sont désactivées : tous les comptes sont créés par le coach.
- Aucun secret n'est versionné : le fichier `.env` est ignoré par Git.

## Déploiement

L'application est déployée sur Netlify, avec un déploiement automatique à chaque `git push`.

1. Importe le dépôt GitHub dans Netlify.
2. Réglages de build : commande `npm run build`, dossier de publication `dist`.
3. Ajoute les variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`. Elles sont intégrées à l'application au moment de la construction : après les avoir ajoutées ou modifiées, relance un déploiement.
4. Dans Supabase, **Authentication → URL Configuration** : renseigne l'adresse du site dans **Site URL** et dans **Redirect URLs**.

Les modifications de la base se font dans Supabase, **avant** de pousser le code qui les utilise : le déploiement ne touche pas à la base de données.

## Limites connues

- Il n'y a pas de bouton « mot de passe oublié » : il demande un nom de domaine et un service d'envoi d'e-mails. En attendant, le coach réinitialise les mots de passe depuis le dashboard Supabase.
- Les athlètes ne peuvent pas encore laisser de retour sur leurs séances.
- Le projet Supabase gratuit est mis en pause après 7 jours sans activité : il se réveille depuis le dashboard.

## Feuille de route

- [ ] Renforcer la gestion des rôles
- [ ] Dupliquer une séance ou une semaine
- [ ] Mot de passe oublié par e-mail
- [ ] Retours des athlètes (ressenti, distance réalisée)
- [ ] Plans sur plusieurs semaines

## Licence

À définir.
