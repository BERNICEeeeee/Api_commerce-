## Sécurité

### En-têtes HTTP

L'API envoie une CSP restrictive sur ses réponses (`default-src 'none'`,
`frame-ancestors 'none'`, etc.). Swagger a une CSP distincte qui autorise ses
ressources locales et ses styles/scripts inline nécessaires, tout en interdisant
l'intégration dans une frame. Toutes les réponses incluent aussi
`X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin` et une
`Permissions-Policy` qui désactive caméra, géolocalisation et microphone.

Pour vérifier les en-têtes HTTP sur l'API et sur Swagger depuis PowerShell :

```powershell
curl.exe -I http://localhost:8000/openapi.json
curl.exe -I http://localhost:8000/docs/
```

La première commande montre la CSP API et la seconde la CSP de Swagger. Les deux
doivent également afficher `X-Content-Type-Options`, `Referrer-Policy` et
`Permissions-Policy`.

### Flux et frontières de confiance

```text
 FRONTIÈRE 1 — clients non fiables
 [Navigateur / application cliente]
        | HTTPS en production ; requêtes HTTP locales en développement
        | JSON, paramètres d'URL et cookie de session HttpOnly
        v
 FRONTIÈRE 2 — serveur de l'application
 [Express : /auth, /users, /produits, /panier, /comments, /docs]
        | Prisma
        +--------------------------> [PostgreSQL : comptes, produits, commandes]
        | Mongoose
        +--------------------------> [MongoDB : commentaires]
                                    (connexion prévue, non activée au démarrage)

 FRONTIÈRE 3 — chaîne de dépendances
 [package.json / package-lock.json] -> npm ci -> dépendances exécutées par l'API
```

Le client et toutes les données qu'il envoie sont considérés comme non fiables.
L'API vérifie le cookie de session et certaines routes contrôlent aussi le rôle.
Les bases de données sont des services distincts qui doivent rester accessibles
uniquement depuis les composants autorisés. En production, le trafic public doit
passer par HTTPS.

### Surfaces d'entrée

| Surface | Présence dans le projet |
| --- | --- |
| Formulaires | Aucun formulaire ou frontend n'est fourni. Les données de formulaire éventuelles arrivent à l'API sous forme de JSON. |
| URL | Routes et paramètres de chemin, par exemple `/produits/:id` et `/comments/:productId`. |
| Cookies | Cookie `session` HttpOnly, SameSite=Lax, limité à 7 jours et Secure en production ; révoqué côté serveur à la déconnexion. Un cookie CSRF distinct est SameSite=Lax et vérifié avec l'en-tête `X-CSRF-Token`. |
| Fichiers | Images produit reçues en multipart, vérifiées et enregistrées dans `UPLOAD_DIR`, hors du dossier public ; téléchargées en pièce jointe. Le serveur lit aussi `docs/openapi.yaml` au démarrage. |
| API | Corps JSON des requêtes d’inscription, connexion, profil, produits, panier et commentaires ; le cookie de session authentifie les routes protégées. `/docs` expose Swagger. |
| Dépendances | Paquets npm déclarés dans `package.json` et verrouillés dans `package-lock.json`, installés avec `npm ci` et chargés par le serveur. |

### Protection CSRF

Avant toute requête qui modifie des données (`POST`, `PATCH`, `PUT` ou `DELETE`),
le client appelle `GET /auth/csrf` et conserve le cookie `csrfToken` ainsi que le
jeton JSON reçu. Il renvoie le même jeton dans l'en-tête `X-CSRF-Token`. Le serveur
compare le cookie et l'en-tête, vérifie la signature HMAC du jeton et rejette
aussi un `Origin`/`Referer` différent de l'origine attendue. Cette protection
couvre aussi l'inscription, la connexion et la déconnexion. Le cookie de session
reste HttpOnly ; le jeton CSRF n'est pas un secret d'authentification.

