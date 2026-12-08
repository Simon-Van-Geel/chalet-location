import { defineComponent, ref, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const floors = ref([]);
        const isLoading = ref(true);
        const isSaving = ref(false);

        const startDate = ref('');
        const endDate = ref('');
        const selectedFloors = ref([]);

        // --- NOUVEAU : Système de Notification (Toast) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        const fetchFloors = async () => {
            try {
                const response = await fetch('/api/calendrier');
                if (response.ok) {
                    const data = await response.json();
                    floors.value = data.floors;
                }
            } catch (error) {
                console.error("Erreur de chargement des étages :", error);
            } finally {
                isLoading.value = false;
            }
        };

        // Gère la coche globale "Tout le chalet"
        const toggleAllChalet = (event) => {
            if (event.target.checked) {
                selectedFloors.value = floors.value.map(f => f.id);
            } else {
                selectedFloors.value = [];
            }
        };

        // Vérifie si tous les étages individuels sont cochés
        const isAllSelected = () => {
            return floors.value.length > 0 && selectedFloors.value.length === floors.value.length;
        };

        const executeBlock = async () => {
            if (!startDate.value || !endDate.value || selectedFloors.value.length === 0) {
                showNotification("Veuillez sélectionner les dates et au moins une partie du chalet.", "danger");
                return;
            }

            isSaving.value = true;

            try {
                const response = await fetch('/api/admin/reservations/block', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        startDate: startDate.value,
                        endDate: endDate.value,
                        floors: selectedFloors.value
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    showNotification(result.message || "Dates bloquées avec succès.", "success");
                    // Réinitialisation du formulaire
                    startDate.value = '';
                    endDate.value = '';
                    selectedFloors.value = [];
                } else {
                    showNotification(result.error || "Une erreur est survenue.", "danger");
                }
            } catch (error) {
                showNotification("Erreur de connexion au serveur.", "danger");
            } finally {
                isSaving.value = false;
            }
        };

        onMounted(fetchFloors);

        return {
            floors, isLoading, isSaving, startDate, endDate, selectedFloors,
            toggleAllChalet, isAllSelected, executeBlock, notification
        };
    },

    template: `
        <div class="bg-white p-4 rounded shadow-sm border position-relative">
            <h3 class="mb-4" style="color: var(--vosges-sapin);"></i>Fermeture manuelle des dates</h3>
            <p class="text-muted small">Cet outil permet de rendre indisponible des périodes sur le calendrier sans passer par Stripe (utilisation personnelle, travaux, réservation externe).</p>

            <form @submit.prevent="executeBlock" class="p-4 bg-light rounded border mt-4">
                <div class="row g-4">
                    <div class="col-md-6">
                        <label class="form-label fw-bold">Date de début (Arrivée)</label>
                        <input type="date" class="form-control" v-model="startDate" required>
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-bold">Date de fin (Départ)</label>
                        <input type="date" class="form-control" v-model="endDate" required>
                    </div>

                    <div class="col-12">
                        <label class="form-label fw-bold d-block mb-2">Partie du chalet à bloquer :</label>

                        <div v-if="isLoading" class="py-2">
                            <span class="spinner-border spinner-border-sm text-success"></span> Chargement des formules...
                        </div>

                        <div v-else class="d-flex flex-wrap gap-4 p-3 bg-white rounded border">
                            <div class="form-check">
                                <input class="form-check-input" type="checkbox" id="allChalet" @change="toggleAllChalet" :checked="isAllSelected()">
                                <label class="form-check-label fw-bold" for="allChalet" style="color: var(--vosges-sapin);">
                                    Tout le Chalet
                                </label>
                            </div>

                            <div v-for="floor in floors" :key="floor.id" class="form-check">
                                <input class="form-check-input" type="checkbox" :id="'floor-' + floor.id" :value="floor.id" v-model="selectedFloors">
                                <label class="form-check-label" :for="'floor-' + floor.id">
                                    {{ floor.name }}
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="col-12 text-end">
                        <button type="submit" class="btn text-white px-4 py-2" style="background-color: var(--vosges-sapin);" :disabled="isSaving">
                            <span v-if="isSaving" class="spinner-border spinner-border-sm me-2"></span>
                            Enregistrer le blocage
                        </button>
                    </div>
                </div>
            </form>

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
