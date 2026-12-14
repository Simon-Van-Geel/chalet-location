# Projet TFE - Chalet Gérardmer

Bienvenue sur le dépôt de mon Travail de Fin d'Études (**EAFC Namur-Cadets**).  
Il s'agit d'une plateforme de réservation pour un chalet modulable situé dans les Vosges, développée avec **Symfony** (Back-end) et **Vue.js** (Front-end).

---

## 1. Prérequis

* **PHP** (8.2 ou supérieur) & **Composer**
* **MySQL** ou **MariaDB**
* **Symfony CLI** (recommandé pour le serveur local)
* **Stripe CLI** (pour tester les webhooks de paiement en local)

---

## 2. Installation et configuration

1. **Cloner le dépôt et installer les dépendances PHP :**
   ```bash
   composer install
   ```

2. **Configurer les variables d'environnement :**  
   Créez un fichier `.env.local` à la racine du projet (copié depuis `.env`) et renseignez vos propres accès :
   ```env
   # Adaptez les identifiants selon votre serveur MySQL local (Wamp, XAMPP, MAMP, Docker...)
   DATABASE_URL="mysql://root:@127.0.0.1:3306/chalet_location?serverVersion=8.0.32&charset=utf8mb4"

   # Clés récupérables gratuitement depuis votre tableau de bord Stripe (mode Test)
   STRIPE_PUBLIC_KEY=pk_test_votre_cle_publique
   STRIPE_SECRET_KEY=sk_test_votre_cle_secrete
   STRIPE_WEBHOOK_SECRET=whsec_votre_cle_webhook

   # Service d'envoi d'e-mails (Brevo en production, ou null://null pour désactiver l'envoi en local)
   MAILER_DSN=null://null
   ```

3. **Initialiser la base de données :**
   ```bash
   php bin/console doctrine:database:create
   php bin/console doctrine:migrations:migrate
   php bin/console doctrine:fixtures:load
   ```
   *(Supprimez la ligne `doctrine:fixtures:load` si vous n'utilisez pas de fixtures dans votre projet.)*

---

## 3. Lancement en local

1. **Démarrer le serveur Symfony :**
   ```bash
   symfony serve
   ```

2. **Écouter les événements de paiement Stripe (dans un second terminal) :**  
   Connectez le CLI à votre compte Stripe de test (`stripe login`), puis lancez :
   ```bash
   stripe listen --forward-to http://127.0.0.1:8000/api/webhook/stripe
   ```
   > Copiez la clé `whsec_...` affichée dans le terminal par cette commande et reportez-la dans la variable `STRIPE_WEBHOOK_SECRET` de votre fichier `.env.local`.

---

## 4. Accès à l'espace administrateur

Une fois les données initialisées, vous pouvez accéder à l'interface d'administration (Propriétaire) avec les identifiants de démonstration suivants :

* **E-mail :** `admin@chalet.be`
* **Mot de passe :** `admin123`
