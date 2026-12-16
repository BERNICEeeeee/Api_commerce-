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

`MONGODB_URI` est l'URI de la base MongoDB utilisée par le module de commentaires. La fonction de connexion MongoDB existe dans le projet, mais n'est pas appelée automatiquement au démarrage du serveur ; la connexion doit être activée dans le code pour utiliser les routes de commentaires.

## Variables d'environnement

| Variable | Description | Valeur par défaut |
| --- | --- | --- |
| `PORT` | Port HTTP de l'API | `8000` |
| `COOKIE_SECURE` | Force l'attribut `Secure` du cookie de session | `false` en local ; `true` par défaut avec Compose |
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

### HTTPS local avec Docker Compose

Compose utilise PostgreSQL sur le port interne `5432` et l'expose sur
`localhost:55432` par défaut. Les URL de base de données utilisées par les
commandes lancées sur l'hôte doivent donc utiliser le port `55432` :

```dotenv
DATABASE_URL=postgresql://api_app:<APP_DB_PASSWORD>@localhost:55432/mon_projet_db?schema=public
DATABASE_MIGRATION_URL=postgresql://api_migrator:<MIGRATION_DB_PASSWORD>@localhost:55432/mon_projet_db?schema=public
APP_DB_USER=api_app
APP_DB_PASSWORD=<mot-de-passe-app>
MIGRATION_DB_USER=api_migrator
MIGRATION_DB_PASSWORD=<mot-de-passe-migration>
POSTGRES_ADMIN_PASSWORD=<mot-de-passe-admin>
```

Remplacez les valeurs entre chevrons par des secrets distincts et gardez `.env`
hors du contrôle de version. Si le port `55432` est déjà occupé, choisissez un
autre `POSTGRES_HOST_PORT` et utilisez le même port dans les deux URL.

Sous Windows, installez mkcert (par exemple avec
`winget install --id FiloSottile.mkcert -e`), puis rouvrez l'invite de commandes
et créez un certificat local reconnu par le système :

```cmd
mkcert -install
if not exist certs mkdir certs
mkcert -cert-file certs\localhost.pem -key-file certs\localhost-key.pem localhost 127.0.0.1 ::1
```

Démarrez PostgreSQL et attendez qu'il soit prêt :

```cmd
docker compose up -d db
docker compose exec db pg_isready -U postgres -d mon_projet_db
```

Pour un volume de base de données déjà initialisé, exécutez une fois le script
de création des rôles :

```cmd
docker compose exec db sh /docker-entrypoint-initdb.d/01-create-roles.sh
```

Appliquez les migrations depuis l'hôte, puis construisez et démarrez l'API et
Caddy :

```cmd
npx prisma migrate deploy
docker compose up --build -d
docker compose ps
```

Caddy sert l'API sur `https://localhost`, redirige HTTP vers HTTPS et ajoute
l'en-tête HSTS. Ouvrez `https://localhost/docs`. Les certificats et clés dans
`certs/` ne doivent pas être partagés ni commités. Dans Compose, l'API n'est
accessible qu'à travers Caddy et `COOKIE_SECURE` est activé par défaut.
Consultez les journaux avec `docker compose logs -f app caddy db` ; arrêtez les
services avec `docker compose down` (sans `-v` pour conserver les données).

## Documentation et routes

- Interface Swagger (Compose) : [https://localhost/docs](https://localhost/docs)
- Spécification OpenAPI (Compose) : [https://localhost/openapi.json](https://localhost/openapi.json)
- Lancement direct sur l'hôte : `http://localhost:8000/docs` et `http://localhost:8000/openapi.json`
- Spécification source : [`docs/openapi.yaml`](docs/openapi.yaml)

Les principales ressources sont accessibles sous `/auth`, `/users`, `/produits`, `/panier` et `/comments`. Les opérations protégées nécessitent le cookie de session qui contient le JWT ; certaines sont réservées à un rôle particulier. Les méthodes, paramètres et formats de requête sont détaillés dans Swagger. Les routes d'administration sont regroupées sous `/users/admin` et contrôlées côté serveur.

L'ajout d'un produit accepte un champ de fichier `image` (JPEG, PNG ou WebP,
maximum 5 Mo) dans une requête `multipart/form-data`. Le serveur vérifie à la
fois l'extension et la signature réelle du fichier, génère son propre nom et le
stocke dans `UPLOAD_DIR`, hors du contenu servi comme pages publiques. Les
fichiers `.php`, `.svg` et les scripts renommés en `.jpg` sont refusés. Les images
sont disponibles via `/produits/images/:fileName`, toujours en pièce jointe avec
`X-Content-Type-Options: nosniff`. `imageUrl` reste accepté pour compatibilité,
mais ne peut pas être envoyé en même temps que `image`.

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
- [~] **Texte partagé** : les utilisateurs peuvent publier des commentaires sur les produits et les autres peuvent les lire (`src/routes/comments.routes.js`). Les routes nécessitent une base MongoDB, mais `src/mongo.js` n'est pas appelé automatiquement au démarrage : la connexion doit être activée/configurée pour que cette fonctionnalité soit opérationnelle.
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

