# API E-commerce

API REST de commerce en ligne développée avec Node.js et Express. Elle propose l'authentification, la gestion des utilisateurs, un catalogue de produits, un panier et des commentaires.

## Prérequis

- Node.js `22.13.0` ou supérieur
- npm
- PostgreSQL pour les utilisateurs, produits, commandes et paniers
- MongoDB pour le stockage des commentaires

## Installation

```bash
npm install
```

Créez un fichier `.env` à la racine du projet et renseignez les variables nécessaires :

```dotenv
PORT=8000
COOKIE_SECURE=false
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/api_commerce?schema=public"
JWT_SECRET="remplacer-par-une-cle-secrete"
JWT_ISSUER="e-commerce"
JWT_AUDIENCE="e-commerce-api"
TOTP_ENCRYPTION_KEY="cle-aleatoire-de-32-octets-en-base64"
MONGODB_URI="mongodb://localhost:27017/api_commerce"
ADMIN_NAME="admin"
ADMIN_EMAIL="admin123456"
ADMIN_PASSWORD="remplacer-par-un-secret-de-12-caracteres-minimum"
USER_NAME="user"
USER_EMAIL="user123"
USER_PASSWORD="choisir-un-autre-secret-de-12-caracteres-minimum"
```

`ADMIN_EMAIL` et `USER_EMAIL` sont les identifiants saisis à la connexion ; la
colonne s'appelle `email`, mais l'API ne demande pas que ces valeurs contiennent
`@`. Les deux identifiants doivent être différents. Choisissez deux mots de
passe distincts d'au moins 12 caractères et au maximum 72 octets. Les valeurs
ci-dessus sont des exemples à remplacer par des secrets privés : le seed ne
révèle jamais les mots de passe et `.env` ne doit pas être ajouté au dépôt.

Dans ce fichier, faites pointer `DATABASE_URL` vers `api_app` et ajoutez les
variables des rôles et de migration suivantes :

```dotenv
DATABASE_URL=postgresql://api_app:mot-de-passe-app@localhost:55432/mon_projet_db?schema=public
DATABASE_MIGRATION_URL=postgresql://api_migrator:mot-de-passe-migration@localhost:55432/mon_projet_db?schema=public
APP_DB_USER=api_app
APP_DB_PASSWORD=mot-de-passe-app
MIGRATION_DB_USER=api_migrator
MIGRATION_DB_PASSWORD=mot-de-passe-migration
POSTGRES_ADMIN_PASSWORD=mot-de-passe-admin-local
```

`DATABASE_URL` doit pointer vers une base PostgreSQL accessible. Pour Docker
Compose, utilisez le compte applicatif `api_app` dans `DATABASE_URL` et le compte
`api_migrator` dans `DATABASE_MIGRATION_URL`. Prisma CLI privilégie
`DATABASE_MIGRATION_URL` ; l'API utilise `DATABASE_URL`. Le compte bootstrap
PostgreSQL n'est utilisé que par le conteneur de base de données. Le port hôte
PostgreSQL de Compose est `55432` par défaut (`POSTGRES_HOST_PORT` permet de le
modifier) ; le port interne utilisé entre conteneurs reste `5432`.

Les scripts de création des rôles s'exécutent automatiquement uniquement lors
de l'initialisation d'un volume neuf. Pour un volume Docker déjà initialisé,
mettez à jour le service `db`, puis exécutez une fois
`docker compose exec db sh /docker-entrypoint-initdb.d/01-create-roles.sh`.
Cette opération ne supprime pas le volume existant.

Après le démarrage de PostgreSQL, vérifiez les attributs du rôle applicatif :

```bash
docker compose exec db psql -U postgres -d mon_projet_db -c "SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, has_schema_privilege(rolname, 'public', 'CREATE') AS can_create_objects FROM pg_roles WHERE rolname = 'api_app';"
```

Les quatre colonnes de privilèges doivent être à `false`.

