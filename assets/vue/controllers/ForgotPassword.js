import { defineComponent, ref, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const mode = ref('request'); // 'request' = demander l'email, 'reset' = choisir le nouveau mot de passe
        const token = ref(null);

        const email = ref('');
        const password = ref('');

        const isLoading = ref(false);
        const successMessage = ref('');
        const errorMessage = ref('');

        onMounted(() => {
            // On vérifie si un token est présent dans l'URL (ex: ?token=a8f7c6...)
            const urlParams = new URLSearchParams(window.location.search);
            const tokenParam = urlParams.get('token');

            if (tokenParam) {
                token.value = tokenParam;
                mode.value = 'reset'; // On bascule directement sur le changement de mot de passe
            }
        });

        const submitRequest = async () => {
            isLoading.value = true;
            errorMessage.value = '';
            successMessage.value = '';

            try {
                const response = await fetch('/api/mot-de-passe-oublie', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: email.value })
                });

                const result = await response.json();

                if (response.ok) {
                    successMessage.value = result.message;
                    email.value = '';
                } else {
                    errorMessage.value = result.error || "Une erreur est survenue.";
                }
            } catch (err) {
                errorMessage.value = "Erreur de communication avec le serveur.";
            } finally {
                isLoading.value = false;
            }
        };

        const submitReset = async () => {
            isLoading.value = true;
            errorMessage.value = '';
            successMessage.value = '';

            try {
                const response = await fetch(`/api/reinitialiser-mot-de-passe/${token.value}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password: password.value })
                });

                const result = await response.json();

                if (response.ok) {
                    successMessage.value = result.message + " Redirection en cours...";
                    password.value = '';

                    // On redirige vers la page de connexion après 3 secondes
                    setTimeout(() => {
                        window.location.href = '/login';
                    }, 3000);
                } else {
                    errorMessage.value = result.error || "Une erreur est survenue.";
                }
            } catch (err) {
                errorMessage.value = "Erreur de communication avec le serveur.";
            } finally {
                isLoading.value = false;
            }
        };

        return {
            mode, email, password, isLoading, successMessage, errorMessage, submitRequest, submitReset
        };
    },

    template: `
    <div class="row justify-content-center mt-5">
        <div class="col-md-5">
            <div class="card shadow">

                <div class="card-header text-center bg-white py-3">
                    <h3 class="h5 mb-0 text-success">
                        {{ mode === 'request' ? 'Mot de passe oublié ?' : 'Nouveau mot de passe' }}
                    </h3>
                </div>

                <div class="card-body p-4">

                    <div v-if="errorMessage" class="alert alert-danger">{{ errorMessage }}</div>
                    <div v-if="successMessage" class="alert alert-success">{{ successMessage }}</div>

                    <form v-if="mode === 'request' && !successMessage" @submit.prevent="submitRequest">
                        <p class="text-muted small mb-4 text-center">
                            Entrez l'adresse email associée à votre compte. Nous vous enverrons un lien sécurisé pour réinitialiser votre mot de passe.
                        </p>

                        <div class="mb-3">
                            <label class="form-label">Email</label>
                            <input v-model="email" type="email" class="form-control" required autofocus>
                        </div>

                        <button class="btn btn-success w-100 mb-3" type="submit" :disabled="isLoading">
                            <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                            <span v-if="isLoading">Envoi en cours...</span>
                            <span v-else>Envoyer le lien</span>
                        </button>

                        <div class="text-center mt-2">
                            <small class="text-muted">
                                <a href="/login" class="text-success fw-bold text-decoration-none">Retour à la connexion</a>
                            </small>
                        </div>
                    </form>

                    <form v-if="mode === 'reset' && !successMessage" @submit.prevent="submitReset">
                        <p class="text-muted small mb-4 text-center">
                            Votre lien est valide. Veuillez choisir un nouveau mot de passe pour sécuriser votre compte.
                        </p>

                        <div class="mb-3">
                            <label class="form-label">Nouveau mot de passe</label>
                            <input v-model="password" type="password" class="form-control" placeholder="Min. 8 car., 1 maj., 1 chiffre" required autofocus>
                        </div>

                        <button class="btn btn-success w-100 mb-3" type="submit" :disabled="isLoading">
                            <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                            <span v-if="isLoading">Enregistrement...</span>
                            <span v-else>Enregistrer et me connecter</span>
                        </button>
                    </form>

                </div>
            </div>
        </div>
    </div>
`
});