Exemple de preuve : `csrf-protection.test.js` envoie `POST /auth/register` sans
jeton et vérifie la réponse `403 { "erreur": "Jeton CSRF manquant ou invalide." }`
ainsi que l'absence de tout appel à la base. Il vérifie aussi qu'un jeton correct
ne suffit pas si l'Origin est étranger.

Les méthodes `GET`, `HEAD` et `OPTIONS` sont ignorées par le contrôle CSRF et ne
doivent pas modifier les données. En particulier, `GET /panier` ne crée plus de
commande : il renvoie `panier: null` si aucun panier n'existe. Une action qui
modifie par GET pourrait être déclenchée automatiquement par une image, un lien
ou une navigation cross-site, sans jeton CSRF. Derrière un proxy HTTPS, configurez
`APP_ORIGIN` avec l'origine publique, par exemple `https://api.example.test`.

### Rôles et autorisation

L'API distingue exactement deux rôles : `user` et `admin`. Une inscription crée
toujours un compte `user` ; le rôle envoyé éventuellement par le client est
ignoré et ne peut pas attribuer les droits admin. Pour initialiser un administrateur,
créez d'abord son compte normalement puis, avec un accès autorisé à PostgreSQL,
attribuez le rôle une seule fois :

```sql
UPDATE "User" SET "role" = 'admin' WHERE "email" = 'admin@example.test';
```

Les routes d'administration sont dans `src/routes/users.routes.js`, sous un
routeur qui applique `authMiddleware` puis `roleMiddleware('admin')` avant chaque
route. `src/midleware/auth.js` relit aussi le rôle actuel en base à chaque requête
protégée ; un rôle ancien ou falsifié dans le JWT ne donne donc pas accès. Un
utilisateur connecté qui appelle `GET /users/admin/utilisateurs` reçoit `403
Access denied` ; sans session, il reçoit `401`. Le test
`auth-session.test.js` vérifie ces refus et le contrôle avec le rôle courant.
Ce dépôt ne contient pas d'interface web : l'autorisation est appliquée aux
routes API côté serveur, pas seulement à un élément d'interface masqué.

### Exceptions pendant le contrôle d'accès

Avant d'atteindre une route protégée, `src/midleware/auth.js` vérifie la
révocation de la session en base puis relit le rôle courant de l'utilisateur.
Si l'une de ces vérifications échoue, le middleware journalise l'exception et
renvoie `503 Vérification d’accès indisponible.` sans appeler `next()` : le
contrôleur protégé n'est donc jamais exécuté. Le message technique reste dans
les logs et n'est pas renvoyé au client. Une exception de vérification du jeton
est également journalisée sans enregistrer le jeton et renvoie `401`. Le contrôle
du rôle et du bannissement lors de l'ajout d'un commentaire transmet maintenant
ses erreurs au gestionnaire central, qui les journalise et renvoie un message
générique ; le commentaire n'est pas créé.

La preuve automatisée est dans `src/midleware/auth-fail-closed.test.js` : avec
un cookie invalide, elle vérifie le refus `401` ; avec un cookie valide, elle
simule l'échec de chacune des deux requêtes d'autorisation et vérifie le refus
`503`, la journalisation et l'absence d'accès au panier. Elle simule aussi une
panne de la vérification d'utilisateur lors de l'ajout d'un commentaire et
vérifie la réponse générique ainsi que l'absence de création du commentaire.
Exécution :

```bash
npm test -- --runTestsByPath src/midleware/auth-fail-closed.test.js
```

Le comportement précédent transmettait déjà l'erreur au gestionnaire Express
central, qui refusait la requête ; il ne s'agissait donc pas d'un accès
effectivement accordé. Le changement rend toutefois le refus explicite au point
de contrôle d'accès, avec un statut `503` et une preuve de non-exécution de la
route en cas de panne ou d'exception.

La migration `20261123220000_two_user_roles` convertit les anciens rôles
`client` et `vendeur` en `user`, conserve `admin` et interdit les autres valeurs.
Appliquez-la avec `npx prisma migrate deploy`.

### Propriétaire des ressources et mass assignment