Après le démarrage de PostgreSQL, appliquez les migrations et créez le compte
administrateur et l'utilisateur normal configurés ci-dessus :

```bash
npm run db:setup
```

Cette commande applique les migrations, puis exécute le seed Prisma. Le seed est
idempotent : il crée les comptes `admin123456` (rôle `admin`) et `user123`
(rôle `user`). À chaque exécution, les mots de passe configurés sont hachés et
mis à jour dans la base ; le mot de passe en clair n'est jamais stocké. Après
une base entièrement recréée, relancez `npm run db:setup` pour restaurer le
schéma et les deux comptes. Une migration seule ne crée pas ces comptes :
Prisma 7 exécute le seed séparément.

Pour réinitialiser seulement leurs mots de passe et rôles depuis les valeurs
privées du `.env`, exécutez `npm run db:seed`. Pour vous connecter, utilisez
`admin123456` ou `user123` comme identifiant et le mot de passe correspondant
que vous avez choisi dans `.env`. Il n'est pas possible de récupérer un mot de
passe depuis son hash ; si vous l'oubliez, changez sa valeur dans `.env` puis
relancez le seed.

Pour lancer l'API directement sur l'hôte, générez aussi Prisma Client :

```bash
npx prisma generate
```

La génération de Prisma Client est faite automatiquement lors de la construction
de l'image Docker.

`MONGODB_URI` est l'URI de la base MongoDB utilisée par les commentaires. Au
démarrage, l'API attend que MongoDB soit joignable ; si la connexion échoue,
elle ne démarre pas.

## Variables d'environnement

| Variable | Description | Valeur par défaut |
| --- | --- | --- |
| `PORT` | Port HTTP de l'API | `8000` |
| `COOKIE_SECURE` | Force l'attribut `Secure` du cookie de session | `true` en production ; Compose local utilise HTTP en développement |
| `CSRF_SECRET` | Clé dédiée à la signature des jetons CSRF | `JWT_SECRET` |
| `APP_ORIGIN` | Origine publique de l'API pour le contrôle Origin derrière un proxy HTTPS | Origine de la requête |
| `DATABASE_URL` | URL PostgreSQL du rôle applicatif (lecture/écriture des données) | Aucune |
| `DATABASE_MIGRATION_URL` | URL PostgreSQL du rôle Prisma migrations, utilisée par la CLI | `DATABASE_URL` |
| `UPLOAD_DIR` | Dossier privé de stockage des images produit | `uploads` à la racine du projet |
| `APP_DB_USER` / `APP_DB_PASSWORD` | Identifiants du rôle applicatif Docker | Aucune |
| `MIGRATION_DB_USER` / `MIGRATION_DB_PASSWORD` | Identifiants du rôle migrations Docker | Aucune |
| `POSTGRES_ADMIN_PASSWORD` | Mot de passe du compte bootstrap PostgreSQL dans Docker | Aucune |
| `POSTGRES_HOST_PORT` | Port PostgreSQL exposé sur l'hôte par Compose | `55432` |
| `JWT_SECRET` | Clé de signature des jetons JWT | `dev-secret` |
| `JWT_ISSUER` | Émetteur des jetons JWT | `e-commerce` |
| `JWT_AUDIENCE` | Audience des jetons JWT | `e-commerce-api` |
| `TOTP_ENCRYPTION_KEY` | Clé Base64 ou hexadécimale de 32 octets pour chiffrer les secrets TOTP en base | Aucune (requise pour activer le MFA) |
| `MONGODB_URI` | URL de connexion MongoDB pour les commentaires | Aucune |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Nom, identifiant et mot de passe du compte administrateur initial | Aucune |
| `USER_NAME` / `USER_EMAIL` / `USER_PASSWORD` | Nom, identifiant et mot de passe du compte utilisateur initial | Aucune |

