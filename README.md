#  Projet TFE - Chalet Gérardmer

Bienvenue sur le dépôt de mon Travail de Fin d'Études (EAFC Namur-Cadets).
Il s'agit d'une plateforme de réservation pour un chalet modulable situé dans les Vosges, développée avec **Symfony** (Back-end) et **Vue.js** (Front-end).

## 1. Initialisation du projet

Une fois le projet cloné ou téléchargé sur votre machine locale, ouvrez un terminal à la racine du projet et exécutez la commande suivante pour installer les dépendances :

```bash
composer install
```

Crée un fichier env.local avec ces clés apiKey et apiSecret :

```bash
DATABASE_URL="mysql://root:@127.0.0.1:3306/chalet_location?serverVersion=8.0.32&charset=utf8mb4"

STRIPE_PUBLIC_KEY=pk_test_51TNZeGKDluN1fbgqNzqpjsNx7aDSShye6R77Y1bumsizo77ZLz6yDkKRTheVE2no9tw1VxJdjhajXg7RJLLgFsAo00UUIZflas
STRIPE_SECRET_KEY=sk_test_51TNZeGKDluN1fbgqNs9L1YE5sEIH9gFy8eMdscxM2B2hhgmvWQP1Y2bbfuRNZ0Q5gxzf7Bw5kRvPY0NA2uVcJA8C00cBO3CzLS
STRIPE_WEBHOOK_SECRET=whsec_53f8a7d820962fd8c0938e7d6a495dfc830a7eb0e31d133f03ceea28e97d65c2
MAILER_DSN=brevo+api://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@default
```

Créez la base de données et appliquez les migrations avec ces commandes :

```bash
php bin/console doctrine:database:create
php bin/console doctrine:migrations:migrate
```
## 2. Lancement du serveur
Pour démarrer l'application, lancez le serveur local de Symfony :
```bash
symfony serve
```
Pour démarrer stripe :
```bash
stripe listen --forward-to http://127.0.0.1:8000/api/webhook/stripe
```
Pour tester la validation automatique des paiements en local sans avoir besoin de vous connecter à mon compte Stripe, veuillez ouvrir un terminal et lancer la commande suivante :
```bash
stripe listen --api-key sk_test_51TNZeGKDluN1fbgqNs9L1YE5sEIH9gFy8eMdscxM2B2hhgmvWQP1Y2bbfuRNZ0Q5gxzf7Bw5kRvPY0NA2uVcJA8C00cBO3CzLS --forward-to http://127.0.0.1:8000/api/webhook/stripe
```

## 3. Compte administrateur
Espace Administrateur (Propriétaire) :

Email : admin@chalet.be

Mot de passe : admin123
