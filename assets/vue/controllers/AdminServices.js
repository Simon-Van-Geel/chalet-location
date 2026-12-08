import { defineComponent, ref, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const services = ref([]);
        const isLoading = ref(true);
        const isSaving = ref(false);

        // Champs du formulaire
        const name = ref('');
        const description = ref('');
        const price = ref(0);

        // --- NOUVEAU : Système de Notification (Toast) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        const fetchServices = async () => {
            try {
                const response = await fetch('/api/services');
                if (response.ok) {
                    services.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur de chargement des services :", error);
            } finally {
                isLoading.value = false;
            }
        };

        const addService = async () => {
            if (!name.value || price.value === null) {
                showNotification("Le nom et le prix sont obligatoires.", "danger");
                return;
            }

            isSaving.value = true;

            try {
                const response = await fetch('/api/admin/services', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: name.value,
                        description: description.value,
                        price: price.value
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    showNotification(result.message || "Service ajouté avec succès !", "success");
                    await fetchServices(); // Recharger la liste

                    // Vider le formulaire
                    name.value = '';
                    description.value = '';
                    price.value = 0;
                } else {
                    showNotification(result.error || "Erreur lors de l'enregistrement.", "danger");
                }
            } catch (error) {
                showNotification("Erreur de connexion au serveur.", "danger");
            } finally {
                isSaving.value = false;
            }
        };

        const toggleService = async (service) => {
            try {
                const response = await fetch(`/api/admin/services/${service.id}/toggle`, {
                    method: 'POST'
                });

                const result = await response.json();

                if (response.ok) {
                    showNotification(result.message || "Statut du service modifié.", "success");
                    service.isActive = !service.isActive; // Met à jour visuellement
                } else {
                    showNotification(result.error || "Erreur lors de la modification.", "danger");
                }
            } catch (error) {
                showNotification("Erreur de communication avec le serveur.", "danger");
            }
        };

        onMounted(fetchServices);

        return {
            services, isLoading, isSaving,
            name, description, price,
            addService, toggleService, notification // NOUVEAU: export de la notification
        };
    },

    template: `
        <div class="bg-white p-4 rounded shadow-sm border position-relative">
            <h3 class="mb-4" style="color: var(--vosges-sapin);">Créer un nouveau service</h3>

            <form @submit.prevent="addService" class="mb-5 p-4 bg-light rounded border">
                <div class="row align-items-end g-3">
                    <div class="col-md-4">
                        <label class="form-label fw-bold">Nom du service</label>
                        <input type="text" class="form-control" v-model="name" placeholder="Ex: Forfait Ménage" required>
                    </div>

                    <div class="col-md-5">
                        <label class="form-label fw-bold">Description (Optionnelle)</label>
                        <input type="text" class="form-control" v-model="description" placeholder="Ex: Nettoyage complet en fin de séjour">
                    </div>

                    <div class="col-md-2">
                        <label class="form-label fw-bold">Prix (€)</label>
                        <input type="number" step="0.01" min="0" class="form-control" v-model="price" required>
                    </div>

                    <div class="col-md-1">
                        <!-- J'ai ajouté background-color pour le bouton si la classe btn-vosges n'est pas définie -->
                        <button type="submit" class="btn text-white w-100" style="background-color: var(--vosges-sapin);" :disabled="isSaving" title="Ajouter le service">
                            <span v-if="isSaving" class="spinner-border spinner-border-sm"></span>
                            <span v-else>Ajouter</span>
                        </button>
                    </div>
                </div>
            </form>

            <hr class="mb-4">

            <h3 class="mb-4" style="color: var(--vosges-sapin);">Services proposés</h3>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
            </div>

            <div v-else-if="services.length === 0" class="alert alert-info">
                Vous n'avez pas encore ajouté de services additionnels.
            </div>

            <div v-else class="table-responsive shadow-sm rounded border bg-white">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th>Nom du service</th>
                            <th>Description</th>
                            <th>Prix</th>
                            <th>Statut</th>
                            <th class="text-end">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="service in services" :key="service.id" :class="{'opacity-50': !service.isActive}">
                            <td class="fw-bold">{{ service.name }}</td>
                            <td class="text-muted small">{{ service.description || 'Aucune description' }}</td>
                            <td class="fw-bold">{{ service.price }} €</td>
                            <td>
                                <span class="badge" :class="service.isActive ? 'bg-success' : 'bg-secondary'">
                                    {{ service.isActive ? 'Actif' : 'Inactif' }}
                                </span>
                            </td>
                            <td class="text-end">
                                <button @click="toggleService(service)" class="btn btn-sm" :class="service.isActive ? 'btn-outline-danger' : 'btn-outline-success'">
                                    {{ service.isActive ? 'Désactiver' : 'Activer' }}
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- NOUVEAU : Toast de notification -->
            <div v-if="notification.show" class="toast-container position-fixed bottom-0 end-0 p-3" style="z-index: 1100;">
                <div class="toast show align-items-center text-white border-0 shadow" :class="notification.type === 'success' ? 'bg-success' : 'bg-danger'" role="alert">
                    <div class="d-flex">
                        <div class="toast-body fw-bold">
                            <i class="bi me-2" :class="notification.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-octagon-fill'"></i>
                            {{ notification.message }}
                        </div>
                        <button type="button" class="btn-close btn-close-white me-2 m-auto" @click="notification.show = false"></button>
                    </div>
                </div>
            </div>

        </div>
    `
});
