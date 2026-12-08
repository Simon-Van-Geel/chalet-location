import { defineComponent, ref, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const seasons = ref([]);
        const isLoading = ref(true);
        const isSaving = ref(false);

        // Champs du formulaire
        const name = ref('');
        const startDate = ref('');
        const endDate = ref('');
        const seasonPrice = ref(1.0); // Multiplicateur par défaut

        // --- NOUVEAU : Système de Notification (Toast) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        // --- NOUVEAU : Système de Modale pour la suppression ---
        const deleteModal = ref({ show: false, seasonId: null, isLoading: false });

        const openDeleteModal = (id) => {
            deleteModal.value = { show: true, seasonId: id, isLoading: false };
        };

        const closeDeleteModal = () => {
            deleteModal.value.show = false;
        };

        const fetchSeasons = async () => {
            try {
                const response = await fetch('/api/saisons');
                if (response.ok) {
                    seasons.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur de chargement des saisons :", error);
            } finally {
                isLoading.value = false;
            }
        };

        const addSeason = async () => {
            if (!name.value || !startDate.value || !endDate.value || !seasonPrice.value) {
                showNotification("Veuillez remplir tous les champs.", "danger");
                return;
            }

            isSaving.value = true;

            try {
                const response = await fetch('/api/admin/saisons', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: name.value,
                        startDate: startDate.value,
                        endDate: endDate.value,
                        seasonPrice: seasonPrice.value
                    })
                });

                if (response.ok) {
                    const result = await response.json();
                    showNotification(result.message || "Saison ajoutée avec succès.", "success");

                    // Recharger la liste
                    await fetchSeasons();

                    // Vider le formulaire
                    name.value = '';
                    startDate.value = '';
                    endDate.value = '';
                    seasonPrice.value = 1.0;
                } else {
                    const error = await response.json();
                    showNotification(error.error || "Erreur lors de l'enregistrement.", "danger");
                }
            } catch (error) {
                showNotification("Erreur de connexion au serveur.", "danger");
            } finally {
                isSaving.value = false;
            }
        };

        const confirmDelete = async () => {
            deleteModal.value.isLoading = true;

            try {
                const response = await fetch(`/api/admin/saisons/${deleteModal.value.seasonId}`, {
                    method: 'DELETE'
                });

                if (response.ok) {
                    const result = await response.json();
                    showNotification(result.message || "Saison supprimée avec succès.", "success");
                    await fetchSeasons();
                    closeDeleteModal();
                } else {
                    showNotification("Erreur lors de la suppression.", "danger");
                    deleteModal.value.isLoading = false;
                }
            } catch (error) {
                showNotification("Erreur de communication avec le serveur.", "danger");
                deleteModal.value.isLoading = false;
            }
        };

        onMounted(fetchSeasons);

        return {
            seasons, isLoading, isSaving,
            name, startDate, endDate, seasonPrice,
            addSeason, notification, deleteModal, openDeleteModal, closeDeleteModal, confirmDelete
        };
    },

    template: `
        <div class="bg-white p-4 rounded shadow-sm border position-relative">
            <h3 class="mb-4" style="color: var(--vosges-sapin);"></i>Définir une nouvelle saison</h3>

            <form @submit.prevent="addSeason" class="mb-5 p-3 bg-light rounded border">
                <div class="row align-items-end g-3">
                    <div class="col-md-3">
                        <label class="form-label fw-bold">Nom de la période</label>
                        <input type="text" class="form-control" v-model="name" placeholder="Ex: Vacances d'Hiver" required>
                    </div>

                    <div class="col-md-3">
                        <label class="form-label fw-bold">Date de début</label>
                        <input type="date" class="form-control" v-model="startDate" required>
                    </div>

                    <div class="col-md-3">
                        <label class="form-label fw-bold">Date de fin</label>
                        <input type="date" class="form-control" v-model="endDate" required>
                    </div>

                    <div class="col-md-2">
                        <label class="form-label fw-bold" title="1.0 = Prix normal, 1.2 = +20%, 0.8 = -20%">Multiplicateur</label>
                        <input type="number" step="0.1" min="0.1" class="form-control" v-model="seasonPrice" required>
                    </div>

                    <div class="col-md-1">
                        <button type="submit" class="btn text-white w-100" style="background-color: var(--vosges-sapin);" :disabled="isSaving">
                            <span v-if="isSaving" class="spinner-border spinner-border-sm"></span>
                            <span v-else>Ajouter</span>
                        </button>
                    </div>
                </div>
            </form>

            <hr class="mb-4">

            <h3 class="mb-4" style="color: var(--vosges-sapin);">Saisons actuelles</h3>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
            </div>

            <div v-else-if="seasons.length === 0" class="alert alert-info">
                Aucune saison n'est définie. Le prix de base est appliqué toute l'année.
            </div>

            <div v-else class="table-responsive shadow-sm rounded border bg-white">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th>Nom</th>
                            <th>Du</th>
                            <th>Au</th>
                            <th>Multiplicateur de prix</th>
                            <th class="text-end">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="season in seasons" :key="season.id">
                            <td class="fw-bold">{{ season.name }}</td>
                            <td>{{ season.startDate }}</td>
                            <td>{{ season.endDate }}</td>
                            <td>
                                <span class="badge" :class="season.seasonPrice > 1 ? 'bg-danger' : (season.seasonPrice < 1 ? 'bg-info text-dark' : 'bg-secondary')">
                                    x {{ season.seasonPrice }}
                                </span>
                            </td>
                            <td class="text-end">
                                <button @click="openDeleteModal(season.id)" class="btn btn-sm btn-outline-danger">
                                    <i class="bi bi-trash"></i> Supprimer
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- NOUVEAU : Modale de confirmation de suppression -->
            <div v-if="deleteModal.show" class="modal d-block" tabindex="-1" style="background-color: rgba(0,0,0,0.5); z-index: 1050;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header bg-danger text-white border-0">
                            <h5 class="modal-title">
                                <i class="bi bi-exclamation-triangle-fill me-2"></i> Supprimer la saison
                            </h5>
                        </div>
                        <div class="modal-body p-4 text-center">
                            <p class="mb-0 fs-5">Voulez-vous vraiment supprimer cette saison ?</p>
                            <p class="text-muted small mt-2">Les prix standards s'appliqueront à nouveau pour ces dates.</p>
                        </div>
                        <div class="modal-footer bg-light border-0 justify-content-center">
                            <button type="button" class="btn btn-danger px-4" @click="confirmDelete" :disabled="deleteModal.isLoading">
                                <span v-if="deleteModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                Oui, supprimer
                            </button>
                            <button type="button" class="btn btn-secondary px-4" @click="closeDeleteModal" :disabled="deleteModal.isLoading">Annuler</button>
                        </div>
                    </div>
                </div>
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