En dehors du développement, configurez impérativement une valeur `JWT_SECRET` robuste et gardez le fichier `.env` hors du contrôle de version.

## Lancement

### Lancement direct sur l'hôte

Mode développement (redémarrage automatique à la modification des fichiers) :

```bash
npm run dev
```

Mode standard :

```bash
npm start
```

Par défaut, l'API est disponible à l'adresse `http://localhost:8000`.

### Frontend React

Dans un premier terminal, démarrez l'API :

```bash
npm run dev
```

Dans un second terminal, installez les dépendances du frontend (à faire une seule
fois), puis démarrez Vite :

```bash
npm install --prefix client
npm run frontend:dev
```

Ouvrez [http://127.0.0.1:5173](http://127.0.0.1:5173). Le proxy Vite transmet
les appels API vers `http://localhost:8000`. Le frontend prend en charge le
catalogue, la recherche, l'inscription, la connexion par cookie de session, le
jeton CSRF et la gestion du panier. Le paiement n'est pas encore implémenté.

Pour générer les fichiers statiques de production :

```bash
npm run frontend:build
```

Le résultat est généré dans `client/dist`. Il doit être servi par un serveur
statique et configuré avec un reverse proxy de même origine vers l'API pour que
les cookies de session et la protection CSRF fonctionnent correctement.

### Démarrage complet avec Docker Compose

Pour un clone neuf, il faut seulement :

- Docker Desktop (ou Docker Engine) avec Docker Compose v2 ;
- un fichier `.env` local contenant des secrets de développement uniques.

Copiez le modèle, puis remplacez toutes les valeurs `CHANGE_ME` par des valeurs
privées. Les mots de passe de base doivent être hexadécimaux afin de pouvoir
être utilisés sans échappement dans les URL PostgreSQL :

```powershell
Copy-Item .env.docker.example .env
```

Pour générer un secret hexadécimal aléatoire sous PowerShell, exécutez ce bloc
une fois pour chaque mot de passe (base et comptes), puis copiez le résultat
dans la variable correspondante du `.env` :

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
```

Utilisez deux identifiants de connexion distincts (`ADMIN_EMAIL`, `USER_EMAIL`)
et deux mots de passe de compte différents d'au moins 12 caractères. Générez
`JWT_SECRET`, `CSRF_SECRET` et `TOTP_ENCRYPTION_KEY` séparément avec ce bloc
PowerShell, puis copiez chaque valeur dans le `.env` correspondant :

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Cette génération produit la clé de chiffrement TOTP de 32 octets encodée en
Base64 attendue par l'application. Gardez `.env` privé : il est exclu de Git et
n'est pas copié dans les images Docker.

Une fois le `.env` rempli, une seule commande démarre la pile :

```bash
docker compose up --build
```

Compose construit l'API et le frontend, démarre PostgreSQL et MongoDB, attend
leurs contrôles de santé, applique automatiquement les migrations et le seed
admin/utilisateur, puis lance l'API et le frontend. Ouvrez
[http://localhost:8080](http://localhost:8080). La documentation API est
disponible sur [http://localhost:8080/docs](http://localhost:8080/docs).

Seuls le frontend (`127.0.0.1:8080`) et PostgreSQL
(`127.0.0.1:55432`) sont publiés sur l'hôte ; le port PostgreSQL peut être
changé avec `POSTGRES_HOST_PORT`. L'API et MongoDB restent sur le réseau interne
Compose. Les seuls bind mounts sont des fichiers/dossiers du dépôt montés en
lecture seule ; les données persistantes utilisent des volumes Docker nommés.
Aucun conteneur n'utilise le mode privilégié. Ce Compose fournit HTTP pour le
développement local, pas une configuration de production publique.

Pour arrêter les services sans effacer les données :

```bash
docker compose down
```

Pour consulter les logs : `docker compose logs -f`. N'ajoutez `-v` à `down` que
si vous voulez aussi supprimer les données persistantes locales.

## Documentation et routes

- Frontend React (Compose) : [http://localhost:8080](http://localhost:8080)
- Interface Swagger (Compose) : [http://localhost:8080/docs](http://localhost:8080/docs)
- Spécification OpenAPI (Compose) : [http://localhost:8080/openapi.json](http://localhost:8080/openapi.json)
- Lancement direct sur l'hôte : `http://localhost:8000/docs` et `http://localhost:8000/openapi.json`
- Spécification source : [`docs/openapi.yaml`](docs/openapi.yaml)

Les principales ressources sont accessibles sous `/auth`, `/users`, `/produits`, `/panier` et `/comments`. Les opérations protégées nécessitent le cookie de session qui contient le JWT ; certaines sont réservées à un rôle particulier. Les méthodes, paramètres et formats de requête sont détaillés dans Swagger. Les routes d'administration sont regroupées sous `/users/admin` et contrôlées côté serveur.

Sur `PATCH /users/me`, les modifications du nom seul restent simples. Modifier
l'adresse e-mail ou le mot de passe exige le mot de passe actuel et, si le MFA
est activé, un code TOTP ou de secours inutilisé. Après une modification de ces
identifiants, `User.passwordChangedAt` invalide les anciens JWT ; le serveur
remplace le cookie de la requête courante par une nouvelle session. Vérification
manuelle : garder un ancien cookie, changer les identifiants, puis appeler
`GET /users/me` avec l'ancien cookie (réponse `401`) et avec le cookie renouvelé
(réponse `200`).

L'ajout d'un produit accepte un champ de fichier `image` (JPEG, PNG ou WebP,
maximum 5 Mo) dans une requête `multipart/form-data`. Le serveur vérifie à la
fois l'extension et la signature réelle du fichier, génère son propre nom et le
stocke dans `UPLOAD_DIR`, hors du contenu servi comme pages publiques. Les
fichiers `.php`, `.svg` et les scripts renommés en `.jpg` sont refusés. Les images
sont disponibles via `/produits/images/:fileName`, toujours en pièce jointe avec
`X-Content-Type-Options: nosniff`. `imageUrl` reste accepté pour compatibilité,
mais doit être une URL HTTPS valide sans identifiants intégrés et ne peut pas
être envoyé en même temps que `image`. Le serveur valide aussi les données du
produit : nom non vide limité à 120 caractères, description limitée à 2 000,
prix strictement positif jusqu'à 100 000 et stock entier entre 0 et 1 000 000.
L'ajout et le changement de quantité dans le panier vérifient le stock courant,
y compris la quantité déjà présente pour le produit ; un dépassement renvoie
`409 Stock insuffisant`.

Récupérez d'abord un jeton CSRF et gardez le cookie reçu, puis envoyez le jeton
dans `X-CSRF-Token` avec le cookie de session :

```js
const csrfResponse = await fetch('http://localhost:8000/auth/csrf', {
  credentials: 'include'
});
const { csrfToken } = await csrfResponse.json();

await fetch('http://localhost:8000/auth/login', {
  method: 'POST',
  credentials: 'include',
  headers: {
    'Content-Type': 'application/json',
    'X-CSRF-Token': csrfToken
  },
  body: JSON.stringify({ email: 'user@example.test', password: 'votre-mot-de-passe' })
});
```

## CHECKLIST CONTENU

- [x] **Comptes** : inscription, connexion et déconnexion par routes API (`src/routes/auth.routes.js`).
- [~] **Deux rôles** : les rôles `user` et `admin` sont vérifiés côté serveur. Les opérations d'administration sont réservées sous `/users/admin` (`src/routes/users.routes.js`), mais il n'y a pas de page Web d'administration dédiée.
- [x] **Ressource propre avec CRUD** : le panier d'un utilisateur peut être lu, alimenté, modifié et supprimé. Les lignes sont recherchées dans les commandes en attente de l'utilisateur authentifié (`src/routes/panier.routes.js`, `src/controllers/panier.controller.js`).
- [x] **Texte partagé** : les utilisateurs peuvent publier des commentaires sur les produits et les autres peuvent les lire (`src/routes/comments.routes.js`). La connexion MongoDB est attendue au démarrage ; Compose démarre aussi le service MongoDB.
- [x] **Recherche** : `/produits/recherche?q=...` interroge PostgreSQL via Prisma et recherche dans le nom et la description (`src/controllers/produits.controller.js`).
- [x] **Upload** : l'ajout d'un produit accepte une image JPEG, PNG ou WebP, limitée à 5 Mo. Le serveur vérifie le contenu du fichier et le stocke dans le dossier d'uploads (`src/middleware/product-image-upload.js`, `src/services/product-images.js`).
- [x] **API JSON** : plusieurs routes renvoient du JSON, notamment `/openapi.json`, `/produits/catalogue`, `/users/me` et `/panier` (`src/app.js`, `src/routes/`).
- [x] **Champ sensible chiffré en SQL** : le secret MFA `User.totpSecret` est chiffré en AES-256-GCM avant son stockage et déchiffré lors de la vérification (`src/middleware/totp.js`, `src/controllers/totp.controller.js`, `prisma/schema.prisma`). La clé doit être fournie par `TOTP_ENCRYPTION_KEY`.

`[~]` signifie que le code existe mais qu'une condition fonctionnelle ou une interface manque.

## CONSTATS ET CORRECTIONS (ZAP)

Les alertes suivantes ont été signalées par ZAP :

- **CSP: script-src unsafe-inline** — corrigée : `unsafe-inline` a été retiré. Les scripts Swagger sont limités à la source `'self'`; les scripts inline sont interdits.
- **CSP: style-src unsafe-inline** — corrigée : `unsafe-inline` a été retiré. Les balises `<style>` générées par Swagger utilisent un nonce aléatoire par réponse. Le style inline fixe requis par Swagger est autorisé par son hash SHA-256 précis, sans autoriser tous les styles inline.
- **CSP: style-src unsafe-hashes** — corrigée : la directive `unsafe-hashes` a été supprimée. Le hash précis est conservé dans `style-src`, tandis que `style-src-attr 'none'` bloque les attributs de style inline.
- **Server Leaks Information via X-Powered-By** — corrigée : Express désactive cet en-tête avec `app.disable('x-powered-by')` (`src/app.js`).
- **Timestamp Disclosure - Unix** — corrigée pour le jeton CSRF : son ancien format exposait l'heure d'émission en clair. Cette valeur est maintenant masquée à l'aide d'un masque dérivé par HMAC du nonce aléatoire; la signature du jeton et sa durée de validité de deux heures sont toujours vérifiées (`src/middleware/csrf.js`). Cette alerte est généralement informative à elle seule : un horodatage ne permet pas de falsifier un jeton. Si elle réapparaît, vérifier l'URL et l'élément de preuve ZAP; un claim `exp` d'un JWT est un mécanisme d'expiration standard qu'il ne faut pas supprimer pour faire taire le scanner.

Les tests automatisés vérifient les en-têtes CSP, l'absence de `X-Powered-By` et le format du jeton CSRF. Ils passent localement (34 tests); le scan ZAP doit être relancé sur la version corrigée pour confirmer la disparition des alertes.

## Utilisation de l'IA

L'IA a été utilisée comme aide au développement, notamment pour :

- créer la spécification OpenAPI dans `docs/openapi.yaml` ;
- élaborer des contrôleurs à partir des routes, des modèles, des middlewares et des descriptions fonctionnelles du projet.
- le remplissage des README 
- le fix des erreurs mises en avant par la pipeline et les tests sur Zap

Les résultats générés sont intégrés au projet et ont été vérifiés et adaptés à son code et à ses besoins.
