import { defineComponent, ref, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const activities = ref([]);
        const isLoading = ref(true);
        const isUploading = ref(false);

        const selectedFile = ref(null);
        const title = ref('');
        const description = ref('');
        const address = ref('');
        const fileInput = ref(null);

        // ---  : Système de Notification (Toast) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        // --- Système de Modale pour la suppression ---
        const deleteModal = ref({ show: false, activityId: null, isLoading: false });

        const openDeleteModal = (id) => {
            deleteModal.value = { show: true, activityId: id, isLoading: false };
        };

        const closeDeleteModal = () => {
            deleteModal.value.show = false;
        };

        const fetchActivities = async () => {
            try {
                const response = await fetch('/api/activities');
                if (response.ok) {
                    activities.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur de chargement :", error);
            } finally {
                isLoading.value = false;
            }
        };

        const onFileChange = (event) => {
            selectedFile.value = event.target.files[0];
        };

        const uploadActivity = async () => {
            if (!selectedFile.value || !title.value || !description.value) {
                showNotification("La photo, le titre et la description sont obligatoires.", "danger");
                return;
            }

            isUploading.value = true;

            const formData = new FormData();
            formData.append('photo', selectedFile.value);
            formData.append('title', title.value);
            formData.append('description', description.value);
            formData.append('address', address.value);

            try {
                const response = await fetch('/api/admin/activities/upload', {
                    method: 'POST',
                    body: formData
                });

                if (response.ok) {
                    const result = await response.json();
                    showNotification(result.message || "Activité ajoutée avec succès !", "success");

                    await fetchActivities();

                    // Reset form
                    title.value = '';
                    description.value = '';
                    address.value = '';
                    selectedFile.value = null;
                    if (fileInput.value) fileInput.value.value = '';

                } else {
                    const error = await response.json();
                    showNotification(error.error || "Erreur lors de l'envoi.", "danger");
                }
            } catch (error) {
                showNotification("Erreur de connexion au serveur.", "danger");
            } finally {
                isUploading.value = false;
            }
        };

        const confirmDelete = async () => {
            deleteModal.value.isLoading = true;

            try {
                const response = await fetch(`/api/admin/activities/${deleteModal.value.activityId}`, { method: 'DELETE' });
                if (response.ok) {
                    await fetchActivities();
                    showNotification("L'activité a été supprimée avec succès.", "success");
                    closeDeleteModal();
                } else {
                    showNotification("Erreur lors de la suppression.", "danger");
                    deleteModal.value.isLoading = false;
                }
            } catch (error) {
                showNotification("Erreur serveur.", "danger");
                deleteModal.value.isLoading = false;
            }
        };

        onMounted(fetchActivities);

        return {
            activities, isLoading, isUploading,
            title, description, address, selectedFile, fileInput,
            onFileChange, uploadActivity,
            notification, deleteModal, openDeleteModal, closeDeleteModal, confirmDelete
        };
    },

    template: `
        <div class="bg-white p-4 rounded shadow-sm border position-relative">
            <h3 class="mb-4" style="color: var(--vosges-sapin);"></i> Ajouter une activité dans la région</h3>

            <form @submit.prevent="uploadActivity" class="mb-5 p-4 bg-light rounded border">
                <div class="row g-3">
                    <div class="col-md-6">
                        <label class="form-label fw-bold">Nom de l'activité / Lieu <span class="text-danger">*</span></label>
                        <input type="text" class="form-control" v-model="title" placeholder="Ex: Lac de Gérardmer" required>
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-bold">Image d'illustration <span class="text-danger">*</span></label>
                        <input type="file" class="form-control" @change="onFileChange" ref="fileInput" accept="image/jpeg, image/png, image/webp" required>
                    </div>

                    <div class="col-md-12">
                        <label class="form-label fw-bold">Adresse / Localisation</label>
                        <input type="text" class="form-control" v-model="address" placeholder="Ex: 12 Rue du Lac, 88400 Gérardmer">
                    </div>

                    <div class="col-md-12">
                        <label class="form-label fw-bold">Description courte <span class="text-danger">*</span></label>
                        <textarea class="form-control" v-model="description" rows="3" placeholder="Pourquoi recommandez-vous cet endroit ?" required></textarea>
                    </div>

                    <div class="col-md-12 text-end">
                        <button type="submit" class="btn text-white px-4" style="background-color: var(--vosges-sapin);" :disabled="isUploading">
                            <span v-if="isUploading" class="spinner-border spinner-border-sm me-2"></span>
                            {{ isUploading ? 'Enregistrement...' : 'Ajouter au guide' }}
                        </button>
                    </div>
                </div>
            </form>

            <h4 class="mb-4" style="color: var(--vosges-sapin);">Le Guide Actuel</h4>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
            </div>

            <div v-else-if="activities.length === 0" class="alert alert-info">
                Aucune activité n'a encore été ajoutée.
            </div>

            <div v-else class="row g-4">
                <div v-for="activity in activities" :key="activity.id" class="col-md-6 col-lg-4">
                    <div class="card h-100 shadow-sm border-0">
                        <img :src="activity.imageUrl" :alt="activity.title" class="card-img-top" style="height: 200px; object-fit: cover;">
                        <div class="card-body d-flex flex-column">
                            <h5 class="card-title fw-bold" style="color: var(--vosges-sapin);">{{ activity.title }}</h5>
                            <p class="text-muted small mb-2"><i class="bi bi-geo-alt-fill text-danger me-1"></i> {{ activity.address || 'Localisation non précisée' }}</p>
                            <p class="card-text flex-grow-1 small">{{ activity.description }}</p>
                            <button @click="openDeleteModal(activity.id)" class="btn btn-outline-danger btn-sm mt-3 w-100">
                                <i class="bi bi-trash"></i> Supprimer
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- NOUVEAU : Modale de confirmation de suppression -->
            <div v-if="deleteModal.show" class="modal d-block" tabindex="-1" style="background-color: rgba(0,0,0,0.5); z-index: 1050;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header bg-danger text-white border-0">
                            <h5 class="modal-title">
                                <i class="bi bi-exclamation-triangle-fill me-2"></i> Supprimer l'activité
                            </h5>
                        </div>
                        <div class="modal-body p-4 text-center">
                            <p class="mb-0 fs-5">Êtes-vous sûr de vouloir retirer cette activité du guide ?</p>
                            <p class="text-muted small mt-2">L'image sera également supprimée du serveur.</p>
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
