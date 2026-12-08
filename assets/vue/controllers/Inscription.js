import { defineComponent, ref } from 'vue';

export default defineComponent({
    setup() {
        const prenom = ref('');
        const nom = ref('');
        const email = ref('');
        const motDePasse = ref('');

        const message = ref('');
        const erreur = ref('');
        const isLoading = ref(false);

        const soumettreInscription = async () => {
            // Réinitialisation des messages
            erreur.value = '';
            message.value = '';
            isLoading.value = true;

            try {
                const response = await fetch('/api/inscription', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json'
                    },
                    body: JSON.stringify({
                        first_name: prenom.value,
                        last_name: nom.value,
                        email: email.value,
                        password: motDePasse.value
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    erreur.value = data.error || "Une erreur est survenue lors de l'inscription.";
                } else {
                    message.value = data.message;

                    // Vider le formulaire après succès
                    prenom.value = '';
                    nom.value = '';
                    email.value = '';
                    motDePasse.value = '';

                    // Tu peux décommenter la ligne ci-dessous pour rediriger automatiquement
                    // vers la page de connexion après 2 secondes
                    // setTimeout(() => { window.location.href = '/login'; }, 2000);
                }
            } catch (e) {
                console.error("Erreur API :", e);
                erreur.value = "Impossible de joindre le serveur. Veuillez réessayer plus tard.";
            } finally {
                isLoading.value = false;
            }
        };

        return {
            prenom,
            nom,
            email,
            motDePasse,
            message,
            erreur,
            isLoading,
            soumettreInscription
        };
    },

    template: `
        <div class="row justify-content-center mt-5">
            <div class="col-md-5"> <div class="card shadow">
                    <div class="card-header text-center bg-white py-3">
                        <h3 class="h5 mb-0 text-success">Créer un compte</h3>
                    </div>
                    <div class="card-body p-4">

                        <div v-if="erreur" class="alert alert-danger">{{ erreur }}</div>
                        <div v-if="message" class="alert alert-success">{{ message }}</div>

                        <form @submit.prevent="soumettreInscription">

                            <div class="row mb-3">
                                <div class="col-md-6">
                                    <label class="form-label">Prénom</label>
                                    <input v-model="prenom" type="text" class="form-control" required autofocus>
                                </div>
                                <div class="col-md-6 mt-3 mt-md-0">
                                    <label class="form-label">Nom</label>
                                    <input v-model="nom" type="text" class="form-control" required>
                                </div>
                            </div>

                            <div class="mb-3">
                                <label class="form-label">Email</label>
                                <input v-model="email" type="email" class="form-control" required>
                            </div>

                            <div class="mb-3">
                                <label class="form-label">Mot de passe</label>
                                <input v-model="motDePasse" type="password" class="form-control" placeholder="Min. 8 car., 1 maj., 1 chiffre" required>
                            </div>

                            <button class="btn btn-success w-100 mb-3" type="submit" :disabled="isLoading">
                                <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                <span v-if="isLoading">Création en cours...</span>
                                <span v-else>M'inscrire</span>
                            </button>

                            <div class="text-center mt-2">
                                <small class="text-muted">
                                    Déjà un compte ?
                                    <a href="/login" class="text-success fw-bold text-decoration-none">Se connecter</a>
                                </small>
                            </div>

                        </form>
                    </div>
                </div>
            </div>
        </div>
    `
});