Le profil est toujours lu ou modifié avec l'identifiant authentifié du cookie ;
`userId` et `id` dans le corps ne déterminent jamais le compte ciblé. La mise à
jour du profil n'accepte que `name`, `email` et `password` et rejette les autres
champs. La création de produits, les lignes de panier et les commentaires
construisent également leurs données côté serveur à partir d'une liste de champs
autorisés ; l'identifiant propriétaire, le prix d'une ligne de panier et l'auteur
d'un commentaire ne viennent pas du client.

Pour les lignes de panier, `src/controllers/panier.controller.js` recherche
l'article avec son identifiant **et** la relation de commande liée à
`req.user.id`, avec le statut `pending`. Un autre compte qui remplace l'identifiant
dans l'URL reçoit `404 Ligne de panier introuvable` (sans
révéler si l'identifiant existe) ; aucune mise à jour ni suppression n'est faite.
Si le filtre `order.userId` était retiré, le `findFirst` pourrait retrouver la
ligne de l'autre compte et les écritures suivantes pourraient la modifier ou la
supprimer. `idor-authorization.test.js` teste ce cas avec deux identifiants de
compte, l'accès du propriétaire et le rejet des champs `id`, `userId`, `role` et
`banned` lors de la mise à jour du profil.

### Menaces principales

| Priorité | Menace | Première mesure de parade |
| --- | --- | --- |
| Haute | **Falsification de jetons si `JWT_SECRET` est absent** : le code utilise alors la valeur connue `dev-secret`, ce qui peut permettre de fabriquer des jetons acceptés par l'API. | Refuser de démarrer en production si le secret manque ; fournir un secret aléatoire robuste via le gestionnaire de secrets et le renouveler en cas d'exposition. |
| Haute | **Divulgation de données personnelles** : les réponses publiques du catalogue et du détail produit incluent l'adresse e-mail du vendeur. | Ne renvoyer que les champs du vendeur destinés à être publics, par exemple son identifiant et son nom. |
| Moyenne | **Essais automatisés et abus des comptes** : des requêtes répétées peuvent viser les mots de passe ou créer des comptes en masse. | La connexion limite les tentatives par adresse IP et par e-mail ; surveiller les échecs et ajouter une protection d'inscription adaptée au déploiement. |
| Moyenne | **Abus ou obsolescence des autorisations** : les rôles sont contrôlés par les routes et le rôle actuel est relu en base à chaque requête protégée. | Garder les nouvelles routes privées derrière authentification et autorisation explicites ; promouvoir les comptes admin par une opération DB autorisée. |
| Moyenne | **Compromission via une dépendance** : une dépendance npm vulnérable ou compromise s'exécute dans le processus de l'API. | Conserver le lockfile, examiner les mises à jour, lancer régulièrement `npm audit` et corriger les vulnérabilités pertinentes avant déploiement. |

Ces priorités sont une première évaluation à partir du code et de sa configuration,
pas un audit de sécurité exhaustif. Les mesures proposées restent à mettre en œuvre
et à vérifier avant une exposition en production.

### Tests des entrées SQL

Lancez les tests unitaires avec `npm test`. Ils vérifient qu'une valeur d'injection
envoyée au login ou à la recherche reste une valeur de filtre Prisma et n'élargit
pas les résultats, et qu'un identifiant produit invalide est rejeté avant toute
requête. Ces tests mockent Prisma : ils vérifient le comportement des contrôleurs,
mais ne remplacent pas un test d'intégration contre PostgreSQL.

Les tests HTTP de régression envoient également des charges d'attaque à l'API :
`sql-injection-http.test.js` vérifie que l'e-mail SQL est traité comme une valeur
littérale, que la réponse est 404 et qu'aucun jeton n'est créé ;
`xss-output.test.js` vérifie que `<` et `>` sortent sous forme `\u003c` et
`\u003e` dans le JSON brut, tout en retrouvant le texte original après parsing ;
`product-image-upload.test.js` vérifie que les fichiers PHP, SVG et un script
renommé en JPG reçoivent une réponse 400 et ne sont ni enregistrés ni utilisés
pour créer un produit. Lancez `npm test` pour exécuter ces vérifications.

La recherche est disponible via `GET /produits/recherche?q=texte`. Elle cherche,
sans tenir compte de la casse, dans le nom et la description des produits.

### Affichage du texte utilisateur et CSP

L'API renvoie les noms, descriptions et commentaires comme des chaînes dans des
réponses JSON, avec le type `application/json` ; elle ne produit pas de HTML à
partir de ces textes. Le frontend doit les afficher comme du texte (`textContent`
ou l'interpolation échappée du framework) et éviter `innerHTML`. Aucun HTML riche
n'est requis par cette API ; ne pas transformer ces champs en HTML.

Une politique CSP restrictive est envoyée sur les réponses de l'API. La page
Swagger a une politique séparée qui autorise les scripts et styles inline
nécessaires à Swagger UI, tout en limitant les ressources à la même origine.
`npm test` vérifie les en-têtes de sécurité de l'API et de Swagger. Il n'y a pas
de frontend dans ce dépôt pour vérifier le rendu visuel d'une charge XSS.

### Authentification et stockage des mots de passe

L'inscription et les changements de mot de passe stockent un hash bcrypt
(`bcryptjs`, coût 10) avec un sel aléatoire intégré au hash, jamais le mot de
passe lui-même. La connexion vérifie le mot de passe avec `bcrypt.compare`.
L'inscription et la connexion mettent le jeton de session dans le cookie `session`
et ne le renvoient pas dans le JSON. `POST /auth/disconnect` révoque le jeton
côté serveur jusqu'à son expiration, puis efface le cookie. Appliquez la migration
avec `npx prisma migrate deploy` avant de redémarrer l'API. Les sessions expirées
sont nettoyées à la prochaine déconnexion. Le test `auth-session.test.js` vérifie
le hash stocké, les attributs du cookie, le renouvellement de session et sa
révocation au logout. Les erreurs internes de l'inscription et de la connexion
sont journalisées côté serveur et renvoient au client un message générique avec
un identifiant de référence, sans détails de base de données.

Le cookie est `HttpOnly` pour empêcher sa lecture par JavaScript, `SameSite=Lax`
pour limiter les envois cross-site et expire après 7 jours, comme le jeton.
En production, `Secure` est activé automatiquement avec `NODE_ENV=production`.
En développement HTTP local, il reste désactivé pour que le navigateur accepte
le cookie ; `COOKIE_SECURE=true` permet aussi de vérifier/forcer l'attribut dans
un environnement HTTPS. Les requêtes du navigateur vers les routes protégées
doivent envoyer les cookies (`credentials: 'include'` si le frontend est sur une
autre origine, avec une configuration CORS adaptée) et ajouter
`X-CSRF-Token` aux actions qui modifient.
Pour inspecter le cookie dans les outils du navigateur : **Application/Storage →
Cookies → session** ; les colonnes `HttpOnly`, `Secure`, `SameSite`, `Path` et
`Expires/Max-Age` montrent ses protections et sa durée de vie.

La connexion répond toujours `401` avec `Identifiants invalides.` que l'adresse
e-mail soit inconnue ou que le mot de passe soit incorrect. Un hash factice est
vérifié avec bcrypt quand le compte n'existe pas, afin d'éviter une différence
évidente de temps de réponse.

Dans les deux cas, le client reçoit exactement :

```json
{ "erreur": "Identifiants invalides." }
```

Les connexions sont limitées à 5 tentatives par adresse IP et à 5 par e-mail sur
une fenêtre de 15 minutes. Une limite atteinte renvoie `429` et
`Trop de tentatives. Réessayez plus tard.`. Le stockage du limiteur est en mémoire
du processus : pour plusieurs instances ou un déploiement distribué, il faut
configurer un store partagé. L'inscription et le changement de mot de passe
exigent au moins 12 caractères, sans règles de composition ; bcrypt étant limité
à 72 octets, les mots de passe plus longs sont refusés.
Les tests `sql-injection-http.test.js` et `auth-rate-limit.test.js` démontrent
respectivement la réponse identique et les limites par compte et par IP.

### Authentification à deux facteurs (TOTP)

Configurez une clé dédiée de 32 octets avant d'activer le MFA. Pour en générer
une localement :

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Après connexion, `POST /auth/totp/setup` renvoie un QR code à scanner avec une
application TOTP, ainsi qu'une clé de configuration manuelle. L'activation se
fait via `POST /auth/totp/enable` en fournissant un premier code valide. La
connexion demande ensuite `totpCode`; une fenêtre d'horloge de ±30 secondes est
acceptée. Dix codes de secours sont affichés une seule fois. Ils sont stockés
hachés avec bcrypt et chacun ne fonctionne qu'une fois.

Le secret TOTP est chiffré avec AES-256-GCM avant d'être stocké dans la colonne
`User.totpSecret`; la clé `TOTP_ENCRYPTION_KEY` reste uniquement dans la
configuration du serveur. Gardez-en une sauvegarde sûre : perdre cette clé rend
les secrets TOTP stockés indéchiffrables. Si l'utilisateur perd son téléphone,
il peut se connecter avec un code de secours, puis désactiver le MFA avec son
mot de passe dans les dix minutes qui suivent cette connexion. Il peut alors
enrôler un nouvel appareil. En dehors de ce délai, un code TOTP ou de secours
inutilisé est aussi nécessaire avec le mot de passe. Les migrations Prisma créent
également la table `TotpBackupCode`, qui ne contient que les hashes des codes de
secours.

### Suppression du compte et effacement des données

L'utilisateur peut appeler `DELETE /users/me` depuis son compte. La requête
requiert son mot de passe et, si le MFA est activé, un code TOTP ou de secours
(le mot de passe suffit durant les dix minutes suivant une connexion par code de
secours). La mutation exige également le jeton CSRF.

La suppression efface la ligne `User`, ses commandes et lignes de commande, ses
commentaires MongoDB, les codes de secours et les images produits stockées par
l'application. Les produits du vendeur qui ne figurent dans aucune commande
d'un autre compte sont supprimés. Pour préserver l'historique des autres
acheteurs, les produits encore référencés sont conservés sans vendeur (`vendeurId
= NULL`) et sans image. Cette table ne contient pas de paiement ni de facture ;
si ces fonctions sont ajoutées, la durée de conservation légale et les données
minimales à conserver devront être définies explicitement.

Les JWT n'ont pas de table de sessions : supprimer l'utilisateur rend toutes ses
sessions existantes inutilisables, car le middleware recharge le compte en base
à chaque requête. Le navigateur qui demande l'effacement reçoit aussi les
cookies de session et CSRF expirés. Les autres navigateurs peuvent encore garder
leur cookie jusqu'à son expiration, mais le serveur le refuse immédiatement.
La requête renvoie `503` si MongoDB n'est pas configurée ou disponible, avant
de supprimer le compte ; il faut alors réessayer après rétablissement de MongoDB.

Pour vérifier avant/après, noter l'identifiant affiché avant l'effacement, puis
exécuter dans PostgreSQL :

```sql
SELECT id, email, name FROM "User" WHERE id = 42;
SELECT id, userId FROM "Order" WHERE userId = 42;
SELECT id, vendeurId, imageUrl FROM "Product" WHERE vendeurId = 42;
```

Après la réponse `200`, la première requête ne renvoie aucune ligne, la deuxième
non plus, et la troisième ne renvoie aucun produit rattaché à ce vendeur. Les
produits historiques qui restent doivent avoir `vendeurId` et `imageUrl` à
`NULL`. Dans MongoDB, `db.comments.countDocuments({ userId: 42 })` doit renvoyer
`0`. Remplacez `42` par l'identifiant relevé avant suppression. Les sauvegardes
de base de données suivent leur propre durée de rétention et ne sont pas
réécrites par cette opération.


